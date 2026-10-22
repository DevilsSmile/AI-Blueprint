import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { initializeProject, loadProject } from '../src/project.mjs';
import { withExecution, nativePaths } from '../src/context.mjs';
import { initialize, capture, record, history, merge, trace } from '../src/document-changes.mjs';
import { registerSession, acknowledge } from '../src/document-retention.mjs';
import { writeBatch, readBatches, parseBatches } from '../src/document-governance-records.mjs';
import { hashText, writeExclusive, removeExact } from '../src/filesystem.mjs';
import { migrate } from '../src/migrate.mjs';

const legacy = JSON.parse(await readFile(new URL('./fixtures/legacy-profile.json', import.meta.url), 'utf8'));
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-governance-migration-test-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir())); assert(path.basename(root).startsWith('SourceProject-governance-migration-test-')); await rm(root, { recursive: true, force: true }); });
  const put = async (source, content) => { await mkdir(path.dirname(path.join(root, source)), { recursive: true }); await writeFile(path.join(root, source), content); };
  await put('ai-document/a.md', '# A'); await put('ai-document/document-sync-guide.md', '# Protocol');
  await initializeProject(root, { name: 'Legacy fixture', scope: legacy.scope, bindings: legacy.bindings, execution: legacy.execution });
  const run = task => withExecution(root, task);
  await run(() => initialize(root));
  const first = [...(await run(() => history(root))).graph.heads.values()].map(head => [...head.values()][0]).find(event => event.after.path === 'ai-document/a.md');
  await run(() => registerSession(root, 'reader', [first.documentId], '明确样本范围')); await run(() => acknowledge(root, 'reader', first.id, first.after));
  const original = console.log, warn = console.warn; console.log = console.warn = () => {}; try { await run(() => merge(root)); } finally { console.log = original; console.warn = warn; }
  const id = await run(() => capture(root, 'editor', ['ai-document/a.md'])); await put('ai-document/a.md', '# B');
  await run(() => record(root, id, { reason: '真实样本变更', moves: [], deletes: [], replacements: [] }));
  const head = [...(await run(() => history(root))).graph.heads.get(first.documentId).values()][0];
  const draft = { schemaVersion: 1, recordProtocol: 1, batchId: randomUUID(), executor: 'fixture', signals: [{ id: randomUUID(), kind: '检查', targets: [{ path: head.after.path, status: 'present', hash: head.after.hash, documentId: head.documentId, recordId: head.id }], related: [], reason: '实际样本', evidence: ['隔离验证'] }], reviews: [], actions: [] };
  await run(() => writeBatch(root, draft));
  const unfinished = await run(() => capture(root, 'other', ['ai-document/new.md']));
  return { root, put, run, first, unfinished };
}
const authorization = { apply: true, quiescent: true, consumerReview: '隔离样本内消费者完整可知，旧入口已可转发，新旧视图已核对' };

test('迁移预览只读；完整保留发布、pending、capture、会话和治理身份，不变成发布', async t => {
  const f = await fixture(t), before = await f.run(() => history(f.root)), config = await loadProject(f.root);
  const oldLedger = await readFile(path.join(f.root, legacy.execution.paths.ledgerPath), 'utf8');
  const plan = await f.run(() => migrate(f.root)); assert.equal(plan.counts.pendingDirectory, 1); assert.equal(plan.counts.captureDirectory, 1);
  assert.equal((await loadProject(f.root)).hash, config.hash);
  const result = await f.run(() => migrate(f.root, { ...authorization, planHash: plan.planHash })); assert.equal(result.status, 'migrated');
  const after = await f.run(() => history(f.root)); assert.equal(after.raw, oldLedger); assert.deepEqual(after.graph.ordered, before.graph.ordered);
  assert.equal(after.pending.length, 1); assert.equal((await readdir(path.join(f.root, nativePaths.captureDirectory)))[0], f.unfinished + '.json');
  assert.equal((await readdir(path.join(f.root, nativePaths.sessionDirectory))).length, 1);
  assert.equal((await f.run(async () => parseBatches(await readBatches(f.root)))).signals.length, 1);
  assert.equal((await f.run(() => trace(f.root, f.first.after.path, f.first.after.hash))).length, 1); // 仍只追踪已发布部分
  assert((await readFile(path.join(f.root, legacy.execution.paths.indexMarkdownPath), 'utf8')).includes('已迁移'));
  assert.equal((await f.run(() => migrate(f.root))).status, 'already-migrated');
});

test('没有暂停及消费者依据时不能切换；源变化使旧预览失效', async t => {
  const f = await fixture(t); const plan = await f.run(() => migrate(f.root)); const before = (await loadProject(f.root)).hash;
  await assert.rejects(f.run(() => migrate(f.root, { apply: true, planHash: plan.planHash })), /暂停/);
  const extra = await f.run(() => capture(f.root, 'extra', ['ai-document/extra.md'])); assert(extra);
  await assert.rejects(f.run(() => migrate(f.root, { ...authorization, planHash: plan.planHash })), /输入变化/);
  assert.equal((await loadProject(f.root)).hash, before);
});

test('目标有无归属内容时不覆盖，不因内容相同就认定为本批所有', async t => {
  const f = await fixture(t); const plan = await f.run(() => migrate(f.root)); await f.put(nativePaths.ledgerPath, '# unrelated');
  await assert.rejects(f.run(() => migrate(f.root, { ...authorization, planHash: plan.planHash })), /不能覆盖/);
  assert.equal(await readFile(path.join(f.root, nativePaths.ledgerPath), 'utf8'), '# unrelated');
  assert.equal((await loadProject(f.root)).config.execution.paths.ledgerPath, legacy.execution.paths.ledgerPath);
});

test('复制中断保持原位置有效，同一输入可接续，不额外制造备份目录', async t => {
  const f = await fixture(t); const plan = await f.run(() => migrate(f.root)); let calls = 0;
  await assert.rejects(f.run(() => migrate(f.root, { ...authorization, planHash: plan.planHash, copy: async (...args) => { if (++calls === 2) throw new Error('fixture copy failure'); return writeExclusive(...args); } })), /copy failure/);
  assert.equal((await loadProject(f.root)).config.execution.paths.ledgerPath, legacy.execution.paths.ledgerPath);
  assert.equal((await f.run(() => migrate(f.root, { ...authorization, planHash: plan.planHash }))).status, 'migrated');
});

test('切换后回收载体中断，重试按现有配置继续，不回退覆盖新状态', async t => {
  const f = await fixture(t); const plan = await f.run(() => migrate(f.root)); let calls = 0;
  await assert.rejects(f.run(() => migrate(f.root, { ...authorization, planHash: plan.planHash, remove: async (...args) => { if (++calls === 2) throw new Error('fixture retire failure'); return removeExact(...args); } })), /retire failure/);
  assert.equal((await loadProject(f.root)).config.execution.paths.ledgerPath, nativePaths.ledgerPath);
  const resume = await f.run(() => migrate(f.root)); assert.equal(resume.status, 'cleanup-pending');
  assert.equal((await f.run(() => migrate(f.root, { ...authorization, planHash: resume.planHash }))).status, 'migrated');
  assert.equal((await f.run(() => migrate(f.root))).status, 'already-migrated');
});

test('切换前已加载的旧上下文不能在旧目录迟到写入', async t => {
  const f = await fixture(t);
  await f.run(async () => {
    const plan = await migrate(f.root); await migrate(f.root, { ...authorization, planHash: plan.planHash });
    await assert.rejects(capture(f.root, 'late-writer', ['ai-document/late.md']), /配置已变化/);
  });
  const old = await readdir(path.join(f.root, legacy.execution.paths.captureDirectory)); assert.equal(old.length, 0);
});
