import { locations, context } from './context.mjs';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { buildIndex, main as updateIndex } from './update-document-index.mjs';
import { defaultRoot, documentPath, encodeJson, ensureRoot, hashText, readDocument, readOptional, removeExact, safePath, statsIfPresent, withPublishLock, writeAtomic, writeExclusive } from './document-sync-utils.mjs';

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const hashPattern = /^[0-9a-f]{64}$/;
const kinds = new Set(['baseline', 'add', 'update', 'move', 'move-update', 'delete', 'resolve', 'checkpoint']);
const equal = isDeepStrictEqual;
function requireValue(condition, message) { if (!condition) throw new Error(message); }
function uuid(value) { requireValue(uuidPattern.test(value), `无效记录 ID：${value}`); return value; }
function nonempty(value, name) { requireValue(typeof value === 'string' && value.trim(), `缺少${name}`); return value; }
function state(value) {
  if (value === null) return null;
  requireValue(value && Object.keys(value).sort().join(',') === 'hash,path', '无效路径/hash 状态。');
  documentPath(value.path);
  requireValue(hashPattern.test(value.hash), `无效内容 hash：${value.path}`);
  return value;
}

function validateRecord(record) {
  uuid(record.id); uuid(record.documentId);
  requireValue(kinds.has(record.kind), `未知变更类型：${record.kind}`);
  nonempty(record.session, '会话标识'); nonempty(record.reason, '变更原因');
  if (record.registeredAt !== undefined) requireValue(typeof record.registeredAt === 'string' && Number.isFinite(Date.parse(record.registeredAt)), `无效登记时间：${record.id}`);
  if (record.firstObservedAt !== undefined) requireValue(typeof record.firstObservedAt === 'string' && Number.isFinite(Date.parse(record.firstObservedAt)), `无效迁移观察时间：${record.id}`);
  requireValue(Array.isArray(record.parents) && Array.isArray(record.before)
    && record.parents.length === record.before.length, `前驱与前状态数量不符：${record.id}`);
  requireValue(new Set(record.parents).size === record.parents.length, `重复前驱：${record.id}`);
  record.parents.forEach(uuid); record.before.forEach(state); state(record.after);
  requireValue(typeof record.effect === 'string', `缺少规则处置说明：${record.id}`);
  if (record.replacement !== null) documentPath(record.replacement);
  if (record.after === null) {
    nonempty(record.effect, '删除后的规则处置说明');
    requireValue(['delete', 'resolve', 'checkpoint'].includes(record.kind), `空后状态仅允许删除、裁决或检查点：${record.id}`);
  }
  if (record.kind === 'checkpoint') {
    requireValue(record.parents.length === 0 && record.before.length === 0 && kinds.has(record.originalKind)
      && record.originalKind !== 'checkpoint' && Array.isArray(record.priorState), `无效保留边界：${record.id}`);
    record.priorState.forEach(state);
  } else if (['baseline', 'add'].includes(record.kind)) {
    requireValue(record.parents.length === 0 && record.after !== null, `初始记录不能有前驱：${record.id}`);
  } else {
    requireValue(record.parents.length >= 1, `缺少前驱：${record.id}`);
    if (record.kind !== 'resolve') requireValue(record.parents.length === 1 && record.before[0] !== null, `普通变更必须有一个有效前状态：${record.id}`);
  }
  if (['update', 'move', 'move-update'].includes(record.kind)) {
    const before = record.before[0];
    requireValue(record.after !== null, `变更后正文缺失：${record.id}`);
    const moved = before.path !== record.after.path;
    const changed = before.hash !== record.after.hash;
    requireValue(record.kind === (moved ? changed ? 'move-update' : 'move' : 'update') && (moved || changed), `类型与实际路径/hash 不一致：${record.id}`);
  }
}

// 前驱关系决定顺序；ID 只用于唯一标识，不比较时间或 Git SHA。
export function analyze(records) {
  const byId = new Map();
  for (const record of records) {
    validateRecord(record);
    const existing = byId.get(record.id);
    requireValue(!existing || equal(existing, record), `同 ID 内容不一致：${record.id}`);
    byId.set(record.id, record);
  }
  const ordered = [];
  const visiting = new Set();
  const visited = new Set();
  function visit(record) {
    if (visited.has(record.id)) return;
    requireValue(!visiting.has(record.id), `前驱循环：${record.id}`);
    visiting.add(record.id);
    record.parents.forEach((id, index) => {
      const parent = byId.get(id);
      requireValue(parent, `前驱不存在：${record.id} → ${id}`);
      requireValue(parent.documentId === record.documentId && equal(parent.after, record.before[index]), `前驱状态无法衔接：${record.id} → ${id}`);
      visit(parent);
    });
    visiting.delete(record.id); visited.add(record.id); ordered.push(record);
  }
  [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)).forEach(visit);
  const roots = new Map();
  const heads = new Map();
  for (const record of ordered) {
    if (record.parents.length === 0) {
      requireValue(!roots.has(record.documentId), `同一文档有多个起点：${record.documentId}`);
      roots.set(record.documentId, record.id);
    }
    if (!heads.has(record.documentId)) heads.set(record.documentId, new Map());
    const documentHeads = heads.get(record.documentId);
    record.parents.forEach(id => documentHeads.delete(id));
    documentHeads.set(record.id, record);
  }
  return { ordered, byId, heads };
}

function finalStates(graph) {
  const states = new Map();
  for (const [documentId, heads] of graph.heads) {
    requireValue(heads.size === 1, `文档记录分叉，需用户裁决：${documentId}\n${[...heads.values()].map(record => `${record.id}：${JSON.stringify(record.after)}`).join('\n')}`);
    const head = [...heads.values()][0];
    if (head.after === null) continue;
    const key = head.after.path.toLowerCase();
    requireValue(!states.has(key), `多个文档占用同一路径：${head.after.path}`);
    states.set(key, head);
  }
  return states;
}

export async function files(root, directory) {

  const absolute = await safePath(root, directory);
  if (!(await statsIfPresent(absolute))) return [];
  const entries = await readdir(absolute, { withFileTypes: true });
  requireValue(entries.every(entry => entry.isFile() && entry.name.endsWith('.json')), `记录目录只能包含普通 JSON 文件：${directory}`);
  return Promise.all(entries.sort((a, b) => a.name.localeCompare(b.name)).map(async entry => {
    const relative = `${directory}/${entry.name}`;
    const raw = await readOptional(root, relative);
    return { relative, raw, value: JSON.parse(raw) };
  }));
}

export async function history(root) {
  const { ledgerPath, pendingDirectory } = locations(root);
  const raw = await readOptional(root, ledgerPath);
  requireValue(raw !== null, '尚未启用记录；请先运行 init，旧变更不会自动追溯。');
  const ledger = JSON.parse(raw);
  requireValue(ledger.schemaVersion === 1 && ledger.hashAlgorithm === 'sha256' && Array.isArray(ledger.records), '历史格式不受支持。');
  const publishedGraph = analyze(ledger.records);
  finalStates(publishedGraph);
  const pending = await files(root, pendingDirectory);
  const all = [...ledger.records];
  for (const file of pending) {
    const batch = file.value;
    requireValue(batch.schemaVersion === 1 && Array.isArray(batch.records) && batch.records.length > 0, `无效待合并批次：${file.relative}`);
    uuid(batch.batchId);
    requireValue(file.relative === `${pendingDirectory}/${batch.batchId}.json`, `批次文件名与 ID 不一致：${file.relative}`);
    all.push(...batch.records);
  }
  return { raw, ledger, pending, graph: analyze(all) };
}

export function renderLog(ledger) {
  const active = context();
  const guide = active ? path.posix.relative(path.posix.dirname(active.execution.paths.logPath), active.execution.paths.guidePath) : 'document-sync-guide.md';
  const lines = ['# 文档逻辑变更记录', '',
    '> 由脚本从 document-change-log.json 生成，请勿手工编辑；索引记录当前状态，本文件记录演进关系。', '',
    '- 只有明确登记的逻辑变更进入历史；启用前的变化不补造。',
    '- 启用基线和变更元数据不表示会话已经阅读正文、需求已确认或验证通过。',
    '- 最新登记的逻辑变更在上；前驱 ID 决定链关系，时间仅用于展示和保留期，不判断内容版本。',
    '- 旧记录的迁移观察时间不代表实际修改时间；保留边界之外按最小相关范围重读。',
    `- 登记发布与授权边界见 [文档变更协议](${guide})。`, '',
  ];
  const escape = value => String(value).replace(/[\\`*_[\]<>]/g, '\\$&').replace(/\r?\n/g, ' ');
  for (const baseline of [false, true]) {
    lines.push(baseline ? '## 启用基线与保留检查点' : '## 已登记逻辑变更（新到旧）', '');
    const records = ledger.records.map((record, index) => ({ record, index }))
      .filter(({ record }) => ['baseline', 'checkpoint'].includes(record.kind) === baseline)
      .sort((a, b) => Date.parse(b.record.registeredAt ?? b.record.firstObservedAt ?? ledger.observedAt?.[b.record.id] ?? 0) - Date.parse(a.record.registeredAt ?? a.record.firstObservedAt ?? ledger.observedAt?.[a.record.id] ?? 0) || b.index - a.index)
      .map(({ record }) => record);
    if (!records.length) lines.push('尚无记录。', '');
    for (const record of records) {
      lines.push(`### ${record.id}`, '',
        `- 文档 ID：${record.documentId}`,
        `- 记录类型：${record.kind}`,
        `- 登记时间：${record.registeredAt ?? '旧记录未保存'}`,
        `- 迁移观察时间：${record.firstObservedAt ?? ledger.observedAt?.[record.id] ?? '不适用'}`,
        `- 执行会话：${escape(record.session)}`,
        `- 前驱记录 ID：${record.parents.join('、') || '无'}`);
      record.before.forEach((before, index) => {
        lines.push(`- 变更前路径 ${index + 1}：${before ? escape(before.path) : '不存在'}`,
          `- 变更前 hash ${index + 1}：${before?.hash ?? '无'}`);
      });
      if (record.kind === 'checkpoint') {
        lines.push(`- 检查点原类型：${record.originalKind}`);
        record.priorState.forEach((before, index) => lines.push(
          `- 保留边界前路径 ${index + 1}：${before ? escape(before.path) : '不存在'}`,
          `- 保留边界前 hash ${index + 1}：${before?.hash ?? '无'}`));
      }
      lines.push(`- 变更后路径：${record.after ? escape(record.after.path) : '已删除'}`,
        `- 变更后 hash：${record.after?.hash ?? '无'}`,
        `- 变更原因／裁决依据：${escape(record.reason)}`,
        `- 规则处置：${escape(record.effect) || '未改变规则效力；具体含义以正文和变更依据为准'}`,
        `- 替代正文：${record.replacement ? escape(record.replacement) : '无指定替代正文'}`, '');
    }
  }
  return `${lines.join('\n')}\n`;
}

export async function initialize(root) {
  const { ledgerPath, logPath } = locations(root);
  return withPublishLock(root, async () => {
    requireValue(await readOptional(root, ledgerPath) === null && await readOptional(root, logPath) === null, '已存在历史或汇总，init 不会覆盖。');
    const index = await buildIndex(root);
    const ledger = { schemaVersion: 1, hashAlgorithm: 'sha256', normalization: index.normalization,
      records: index.documents.map(document => ({ id: randomUUID(), documentId: randomUUID(),
        kind: 'baseline', registeredAt: new Date().toISOString(), session: 'bootstrap', parents: [], before: [], after: { path: document.path, hash: document.hash },
        reason: '启用时的当前工作区快照；不追溯既有修改，不表示正文已读。', effect: '', replacement: null })) };
    await writeExclusive(root, ledgerPath, encodeJson(ledger));
    await writeAtomic(root, logPath, renderLog(ledger));
    return ledger.records.length;
  });
}

async function captureUnlocked(root, session, paths) {
  const { captureDirectory } = locations(root);
  nonempty(session, '会话标识'); requireValue(paths.length > 0, 'capture 至少指定一个 --path。');
  requireValue(new Set(paths.map(value => value.toLowerCase())).size === paths.length, '重复捕获路径。');
  const { graph } = await history(root);
  const items = [];
  for (const source of paths) {
    documentPath(source);
    const read = await readDocument(root, source);
    const candidates = [...graph.heads.values()].flatMap(heads => [...heads.values()])
      .filter(head => head.after?.path.toLowerCase() === source.toLowerCase());
    requireValue(candidates.length <= 1, `当前路径有分叉或重复归属，先裁决：${source}`);
    const head = candidates[0];
    requireValue(!head || graph.heads.get(head.documentId).size === 1, `相关文档有分叉，先裁决：${source}`);
    requireValue(equal(read?.state ?? null, head?.after ?? null), `当前正文与已登记链不符，先处理未登记变化：${source}`);
    items.push({ source, documentId: head?.documentId ?? randomUUID(), parent: head?.id ?? null, before: read?.state ?? null });
  }
  const captureId = randomUUID();
  const value = { schemaVersion: 1, captureId, session, items };
  await writeExclusive(root, `${captureDirectory}/${captureId}.json`, encodeJson(value));
  return captureId;
}

function mappings(values, label) {
  const result = new Map();
  for (const value of values) {
    const split = value.indexOf('=');
    requireValue(split > 0 && split < value.length - 1, `${label}使用 old=new 格式。`);
    const from = documentPath(value.slice(0, split));
    const target = value.slice(split + 1);
    requireValue(!result.has(from), `重复${label}：${from}`);
    result.set(from, target === 'none' && label === '替代' ? null : documentPath(target));
  }
  return result;
}

async function recordUnlocked(root, captureId, options) {
  const { pendingDirectory, captureDirectory } = locations(root);
  uuid(captureId); nonempty(options.reason, '变更原因');
  const relative = `${captureDirectory}/${captureId}.json`;
  const raw = await readOptional(root, relative);
  requireValue(raw !== null, '捕获记录不存在；登记前需先 capture，不能从旧索引伪造前状态。');
  const draft = JSON.parse(raw);
  requireValue(draft.schemaVersion === 1 && draft.captureId === captureId && Array.isArray(draft.items), '无效捕获记录。');
  const existing = await readOptional(root, `${pendingDirectory}/${captureId}.json`);
  if (existing !== null) {
    requireValue(JSON.parse(existing).captureHash === hashText(raw), '待合并记录与捕获内容不符。');
    await removeExact(root, relative, raw);
    return JSON.parse(existing).records.map(item => item.id);
  }
  const moves = mappings(options.moves ?? [], '移动');
  const replacements = mappings(options.replacements ?? [], '替代');
  const deletes = new Set((options.deletes ?? []).map(documentPath));
  const sources = new Set(draft.items.map(item => item.source));
  for (const source of [...moves.keys(), ...deletes, ...replacements.keys()]) requireValue(sources.has(source), `操作不属于捕获范围：${source}`);
  for (const source of replacements.keys()) requireValue(deletes.has(source), `替代声明只用于删除：${source}`);
  const records = [];
  for (const item of draft.items) {
    documentPath(item.source); uuid(item.documentId); state(item.before);
    const removed = deletes.has(item.source);
    const target = moves.get(item.source) ?? item.source;
    requireValue(!(removed && moves.has(item.source)), `同一来源不能同时移动和删除：${item.source}`);
    if (moves.has(item.source)) requireValue(item.before !== null && target !== item.source, `移动需要有效原文与不同目标路径：${item.source}`);
    if (removed || target !== item.source) requireValue(await readDocument(root, item.source) === null, `删除或移动后原路径仍存在：${item.source}`);
    const read = removed ? null : await readDocument(root, target);
    const after = read?.state ?? null;
    requireValue(removed || after !== null, `正文消失，请显式登记删除及处置说明：${target}`);
    if (removed) {
      requireValue(item.before !== null, `不存在的文档不能删除：${item.source}`);
      requireValue(replacements.has(item.source), `删除必须指定 --replacement "${item.source}=none" 或替代路径。`);
      nonempty(options.effect, '删除后的规则处置说明');
      const replacement = replacements.get(item.source);
      if (replacement !== null) requireValue(await readDocument(root, replacement) !== null, `替代正文不存在：${replacement}`);
    }
    if (equal(item.before, after)) continue;
    const kind = removed ? 'delete' : item.before === null ? 'add'
      : item.before.path !== after.path ? item.before.hash === after.hash ? 'move' : 'move-update' : 'update';
    const value = { id: randomUUID(), documentId: item.documentId, kind, registeredAt: new Date().toISOString(), session: draft.session,
      parents: item.parent ? [uuid(item.parent)] : [], before: item.parent ? [item.before] : [], after,
      reason: options.reason, effect: removed ? options.effect : '', replacement: removed ? replacements.get(item.source) : null };
    validateRecord(value); records.push(value);
  }
  requireValue(records.length > 0, '指定范围没有逻辑变化；保留捕获记录，完成实际变更后再登记。');
  await writeExclusive(root, `${pendingDirectory}/${captureId}.json`, encodeJson({ schemaVersion: 1, batchId: captureId, captureHash: hashText(raw), records }));
  await removeExact(root, relative, raw);
  return records.map(item => item.id);
}

async function cancelUnlocked(root, captureId) {
  const { pendingDirectory, captureDirectory } = locations(root);
  uuid(captureId);
  const relative = `${captureDirectory}/${captureId}.json`;
  const raw = await readOptional(root, relative);
  requireValue(raw !== null, '捕获记录不存在。');
  requireValue(await readOptional(root, `${pendingDirectory}/${captureId}.json`) === null, '已登记的捕获请用 record 重试清理，不能取消。');
  const draft = JSON.parse(raw);
  requireValue(draft.schemaVersion === 1 && draft.captureId === captureId && Array.isArray(draft.items), '无效捕获记录。');
  for (const item of draft.items) {
    state(item.before);
    requireValue(equal((await readDocument(root, item.source))?.state ?? null, item.before), `正文已有变化，不能取消：${item.source}`);
  }
  await removeExact(root, relative, raw);
}

// 仅用于人工确认是独立新增、且漏做捕获的文档；不推断移动身份。
async function adoptUnlocked(root, source, session, reason) {
  const { pendingDirectory } = locations(root);
  documentPath(source); nonempty(session, '会话标识'); nonempty(reason, '独立新增的人工确认依据');
  const { graph } = await history(root);
  const occupied = [...graph.heads.values()].flatMap(heads => [...heads.values()])
    .some(head => head.after?.path.toLowerCase() === source.toLowerCase());
  requireValue(!occupied, '路径已有文档归属，使用原文档链或 resolve，不可登记成独立新增。');
  const read = await readDocument(root, source);
  requireValue(read !== null, '新增正文不存在。');
  const value = { id: randomUUID(), documentId: randomUUID(), kind: 'add', registeredAt: new Date().toISOString(), session,
    parents: [], before: [], after: read.state, reason, effect: '', replacement: null };
  const batchId = randomUUID();
  await writeExclusive(root, `${pendingDirectory}/${batchId}.json`, encodeJson({ schemaVersion: 1, batchId, records: [value] }));
  return value.id;
}

// 为没有既有身份的存量资料追加当前基线；不重建旧事件，也不表示独立新增。
export async function importExisting(root, source, options) {
  const { pendingDirectory, captureDirectory } = locations(root);
  documentPath(source);
  nonempty(options.session, '会话标识'); nonempty(options.source, '首次纳入的来源说明');
  nonempty(options.reason, '首次纳入的人工确认依据');
  requireValue(typeof options.hash === 'string' && hashPattern.test(options.hash), '首次纳入需要核对过的完整 SHA-256。');
  const inspect = async () => {
    const value = await history(root);
    const known = value.graph.ordered.some(item => [item.after, ...item.before, ...(item.priorState ?? [])]
      .some(previous => previous?.path.toLowerCase() === source.toLowerCase()));
    requireValue(!known, '路径已有当前或历史文档身份；请核对原文档链，不可首次纳入。');
    requireValue((await files(root, captureDirectory)).length === 0, '尚有未完成捕获；先核对并结束对应任务，不自动取消。');
    const read = await readDocument(root, source);
    requireValue(read !== null, '首次纳入的正文不存在。');
    requireValue(read.state.hash === options.hash, '正文已变化或 hash 不符；重新核对当前内容与确认范围。');
    return { value, state: read.state };
  };
  const reason = `${options.reason}\n首次纳入来源：${options.source}\n追溯边界：仅记录本次实际路径与内容 hash；此前创建、修改及迁移过程未追溯，不表示正文已读、需求确认或验证通过。`;
  const result = current => ({ kind: 'baseline', ...current.state, source: options.source, reason });
  if (options.check) return result(await inspect());
  return withPublishLock(root, async () => {
    const before = await inspect();
    const current = await inspect();
    requireValue(before.value.raw === current.value.raw
      && equal(before.value.pending.map(file => [file.relative, file.raw]), current.value.pending.map(file => [file.relative, file.raw])),
    '登记依据在核对期间变化；停止首次纳入，重新检查。');
    const value = { id: randomUUID(), documentId: randomUUID(), kind: 'baseline', registeredAt: new Date().toISOString(), session: options.session,
      parents: [], before: [], after: current.state,
      reason, effect: '', replacement: null };
    validateRecord(value);
    const batchId = randomUUID();
    await writeExclusive(root, `${pendingDirectory}/${batchId}.json`, encodeJson({ schemaVersion: 1, batchId, records: [value] }));
    return { ...result(current), recordId: value.id, documentId: value.documentId };
  });
}

// 用户先裁决并调整正文；此命令只登记裁决结果，保留全部原分支。
async function resolveUnlocked(root, documentId, options) {
  const { pendingDirectory } = locations(root);
  uuid(documentId); nonempty(options.reason, '人工裁决依据'); nonempty(options.session, '会话标识');
  const { graph } = await history(root);
  const heads = graph.heads.get(documentId);
  requireValue(heads?.size, `文档 ID 不存在：${documentId}`);
  const parents = [...heads.values()].sort((a, b) => a.id.localeCompare(b.id));
  let after = null;
  if (!options.deleted) {
    requireValue(options.path, '裁决后路径');
    after = (await readDocument(root, options.path))?.state ?? null;
    requireValue(after !== null, '裁决后正文不存在。');
  } else {
    nonempty(options.effect, '删除后的规则处置说明');
    requireValue(options.replacement !== undefined, '删除裁决必须指定替代路径或 none。');
  }
  if (options.replacement != null) requireValue(await readDocument(root, options.replacement) !== null, '裁决指定的替代正文不存在。');
  const value = { id: randomUUID(), documentId, kind: 'resolve', registeredAt: new Date().toISOString(), session: options.session,
    parents: parents.map(item => item.id), before: parents.map(item => item.after), after,
    reason: options.reason, effect: options.effect ?? '', replacement: options.replacement ?? null };
  validateRecord(value);
  const batchId = randomUUID();
  await writeExclusive(root, `${pendingDirectory}/${batchId}.json`, encodeJson({ schemaVersion: 1, batchId, records: [value] }));
  return value.id;
}

export async function verifyCurrent(root, graph) {

  const heads = finalStates(graph);
  const index = await buildIndex(root);
  const actual = new Map(index.documents.map(document => [document.path.toLowerCase(), { path: document.path, hash: document.hash }]));
  const failures = [];
  for (const [key, head] of heads) if (!equal(actual.get(key), head.after)) failures.push(`最终正文不符或缺失：${head.after.path}（记录 ${head.id}）`);
  for (const [key, value] of actual) if (!heads.has(key)) failures.push(`存在未登记文档：${value.path}`);
  requireValue(failures.length === 0, failures.join('\n'));
}

export async function merge(root, check = false) {
  const { ledgerPath, logPath, captureDirectory } = locations(root);
  const operation = async () => {
    const captures = await files(root, captureDirectory);
    requireValue(captures.length === 0, `尚有未完成捕获，先结束或核对对应任务：${captures.map(item => item.relative).join('、')}`);
    const value = await history(root);
    await verifyCurrent(root, value.graph);
    const published = new Set(value.ledger.records.map(item => item.id));
    const added = value.graph.ordered.filter(item => !published.has(item.id));
    const observedAt = { ...value.ledger.observedAt };
    if (!check) for (const item of value.ledger.records) {
      if (!item.registeredAt && !item.firstObservedAt && !observedAt[item.id]) observedAt[item.id] = new Date().toISOString();
    }
    const next = { ...value.ledger, records: [...value.ledger.records, ...added], observedAt };
    delete next.references;
    const json = encodeJson(next);
    const markdown = renderLog(next);
    if (check) {
      const indexStatus = await updateIndex(['--root', root, '--check']);
      return { added: added.length, pending: value.pending.length, needsPublish: value.raw !== json || await readOptional(root, logPath) !== markdown || value.pending.length > 0 || indexStatus !== 0 };
    }
    requireValue(await readOptional(root, ledgerPath) === value.raw, '历史在检查后变化，停止发布。');
    for (const file of value.pending) requireValue(await readOptional(root, file.relative) === file.raw, `待合并文件已变化：${file.relative}`);
    if (value.raw !== json) await writeAtomic(root, ledgerPath, json);
    if (await readOptional(root, logPath) !== markdown) await writeAtomic(root, logPath, markdown);
    // JSON、Markdown 与当前正文均确认后才清理；中途失败可按 ID 去重重试。
    requireValue(await readOptional(root, ledgerPath) === json && await readOptional(root, logPath) === markdown, '发布输出核对失败，保留待合并记录。');
    requireValue(await updateIndex(['--root', root]) === 0, '索引发布失败，保留待合并记录。');
    await verifyCurrent(root, analyze(next.records));
    requireValue((await files(root, captureDirectory)).length === 0, '发布期间出现新捕获，保留待合并记录。');
    for (const file of value.pending) await removeExact(root, file.relative, file.raw);
    return { added: added.length, pending: value.pending.length, needsPublish: false };
  };
  return check ? operation() : withPublishLock(root, operation);
}

export async function trace(root, source, hash, recordId) {
  const { ledgerPath } = locations(root);
  documentPath(source); requireValue(hashPattern.test(hash), 'trace 需要完整 SHA-256。');
  const ledger = JSON.parse(await readOptional(root, ledgerPath) ?? 'null');
  requireValue(ledger?.schemaVersion === 1, '尚无已发布历史。');
  const graph = analyze(ledger.records);
  const matches = graph.ordered.filter(item => item.after?.path === source && item.after.hash === hash && (!recordId || item.id === recordId));
  requireValue(matches.length === 1, `找到 ${matches.length} 个匹配；无匹配时补读最小相关正文，多匹配时提供 --record。`);
  const reachable = new Set([matches[0].id]);
  const records = [];
  for (const item of graph.ordered) {
    if (item.id === matches[0].id || item.parents.some(id => reachable.has(id))) { reachable.add(item.id); records.push(item); }
  }
  return records;
}

const multipleFlags = new Set(['path', 'move', 'delete', 'replacement']);
function argumentsOf(args) {
  const command = args[0];
  const result = { root: defaultRoot, path: [], move: [], delete: [], replacement: [] };
  const allowed = { init: [], capture: ['session', 'path'], cancel: ['capture'], adopt: ['path', 'session', 'reason'],
    'import-existing': ['path', 'session', 'hash', 'source', 'reason', 'check'], record: ['capture', 'reason', 'move', 'delete', 'replacement', 'effect'],
    resolve: ['document', 'session', 'path', 'deleted', 'reason', 'effect', 'replacement'], merge: ['check'], read: ['path'], trace: ['path', 'hash', 'record'] };
  requireValue(Object.hasOwn(allowed, command), '命令：init、capture、record、cancel、adopt、import-existing、resolve、merge、read、trace；使用 --help 查看说明。');
  for (let index = 1; index < args.length; index += 1) {
    const flag = args[index].slice(2);
    requireValue(args[index].startsWith('--') && (flag === 'root' || allowed[command].includes(flag)), `未知参数：${args[index]}`);
    if (['check', 'deleted'].includes(flag)) { result[flag] = true; continue; }
    requireValue(args[index + 1] && !args[index + 1].startsWith('--'), `参数缺少值：${args[index]}`);
    const value = args[++index];
    if (multipleFlags.has(flag)) result[flag].push(value);
    else { requireValue(flag === 'root' || result[flag] === undefined, `重复参数：--${flag}`); result[flag] = flag === 'root' ? path.resolve(value) : value; }
  }
  if (['read', 'trace', 'adopt', 'import-existing'].includes(command)) requireValue(result.path.length === 1, '必须指定唯一 --path。');
  return { command, ...result };
}

export async function main(args = process.argv.slice(2)) {
  if (args.includes('--help')) {
    console.log('用法：node ai-governance/cli.mjs changes <命令> [--root <目录>]');
    console.log('init：启用当前工作区基线（不追溯旧变化）。');
    console.log('capture --session <会话标识> --path <路径>（可重复）：修改前捕获。');
    console.log('record --capture <ID> --reason <原因> [--move old=new] [--delete old --replacement old=none或路径 --effect <规则处置>]');
    console.log('cancel --capture <ID>：只取消正文与捕获前状态相同的未登记捕获。');
    console.log('adopt --path <路径> --session <标识> --reason <独立新增的人工确认依据>：仅补登记漏捕获的独立新增。');
    console.log('import-existing --path <路径> --session <标识> --hash <实际完整hash> --source <来源> --reason <人工确认依据> [--check]：存量资料首次纳入为 baseline；--check 只读，实际执行只追加 pending。');
    console.log('merge [--check]：用户暂停编辑后统一发布；--check 只验证，有待发布输出时退出码 1。');
    console.log('resolve --document <文档ID> --session <标识> --reason <裁决依据> --path <裁决后路径>；删除用 --deleted --replacement none或路径 --effect <处置>。');
    console.log('read --path <路径>：从同一份实际文本输出 hash 与完整正文。');
    console.log('trace --path <旧路径> --hash <已读hash> [--record <记录ID>]：追踪已发布历史。');
    return 0;
  }
  const options = argumentsOf(args);
  const root = options.root;
  await ensureRoot(root);
  if (options.command === 'init') console.log(`已建立 ${await initialize(root)} 份文档启用基线；不表示会话已读。`);
  if (options.command === 'capture') console.log(`捕获 ID：${await capture(root, options.session, options.path)}`);
  if (options.command === 'record') console.log(`已登记记录：${(await record(root, options.capture, { reason: options.reason, moves: options.move, deletes: options.delete, replacements: options.replacement, effect: options.effect })).join('、')}`);
  if (options.command === 'cancel') { await cancel(root, options.capture); console.log('未改动捕获已取消。'); }
  if (options.command === 'adopt') console.log(`已补登记独立新增：${await adopt(root, options.path[0], options.session, options.reason)}`);
  if (options.command === 'import-existing') {
    const result = await importExisting(root, options.path[0], options);
    console.log(`${options.check ? '首次纳入只读预览' : '已登记首次纳入基线（待发布）'}：${encodeJson(result)}`);
  }
  if (options.command === 'resolve') {
    requireValue(options.path.length <= 1 && options.replacement.length <= 1 && !(options.deleted && options.path.length), '裁决只能指定一个结果路径或删除。');
    const replacement = options.replacement[0];
    console.log(`已登记裁决：${await resolve(root, options.document, { reason: options.reason, session: options.session, path: options.path[0], deleted: options.deleted, effect: options.effect, replacement: replacement === undefined ? undefined : replacement === 'none' ? null : documentPath(replacement) })}`);
  }
  if (options.command === 'merge') {
    const result = await merge(root, options.check);
    console.log(`${options.check ? '只读检查' : '发布完成'}：新增 ${result.added} 条记录，${result.pending} 份待合并文件。`);
    if (options.check && result.needsPublish) return 1;
  }
  if (options.command === 'read') {
    const value = await readDocument(root, options.path[0]);
    requireValue(value !== null, '正文不存在；不能推断删除原因。');
    console.log(encodeJson(value.state)); console.log(value.content);
  }
  if (options.command === 'trace') console.log(encodeJson(await trace(root, options.path[0], options.hash, options.record)));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(status => { process.exitCode = status; }).catch(error => {
    console.error(`文档变更操作失败：${error.message}`); process.exitCode = 1;
  });
}

export async function capture(root, ...args) { return withPublishLock(root, () => captureUnlocked(root, ...args), { waitMs: 2000 }); }

export async function record(root, ...args) { return withPublishLock(root, () => recordUnlocked(root, ...args), { waitMs: 2000 }); }

export async function cancel(root, ...args) { return withPublishLock(root, () => cancelUnlocked(root, ...args), { waitMs: 2000 }); }

export async function adopt(root, ...args) { return withPublishLock(root, () => adoptUnlocked(root, ...args), { waitMs: 2000 }); }

export async function resolve(root, ...args) { return withPublishLock(root, () => resolveUnlocked(root, ...args), { waitMs: 2000 }); }
