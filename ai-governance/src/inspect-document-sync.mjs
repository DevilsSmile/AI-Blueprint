import { checkpointPath, expandCheckpoint } from './checkpoint.mjs';
import { validateBatch, parseBatches } from './document-governance-records.mjs';
import { locations, trackingScope, observationScope, context, managedPath } from './context.mjs';
import { open, readdir, lstat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { analyze } from './document-changes.mjs';
import { buildFacts, factsProtocol } from './document-facts.mjs';
import { defaultRoot, documentPath, hashText, ledgerPath, captureDirectory, pendingDirectory,
  relativePath, safePath, encodeJson, collectDocumentPaths, documentScanScope, statisticsScanScope } from './document-sync-utils.mjs';

// 只读工具协议：显式 --path（可重复），--candidate 标记人工正文复核对象并加入范围。
// --root 默认脚本所在仓库；--max-files 默认 50；--max-bytes 默认正文合计 2 MiB。
// 元数据最多 1000 文件／8 MiB，登记图最多 20000 条；发现最多展示 200 条。
// stdout 为 JSON；0 表示限定范围无发现，1 表示有发现／未完整检查，2 表示参数错误。
// 不调用 Git、capture、merge、ack 或消息工具，不写入报告／缓存；保留预览内部会核对完整收录范围。
// inputFingerprint 仅覆盖实际读取的输入和目录清单，不是发布／清理指纹或已读证明。
// --discover 才动态枚举共享收录范围及历史路径；--retention-preview 仅调用无确认的只读预览。
// --facts 加载统一事实视图；与 --discover 合用时另纳入蓝图但不扩展同步范围。
// 完整参数、统计口径和限制见 ai-governance/docs/statistics.md。
const hashPattern = /^[0-9a-f]{64}$/;
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const defaults = { maxFiles: 50, maxBytes: 2 * 1024 * 1024, maxMetadataFiles: 1000, maxMetadataBytes: 8 * 1024 * 1024,
  maxReferences: 5000, maxDiscoveryEntries: 10000 };

function bodyPath(value) {
  relativePath(value);
  if (value.startsWith('ai-governance/') && !context()?.selfGovernance) throw new Error('默认不检查 ai-governance，须明确授权自治理。');
  if (!value.endsWith('.md') || [locations().indexMarkdownPath, locations().logPath].includes(value) || ['captureDirectory','pendingDirectory','sessionDirectory','governanceDirectory'].some(key=>value.startsWith(locations()[key]+'/'))) {
    throw new Error(`只接受明确的正文 Markdown 路径，不接受生成物、执行状态或 review-log.json：${value}`);
  }
  return value;
}

function positive(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} 必须为正整数。`);
  return value;
}

export async function inspect(root, options = {}) {
  const { ledgerPath, pendingDirectory, captureDirectory, indexJsonPath, governanceDirectory, sessionDirectory } = locations(root);
  const sessionsDirectory = sessionDirectory;
  const documentScanScope = trackingScope(root), statisticsScanScope = observationScope(root);
  const limits = { ...defaults, ...options };
  for (const key of Object.keys(defaults)) positive(limits[key], key);
  const candidates = [...new Set((options.candidates ?? []).map(bodyPath))].sort();
  root = path.resolve(root);
  const discoveryInputs = [];
  const discoveryErrors = [];
  let discoveryLimited = false;
  const scanScope = options.facts ? statisticsScanScope : documentScanScope;
  const discovered = options.discover ? await collectDocumentPaths(root, options.facts ? {
    includeBlueprint: true, maxEntries: limits.maxDiscoveryEntries,
    onDirectory: (relative, entries) => discoveryInputs.push(['directory-list', relative, entries]),
    onLimit: () => { discoveryLimited = true; },
    onError: (relative, error) => { discoveryErrors.push({ path: relative, reason: error.message }); discoveryInputs.push(['directory-error', relative, error.message]); },
  } : {}) : [];
  const requested = [...new Set([...(options.paths ?? []).map(bodyPath), ...candidates, ...discovered])].sort();
  if (!requested.length && !options.discover) throw new Error('至少指定一个 --path、--candidate 或 --discover；不默认扫描全仓。');
  const findings = [], inputs = [];
  if (options.discover) inputs.push(['discovery', scanScope, discovered], ...discoveryInputs);
  let droppedFindings = 0;
  const findingCounts = {};
  const blockerCodes = new Set();
  const add = (category, code, object, detail) => {
    findingCounts[code] = (findingCounts[code] ?? 0) + 1;
    if (['conflict', 'registration', 'publication'].includes(category)) blockerCodes.add(code);
    if (findings.length < 200) findings.push({ category, code, object, detail });
    else droppedFindings++;
  };
  const usage = { bodyFiles: 0, bodyBytes: 0, metadataFiles: 0, metadataBytes: 0 };
  const bodyReads = new Map();
  // 限制实际读取量，即使文件在 stat 后增长也最多多读 1 字节来检测越界。
  async function read(relative, metadata = true) {
    const prefix = metadata ? 'metadata' : 'body';
    let result;
    try {
      const file = await safePath(root, relative);
      let stats;
      try { stats = await lstat(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (!stats) result = { status: 'missing' };
      else {
        if (!stats.isFile()) throw new Error('不是普通文件');
        const remaining = limits[metadata ? 'maxMetadataBytes' : 'maxBytes'] - usage[`${prefix}Bytes`];
        if (usage[`${prefix}Files`] >= limits[metadata ? 'maxMetadataFiles' : 'maxFiles'] || stats.size > remaining) {
          result = { status: 'limit' };
        } else {
          usage[`${prefix}Files`]++;
          const handle = await open(file, 'r');
          const chunks = [];
          let size = 0;
          try {
            while (size <= remaining) {
              const buffer = Buffer.alloc(Math.min(65536, remaining + 1 - size));
              const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
              if (!bytesRead) break;
              chunks.push(buffer.subarray(0, bytesRead)); size += bytesRead;
            }
          } finally { await handle.close(); }
          usage[`${prefix}Bytes`] += size;
          result = size > remaining ? { status: 'limit' }
            : { status: 'present', content: Buffer.concat(chunks).toString('utf8'), bytes: size };
        }
      }
    } catch (error) { result = { status: 'error', error: error.message }; }
    inputs.push([relative, result.status, result.content === undefined ? result.error ?? null : hashText(result.content)]);
    if (!metadata) bodyReads.set(relative, result);
    if (['error', 'limit'].includes(result.status)) add('conflict', result.status, relative, result.error ?? '读取上限已达到，未覆盖此文件');
    return result;
  }
  async function json(relative) {
    const readResult = await read(relative);
    if (readResult.status !== 'present') return { ...readResult, value: null };
    try { return { ...readResult, value: JSON.parse(readResult.content) }; }
    catch (error) { add('conflict', 'invalid-json', relative, error.message); return { status: 'invalid', value: null }; }
  }
  async function directory(relative) {
    try {
      const absolute = await safePath(root, relative);
      let entries;
      try { entries = await readdir(absolute, { withFileTypes: true }); }
      catch (error) { if (error.code !== 'ENOENT') throw error; entries = []; }
      entries.sort((a, b) => a.name.localeCompare(b.name));
      inputs.push([relative, entries.map(entry => [entry.name, entry.isFile() ? 'file' : 'other'])]);
      const selected = entries.slice(0, limits.maxMetadataFiles);
      if (selected.length < entries.length) add('conflict', 'directory-limit', relative, '元数据目录条目超过上限');
      const values = [];
      for (const entry of selected) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) {
          add('conflict', 'invalid-entry', `${relative}/${entry.name}`, '只接受普通 JSON 文件，不跟随链接');
          values.push({ relative: `${relative}/${entry.name}`, status: 'invalid', value: null });
        } else values.push({ relative: `${relative}/${entry.name}`, ...await json(`${relative}/${entry.name}`) });
      }
      return { count: entries.length, complete: entries.length === selected.length && values.every(file => file.status === 'present'), values };
    } catch (error) {
      inputs.push([relative, 'error', error.message]);
      add('conflict', 'directory-error', relative, error.message);
      return { count: null, complete: false, values: [] };
    }
  }
  const ledger = await json(ledgerPath);
  const index = await json(indexJsonPath);
  const pending = await directory(pendingDirectory);
  const captures = await directory(captureDirectory);
  const sessions = await directory(sessionsDirectory);
  let governance = options.facts ? { ...await directory(governanceDirectory), directory: governanceDirectory } : null;
  if (governance) {
    const checkpointRelative = checkpointPath(governanceDirectory), checkpoint = await json(checkpointRelative);
    try { governance = expandCheckpoint(governance, { ...checkpoint, relative: checkpointRelative }, validateBatch); }
    catch (error) { add('conflict', 'invalid-checkpoint', checkpointRelative, error.message); governance = { ...governance, complete: false, values: [] }; }
  }
  if (discoveryLimited) add('conflict', 'discovery-limit', 'scope', '路径发现达到上限；候选未完整枚举');
  for (const error of discoveryErrors) add('conflict', 'discovery-error', error.path, error.reason);
  let published = null, combined = null, indexDocuments = null;
  const invalidGraph = (stage, records) => {
    try {
      if (records.length > 20000) throw new Error('记录超过首批巡检上限 20000');
      const graph = analyze(records);
      const owners = new Map();
      for (const [documentId, heads] of graph.heads) {
        if (heads.size > 1) add('conflict', 'fork', documentId, { stage, records: [...heads.keys()] });
        for (const head of heads.values()) if (head.after) {
          const key = head.after.path.toLowerCase();
          if (owners.has(key) && owners.get(key) !== documentId) add('conflict', 'path-owner-conflict', head.after.path, stage);
          owners.set(key, documentId);
        }
      }
      return graph;
    } catch (error) { add('conflict', 'invalid-history', stage, error.message); return null; }
  };
  if (ledger.value) {
    if (ledger.value.schemaVersion === 1 && ledger.value.hashAlgorithm === 'sha256' && Array.isArray(ledger.value.records)) {
      published = invalidGraph('published', ledger.value.records);
    } else add('conflict', 'invalid-ledger', ledgerPath, '历史格式不受支持');
  } else if (ledger.status === 'missing') add('registration', 'history-missing', ledgerPath, '未启用或缺失；不自动 init');
  let pendingValid = pending.complete;
  const pendingRecords = [];
  for (const file of pending.values) {
    const batch = file.value;
    if (!batch || batch.schemaVersion !== 1 || !uuidPattern.test(batch.batchId)
      || file.relative !== `${pendingDirectory}/${batch.batchId}.json` || !Array.isArray(batch.records) || !batch.records.length) {
      pendingValid = false;
      add('conflict', 'invalid-pending', file.relative, '无法使用此批次；保留原文件');
    } else pendingRecords.push(...batch.records);
  }
  if (published && pendingValid) combined = invalidGraph('published-and-pending', [...ledger.value.records, ...pendingRecords]);
  if (pending.count) add('publication', 'pending', pendingDirectory, { files: pending.count, records: pendingRecords.length });
  if (captures.count) add('publication', 'unfinished-capture', captureDirectory, { files: captures.count });
  if (index.value) {
    const value = index.value;
    if (value.schemaVersion === 1 && value.hashAlgorithm === 'sha256' && Array.isArray(value.documents)
      && value.documents.every(item => item && typeof item.path === 'string' && hashPattern.test(item.hash))) {
      indexDocuments = value.documents;
      const paths = value.documents.map(item => item.path.toLowerCase());
      if (new Set(paths).size !== paths.length) { indexDocuments = null; add('conflict', 'duplicate-index-path', 'index', '索引路径有歧义'); }
    } else add('conflict', 'invalid-index', 'index', '索引格式不受支持');
  } else if (index.status === 'missing') add('registration', 'index-missing', 'index', '缺少当前快照，不能当作没有变化');

  function locate(graph, source, actual) {
    if (!graph) return { status: 'unavailable', heads: [] };
    const ids = new Set(graph.ordered.filter(record => [record.after, ...record.before, ...(record.priorState ?? [])]
      .some(state => state?.path === source)).map(record => record.documentId));
    const heads = [...ids].flatMap(id => [...graph.heads.get(id).values()]);
    const current = heads.filter(head => head.after?.path === source);
    let status;
    if (!heads.length) status = 'unregistered';
    else if (ids.size > 1 && current.length !== 1) status = 'ambiguous';
    else if (current.length === 1 && graph.heads.get(current[0].documentId).size === 1) status = current[0].after.hash === actual.hash ? 'match' : 'different';
    else if (current.length) status = 'fork';
    else if (heads.every(head => head.after === null)) status = actual.status === 'missing' ? 'known-deleted' : 'deleted-path-reappeared';
    else status = actual.status === 'missing' ? 'moved' : 'old-path-still-present';
    return { status, heads: heads.map(head => ({ recordId: head.id, documentId: head.documentId, after: head.after,
      reason: head.reason, effect: head.effect, replacement: head.replacement })) };
  }
  // 当前目录之外，保留已知的旧路径、删除终态和索引残留作为核对对象。
  if (options.discover) {
    const known = [...(indexDocuments ?? []).map(item => item.path),
      ...(combined?.ordered ?? published?.ordered ?? []).flatMap(item => [item.after, ...item.before, ...(item.priorState ?? [])].filter(Boolean).map(state => state.path))];
    for (const source of known) { try { bodyPath(source); if (!requested.includes(source)) requested.push(source); } catch { /* 无效元数据另报，不读取非正文。 */ } }
    requested.sort();
  }
  const documents = [];
  for (const source of requested.slice(0, limits.maxFiles)) {
    const value = await read(source, false);
    const actual = { status: value.status, ...(value.content === undefined ? {} : { hash: hashText(value.content), bytes: value.bytes }) };
    let trackedScope = true;
    try { managedPath(root, source); } catch { trackedScope = false; }
    const indexed = indexDocuments?.find(item => item.path === source);
    const indexedState = !indexDocuments ? 'unavailable' : !indexed ? 'absent' : indexed.hash === actual.hash ? 'match' : 'different';
    const publishedState = locate(published, source, actual);
    const registeredState = locate(combined, source, actual);
    documents.push({ path: source, trackedScope, actual, index: { status: indexedState, hash: indexed?.hash ?? null },
      published: publishedState, registered: registeredState });
    if (!trackedScope) add(options.facts ? 'coverage' : 'registration', 'outside-tracking-scope', source, '可只读检查；尚不受原登记工具支持，不自动扩展范围');
    if (value.status === 'missing' && !['known-deleted', 'moved'].includes(registeredState.status)) add('registration', 'body-missing', source, '只证明当前路径不存在，先核对删除或迁移处置');
    if (indexedState !== 'match' && (!options.facts || trackedScope)) add('registration', 'index-gap', source, indexedState);
    if ((!options.facts || trackedScope) && registeredState.status !== 'match' && registeredState.status !== 'known-deleted') {
      add('registration', 'registration-gap', source, registeredState.status);
    } else if (!isDeepStrictEqual(publishedState.heads.map(head => head.recordId), registeredState.heads.map(head => head.recordId))) {
      add('publication', 'not-published', source, registeredState.status);
    }
  }
  const unchecked = requested.slice(limits.maxFiles);
  if (unchecked.length) add('conflict', 'body-count-limit', 'scope', { unchecked });

  const related = new Set(documents.flatMap(document => [...document.published.heads, ...document.registered.heads].map(head => head.documentId)));
  const sessionStates = [];
  for (const file of sessions.values) {
    const value = file.value;
    const valid = value && value.schemaVersion === 1 && typeof value.session === 'string' && value.session.trim()
      && file.relative === `${sessionsDirectory}/${hashText(value.session)}.json`
      && value.scope && typeof value.scope === 'object' && !Array.isArray(value.scope)
      && value.blocked && typeof value.blocked === 'object' && !Array.isArray(value.blocked);
    if (!valid) { add('conflict', 'invalid-session', file.relative, '会话状态不能使用，不自动重建基线'); continue; }
    for (const documentId of Object.keys(value.blocked)) if (!Object.hasOwn(value.scope, documentId)) add('conflict', 'invalid-session-block', file.relative, documentId);
    for (const [documentId, baseline] of Object.entries(value.scope)) {
      const record = baseline && published?.byId.get(baseline.recordId);
      const validBaseline = baseline === null || (record?.documentId === documentId && isDeepStrictEqual(record.after, baseline.state));
      if (!validBaseline || !published?.heads.has(documentId)) add('conflict', 'unverifiable-session', value.session, documentId);
      if (!related.has(documentId)) continue;
      const heads = combined?.heads.get(documentId);
      const head = heads?.size === 1 ? [...heads.values()][0] : null;
      const observed = documents.filter(document => document.registered.heads.some(item => item.documentId === documentId));
      const consistent = observed.every(document => document.registered.status === 'match' || document.registered.status === 'known-deleted');
      const status = !validBaseline || !published?.heads.has(documentId) ? 'unverifiable'
        : value.blocked[documentId] ? 'blocked' : baseline === null ? 'unknown'
          : !head ? 'history-unavailable' : baseline.recordId !== head.id ? 'needs-refresh'
            : !consistent ? 'body-differs' : 'at-registered-head';
      sessionStates.push({ session: value.session, documentId, status, recordId: baseline?.recordId ?? null });
      if (status !== 'at-registered-head') add('refresh', status, value.session, { documentId });
    }
  }
  if (!sessions.count) add('refresh', 'participation-unknown', 'sessions', '未登记参与者，不能推断所有会话已同步');
  // 汇总消费者可显式核对已存审查的直接依据版本；不沿引用递归，也不将依据加入被审正文。
  // 普通 inspect 保持仅读取指定正文的协议；复用同一安全读取器及正文预算。
  let reviewDependencies;
  if (options.facts && options.reviewDependencies) {
    const catalog = parseBatches(governance), targets = new Set(documents.map(d => d.path));
    const paths = [...new Set(catalog.reviews.filter(r => r.recordProtocol === 1 && !catalog.superseded.includes(r.id)
      && r.targets.some(t => targets.has(t.path))).flatMap(r => [...r.rules, r.task])
      .filter(r => r.status === 'present').map(r => r.path))].sort();
    for (const source of paths) if (!bodyReads.has(source)) await read(source, false);
    reviewDependencies = { paths, complete: catalog.complete && paths.every(p => ['present', 'missing'].includes(bodyReads.get(p)?.status)),
      interpretation: 'direct-version-inputs-only; not-audited-targets-or-semantic-review' };
  }
  const facts = options.facts ? await buildFacts(root, documents, bodyReads, governance, { maxReferences: limits.maxReferences, inputs }) : null;
  if (facts) {
    if (reviewDependencies) facts.coverage.reviewDependencies = reviewDependencies;
    facts.coverage.discoveryComplete = !discoveryLimited && !discoveryErrors.length;
    facts.coverage.bodyInputsComplete = !unchecked.length && documents.every(d => !['limit', 'error'].includes(d.actual.status));
    for (const item of facts.documents) if (['invalid', 'unsupported'].includes(item.declaration.status)) add('facts', 'declaration-invalid', item.path, item.declaration.errors);
    for (const error of facts.governance.errors) add('facts', 'governance-invalid', error.path, error);
    if (facts.coverage.referencesLimited) add('facts', 'reference-limit', 'scope', '引用达到上限，关系与计数仅覆盖已提取部分');
    inputs.push(['facts-protocol', factsProtocol]);
  }
  const metadataComplete = !!published && !!combined && !!indexDocuments && pending.complete && captures.complete && sessions.complete && (!governance || governance.complete && facts.governance.complete);
  const limited = discoveryLimited || discoveryErrors.length > 0 || unchecked.length > 0 || documents.some(document => ['error', 'limit'].includes(document.actual.status)) || !!facts?.coverage.referencesLimited;
  const blockers = [...blockerCodes];
  const report = {
    schemaVersion: 1, mode: 'read-only',
    scope: { requested, checked: documents.map(document => document.path), unchecked, limits: Object.fromEntries(Object.keys(defaults).map(key => [key, limits[key]])), usage,
      discovery: { enabled: !!options.discover, scanScope: options.discover ? scanScope : null, currentPaths: discovered.length, complete: !discoveryLimited && !discoveryErrors.length, errors: discoveryErrors },
      fullCollectionChecked: !!options.discover && !limited && metadataComplete, metadataComplete, limited },
    inputFingerprint: hashText(encodeJson({ protocol: 2, inputs, requested, candidates, discover: !!options.discover,
      retentionPreview: !!options.retentionPreview, limits: Object.fromEntries(Object.keys(defaults).map(key => [key, limits[key]])) })),
    summary: { publishedRecords: published?.byId.size ?? null, pendingFiles: pending.count, pendingRecords: pendingValid ? pendingRecords.length : null,
      captures: captures.count, sessions: sessions.count, indexDocuments: indexDocuments?.length ?? null,
      status: findings.length ? 'attention' : 'no-findings-in-scope', droppedFindings, findingCounts },
    documents, sessionStates, findings,
    ...(facts ? { facts } : {}),
    retention: { status: 'not-previewed', blockers, eligibleRecords: null,
      explanation: '未运行 prune；局部核对不证明可发布或可清理，需独立预览、确认和整体终态核对。空参与名单不是全体已读证明。' },
    bodyReview: { status: 'manual-evidence-required', candidates: candidates.map(source => ({ path: source,
      inspected: documents.some(document => document.path === source && document.actual.status === 'present'),
      reason: '显式指定复核，不证明正文过期', checks: ['持续用途', '消费者', '未决事项', '稳定知识去向', '替代或撤销依据', '处置权限'] })),
    },
    boundaries: [options.discover ? `动态发现${options.facts ? '统计范围（含蓝图）' : '共享收录范围'}和已知历史路径；引用仅覆盖已读取正文` : '仅核对显式路径；未枚举全部正文或搜索全部引用', '未判断正文语义有效性，也未证明 AI 已读',
      '未核对 Markdown 派生输出、发布锁或真实投递状态', '不是跨文件事务快照；执行处置前必须重新核对',
      '不读取 review-log.json；不运行 Git、登记、发布、消息、真实清理或调度',
      'ai-document 逐步由 ai-document-next 替代是长期方向，不能据目录直接删除或否定当前正文'],
  };
  if (options.retentionPreview) {
    try {
      const { prune } = await import('./document-retention.mjs');
      const preview = await prune(root); // 不传 confirm，不拿预览代替用户“确认清理”。
      report.retention = { status: 'previewed', blockers: [], eligibleRecords: preview.remove.length, preview,
        explanation: '完整保留检查的只读结果；仅限明确登记参与者，实际清理仍需用户确认与最新指纹。' };
    } catch (error) {
      report.retention = { status: 'blocked', blockers, eligibleRecords: null, reason: error.message,
        explanation: '预览未完成，不生成可清理数量或伪造指纹；保留现场。' };
      add('retention', 'preview-blocked', 'retention', error.message);
      report.summary.status = 'attention';
    }
    report.inputFingerprint = hashText(encodeJson({ inputs: report.inputFingerprint, retention: report.retention }));
  }
  report.summary.droppedFindings = droppedFindings;
  report.scope.findingsTruncated = droppedFindings > 0;
  return report;
}

export async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('只读巡检：node ai-governance/cli.mjs inspect (--path <正文.md> | --discover) [--candidate <人工复核.md>] [--retention-preview] [--root <目录>] [--max-files 50] [--max-bytes 2097152]');
    console.log('--discover 动态发现共享收录范围及历史路径；默认只检查显式路径。--retention-preview 复用无确认只读预览，失败报告阻塞，绝不执行真实清理。');
    console.log('--facts 增加声明、引用、登记及治理记录事实；与 --discover 合用纳入蓝图，原登记范围不变。--max-references 默认 5000，--max-discovery-entries 默认 10000；不生成审查结论或写入记录。');
    console.log('输出 JSON；不读取 review-log.json，不登记、发布、发送或真实清理。候选不证明正文失效。退出码 0=范围内无发现，1=有发现或未完整检查，2=参数错误。');
    console.log('默认正文最多 50 路径／2 MiB；元数据最多 1000 文件／8 MiB；登记图最多 20000 条；发现最多展示 200 条，超限明确标记。inputFingerprint 不是清理确认指纹或已读凭证。');
    return 0;
  }
  const options = { paths: [], candidates: [] };
  let root = defaultRoot;
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (['--discover', '--retention-preview', '--facts'].includes(flag)) {
      if (seen.has(flag)) throw new Error(`重复参数：${flag}`);
      seen.add(flag); options[flag === '--discover' ? 'discover' : flag === '--facts' ? 'facts' : 'retentionPreview'] = true; continue;
    }
    if (!['--path', '--candidate', '--root', '--max-files', '--max-bytes', '--max-references', '--max-discovery-entries'].includes(flag) || !args[index + 1] || args[index + 1].startsWith('--')) throw new Error(`未知参数或缺少值：${flag}`);
    const value = args[++index];
    if (flag === '--path') options.paths.push(value);
    else if (flag === '--candidate') options.candidates.push(value);
    else {
      if (seen.has(flag)) throw new Error(`重复参数：${flag}`);
      seen.add(flag);
      if (flag === '--root') root = path.resolve(value);
      else options[{ '--max-files': 'maxFiles', '--max-bytes': 'maxBytes', '--max-references': 'maxReferences', '--max-discovery-entries': 'maxDiscoveryEntries' }[flag]] = Number(value);
    }
  }
  const report = await inspect(root, options);
  console.log(encodeJson(report));
  return report.summary.status === 'attention' || report.scope.limited || !report.scope.metadataComplete ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(status => { process.exitCode = status; }).catch(error => {
    console.error(`巡检参数／输入错误：${error.message}`); process.exitCode = 2;
  });
}
