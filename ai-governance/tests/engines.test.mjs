import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { makeConfig } from './config-fixture.mjs';
import { withExecution } from '../src/context.mjs';
import { main } from '../cli.mjs';
import { inspect } from '../src/inspect-documents.mjs';
import { hashText } from '../src/filesystem.mjs';

async function fixture(t, initialize = true) {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-governance-current-'));
  t.after(async () => {
    assert.equal(path.dirname(root), path.resolve(tmpdir()));
    assert(path.basename(root).startsWith('SourceProject-governance-current-'));
    await rm(root, { recursive: true, force: true });
  });
  const put = async (p, value) => { await mkdir(path.dirname(path.join(root, p)), { recursive: true }); await writeFile(path.join(root, p), value); };
  if (initialize) await put('ai-governance/project/config.json', JSON.stringify(makeConfig(root, { scope: { include: ['docs/**/*.md'], exclude: [] } })));
  return { root, put, run: fn => withExecution(root, fn) };
}
async function snapshot(root) {
  const files = {};
  async function walk(dir = '') {
    for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
      const p = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) await walk(p); else files[p] = hashText(await readFile(path.join(root, p), 'utf8'));
    }
  }
  await walk(); return files;
}
async function output(fn) {
  const log = console.log, lines = []; console.log = text => lines.push(text);
  try { return { code: await fn(), lines }; } finally { console.log = log; }
}

test('当前链接与锚点检查不读取旧事件或索引，重复检查不写文件', async t => {
  const f = await fixture(t);
  await f.put('docs/a.md', '# A\n[B](b.md#详情)'); await f.put('docs/b.md', '# B\n## 详情');
  await f.put('ai-governance/data/events/broken.json', '{broken');
  await f.put('ai-governance/views/document-index.json', '{broken');
  const before = await snapshot(f.root);
  const report = await f.run(() => inspect(f.root, { discover: true }));
  assert.equal(report.protocol, 5); assert.equal(report.summary.status, 'no-findings-in-scope');
  assert.equal(report.scope.fullCollectionChecked, true); assert.equal(report.relations[0].anchorStatus, 'present');
  assert.equal(report.coverage.semanticReviewPerformed, false);
  assert(!('facts' in report)); assert(!('reviewEvidence' in report.documents[0]));
  assert.equal((await f.run(() => inspect(f.root, { discover: true }))).inputFingerprint, report.inputFingerprint);
  assert.deepEqual(await snapshot(f.root), before);
  await f.put('docs/b.md', '# B\n## 已修改');
  const changed = await f.run(() => inspect(f.root, { discover: true }));
  assert.equal(changed.summary.status, 'attention'); assert(changed.findings.some(x => x.code === 'reference-unavailable'));
  assert.notEqual(changed.inputFingerprint, report.inputFingerprint);
});

test('正文缺失、声明异常及预算不足如实报告，不把部分范围当作全量通过', async t => {
  const f = await fixture(t);
  await f.put('docs/a.md', '# A\n\n<!-- document-metadata -->\n\x60\x60\x60json\n{broken}\n\x60\x60\x60\n<!-- /document-metadata -->');
  await f.put('docs/b.md', '# B');
  const missing = await f.run(() => inspect(f.root, { paths: ['docs/missing.md'] }));
  assert.equal(missing.summary.status, 'attention'); assert.equal(missing.scope.limited, true);
  assert(missing.findings.some(x => x.code === 'body-unavailable'));
  const invalid = await f.run(() => inspect(f.root, { paths: ['docs/a.md'] }));
  assert(invalid.findings.some(x => x.code === 'declaration-invalid'));
  const limited = await f.run(() => inspect(f.root, { discover: true, maxFiles: 1 }));
  assert.equal(limited.scope.fullCollectionChecked, false); assert.equal(limited.scope.unchecked.length, 1);
  const bytes = await f.run(() => inspect(f.root, { discover: true, maxBytes: 1 }));
  assert.equal(bytes.scope.checked.length, 0);
});

test('退役命令、历史选项及旧配置字段明确拒绝，不产生数据文件', async t => {
  const f = await fixture(t); await f.put('docs/a.md', '# A'); const before = await snapshot(f.root);
  for (const command of ['init', 'records', 'compact', 'index', 'changes', 'retention', 'dashboard', 'migrate']) await assert.rejects(main([command, '--root', f.root]), /未知命令/);
  for (const option of ['--facts', '--review-dependencies']) await assert.rejects(main(['inspect', '--root', f.root, '--path', 'docs/a.md', option]), /未知参数/);
  await assert.rejects(f.run(() => inspect(f.root, { paths: ['docs/a.md'], facts: true })), /未知检查选项/);
  assert.throws(() => makeConfig(f.root, { execution: { paths: { writeLock: 'state/write.lock', indexJsonPath: 'state/index.json' } } }), /只允许/);
  assert.throws(() => makeConfig(f.root, { execution: { paths: { writeLock: 'state/write.lock' }, indexScope: { include: ['**/*.md'], exclude: [] } } }), /只允许/);
  assert.deepEqual(await snapshot(f.root), before);
});

test('轻量检查CLI保留路径、候选与预算参数，状态只公开现行能力', async t => {
  const f = await fixture(t); await f.put('docs/a.md', '# A');
  const result = await output(() => main(['inspect', '--root', f.root, '--candidate', 'docs/a.md']));
  assert.equal(result.code, 0); assert.deepEqual(JSON.parse(result.lines[0]).scope.checked, ['docs/a.md']);
  const status = JSON.parse((await output(() => main(['status', '--root', f.root]))).lines[0]);
  assert.deepEqual(status.available, ['graph', 'inspect', 'status', 'usage', 'reception']);
  assert.deepEqual(Object.keys(status.executionPaths), ['writeLock']);
  await assert.rejects(main(['inspect', '--root', f.root, '--path', 'docs/a.md', '--max-files', '0']), /正整数/);
  await assert.rejects(main(['inspect', '--root', f.root, '--root', f.root, '--discover']), /重复参数/);
});

test('缺少正式配置时明确失败，不扫描旧目录或创建配置与统计数据', async t => {
  const f = await fixture(t, false); await f.put('ai-document/a.md', '# A'); const before = await snapshot(f.root);
  await assert.rejects(withExecution(f.root, () => inspect(f.root, { discover: true })), /缺少正式项目配置/);
  await assert.rejects(main(['inspect', '--root', f.root, '--discover']), /缺少正式项目配置/);
  await assert.rejects(main(['usage', 'report', '--root', f.root]), /缺少正式项目配置/);
  assert.deepEqual(await snapshot(f.root), before);
});

test('正式配置损坏时保留现场，重新进入执行上下文会加载范围变化', async t => {
  const f = await fixture(t); await f.put('docs/a.md', '# A'); await f.put('notes/b.md', '# B');
  await f.run(async () => {
    assert.deepEqual((await inspect(f.root, { discover: true })).scope.checked, ['docs/a.md']);
    const configPath = 'ai-governance/project/config.json';
    const config = JSON.parse(await readFile(path.join(f.root, configPath), 'utf8'));
    config.scope = { include: ['notes/**/*.md'], exclude: [] };
    await f.put(configPath, JSON.stringify(config));
    const changed = await f.run(() => inspect(f.root, { discover: true }));
    assert.deepEqual(changed.scope.checked, ['notes/b.md']);
  });
  await f.put('ai-governance/project/config.json', '{broken'); const before = await snapshot(f.root);
  await assert.rejects(main(['inspect', '--root', f.root, '--discover']), SyntaxError);
  assert.deepEqual(await snapshot(f.root), before);
});
