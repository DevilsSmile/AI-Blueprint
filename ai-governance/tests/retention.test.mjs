import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { initializeProject } from '../src/project.mjs';
import { withExecution, nativePaths } from '../src/context.mjs';
import { initialize, capture, record, merge, history } from '../src/document-changes.mjs';
import { writeBatch, readBatches, parseBatches } from '../src/document-governance-records.mjs';
import { prune } from '../src/document-retention.mjs';
import { compact } from '../src/compact.mjs';
import { checkpointPath } from '../src/checkpoint.mjs';
import { hashText, removeExact } from '../src/filesystem.mjs';
import { inspect } from '../src/inspect-document-sync.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-governance-retention-test-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir())); assert(path.basename(root).startsWith('SourceProject-governance-retention-test-')); await rm(root, { recursive: true, force: true }); });
  const put = async (source, content) => { await mkdir(path.dirname(path.join(root, source)), { recursive: true }); await writeFile(path.join(root, source), content); };
  for (const [source, content] of [['docs/a.md', '# A'], ['docs/rule.md', '# Rule'], ['docs/task.md', '# Task']]) await put(source, content);
  await initializeProject(root); const run = task => withExecution(root, task); await run(() => initialize(root));
  return { root, put, run };
}
const future = () => new Date(Date.now() + 30 * 86400000);
const options = () => ({ now: future(), referenceReview: '隔离样本完整范围，已核对无外部文件引用与独有旧证据' });
async function audit(f, previous, { actionReview } = {}) {
  const h = await f.run(() => history(f.root));
  const head = [...h.graph.heads.values()].map(heads => [...heads.values()][0]).find(event => event.after.path === 'docs/a.md');
  const target = { path: 'docs/a.md', status: 'present', hash: head.after.hash, documentId: head.documentId, recordId: head.id };
  const s = { id: randomUUID(), kind: '检查', targets: [target], related: [], reason: '真实样本核验', evidence: ['本轮实际样本'], ...(previous ? { supersedes: [previous.signals[0].id] } : {}) };
  const r = { id: randomUUID(), task: { path: 'docs/task.md', status: 'present', hash: hashText('# Task'), id: 'TEST' }, targets: [target],
    rules: [{ path: 'docs/rule.md', status: 'present', hash: hashText('# Rule') }], coverage: { kind: 'full-document', detail: '样本全文及对应规则' }, outcome: 'no-issue', evidence: ['样本真实核验'], signalIds: [s.id], signalResults: [{ signalId: s.id, result: 'confirmed', reason: '本轮核对' }], ...(previous ? { supersedes: [previous.reviews[0].id] } : {}) };
  const a = { id: randomUUID(), targets: [target], reviewIds: [actionReview ?? r.id], decision: { operation: '保留', complexity: 'simple', risk: 'low', reason: '仍承担样本职责' },
    authorization: { basis: '隔离样本授权', scope: 'docs/a.md', humanDecision: null }, before: [target], after: [target], status: 'verified', validation: { status: 'passed', evidence: ['样本核对'] }, recovery: { method: '未改正文', evidence: [] }, ...(previous ? { supersedes: [previous.actions[0].id] } : {}) };
  const batch = { schemaVersion: 1, recordProtocol: 1, batchId: randomUUID(), executor: 'fixture', signals: [s], reviews: [r], actions: [a] };
  const catalog = await f.run(() => readBatches(f.root));
  await f.run(() => writeBatch(f.root, batch, { checkpointHash: catalog.checkpointHash })); return batch;
}
async function change(f, content) {
  const id = await f.run(() => capture(f.root, 'fixture', ['docs/a.md'])); await f.put('docs/a.md', content);
  await f.run(() => record(f.root, id, { reason: '明确变更', moves: [], deletes: [], replacements: [] }));
  const original = console.log, warn = console.warn; console.log = console.warn = () => {};
  try { await f.run(() => merge(f.root)); } finally { console.log = original; console.warn = warn; }
}
async function apply(f, extra = {}) {
  const settings = { ...options(), ...extra }, preview = await f.run(() => compact(f.root, settings));
  return f.run(() => compact(f.root, { ...settings, confirm: true, planHash: preview.planHash }));
}

test('无会话引用但审核仍引用的旧版本受到保护；压实退出旧审核后才释放', async t => {
  const f = await fixture(t), first = await audit(f); await change(f, '# B'); await change(f, '# C'); await audit(f, first);
  const protectedPlan = await f.run(() => prune(f.root, { now: future() })); assert.equal(protectedPlan.remove.length, 0); assert(protectedPlan.governanceReferenced.length > 0);
  const result = await apply(f); assert.equal(result.removeEvents.length, 3);
  const released = await f.run(() => prune(f.root, { now: future() })); assert.equal(released.remove.length, 1);
  const catalog = await f.run(() => readBatches(f.root)); assert.equal(parseBatches(catalog).complete, true); assert.equal(catalog.boundaries.length, 3);
});

test('治理记录变化使旧变更清理预览失效，不丢失实际引用', async t => {
  const f = await fixture(t); await change(f, '# B'); await change(f, '# C');
  const preview = await f.run(() => prune(f.root, { now: future() })); const before = await readFile(path.join(f.root, nativePaths.ledgerPath), 'utf8');
  await audit(f);
  await assert.rejects(f.run(() => prune(f.root, { now: future(), confirm: true, planHash: preview.planHash })), /预览已变化/);
  assert.equal(await readFile(path.join(f.root, nativePaths.ledgerPath), 'utf8'), before);
});

test('保留期、显式pin和原文件消费者分别保留，不以压实为由删除有效依据', async t => {
  const f = await fixture(t), first = await audit(f); await audit(f, first);
  const recent = await f.run(() => compact(f.root, { referenceReview: '样本' })); assert.equal(recent.removeEvents.length, 0);
  const pin = await f.run(() => compact(f.root, { ...options(), pins: [first.actions[0].id] })); assert.equal(pin.removeEvents.length, 0);
  const originalFile = `${nativePaths.governanceDirectory}/${first.batchId}.json`;
  await apply(f, { keepFiles: [originalFile] }); assert((await readdir(path.join(f.root, nativePaths.governanceDirectory))).includes(first.batchId + '.json'));
});

test('旧审核被替代但仍被现行处置引用时，硬依赖闭包保持完整', async t => {
  const f = await fixture(t), first = await audit(f); await audit(f, first, { actionReview: first.reviews[0].id });
  const result = await apply(f); assert.deepEqual(result.removeEvents, [first.actions[0].id]);
  const parsed = await f.run(async () => parseBatches(await readBatches(f.root))); assert.equal(parsed.complete, true); assert(parsed.reviews.some(event => event.id === first.reviews[0].id));
});

test('压实后的实际读取和覆盖仍可查询；旧请求不能在保留边界外重新制造事件', async t => {
  const f = await fixture(t), first = await audit(f), second = await audit(f, first); const result = await apply(f);
  const parsed = await f.run(async () => parseBatches(await readBatches(f.root))); assert.equal(parsed.reviews.length, 1); assert.equal(parsed.reviews[0].id, second.reviews[0].id);
  const report = await f.run(() => inspect(f.root, { facts: true, paths: ['docs/a.md', 'docs/rule.md', 'docs/task.md'] }));
  assert.equal(report.facts.governance.checkpointHash, result.checkpointHash); assert.equal(report.facts.documents.find(d => d.path === 'docs/a.md').reviewEvidence.taskCoverage[0].status, 'covered');
  await assert.rejects(f.run(() => writeBatch(f.root, first)), /检查点/);
  const receipt = await f.run(() => writeBatch(f.root, second, { checkpointHash: result.checkpointHash })); assert.equal(receipt.status, 'already-recorded');
});

test('新记录使压实预览失效；没有外部引用核对依据不能执行', async t => {
  const f = await fixture(t), first = await audit(f), second = await audit(f, first);
  const preview = await f.run(() => compact(f.root, options())); await audit(f, second);
  await assert.rejects(f.run(() => compact(f.root, { ...options(), confirm: true, planHash: preview.planHash })), /预览已变化/);
  await assert.rejects(f.run(() => compact(f.root, { confirm: true, planHash: preview.planHash })), /核对依据/);
  assert.equal((await f.run(() => readBatches(f.root))).checkpointHash, null);
});

test('回收部分失败时检查点继续提供完整数据，下一次预览只恢复已接管文件', async t => {
  const f = await fixture(t), first = await audit(f); await audit(f, first);
  let removed = 0;
  await assert.rejects(apply(f, { remove: async (...args) => { if (++removed === 2) throw new Error('fixture remove failure'); return removeExact(...args); } }), /remove failure/);
  const catalog = await f.run(() => readBatches(f.root)); assert.equal(parseBatches(catalog).complete, true); assert.equal(catalog.unfinishedRetirements.length, 1);
  const preview = await f.run(() => compact(f.root, options())); assert.equal(preview.mode, 'resume-cleanup');
  await f.run(() => compact(f.root, { ...options(), confirm: true, planHash: preview.planHash }));
  assert.equal((await f.run(() => readBatches(f.root))).unfinishedRetirements.length, 0);
});

test('稳定对象多轮真实审核和压实后文件及边界数量收敛，不生成回执链', async t => {
  const f = await fixture(t); let last = await audit(f); await audit(f, last); last = (await f.run(() => readBatches(f.root))).values.at(-1).value;
  // 按ID从图中定位最新批次，不能依文件名排序猜逻辑顺序。
  let graph = await f.run(async () => parseBatches(await readBatches(f.root)));
  let active = graph.actions.find(event => !graph.superseded.includes(event.id));
  last = (await f.run(() => readBatches(f.root))).values.find(file => file.value.actions.some(event => event.id === active.id)).value;
  await apply(f); let max = 0;
  for (let index = 0; index < 12; index++) {
    last = await audit(f, last); await apply(f);
    const catalog = await f.run(() => readBatches(f.root)); graph = parseBatches(catalog);
    assert.equal(graph.signals.length + graph.reviews.length + graph.actions.length, 3); assert.equal(catalog.boundaries.length, 3);
    assert.equal((await readdir(path.join(f.root, nativePaths.governanceDirectory))).length, 0);
    max = Math.max(max, Buffer.byteLength(await readFile(path.join(f.root, checkpointPath(nativePaths.governanceDirectory)), 'utf8')));
  }
  assert(max < 7000); const stable = await f.run(() => compact(f.root, options())); assert.equal(stable.mode, 'no-change');
});
