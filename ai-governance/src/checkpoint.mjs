import { hashText } from './filesystem.mjs';

const groups = ['signals', 'reviews', 'actions'];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const sha = /^[0-9a-f]{64}$/;
const require = (value, message) => { if (!value) throw new Error(message); };
const keys = (value, fields) => require(value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).sort().join(',') === fields.slice().sort().join(','), '检查点字段无效。');
export const checkpointPath = directory => `${directory}.checkpoint.json`;

export function validateCheckpoint(value, directory, validateBatch) {
  keys(value, ['checkpointProtocol', 'batches', 'boundaries', 'retiredFiles', 'previousCheckpointHash', 'retention']);
  require(value.checkpointProtocol === 1, '不支持的治理检查点协议。');
  require(value.previousCheckpointHash === null || sha.test(value.previousCheckpointHash), '检查点来源指纹无效。');
  keys(value.retention, ['policy', 'graceDays', 'pins', 'keepFiles', 'referenceReview']);
  require(value.retention.policy === 'superseded-dependency-closure-v1' && Number.isFinite(value.retention.graceDays) && value.retention.graceDays >= 0
    && Array.isArray(value.retention.pins) && value.retention.pins.every(id => uuid.test(id)) && Array.isArray(value.retention.keepFiles)
    && value.retention.keepFiles.every(source => typeof source === 'string') && (value.retention.referenceReview === null || typeof value.retention.referenceReview === 'string' && value.retention.referenceReview.trim()), '检查点回收依据无效。');
  require(Array.isArray(value.batches) && value.batches.length <= 1000 && Array.isArray(value.boundaries) && value.boundaries.length <= 20000
    && Array.isArray(value.retiredFiles) && value.retiredFiles.length <= 1000, '检查点集合超限或无效。');
  const events = new Set(), batches = new Set(), boundaries = new Set(), paths = new Set();
  for (const batch of value.batches) {
    validateBatch(batch); require(!batches.has(batch.batchId), '检查点批次重复。'); batches.add(batch.batchId);
    for (const group of groups) for (const event of batch[group]) { require(!events.has(event.id), '检查点事件重复。'); events.add(event.id); }
  }
  for (const boundary of value.boundaries) {
    keys(boundary, ['id', 'group', 'hash']);
    require(uuid.test(boundary.id) && groups.includes(boundary.group) && sha.test(boundary.hash)
      && !events.has(boundary.id) && !boundaries.has(boundary.id), '检查点保留边界无效。'); boundaries.add(boundary.id);
  }
  for (const file of value.retiredFiles) {
    keys(file, ['path', 'hash']);
    require(file.path.startsWith(directory + '/') && uuid.test(file.path.slice(directory.length + 1, -5))
      && file.path.endsWith('.json') && sha.test(file.hash) && !paths.has(file.path), '检查点待回收路径无效。'); paths.add(file.path);
  }
  return value;
}

// 虚拟批次保留原事件不变；只为 supersedes 保留边界，不冒充旧审核／信号正文。
export function expandCheckpoint(directory, file, validateBatch) {
  if (file.status === 'missing') return { ...directory, boundaries: [], checkpoint: null, checkpointHash: null, unfinishedRetirements: [] };
  require(file.status === 'present', '检查点未完整读取，不能把旧文件当作完整记录。');
  const checkpoint = validateCheckpoint(file.value, directory.directory, validateBatch);
  const retired = new Map(checkpoint.retiredFiles.map(item => [item.path, item.hash]));
  const values = [], unfinishedRetirements = [];
  for (const entry of directory.values) {
    if (!retired.has(entry.relative)) { values.push(entry); continue; }
    const raw = entry.raw ?? entry.content;
    require(typeof raw === 'string' && hashText(raw) === retired.get(entry.relative), `待回收文件已变化：${entry.relative}`);
    unfinishedRetirements.push({ relative: entry.relative, raw });
  }
  for (const batch of checkpoint.batches) values.push({ relative: `${directory.directory}/${batch.batchId}.json`,
    value: batch, virtual: true, storagePath: file.relative, raw: JSON.stringify(batch) });
  return { ...directory, values, boundaries: checkpoint.boundaries, checkpoint, checkpointHash: hashText(file.raw ?? file.content), unfinishedRetirements };
}
