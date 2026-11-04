import { locations } from './context.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordDependencies } from './record-dependencies.mjs';
import { analyze, files, history, renderLog, verifyCurrent } from './document-changes.mjs';
import { defaultRoot, encodeJson, ensureRoot, hashText, readOptional, withPublishLock, writeAtomic } from './document-sync-utils.mjs';

const requireValue = (condition, message) => { if (!condition) throw new Error(message); };

// 发布历史只按治理证据、版本链和保留期判断，不维护会话已读状态。
async function plan(root, graceDays, now) {
  const { pendingDirectory, captureDirectory } = locations(root);
  requireValue(Number.isFinite(graceDays) && graceDays >= 0, '保留期必须是非负天数。');
  requireValue((await files(root, captureDirectory)).length === 0 && (await files(root, pendingDirectory)).length === 0, '仍有捕获或待合并记录，不能清理；先完成批次发布。');
  const value = await history(root);
  await verifyCurrent(root, value.graph);
  const dependencies = await recordDependencies(root, value.graph);
  const eligible = record => !dependencies.references.has(record.id)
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
    observedAt: Object.fromEntries(Object.entries(value.ledger.observedAt ?? {}).filter(([id]) => !removed.has(id))) };
  delete next.references;
  // 候选、证据或正文变化使旧预览失效。
  const planHash = hashText(encodeJson({ ledger: value.raw,
    governance: dependencies.catalog.fingerprint, graceDays, removed: [...removed].sort(), checkpoints: [...checkpoints.keys()].sort() }));
  const report = { planHash, graceDays,
    remove: [...removed], checkpoints: [...checkpoints.keys()], retained: records.length,
    governanceReferenced: [...dependencies.references].map(([recordId, ids]) => ({ recordId, events: [...ids] })) };
  return { value, next, report, dependencies };
}

export async function prune(root, { graceDays = 7, confirm = false, planHash, now = new Date() } = {}) {
  const { ledgerPath, logPath, pendingDirectory, captureDirectory } = locations(root);
  const operation = async () => {
    const result = await plan(root, graceDays, now);
    if (!confirm) return result.report;
    requireValue(planHash && planHash === result.report.planHash, '清理预览已变化或缺少预览指纹；重新预览并确认，未删除。');
    // 此命令仅在用户输入“确认清理”后调用；发送成功不是确认，不由消息发送触发。
    requireValue(await readOptional(root, ledgerPath) === result.value.raw, '清理期间历史变化。');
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
    console.log('文档历史保留：retention prune [--root <目录>] [--grace-days 7]；确认清理后使用 --confirm --plan <最新指纹>。');
    return 0;
  }
  requireValue(args[0] === 'prune', '仅支持历史清理 prune；使用 --help。');
  const options = { root: defaultRoot }, seen = new Set();
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    requireValue(!seen.has(flag), '重复参数：' + flag); seen.add(flag);
    if (flag === '--confirm') { options.confirm = true; continue; }
    requireValue(['--root', '--grace-days', '--plan'].includes(flag) && args[i + 1] && !args[i + 1].startsWith('--'), '未知参数或缺少值：' + flag);
    const value = args[++i];
    if (flag === '--root') options.root = path.resolve(value);
    else if (flag === '--plan') options.planHash = value;
    else options.graceDays = Number(value);
  }
  await ensureRoot(options.root);
  console.log(encodeJson(await prune(options.root, options))); return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(status => { process.exitCode = status; }).catch(error => {
    console.error(`历史清理失败：${error.message}`); process.exitCode = 1;
  });
}
