import { readBatches, parseBatches } from './document-governance-records.mjs';

// 独有证据未退出前，变更清理必须保护它使用的版本；不只检查会话引用。
export async function recordDependencies(root, graph) {
  const catalog = await readBatches(root), records = parseBatches(catalog);
  if (!records.complete) throw new Error('治理记录不完整，不能证明历史可清理。');
  const references = new Map();
  for (const event of [...records.signals, ...records.reviews, ...records.actions]) {
    const resources = [...event.targets, ...(event.related ?? []), ...(event.rules ?? []), ...(event.before ?? []), ...(event.after ?? []), ...(event.task ? [event.task] : [])];
    for (const resource of resources) {
      let matches;
      if (resource.recordId) {
        const record = graph.byId.get(resource.recordId);
        if (!record || record.documentId !== resource.documentId) throw new Error(`治理证据的历史身份缺失：${event.id} → ${resource.recordId}`);
        matches = [record];
      } else matches = graph.ordered.filter(record => (!resource.documentId || record.documentId === resource.documentId)
        && resource.status === 'present' && record.after?.path === resource.path && record.after.hash === resource.hash);
      for (const record of matches) {
        if (!references.has(record.id)) references.set(record.id, new Set());
        references.get(record.id).add(event.id);
      }
    }
  }
  return { catalog, references };
}
