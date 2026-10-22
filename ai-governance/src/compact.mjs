import { locations } from './context.mjs';
import { readBatches, parseBatches, validateBatch } from './document-governance-records.mjs';
import { checkpointPath, validateCheckpoint } from './checkpoint.mjs';
import { encodeJson, hashText, readOptional, removeExact, writeAtomic } from './filesystem.mjs';
import { withPublishLock } from './document-sync-utils.mjs';
import { files } from './document-changes.mjs';

const groups = ['signals', 'reviews', 'actions'];
const clocks = { signals: 'processedAt', reviews: 'reviewedAt', actions: 'recordedAt' };
const require = (value, message) => { if (!value) throw new Error(message); };

async function plan(root, { graceDays, now, pins, keepFiles, referenceReview }) {
  require(Number.isFinite(graceDays) && graceDays >= 0, '保留期必须为非负天数。');
  const paths = locations(root);
  require(!(await files(root, paths.captureDirectory)).length && !(await files(root, paths.pendingDirectory)).length, '仍有捕获或待发布记录，不压实治理历史。');
  const catalog = await readBatches(root), parsed = parseBatches(catalog);
  require(parsed.complete, '治理记录损坏、分叉或不完整，保留现场。');
  const physical = catalog.values.filter(file => !file.virtual);
  const cleanup = catalog.unfinishedRetirements;
  if (cleanup.length) {
    const report = { mode: 'resume-cleanup', planHash: hashText(encodeJson({ fingerprint: catalog.fingerprint, cleanup: cleanup.map(file => file.relative) })),
      removeFiles: cleanup.map(file => file.relative), removeEvents: [], retainedEvents: groups.reduce((n, group) => n + parsed[group].length, 0),
      checkpointHash: catalog.checkpointHash, scopeNotice: '只恢复既有检查点已经接管的文件回收；不淘汰新到记录。' };
    return { catalog, report, cleanup, next: null };
  }
  const events = new Map(), rawEvents = new Map();
  for (const group of groups) for (const event of parsed[group]) events.set(event.id, event);
  for (const file of catalog.values) for (const group of groups) for (const event of file.value[group]) rawEvents.set(event.id, event);
  require(pins.every(id => events.has(id)) && new Set(pins).size === pins.length, '保留事件 ID 未知或重复。');
  require(keepFiles.every(source => physical.some(file => file.relative === source)) && new Set(keepFiles).size === keepFiles.length, '保留文件必须为当前明确的普通批次。');
  const superseded = new Set(parsed.superseded), keep = new Set(pins);
  for (const event of events.values()) {
    const age = now.getTime() - Date.parse(event[clocks[event.group]]);
    if (!superseded.has(event.id) || !Number.isFinite(age) || age < graceDays * 86400000) keep.add(event.id);
  }
  for (const file of physical.filter(file => keepFiles.includes(file.relative))) for (const group of groups) for (const event of file.value[group]) keep.add(event.id);
  const queue = [...keep];
  for (let i = 0; i < queue.length; i++) {
    const event = events.get(queue[i]);
    for (const id of [...event.signalIds ?? [], ...event.reviewIds ?? []]) if (!keep.has(id)) { keep.add(id); queue.push(id); }
  }
  const priorBoundaries = new Map(catalog.boundaries.map(item => [item.id, item])), boundaries = new Map();
  for (const id of keep) for (const parent of events.get(id).supersedes ?? []) {
    if (keep.has(parent)) continue;
    const before = events.get(parent), previous = priorBoundaries.get(parent);
    require(before || previous, '替代边界无法定位。');
    boundaries.set(parent, previous ?? { id: parent, group: before.group, hash: hashText(encodeJson(rawEvents.get(parent))) });
  }
  const batches = [];
  for (const file of catalog.values) {
    if (keepFiles.includes(file.relative) && !file.virtual) continue;
    const batch = { ...file.value };
    for (const group of groups) batch[group] = batch[group].filter(event => keep.has(event.id));
    if (groups.some(group => batch[group].length)) batches.push(batch);
  }
  const retire = physical.filter(file => !keepFiles.includes(file.relative));
  const next = { checkpointProtocol: 1, batches, boundaries: [...boundaries.values()],
    retiredFiles: retire.map(file => ({ path: file.relative, hash: hashText(file.raw) })), previousCheckpointHash: catalog.checkpointHash,
    retention: { policy: 'superseded-dependency-closure-v1', graceDays, pins, keepFiles, referenceReview: referenceReview ?? null } };
  validateCheckpoint(next, paths.governanceDirectory, validateBatch);
  const verification = parseBatches({ complete: true, directory: paths.governanceDirectory, boundaries: next.boundaries,
    values: [...physical.filter(file => keepFiles.includes(file.relative)), ...batches.map(batch => ({ relative: `${paths.governanceDirectory}/${batch.batchId}.json`, value: batch }))] });
  require(verification.complete, '压实后的事件依赖不完整，未写入。');
  const removeEvents = [...events.keys()].filter(id => !keep.has(id));
  const nextRaw = encodeJson(next);
  require(Buffer.byteLength(nextRaw) <= 8 * 1024 * 1024, '检查点超过当前容量，需要先分批明确保留范围。');
  const noChange = removeEvents.length === 0 && retire.length <= 1;
  const report = { mode: noChange ? 'no-change' : 'compact', graceDays, pins, keepFiles,
    removeEvents, removeFiles: noChange ? [] : retire.map(file => file.relative), retainedEvents: keep.size, boundaries: next.boundaries.length,
    checkpointHash: catalog.checkpointHash, nextCheckpointHash: noChange ? catalog.checkpointHash : hashText(nextRaw),
    scopeNotice: '仅回收已明确替代且保留期满足的事件，保留硬依赖；不自动裁定正文价值或无声明的外部消费者。原文件引用需用 keep-file，独有事件依据需用 pin。',
    planHash: hashText(encodeJson({ inputs: catalog.fingerprint, graceDays, pins, keepFiles, next: noChange ? null : hashText(nextRaw) })) };
  return { catalog, report, cleanup: retire, next: noChange ? null : nextRaw };
}

export async function compact(root, { graceDays = 7, now = new Date(), pins = [], keepFiles = [], confirm = false, planHash, referenceReview, remove = removeExact } = {}) {
  const operation = async () => {
    const prepared = await plan(root, { graceDays, now, pins, keepFiles, referenceReview });
    if (!confirm) return prepared.report;
    require(typeof referenceReview === 'string' && referenceReview.trim(), '执行回收前必须记录实际外部引用／独有证据核对依据。');
    require(planHash && planHash === prepared.report.planHash, '预览已变化，重新预览并确认；未清理。');
    require((await readBatches(root)).fingerprint === prepared.catalog.fingerprint, '执行前输入变化，未清理。');
    if (prepared.report.mode === 'no-change') return { ...prepared.report, applied: false };
    const destination = checkpointPath(locations(root).governanceDirectory);
    if (prepared.next) {
      await writeAtomic(root, destination, prepared.next);
      require(await readOptional(root, destination) === prepared.next && parseBatches(await readBatches(root)).complete, '检查点写入未通过核对，保留原文件。');
    }
    for (const file of prepared.cleanup) await remove(root, file.relative, file.raw);
    const result = await readBatches(root);
    require(parseBatches(result).complete && !result.unfinishedRetirements.length, '输出部分完成，保留检查点，下一次预览恢复。');
    return { ...prepared.report, applied: true, checkpointHash: result.checkpointHash, referenceReview };
  };
  return confirm ? withPublishLock(root, operation) : operation();
}
