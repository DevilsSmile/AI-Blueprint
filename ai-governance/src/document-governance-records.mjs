import { checkpointPath, expandCheckpoint } from './checkpoint.mjs';
import { locations } from './context.mjs';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultRoot, hashText, relativePath, safePath, encodeJson, withPublishLock } from './document-sync-utils.mjs';

export const governanceDirectory = 'ai-governance/data/events';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const sha = /^[0-9a-f]{64}$/;
const groups = ['signals', 'reviews', 'actions'];
const clocks = { signals: 'processedAt', reviews: 'reviewedAt', actions: 'recordedAt' };
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && !!v.trim();
const id = v => typeof v === 'string' && uuid.test(v);
const require = (value, message) => { if (!value) throw new Error(message); };
const sorted = v => Array.isArray(v) ? v.map(sorted) : object(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const canonical = v => JSON.stringify(sorted(v));
function keys(v, required, optional = []) {
  require(object(v), '必须为 JSON 对象');
  require(required.every(k => Object.hasOwn(v, k)), `缺少字段：${required.join(', ')}`);
  require(Object.keys(v).every(k => [...required, ...optional].includes(k)), `未知字段：${Object.keys(v).filter(k => ![...required, ...optional].includes(k)).join(', ')}`);
}
function timestamp(v) {
  require(typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)
    && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v, '时间必须为真实有效的 UTC ISO 毫秒格式');
}
function strings(v, nonempty = false) { require(Array.isArray(v) && (!nonempty || v.length > 0) && v.every(text), '必须为文字数组'); }
function ids(v) { require(Array.isArray(v) && v.every(id) && new Set(v).size === v.length, 'ID 集合必须为去重 UUID 数组'); }
function snapshot(v, task = false) {
  keys(v, ['path', 'status', 'hash', ...(task ? ['id'] : [])], ['documentId', 'recordId']);
  relativePath(v.path);
  require(v.path.endsWith('.md') && !/^(?:\.git|node_modules|\.expo)\//.test(v.path)
    && !/^ai-document\/document-(?:changes\/|index\.md$|change-log\.md$)/.test(v.path)
    && !/^ai-governance\/(?:runtime|views|data)\//.test(v.path), '必须定位正文 Markdown，不能把输出或执行状态当正文');
  require(['present', 'missing', 'unknown'].includes(v.status), '快照状态不支持');
  require(v.status === 'present' ? typeof v.hash === 'string' && sha.test(v.hash) : v.hash === null, '快照 hash 与状态不符');
  if (task) require(text(v.id) && v.status === 'present', '任务必须有稳定名称／ID及实际版本');
  if (v.documentId !== undefined) require(id(v.documentId), '无效 documentId');
  if (v.recordId !== undefined) require(id(v.recordId) && id(v.documentId) && v.status !== 'unknown', 'recordId 需要已知身份及状态');
}
function snapshots(values, nonempty = true) {
  require(Array.isArray(values) && (!nonempty || values.length > 0), '快照集合不能为空');
  values.forEach(v => snapshot(v));
  require(new Set(values.map(v => v.path)).size === values.length, '同一集合不能重复目标路径');
}

// 写入请求不接收任何运行时间；已存记录必须包含工具生成的时间。
export function validateBatch(batch, { stored = true } = {}) {
  keys(batch, ['schemaVersion', 'recordProtocol', 'batchId', 'executor', ...groups]);
  require(batch.schemaVersion === 1 && batch.recordProtocol === 1, '不支持的治理记录协议');
  require(id(batch.batchId) && text(batch.executor), '批次身份或执行者无效');
  require(groups.every(k => Array.isArray(batch[k])) && groups.some(k => batch[k].length), '批次必须包含实际事件');
  require(groups.reduce((n, k) => n + batch[k].length, 0) <= 1000, '单批最多 1000 个事件');
  const seen = new Set();
  for (const group of groups) for (const e of batch[group]) {
    const required = { signals: ['id', 'kind', 'targets', 'related', 'reason', 'evidence'],
      reviews: ['id', 'task', 'targets', 'rules', 'coverage', 'outcome', 'evidence', 'signalIds', 'signalResults'],
      actions: ['id', 'targets', 'reviewIds', 'decision', 'authorization', 'before', 'after', 'status', 'validation', 'recovery'] }[group];
    keys(e, [...required, ...(stored ? [clocks[group]] : [])], ['supersedes']);
    require(id(e.id) && !seen.has(e.id), '事件 ID 无效或重复'); seen.add(e.id);
    if (stored) timestamp(e[clocks[group]]);
    snapshots(e.targets); ids(e.supersedes ?? []);
    require(!(e.supersedes ?? []).includes(e.id), '事件不能替代自身');
    if (group === 'signals') {
      require(['创建', '检查', '编辑', '吸收', '合并', '迁移', '退出'].includes(e.kind), '未知信号动作');
      require(e.targets.every(t => t.status !== 'unknown') && text(e.reason), '实际处理目标及理由必须明确');
      snapshots(e.related, false); strings(e.evidence, true);
    } else if (group === 'reviews') {
      snapshot(e.task, true); snapshots(e.rules); strings(e.evidence, true); ids(e.signalIds);
      keys(e.coverage, ['kind', 'detail']);
      require(['full-document', 'partial', 'signal-verification'].includes(e.coverage.kind) && text(e.coverage.detail), '覆盖必须说明整篇、片段或特定信号核验');
      require(e.coverage.kind !== 'full-document' || e.targets.every(t => t.status === 'present'), '整篇审查要求实际完整正文版本');
      require(e.coverage.kind === 'partial' || e.rules.every(r => r.status === 'present'), '完整审查／信号核验的规则必须有实际版本');
      require(['no-issue', 'issues-found', 'needs-follow-up'].includes(e.outcome), '未知审查结论');
      require(Array.isArray(e.signalResults) && e.signalResults.length === e.signalIds.length, '每个核验信号必须有结果');
      for (const result of e.signalResults) {
        keys(result, ['signalId', 'result', 'reason']);
        require(e.signalIds.includes(result.signalId) && ['confirmed', 'rejected', 'needs-follow-up'].includes(result.result) && text(result.reason), '信号核验结论无效');
      }
      require(new Set(e.signalResults.map(r => r.signalId)).size === e.signalIds.length, '信号核验结论重复');
    } else {
      ids(e.reviewIds); require(e.reviewIds.length > 0, '处置记录必须定位审核依据');
      keys(e.decision, ['operation', 'complexity', 'risk', 'reason']);
      require(['创建', '保留', '修订', '吸收', '迁移', '归档', '删除', '暂缓'].includes(e.decision.operation)
        && ['simple', 'complex'].includes(e.decision.complexity) && ['low', 'medium', 'high'].includes(e.decision.risk) && text(e.decision.reason), '处置分层无效');
      keys(e.authorization, ['basis', 'scope', 'humanDecision']);
      require(text(e.authorization.basis) && text(e.authorization.scope) && (e.authorization.humanDecision === null || text(e.authorization.humanDecision)), '授权依据无效');
      require(e.decision.risk !== 'high' || e.status === 'planned' || text(e.authorization.humanDecision), '高风险处置必须定位必要人类决定');
      snapshots(e.before, false); snapshots(e.after, false);
      require(['planned', 'applied', 'verified', 'partial', 'failed'].includes(e.status), '未知处置状态');
      keys(e.validation, ['status', 'evidence']); strings(e.validation.evidence);
      require(['not-run', 'passed', 'failed', 'partial'].includes(e.validation.status), '未知验证状态');
      require(e.status !== 'verified' || (e.validation.status === 'passed' && e.validation.evidence.length > 0), '验证完成必须有通过证据');
      require(!['applied', 'verified'].includes(e.status) || e.after.length > 0, '实际完成必须记录结果快照');
      keys(e.recovery, ['method', 'evidence']); require(text(e.recovery.method), '必须说明恢复条件'); strings(e.recovery.evidence);
    }
  }
  return batch;
}

export function parseBatches(directory) {
  const events = new Map(), batches = [], errors = [];
  const boundaries = new Map((directory.boundaries ?? []).map(entry => [entry.id, entry]));
  let count = 0;
  for (const file of directory.values) {
    try {
      require(file.status === undefined || file.status === 'present', '文件未完整读取');
      validateBatch(file.value);
      require(file.relative === `${directory.directory ?? locations().governanceDirectory}/${file.value.batchId}.json`, '批次路径不符');
      require((count += groups.reduce((n, k) => n + file.value[k].length, 0)) <= 20000, '治理事件超过 20000 条');
      batches.push(file.value);
      for (const group of groups) for (const e of file.value[group]) {
        require(!events.has(e.id) && !boundaries.has(e.id), `跨批事件 ID 重复或复用已退出边界：${e.id}`);
        events.set(e.id, { ...e, group, recordProtocol: 1, batchId: file.value.batchId, source: file.storagePath ?? file.relative });
      }
    } catch (error) { errors.push({ path: file.relative, reason: error.message }); }
  }
  for (const e of events.values()) {
    for (const [field, group] of [['signalIds', 'signals'], ['reviewIds', 'reviews'], ['supersedes', e.group]]) {
      for (const value of e[field] ?? []) if (events.get(value)?.group !== group && !(field === 'supersedes' && boundaries.get(value)?.group === group)) errors.push({ path: e.source, id: e.id, reason: `${field} 无法定位同类有效事件：${value}` });
    }
  }
  // 不用时间选择替代分支；循环或两个后继必须保留冲突。
  const successors = new Map();
  for (const e of events.values()) for (const parent of e.supersedes ?? []) {
    if (!successors.has(parent)) successors.set(parent, []); successors.get(parent).push(e.id);
  }
  const degrees = new Map([...events].map(([key, e]) => [key, (e.supersedes ?? []).filter(p => events.has(p)).length]));
  const queue = [...degrees].filter(([, n]) => n === 0).map(([key]) => key);
  for (let i = 0; i < queue.length; i++) for (const child of successors.get(queue[i]) ?? []) {
    degrees.set(child, degrees.get(child) - 1); if (degrees.get(child) === 0) queue.push(child);
  }
  if (queue.length !== events.size) errors.push({ reason: '替代链存在循环' });
  for (const [parent, children] of successors) if (children.length > 1) {
    const stack = [...children], visited = new Set(), heads = new Set();
    while (stack.length) {
      const current = stack.pop(); if (visited.has(current)) continue; visited.add(current);
      if (successors.has(current)) stack.push(...successors.get(current)); else heads.add(current);
    }
    if (heads.size > 1) errors.push({ id: parent, reason: '替代链分叉，需明确整合依据', children, heads: [...heads] });
  }
  const result = { status: directory.complete && !errors.length ? 'complete-in-scope' : 'incomplete',
    complete: directory.complete && !errors.length, signals: [], reviews: [], actions: [], errors, superseded: [...successors.keys()] };
  for (const event of events.values()) result[event.group].push(event);
  return result;
}

async function bounded(root, relative, max = 2 * 1024 * 1024) {
  const file = await safePath(root, relative);
  let handle;
  try { handle = await fs.open(file, 'r'); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  try {
    require((await handle.stat()).isFile(), `不是普通文件：${relative}`);
    const buffer = Buffer.alloc(max + 1); let size = 0;
    while (size < buffer.length) { const { bytesRead } = await handle.read(buffer, size, buffer.length - size, null); if (!bytesRead) break; size += bytesRead; }
    require(size <= max, `输入超限：${relative}`); return buffer.subarray(0, size).toString('utf8');
  } finally { await handle.close(); }
}
export async function readBatches(root) {
  const { governanceDirectory } = locations(root);
  const directory = await safePath(root, governanceDirectory);
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch (error) { if (error.code !== 'ENOENT') throw error; entries = []; }
  require(entries.length <= 1000, '治理记录文件超过 1000');
  const values = []; let bytes = 0;
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = `${governanceDirectory}/${entry.name}`;
    require(entry.isFile() && entry.name.endsWith('.json'), `未知治理记录条目：${relative}`);
    const raw = await bounded(root, relative, 8 * 1024 * 1024 - bytes); require(raw !== null, '记录读取期间消失');
    bytes += Buffer.byteLength(raw); const value = JSON.parse(raw);
    require(value.recordProtocol === 1, '旧版／未知协议需按原证据核对，不自动升级或覆盖');
    values.push({ relative, value, raw });
  }
  const checkpointRelative = checkpointPath(governanceDirectory);
  const checkpointRaw = await bounded(root, checkpointRelative, 8 * 1024 * 1024 - bytes);
  const expanded = expandCheckpoint({ complete: true, directory: governanceDirectory, values }, checkpointRaw === null
    ? { status: 'missing' } : { status: 'present', relative: checkpointRelative, value: JSON.parse(checkpointRaw), raw: checkpointRaw }, validateBatch);
  return { ...expanded, fingerprint: hashText(canonical({ files: values.map(f => [f.relative, hashText(f.raw)]), checkpoint: checkpointRaw === null ? null : hashText(checkpointRaw) })) };
}
function requestOf(stored) {
  const copy = JSON.parse(JSON.stringify(stored));
  for (const group of groups) for (const e of copy[group]) delete e[clocks[group]];
  return copy;
}
function currentResources(batch) {
  const result = [];
  for (const e of batch.signals) result.push(...e.targets, ...e.related);
  for (const e of batch.reviews) result.push(...e.targets, ...e.rules, e.task);
  for (const e of batch.actions) result.push(...e.targets, ...(!['planned', 'failed'].includes(e.status) ? e.after : []));
  return result.filter(r => r.status !== 'unknown');
}
async function checkCurrent(root, batch) {

  const resources = currentResources(batch), seen = new Map(); let total = 0;
  require(new Set(resources.map(r => r.path)).size <= 100, '单次最多核对 100 个明确正文');
  let history;
  for (const r of resources) {
    if (!seen.has(r.path)) {
      const content = await bounded(root, r.path); total += content === null ? 0 : Buffer.byteLength(content);
      require(total <= 8 * 1024 * 1024, '正文核对合计超过 8 MiB');
      seen.set(r.path, content === null ? { status: 'missing', hash: null } : { status: 'present', hash: hashText(content) });
    }
    const actual = seen.get(r.path); require(actual.status === r.status && actual.hash === r.hash, `正文／规则版本已变化：${r.path}`);
    if (r.documentId) {
      history ??= await (await import('./document-changes.mjs')).history(root);
      const heads = history.graph.heads.get(r.documentId);
      require(heads?.size === 1, `身份未知或存在分叉：${r.documentId}`);
      const head = [...heads.values()][0];
      const matches = head.after ? r.status === 'present' && head.after.path === r.path && head.after.hash === r.hash
        : r.status === 'missing' && [...head.before, ...(head.priorState ?? [])].some(s => s?.path === r.path);
      require(matches && (!r.recordId || r.recordId === head.id), `身份／记录与当前版本不符：${r.path}`);
    }
  }
  return hashText(canonical([...seen]));
}

export async function writeBatch(root, draft, options = {}) {
  return options.check ? recordBatch(root, draft, options)
    : withPublishLock(root, () => recordBatch(root, draft, options), { waitMs: 2000 });
}
async function recordBatch(root, draft, { check = false, publish = fs.link, checkpointHash } = {}) {
  const { governanceDirectory } = locations(root);
  root = path.resolve(root); validateBatch(draft, { stored: false });
  const relative = `${governanceDirectory}/${draft.batchId}.json`;
  const existing = await bounded(root, relative, 8 * 1024 * 1024);
  if (existing !== null) {
    const previous = JSON.parse(existing); validateBatch(previous);
    require(canonical(requestOf(previous)) === canonical(draft), '同一批次 ID 已存在不同内容，不能覆盖');
    return { status: 'already-recorded', path: relative, batchId: draft.batchId };
  }
  const catalog = await readBatches(root);
  if (catalog.checkpointHash) {
    require(checkpointHash === catalog.checkpointHash, '检查点已建立或变化；基于当前检查点重新准备请求并提供 checkpointHash，不重放旧请求');
    const retained = catalog.values.find(file => file.virtual && file.value.batchId === draft.batchId);
    if (retained) {
      require(canonical(requestOf(retained.value)) === canonical(draft), '原批次已压实，不能重建已退出事件；基于当前检查点准备新批次');
      return { status: 'already-recorded', path: retained.storagePath, batchId: draft.batchId };
    }
  }
  const now = new Date().toISOString();
  const batch = JSON.parse(JSON.stringify(draft));
  for (const group of groups) for (const e of batch[group]) e[clocks[group]] = now;
  validateBatch(batch);
  const combined = parseBatches({ ...catalog, values: [...catalog.values, { relative, value: batch }] });
  require(combined.complete, `记录关系无效：${JSON.stringify(combined.errors)}`);
  const inputFingerprint = await checkCurrent(root, batch);
  if (check) return { status: 'checked', path: relative, inputFingerprint, events: groups.reduce((n, k) => n + batch[k].length, 0) };
  const recent = await readBatches(root);
  require(recent.checkpointHash === catalog.checkpointHash, '记录期间检查点已变化，重新准备请求');
  const appeared = recent.values.find(f => f.relative === relative);
  if (appeared) {
    validateBatch(appeared.value); require(canonical(requestOf(appeared.value)) === canonical(draft), '同批次并行出现不同内容');
    return { status: 'already-recorded', path: relative, batchId: draft.batchId };
  }
  const fresh = parseBatches({ ...recent, values: [...recent.values, { relative, value: batch }] });
  require(fresh.complete, `记录关系在核对期间变化：${JSON.stringify(fresh.errors)}`);
  require(await checkCurrent(root, batch) === inputFingerprint, '正文在核对期间变化；保留请求，不写入');
  // 同卷临时文件完整写好后以 link 原子创建目的路径；不覆盖已有批次。
  const temporary = `${path.posix.dirname(governanceDirectory)}/.governance-write-${randomUUID()}`;
  const tempFile = await safePath(root, temporary), destination = await safePath(root, relative);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const handle = await fs.open(tempFile, 'wx');
  try {
    try { await handle.writeFile(encodeJson(sorted(batch))); await handle.sync(); } finally { await handle.close(); }
    try { await publish(tempFile, destination); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const previous = JSON.parse(await bounded(root, relative, 8 * 1024 * 1024)); validateBatch(previous);
      require(canonical(requestOf(previous)) === canonical(draft), '并行写入同批次不同内容，已保留现有记录');
    }
  } finally { await fs.unlink(tempFile); }
  const final = parseBatches(await readBatches(root));
  return { status: final.complete ? 'recorded' : 'recorded-with-conflict', path: relative, batchId: batch.batchId, inputFingerprint, errors: final.errors };
}

function sameTarget(a, b) { return a.documentId && b.documentId ? a.documentId === b.documentId : a.path === b.path; }
export function reviewCoverage(review, document, reads) {
  const target = review.targets.find(r => sameTarget(r, { path: document.path, documentId: document.documentId }));
  const status = resource => {
    const value = reads.get(resource.path);
    if (!value || !['present', 'missing'].includes(value.status)) return 'unknown';
    const observed = value.status === 'present' ? hashText(value.content) : null;
    return value.status === resource.status && observed === resource.hash ? 'matches' : 'different';
  };
  const targetStatus = !target ? 'unrelated' : document.actual.status === target.status && (document.actual.hash ?? null) === target.hash ? 'matches' : 'different-or-unknown';
  const dependencies = [...review.rules, review.task].map(resource => ({ path: resource.path, status: status(resource) }));
  return { kind: review.coverage.kind, target: targetStatus, dependencies,
    status: review.coverage.kind === 'partial' ? 'partial'
      : targetStatus !== 'matches' || target?.path !== document.path || dependencies.some(d => d.status === 'different') ? 'stale'
        : dependencies.some(d => d.status === 'unknown') ? 'unknown' : review.coverage.kind === 'signal-verification' ? 'signal-only' : 'covered',
    interpretation: 'recorded-executor-attestation-not-machine-proof-of-AI-reading' };
}
export function signalCoverage(signal, records, reads) {
  if (!records.complete) return { status: 'unknown', reason: '记录覆盖不完整或存在冲突' };
  if (records.superseded?.includes(signal.id)) return { status: 'superseded' };
  const related = records.reviews.filter(r => r.recordProtocol === 1 && !records.superseded?.includes(r.id) && r.signalIds.includes(signal.id));
  if (!related.length) return { status: 'pending', reviews: [] };
  const answers = related.map(r => {
    const targets = [...signal.targets, ...signal.related];
    const statuses = targets.map(t => {
      const reviewTarget = r.targets.find(x => sameTarget(x, t));
      if (!reviewTarget) return 'unknown';
      const actual = reads.get(reviewTarget.path);
      return reviewCoverage(r, { path: reviewTarget.path, documentId: reviewTarget.documentId, actual: {
        status: actual?.status ?? 'unknown', hash: actual?.status === 'present' ? hashText(actual.content) : null } }, reads).status;
    });
    return { id: r.id, result: r.signalResults.find(v => v.signalId === signal.id)?.result,
      coverage: statuses.every(s => ['covered', 'signal-only'].includes(s)) ? 'covered' : statuses.includes('stale') ? 'stale' : 'incomplete' };
  });
  const covered = answers.filter(a => a.coverage === 'covered');
  if (new Set(answers.map(a => a.result)).size > 1) return { status: 'conflict', reviews: answers };
  return { status: !covered.length ? 'needs-follow-up' : covered[0].result === 'needs-follow-up' ? 'needs-follow-up' : 'verified', reviews: answers };
}

export async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('治理证据：node ai-governance/cli.mjs records --input <仓库相对JSON请求> [--check] [--root <目录>]');
    console.log('--check 只读核对；实际执行仅创建独立批次，不修改正文或执行处置。协议见 ai-governance/docs/records.md。'); return 0;
  }
  let root = defaultRoot, input, checkpointHash, check = false; const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; require(!seen.has(flag), `重复参数：${flag}`); seen.add(flag);
    if (flag === '--check') { check = true; continue; }
    require(['--root', '--input', '--checkpoint'].includes(flag) && args[i + 1] && !args[i + 1].startsWith('--'), `未知参数或缺少值：${flag}`);
    const value = args[++i]; if (flag === '--root') root = path.resolve(value); else if (flag === '--checkpoint') checkpointHash = value; else input = value;
  }
  require(input, '必须指定 --input；仅显示或讨论不运行写入');
  let raw;
  if (path.isAbsolute(input)) {
    const absolute = path.resolve(input), base = path.parse(absolute).root;
    raw = await bounded(base, path.relative(base, absolute).split(path.sep).join('/'), 2 * 1024 * 1024);
  } else raw = await bounded(root, relativePath(input), 2 * 1024 * 1024);
  require(raw !== null, '请求不存在');
  const result = await writeBatch(root, JSON.parse(raw), { check, checkpointHash }); console.log(encodeJson(result));
  return result.status === 'recorded-with-conflict' ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(status => { process.exitCode = status; }).catch(error => { console.error(`治理记录失败：${error.message}`); process.exitCode = 2; });
}
