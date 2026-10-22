import { locations } from './context.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { recordDependencies } from './record-dependencies.mjs';
import { analyze, files, history, renderLog, verifyCurrent } from './document-changes.mjs';
import { defaultRoot, encodeJson, ensureRoot, hashText, readDocument, readOptional, removeExact, withPublishLock, writeAtomic, writeExclusive } from './document-sync-utils.mjs';

export const sessionDirectory = 'ai-governance/runtime/sessions';
const requireValue = (condition, message) => { if (!condition) throw new Error(message); };
const sessionPath = session => {
  requireValue(typeof session === 'string' && session.trim(), '必须指定明确会话 ID。');
  return `${locations().sessionDirectory}/${hashText(session)}.json`;
};

async function sessions(root, graph) {
  const { sessionDirectory } = locations(root);
  const entries = await files(root, sessionDirectory);
  for (const file of entries) {
    const value = file.value;
    requireValue(value.schemaVersion === 1 && file.relative === sessionPath(value.session)
      && value.scope && typeof value.scope === 'object' && !Array.isArray(value.scope)
      && value.blocked && typeof value.blocked === 'object' && !Array.isArray(value.blocked), `无效会话状态：${file.relative}`);
    for (const [documentId, baseline] of Object.entries(value.scope)) {
      requireValue(graph.heads.has(documentId), `会话范围文档不存在：${documentId}`);
      if (baseline !== null) {
        const record = graph.byId.get(baseline.recordId);
        requireValue(record?.documentId === documentId && isDeepStrictEqual(record.after, baseline.state), `会话基线丢失或不匹配：${value.session}／${documentId}；先恢复最小阅读，不能直接清理。`);
      }
    }
    for (const documentId of Object.keys(value.blocked)) requireValue(Object.hasOwn(value.scope, documentId), '阻塞项不属于会话范围。');
  }
  return entries;
}

// 基线及其到当前版本的必要后继均被引用；已到唯一最新版本时释放追踪引用。
export async function referenceState(root, graph) {

  const entries = await sessions(root, graph);
  const references = Object.fromEntries(graph.ordered.map(record => [record.id, []]));
  for (const { value } of entries) {
    for (const [documentId, baseline] of Object.entries(value.scope)) {
      const heads = graph.heads.get(documentId);
      const current = heads.size === 1 ? [...heads.keys()][0] : null;
      if (baseline?.recordId === current && !value.blocked[documentId]) continue;
      const reachable = new Set(baseline && !value.blocked[documentId] ? [baseline.recordId] : []);
      for (const record of graph.ordered.filter(item => item.documentId === documentId)) {
        if (!baseline || value.blocked[documentId] || reachable.has(record.id) || record.parents.some(id => reachable.has(id))) {
          reachable.add(record.id); references[record.id].push(value.session);
        }
      }
    }
  }
  return { references, entries };
}

export async function decorateLedger(root, ledger, migrate = false, now = new Date()) {

  const observedAt = { ...ledger.observedAt };
  if (migrate) for (const record of ledger.records) {
    if (!record.registeredAt && !record.firstObservedAt && !observedAt[record.id]) observedAt[record.id] = now.toISOString();
  }
  const { references } = await referenceState(root, analyze(ledger.records));
  return { ...ledger, observedAt, references };
}

// 用户指定参与者与范围后才登记；不读取应用会话历史，也不自动发现参与者。
export async function registerSession(root, session, documentIds, reason) {

  return withPublishLock(root, async () => {
    requireValue(typeof reason === 'string' && reason.trim(), '需要用户确认的参与范围依据。');
    const { graph } = await history(root);
    requireValue(documentIds.length && new Set(documentIds).size === documentIds.length, '必须指定不重复的文档 ID 范围。');
    documentIds.forEach(id => requireValue(graph.heads.has(id), `文档 ID 不存在：${id}`));
    const relative = sessionPath(session);
    const raw = await readOptional(root, relative);
    const value = raw === null ? { schemaVersion: 1, session, scope: {}, blocked: {}, reason } : JSON.parse(raw);
    requireValue(value.session === session && value.schemaVersion === 1, '会话状态格式不符。');
    documentIds.forEach(id => { if (!Object.hasOwn(value.scope, id)) value.scope[id] = null; });
    value.reason = reason;
    if (raw === null) await writeExclusive(root, relative, encodeJson(value));
    else await writeAtomic(root, relative, encodeJson(value));
    return value;
  });
}

// 这是完整阅读后的显式声明，脚本只核对同一实际内容版本，不能证明 AI 理解正文。
export async function acknowledge(root, session, recordId, observedState) {

  return withPublishLock(root, async () => {
    const { ledger } = await history(root);
    const graph = analyze(ledger.records);
    const item = graph.byId.get(recordId);
    requireValue(item && isDeepStrictEqual(item.after, observedState), '已读路径/hash 与已发布记录不符。');
    if (observedState !== null) {
      const actual = await readDocument(root, observedState.path);
      requireValue(actual?.state.hash === observedState.hash, '正文在阅读后已变化，重新核对，不登记旧索引 hash。');
    } else {
      requireValue(graph.heads.get(item.documentId).size === 1 && graph.heads.get(item.documentId).has(item.id), '仅确认当前有效的删除处置。');
      await verifyCurrent(root, graph);
    }
    const relative = sessionPath(session);
    const raw = await readOptional(root, relative);
    requireValue(raw !== null, '会话尚未登记参与范围。');
    const value = JSON.parse(raw);
    requireValue(Object.hasOwn(value.scope, item.documentId), '正文不属于用户登记的会话范围。');
    value.scope[item.documentId] = { recordId, state: observedState };
    await writeAtomic(root, relative, encodeJson(value));
    return value;
  });
}

export async function setBlocked(root, session, documentId, reason, clear = false) {

  return withPublishLock(root, async () => {
    const relative = sessionPath(session);
    const raw = await readOptional(root, relative);
    requireValue(raw !== null, '会话尚未登记。');
    const value = JSON.parse(raw);
    requireValue(Object.hasOwn(value.scope, documentId), '文档不属于会话范围。');
    requireValue(reason?.trim(), '需要阻塞或解除依据。');
    if (clear) delete value.blocked[documentId]; else value.blocked[documentId] = reason;
    await writeAtomic(root, relative, encodeJson(value));
  });
}

export async function leaveSession(root, session, reason) {

  requireValue(reason?.trim(), '退出参与范围需要明确用户依据。');
  return withPublishLock(root, async () => {
    const relative = sessionPath(session);
    const raw = await readOptional(root, relative);
    requireValue(raw !== null, '会话尚未登记。');
    await removeExact(root, relative, raw);
  });
}

async function plan(root, graceDays, now) {
  const { pendingDirectory, captureDirectory } = locations(root);
  requireValue(Number.isFinite(graceDays) && graceDays >= 0, '保留期必须是非负天数。');
  requireValue((await files(root, captureDirectory)).length === 0 && (await files(root, pendingDirectory)).length === 0, '仍有捕获或待合并记录，不能清理；先完成批次发布。');
  const value = await history(root);
  await verifyCurrent(root, value.graph);
  const { references, entries } = await referenceState(root, value.graph);
  const dependencies = await recordDependencies(root, value.graph);
  const eligible = record => !references[record.id].length && !dependencies.references.has(record.id)
    && Number.isFinite(Date.parse(record.registeredAt ?? record.firstObservedAt ?? value.ledger.observedAt?.[record.id]))
    && now.getTime() - Date.parse(record.registeredAt ?? record.firstObservedAt ?? value.ledger.observedAt?.[record.id]) >= graceDays * 86400000;
  const removed = new Set();
  const checkpoints = new Map();
  for (const [documentId, heads] of value.graph.heads) {
    requireValue(heads.size === 1, '仍有未裁决分叉，不能清理。');
    const records = value.graph.ordered.filter(item => item.documentId === documentId);
    // 只淘汰完整前缀；候选边界须连接全部保留后继，不能制造多个根或悬空前驱。
    for (const boundary of records.slice().reverse()) {
      if (dependencies.references.has(boundary.id)) continue; // 原证据引用的记录连元数据也保持，不改成检查点。
      const ancestors = new Set();
      const visit = id => { if (ancestors.has(id)) return; ancestors.add(id); value.graph.byId.get(id).parents.forEach(visit); };
      boundary.parents.forEach(visit);
      const descendants = new Set([boundary.id]);
      records.forEach(item => { if (item.parents.some(id => descendants.has(id))) descendants.add(item.id); });
      if (!ancestors.size || records.some(item => !ancestors.has(item.id) && !descendants.has(item.id))
        || [...ancestors].some(id => !eligible(value.graph.byId.get(id)))) continue;
      ancestors.forEach(id => removed.add(id));
      checkpoints.set(boundary.id, { ...boundary, kind: 'checkpoint', originalKind: boundary.originalKind ?? boundary.kind,
        priorState: boundary.priorState ?? boundary.before, parents: [], before: [] });
      break;
    }
  }
  const records = value.ledger.records.filter(item => !removed.has(item.id)).map(item => checkpoints.get(item.id) ?? item);
  analyze(records);
  const next = { ...value.ledger, records,
    observedAt: Object.fromEntries(Object.entries(value.ledger.observedAt ?? {}).filter(([id]) => !removed.has(id))),
    references: Object.fromEntries(Object.entries(references).filter(([id]) => !removed.has(id))) };
  // 时间不进入指纹，候选集或会话、正文发生变化则拒绝使用旧预览。
  const planHash = hashText(encodeJson({ ledger: value.raw, sessions: entries.map(file => [file.relative, file.raw]),
    governance: dependencies.catalog.fingerprint, graceDays, removed: [...removed].sort(), checkpoints: [...checkpoints.keys()].sort() }));
  const report = { planHash, graceDays, participatingSessions: entries.map(file => file.value.session),
    scopeNotice: '仅覆盖用户明确登记的会话与文档；未登记旧会话恢复时补读最小相关正文。',
    remove: [...removed], checkpoints: [...checkpoints.keys()], retained: records.length,
    governanceReferenced: [...dependencies.references].map(([recordId, ids]) => ({ recordId, events: [...ids] })),
    referenced: Object.entries(references).filter(([, ids]) => ids.length).map(([recordId, ids]) => ({ recordId, sessions: ids })) };
  return { value, entries, next, report, dependencies };
}

export async function prune(root, { graceDays = 7, confirm = false, planHash, now = new Date() } = {}) {
  const { ledgerPath, logPath, pendingDirectory, captureDirectory } = locations(root);
  const operation = async () => {
    const result = await plan(root, graceDays, now);
    if (!confirm) return result.report;
    requireValue(planHash && planHash === result.report.planHash, '清理预览已变化或缺少预览指纹；重新预览并确认，未删除。');
    // 此命令仅在用户输入“确认清理”后调用；发送成功不是确认，也不修改会话已读状态。
    requireValue(await readOptional(root, ledgerPath) === result.value.raw, '清理期间历史变化。');
    for (const file of result.entries) requireValue(await readOptional(root, file.relative) === file.raw, '清理期间会话状态变化。');
    requireValue((await files(root, captureDirectory)).length === 0 && (await files(root, pendingDirectory)).length === 0, '清理期间出现新捕获或登记，停止清理。');
    await verifyCurrent(root, result.value.graph);
    requireValue((await recordDependencies(root, result.value.graph)).catalog.fingerprint === result.dependencies.catalog.fingerprint, '治理证据已变化，停止清理。');
    const json = encodeJson(result.next);
    if (result.value.raw !== json) await writeAtomic(root, ledgerPath, json);
    const markdown = renderLog(result.next);
    if (await readOptional(root, logPath) !== markdown) await writeAtomic(root, logPath, markdown);
    requireValue(await readOptional(root, ledgerPath) === json && await readOptional(root, logPath) === markdown, '清理输出核对失败；以 JSON 为准，核对后用 merge 重建 Markdown。');
    return { ...result.report, applied: true };
  };
  return confirm ? withPublishLock(root, operation) : operation();
}

export async function main(args = process.argv.slice(2)) {
  if (args.includes('--help')) {
    console.log('用法：node ai-governance/cli.mjs retention <命令> [--root <目录>]');
    console.log('register --session <明确会话ID> --document <文档ID>（可重复） --reason <用户确认范围>');
    console.log('ack --session <ID> --record <记录ID> --path <实际已读路径> --hash <实际已读hash>；删除处置用 --deleted。');
    console.log('block／unblock --session <ID> --document <文档ID> --reason <依据>');
    console.log('leave --session <ID> --reason <用户明确退出依据>');
    console.log('status：只读查看实际会话引用集合。');
    console.log('prune [--grace-days 7]：只读预览；用户确认后 prune --confirm --plan <预览指纹> [--grace-days 7]。');
    return 0;
  }
  const command = args[0];
  const allowed = { register: ['session', 'document', 'reason'], ack: ['session', 'record', 'path', 'hash', 'deleted'],
    block: ['session', 'document', 'reason'], unblock: ['session', 'document', 'reason'], leave: ['session', 'reason'], status: [], prune: ['grace-days', 'confirm', 'plan'] };
  requireValue(Object.hasOwn(allowed, command), '未知命令；使用 --help。');
  const options = { root: defaultRoot, document: [] };
  for (let index = 1; index < args.length; index++) {
    const flag = args[index].slice(2);
    requireValue(args[index].startsWith('--') && (flag === 'root' || allowed[command].includes(flag)), `未知参数：${args[index]}`);
    if (['deleted', 'confirm'].includes(flag)) { options[flag] = true; continue; }
    requireValue(args[index + 1] && !args[index + 1].startsWith('--'), `缺少参数：${flag}`);
    const value = args[++index];
    if (flag === 'document') options.document.push(value);
    else { requireValue(options[flag] === undefined || flag === 'root', `重复参数：${flag}`); options[flag] = flag === 'root' ? path.resolve(value) : value; }
  }
  const root = options.root;
  await ensureRoot(root);
  let result;
  if (command === 'register') result = await registerSession(root, options.session, options.document, options.reason);
  if (command === 'ack') {
    requireValue(options.deleted ? !options.path && !options.hash : options.path && options.hash, '只指定实际已读路径/hash 或明确删除处置。');
    result = await acknowledge(root, options.session, options.record, options.deleted ? null : { path: options.path, hash: options.hash });
  }
  if (['block', 'unblock'].includes(command)) {
    requireValue(options.document.length === 1, '指定唯一文档 ID。');
    await setBlocked(root, options.session, options.document[0], options.reason, command === 'unblock'); result = { completed: command };
  }
  if (command === 'leave') { await leaveSession(root, options.session, options.reason); result = { completed: 'leave' }; }
  if (command === 'status') { const { ledger } = await history(root); const value = await referenceState(root, analyze(ledger.records)); result = { sessions: value.entries.map(file => file.value), references: value.references }; }
  if (command === 'prune') result = await prune(root, { graceDays: Number(options['grace-days'] ?? 7), confirm: options.confirm, planHash: options.plan });
  console.log(encodeJson(result));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(status => { process.exitCode = status; }).catch(error => {
    console.error(`会话引用／清理失败：${error.message}`); process.exitCode = 1;
  });
}
