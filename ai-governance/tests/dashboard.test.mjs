import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { initializeProject } from '../src/project.mjs';
import { withExecution } from '../src/context.mjs';
import { initialize, history, capture, record, merge } from '../src/document-changes.mjs';
import { aggregateDashboard, compareSubjects, updateDashboard, viewDashboard, dashboardPaths } from '../src/dashboard.mjs';
import { renderDashboard } from '../src/dashboard-view.mjs';
import { hashText } from '../src/filesystem.mjs';
import { main } from '../cli.mjs';
import { writeBatch } from '../src/document-governance-records.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-dashboard-test-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir())); assert(path.basename(root).startsWith('SourceProject-dashboard-test-')); await rm(root, { recursive: true, force: true }); });
  const put = async (file, content) => { await mkdir(path.dirname(path.join(root, file)), { recursive: true }); await writeFile(path.join(root, file), content); };
  await put('docs/a.md', '# A\n');
  await initializeProject(root, { name: '测试项目', scope: { include: ['docs/**/*.md', 'ai-governance/**/*.md'], exclude: [] } });
  const run = fn => withExecution(root, fn);
  await run(() => initialize(root));
  await run(() => merge(root));
  return { root, put, run, state: async () => JSON.parse(await readFile(path.join(root, dashboardPaths.state), 'utf8')) };
}
const now = new Date('2026-10-22T08:00:00Z');

test('当前审核覆盖核对框架内直接依据，排除自身正文且不递归；预算不足保留原面板', async t => {
  const f = await fixture(t);
  const taskPath = 'ai-governance/tasks/check.md', rulePath = 'ai-governance/docs/rule.md';
  const taskText = '# 检查任务\n', ruleText = '# 规则\n[其他资料](private.md)\n';
  await f.put(taskPath, taskText); await f.put(rulePath, ruleText); await f.put('ai-governance/docs/private.md', '# 不递归纳入');
  const snap = (path, content) => ({ path, status: 'present', hash: hashText(content) });
  await f.run(() => writeBatch(f.root, { schemaVersion: 1, recordProtocol: 1, batchId: randomUUID(), executor: 'test', signals: [], actions: [], reviews: [
    { id: randomUUID(), task: { ...snap(taskPath, taskText), id: 'DOC-TEST' }, targets: [snap('docs/a.md', '# A\n')], rules: [snap(rulePath, ruleText)],
      coverage: { kind: 'full-document', detail: '实际测试样本，非真实审核' }, outcome: 'no-issue', evidence: ['隔离用例'], signalIds: [], signalResults: [] },
  ] }));
  const first = await f.run(() => updateDashboard(f.root, { now }));
  assert.equal(first.total, 1); assert.equal(first.metrics.currentReviewed, 1); assert.equal(first.metrics.reviewedEver, 1);
  assert.deepEqual((await f.state()).baseline.subjects.map(s => s.path), ['docs/a.md']);
  const html = await readFile(path.join(f.root, dashboardPaths.html), 'utf8');
  assert(!html.includes('private.md')); assert(!html.includes(taskPath));
  await assert.rejects(f.run(() => updateDashboard(f.root, { now, maxFiles: 1 })), /不完整/);
  assert.equal(await readFile(path.join(f.root, dashboardPaths.html), 'utf8'), html);
  await f.put(rulePath, '# 规则已变化\n');
  const changed = await f.run(() => updateDashboard(f.root, { now }));
  assert.equal(changed.metrics.currentReviewed, 0); assert.equal(changed.metrics.reviewStale, 1);
  await rm(path.join(f.root, rulePath));
  const missing = await f.run(() => updateDashboard(f.root, { now }));
  assert.equal(missing.metrics.currentReviewed, 0); assert.equal(missing.metrics.reviewStale, 1);
});

test('首次更新建立固定比较基线，重复统计不增加采集；查看不扫描或更新状态', async t => {
  const f = await fixture(t); await f.put('ai-governance/docs/private.md', '# 不统计自身');
  const ledgerBefore = (await f.run(() => history(f.root))).raw;
  const first = await f.run(() => updateDashboard(f.root, { now })); assert.equal(first.total, 1);
  await f.run(() => updateDashboard(f.root, { now: new Date(now.getTime() + 1000) }));
  const state = await f.state(); assert.equal(state.baseline.subjects.length, 1); assert.equal(state.samples.length, 1); assert.equal(state.samples[0].total.added, 0);
  const before = await readFile(path.join(f.root, dashboardPaths.state), 'utf8');
  await f.put('docs/a.md', '# 查看时不重新统计');
  const viewed = await f.run(() => viewDashboard(f.root)); assert.equal(viewed.rescanned, false);
  assert.equal(await readFile(path.join(f.root, dashboardPaths.state), 'utf8'), before);
  assert.equal((await f.run(() => history(f.root))).raw, ledgerBefore);
  assert.equal((await f.run(() => history(f.root))).pending.length, 0);
});

test('明确身份的移动与编辑不是新增；新对象和退出对象分别计数，不猜同hash身份', () => {
  const hash = hashText('# A'); const baseline = [{ path: 'old/a.md', documentId: 'A', hash }, { path: 'old/b.md', documentId: 'B', hash }];
  const current = [{ path: 'new/a.md', documentId: 'A', hash: hashText('# Changed') }, { path: 'new/c.md', documentId: 'C', hash }];
  const result = compareSubjects(current, baseline);
  assert.deepEqual([...result.matched], ['new/a.md']); assert.deepEqual([...result.added], ['new/c.md']); assert.deepEqual([...result.moved], ['new/a.md']); assert.equal(result.exited[0].documentId, 'B');
  assert.equal(compareSubjects([{ path: 'untracked.md', documentId: 'later', hash }], [{ path: 'untracked.md', documentId: null, hash }]).added.size, 0);
});

test('真实登记移动后仍沿首次基线；只追加数值历史且不公开文件清单', async t => {
  const f = await fixture(t); await f.run(() => updateDashboard(f.root, { now }));
  const id = await f.run(() => capture(f.root, 'fixture', ['docs/a.md']));
  await rename(path.join(f.root, 'docs/a.md'), path.join(f.root, 'docs/renamed-secret.md'));
  await f.run(() => record(f.root, id, { reason: '明确移动', moves: ['docs/a.md=docs/renamed-secret.md'], deletes: [], replacements: [] })); await f.run(() => merge(f.root));
  await f.put('docs/independent.md', '# 新发现未登记');
  await f.run(() => updateDashboard(f.root, { now: new Date(now.getTime() + 1000) }));
  const state = await f.state(), total = state.samples.at(-1).total;
  assert.equal(total.total, 2); assert.equal(total.existing, 1); assert.equal(total.added, 1); assert.equal(total.moved, 1); assert.equal(total.exited, 0); assert.equal(state.samples.length, 2);
  const html = await readFile(path.join(f.root, dashboardPaths.html), 'utf8'); assert(!html.includes('renamed-secret.md')); assert(!html.includes('independent.md')); assert(!html.includes(state.baseline.subjects[0].hash));
});

test('维护只计实际目标和完成处置，部分/过期审核分开；时间活动按文档去重', () => {
  const subject = { path: 'docs/a.md', documentId: 'A', hash: hashText('# A') }, second = { path: 'docs/b.md', documentId: 'B', hash: hashText('# B') };
  const review = { recordProtocol: 1, coverage: { kind: 'full-document' }, versionCoverage: { status: 'stale' }, targets: [subject], reviewedAt: '2026-10-21T10:00:00Z' };
  const facts = { documents: [subject, second].map(s => ({ path: s.path, reviewEvidence: { records: s === subject ? [review] : [], fullDocumentReviews: [], conflictingTasks: [] } })),
    governance: { superseded: [], signals: [{ kind: '编辑', targets: [subject], related: [second], processedAt: '2026-10-21T10:00:00Z' }, { kind: '检查', targets: [second], processedAt: '2026-10-21T10:00:00Z' }],
      reviews: [review, { ...review, targets: [{ path: subject.path }], reviewedAt: '2026-10-22T07:00:00Z' }, { ...review, coverage: { kind: 'partial' }, targets: [second] }],
      actions: [{ status: 'planned', decision: { operation: '修订' }, targets: [second], recordedAt: '2026-10-21T10:00:00Z' }, { status: 'verified', decision: { operation: '修订' }, targets: [{ path: subject.path }], recordedAt: '2026-10-21T10:00:00Z' }] } };
  const summary = aggregateDashboard(facts, [subject, second], [subject, second], [{ kind: 'baseline', parents: [], after: subject, documentId: 'A', registeredAt: '2026-10-21T10:00:00Z' }], now);
  assert.equal(summary.total.maintained, 1); assert.equal(summary.total.reviewedEver, 1); assert.equal(summary.total.currentReviewed, 0); assert.equal(summary.total.reviewStale, 1);
  assert.equal(summary.periods[0].reviewed, 1); assert.equal(summary.periods[0].maintained, 1); assert.equal(summary.periods[0].partiallyReviewed, 1); assert.equal(summary.periods[0].firstEnrolled, 1);
  assert.equal(summary.directories.top[0].total, 2);
});

test('不完整采集、损坏状态和来源不明输出不覆盖有效面板；范围变化需显式重设', async t => {
  const f = await fixture(t); await f.run(() => updateDashboard(f.root, { now }));
  const html = await readFile(path.join(f.root, dashboardPaths.html), 'utf8');
  await f.put('docs/b.md', '# B');
  await assert.rejects(f.run(() => updateDashboard(f.root, { maxFiles: 1, now })), /不完整/);
  assert.equal(await readFile(path.join(f.root, dashboardPaths.html), 'utf8'), html);
  const configPath = path.join(f.root, 'ai-governance/project/config.json'), config = JSON.parse(await readFile(configPath, 'utf8')); config.scope.include.push('extra/**/*.md'); await writeFile(configPath, JSON.stringify(config));
  await assert.rejects(f.run(() => updateDashboard(f.root, { now })), /范围已变化/);
  await f.run(() => updateDashboard(f.root, { now, resetBaseline: true })); assert.equal((await f.state()).baseline.subjects.length, 2);
  await f.put(dashboardPaths.state, '{bad'); await assert.rejects(f.run(() => updateDashboard(f.root, { now })), SyntaxError);
  const another = await fixture(t); await another.put(dashboardPaths.html, '人工材料'); await assert.rejects(another.run(() => updateDashboard(another.root, { now })), /来源不明/);
});

test('超过90次有效采集只替换同一状态文件，基线保持；HTML防注入且不依赖外网', async t => {
  const f = await fixture(t); await f.run(() => updateDashboard(f.root, { now }));
  const state = await f.state(); state.samples = Array.from({ length: 90 }, (_, i) => ({ ...state.samples[0], at: new Date(now.getTime() - (90 - i) * 1000).toISOString(), fingerprint: 'sample-' + i })); await f.put(dashboardPaths.state, JSON.stringify(state));
  await f.put('docs/b.md', '# B'); await f.run(() => updateDashboard(f.root, { now }));
  assert.equal((await f.state()).samples.length, 90); assert.deepEqual((await f.state()).baseline, state.baseline); assert.deepEqual((await readdir(path.join(f.root, 'ai-governance/runtime'))).sort(), ['dashboard.json']);
  const generated = await readFile(path.join(f.root, dashboardPaths.html), 'utf8'); const data = JSON.parse(generated.match(/<script id="dashboard-data" type="application\/json">(.*?)<\/script>/s)[1]);
  data.name = '</script><script>alert(1)</script>'; const html = renderDashboard(data); assert(!html.includes('<script>alert(1)</script>')); assert(html.includes('\\u003c/script>')); assert(!html.includes('https://')); assert(!html.includes('<script src='));
});

test('CLI明确区分update与view；查看不生成，参数错误不隐式统计', async t => {
  const f = await fixture(t); const logs = [], original = console.log; console.log = (...args) => logs.push(args.join(' '));
  try {
    await assert.rejects(main(['dashboard', 'view', '--root', f.root]), /尚未生成/);
    assert.equal(await main(['dashboard', 'update', '--root', f.root]), 0);
    const text = await readFile(path.join(f.root, dashboardPaths.state), 'utf8'); assert.equal(await main(['dashboard', 'view', '--root', f.root]), 0); assert.equal(await readFile(path.join(f.root, dashboardPaths.state), 'utf8'), text);
    await assert.rejects(main(['dashboard', 'view', '--max-files', '1', '--root', f.root]), /未知参数/);
    assert.equal(await main(['dashboard', '--help']), 0);
  } finally { console.log = original; }
});
