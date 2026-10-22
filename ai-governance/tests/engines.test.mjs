import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rename, readdir, rm, writeFile, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { initializeProject } from '../src/project.mjs';
import { withExecution, nativePaths } from '../src/context.mjs';
import { initialize, capture, record, history, merge, trace, cancel } from '../src/document-changes.mjs';
import { registerSession, acknowledge, prune } from '../src/document-retention.mjs';
import { writeBatch, readBatches, parseBatches } from '../src/document-governance-records.mjs';
import { inspect } from '../src/inspect-document-sync.mjs';
import { hashText } from '../src/filesystem.mjs';
import { main } from '../cli.mjs';

async function fixture(t, name = 'Independent') {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-governance-engines-test-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir())); assert(path.basename(root).startsWith('SourceProject-governance-engines-test-')); await rm(root, { recursive: true, force: true }); });
  const put = async (source, value) => { await mkdir(path.dirname(path.join(root, source)), { recursive: true }); await writeFile(path.join(root, source), value); };
  await put('handbook/a.md', '# A\n');
  await initializeProject(root, { name, scope: { include: ['handbook/**/*.md', 'ai-governance/docs/**/*.md'], exclude: [] } });
  const run = task => withExecution(root, task);
  return { root, put, run };
}
async function quiet(task) { const original = console.log, logs = []; console.log = value => logs.push(value); try { return { code: await task(), logs }; } finally { console.log = original; } }
async function update(f, body) { const id = await f.run(() => capture(f.root, 'editor', ['handbook/a.md'])); await f.put('handbook/a.md', body); await f.run(() => record(f.root, id, { reason: '明确逻辑变更', moves: [], deletes: [], replacements: [] })); }

test('新项目在统一入口完成基线、登记、发布、追踪与实际已读；不产生旧目录', async t => {
  const f = await fixture(t);
  assert.equal((await quiet(() => main(['changes', 'init', '--root', f.root]))).code, 0);
  const initial = (await f.run(() => history(f.root))).ledger.records[0];
  await f.run(() => registerSession(f.root, 'reader', [initial.documentId], '用户明确指定'));
  await f.run(() => acknowledge(f.root, 'reader', initial.id, initial.after));
  await update(f, '# B\n'); await quiet(() => f.run(() => merge(f.root)));
  const latest = (await f.run(() => history(f.root))).ledger.records.at(-1);
  assert.equal(latest.documentId, initial.documentId);
  assert.equal((await f.run(() => trace(f.root, initial.after.path, initial.after.hash))).length, 2);
  await f.run(() => acknowledge(f.root, 'reader', latest.id, latest.after));
  const preview = await f.run(() => prune(f.root, { now: new Date(Date.now() + 30 * 86400000) }));
  assert.equal(preview.remove.length, 1);
  const top = await readdir(f.root); assert(!top.includes('ai-document')); assert(!top.includes('ai-document-next'));
  const markdown = await readFile(path.join(f.root, nativePaths.indexMarkdownPath), 'utf8');
  assert(markdown.includes('文档名称：')); assert(markdown.includes('所属模块：')); assert(!markdown.includes('| 文档'));
});

test('任意目录移动与内容修改仍使用同一身份，不凭相同内容猜文档', async t => {
  const f = await fixture(t); await f.run(() => initialize(f.root));
  const initial = (await f.run(() => history(f.root))).ledger.records[0];
  const id = await f.run(() => capture(f.root, 'editor', ['handbook/a.md']));
  await rename(path.join(f.root, 'handbook/a.md'), path.join(f.root, 'handbook/renamed.md')); await f.put('handbook/renamed.md', '# Changed\n');
  await f.run(() => record(f.root, id, { reason: '明确路径映射', moves: ['handbook/a.md=handbook/renamed.md'], deletes: [], replacements: [] }));
  await quiet(() => f.run(() => merge(f.root)));
  const records = await f.run(() => trace(f.root, initial.after.path, initial.after.hash));
  assert.equal(records.at(-1).kind, 'move-update'); assert.equal(records.at(-1).documentId, initial.documentId);
});

test('两个项目并发操作时上下文独立，路径、范围及会话状态不互相覆盖', async t => {
  const a = await fixture(t, 'A'), b = await fixture(t, 'B');
  await Promise.all([a.run(() => initialize(a.root)), b.run(() => initialize(b.root))]);
  await Promise.all([update(a, '# Only A'), update(b, '# Only B')]);
  const [ha, hb] = await Promise.all([a.run(() => history(a.root)), b.run(() => history(b.root))]);
  assert.equal(ha.graph.ordered.at(-1).after.hash, hashText('# Only A')); assert.equal(hb.graph.ordered.at(-1).after.hash, hashText('# Only B'));
  assert.notEqual(ha.ledger.records[0].documentId, hb.ledger.records[0].documentId);
});

test('新存储位置支持独立治理留证和原生统计，扫描不会创建审核事件', async t => {
  const f = await fixture(t); await f.run(() => initialize(f.root));
  const initial = (await f.run(() => history(f.root))).ledger.records[0];
  const draft = { schemaVersion: 1, recordProtocol: 1, batchId: randomUUID(), executor: 'fixture',
    signals: [{ id: randomUUID(), kind: '检查', targets: [{ path: 'handbook/a.md', status: 'present', hash: initial.after.hash, documentId: initial.documentId, recordId: initial.id }], related: [], reason: '本次明确检查', evidence: ['实际测试样本'] }], reviews: [], actions: [] };
  const saved = await f.run(() => writeBatch(f.root, draft)); assert(saved.path.startsWith(nativePaths.governanceDirectory + '/'));
  assert.equal((await f.run(async () => parseBatches(await readBatches(f.root)))).signals.length, 1);
  const before = await f.run(() => readBatches(f.root));
  const report = await f.run(() => inspect(f.root, { facts: true, paths: ['handbook/a.md'] }));
  assert.equal(report.facts.governance.signals.length, 1); assert.equal(report.facts.coverage.semanticReviewPerformed, false);
  assert.equal((await f.run(() => readBatches(f.root))).fingerprint, before.fingerprint);
});

test('默认写入及读取不绕过自身排除，明确自治理上下文才允许框架正文', async t => {
  const f = await fixture(t); await f.put('ai-governance/docs/a.md', '# Framework');
  await f.run(() => initialize(f.root));
  assert.equal((await f.run(() => history(f.root))).ledger.records.length, 1);
  await assert.rejects(f.run(() => capture(f.root, 'editor', ['ai-governance/docs/a.md'])), /自治理/);
  // 自治理授权不自动补造已存在正文的登记历史；新对象仍走原捕获协议。
  const id = await withExecution(f.root, () => capture(f.root, 'editor', ['ai-governance/docs/new.md']), { selfGovernance: true });
  await withExecution(f.root, () => cancel(f.root, id), { selfGovernance: true });
  await assert.rejects(f.run(() => inspect(f.root, { paths: ['ai-governance/docs/a.md'] })), /自治理/);
});

test('只复制框架即可执行变更引擎，所有引擎不导入来源项目脚本', async t => {
  const f = await fixture(t); const framework = fileURLToPath(new URL('../', import.meta.url));
  await cp(path.join(framework, 'src'), path.join(f.root, 'ai-governance/src'), { recursive: true });
  await cp(path.join(framework, 'cli.mjs'), path.join(f.root, 'ai-governance/cli.mjs'));
  const other = await import(new URL('file:///' + path.join(f.root, 'ai-governance/cli.mjs').replace(/\\/g, '/')).href);
  assert.equal((await quiet(() => other.main(['changes', 'init']))).code, 0);
  const ledger = JSON.parse(await readFile(path.join(f.root, nativePaths.ledgerPath), 'utf8'));
  assert.equal(ledger.records[0].after.path, 'handbook/a.md');
});

 test('项目把同步规范绑定在普通正文区时仍可读取和登记，不误当生成物排除', async t => {
  const f = await fixture(t);
  const configFile = path.join(f.root, 'ai-governance/project/config.json');
  const config = JSON.parse(await readFile(configFile, 'utf8'));
  config.execution = { paths: { ...nativePaths, guidePath: 'handbook/a.md' }, tracking: config.scope };
  await writeFile(configFile, JSON.stringify(config));
  await f.run(() => initialize(f.root));
  const id = await f.run(() => capture(f.root, 'editor', ['handbook/a.md']));
  await f.run(() => cancel(f.root, id));
  assert.equal((await f.run(() => history(f.root))).ledger.records[0].after.path, 'handbook/a.md');
});
