import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, rename, symlink, cp } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { initializeProject, makeConfig, matches, loadProject, validateConfig, configPath } from '../src/project.mjs';
import { discover } from '../src/discovery.mjs';
import { buildGraph } from '../src/graph.mjs';
import { hashText } from '../src/filesystem.mjs';
import { main } from '../cli.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-governance-portable-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir())); assert(path.basename(root).startsWith('SourceProject-governance-portable-')); await rm(root, { recursive: true, force: true }); });
  const put = async (source, value) => { await mkdir(path.dirname(path.join(root, source)), { recursive: true }); await writeFile(path.join(root, source), value); };
  return { root, put };
}
async function snapshot(root) {
  const values = {};
  async function walk(relative = '') {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      const source = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) { values[source + '/'] = 'directory'; await walk(source); }
      else values[source] = entry.isFile() ? hashText(await readFile(path.join(root, source), 'utf8')) : 'link';
    }
  }
  await walk(); return values;
}
async function quiet(task) {
  const original = console.log, lines = []; console.log = value => lines.push(value);
  try { return { code: await task(), lines }; } finally { console.log = original; }
}
const metadata = upstream => ({ schemaVersion: 1, nature: '规范与方法', layer: '项目工作流', topics: ['样本'], responsibility: '样本职责', scope: '样本范围', upstream,
  owner: { role: '维护者', policy: 'docs/root.md' }, lifecycle: { state: '维护中', policy: 'docs/root.md' }, adoption: { status: '候选', scope: '隔离试用', evidence: [] } });
const declared = (title, value, tail = '') => `# ${title}\n\n<!-- document-metadata -->\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\`\n<!-- /document-metadata -->\n\n${tail}`;

test('可在没有 Git 和旧文档目录的项目初始化；预览无写入，重复初始化保持项目身份', async t => {
  const f = await fixture(t); await f.put('notes/a.md', '# A\n');
  const before = await snapshot(f.root);
  const spec = { scope: { include: ['notes/**/*.md'], exclude: [] } };
  assert.equal((await initializeProject(f.root, spec, { check: true })).status, 'preview');
  assert.deepEqual(await snapshot(f.root), before);
  const first = await initializeProject(f.root, spec); const after = await snapshot(f.root);
  assert.equal((await initializeProject(f.root)).config.projectId, first.config.projectId);
  assert.equal((await initializeProject(f.root, spec)).status, 'already-initialized');
  await assert.rejects(initializeProject(f.root, { name: 'changed' }), /不覆盖/);
  assert.deepEqual(await snapshot(f.root), after);
  assert.equal((await loadProject(f.root)).config.projectId, first.config.projectId);
});

test('范围支持根及任意深度，精确入口不扫描无关目录；未知字段、越界和未知协议拒绝', async t => {
  const f = await fixture(t); await f.put('HOME.md', '# HOME'); await f.put('notes/a.md', '# A'); await f.put('notes/nested/b.md', '# B');
  await f.put('unrelated/x.md', '# X');
  const config = makeConfig(f.root, { scope: { include: ['HOME.md', 'notes/**/*.md'], exclude: [] } });
  assert(matches('a.md', '**/*.md')); assert(matches('a/b/c.md', '**/*.md')); assert(!matches('a.md/x', '**/*.md'));
  const result = await discover(f.root, config); assert.deepEqual(result.paths, ['HOME.md', 'notes/a.md', 'notes/nested/b.md']);
  assert(!result.inputs.some(([source]) => source.startsWith('unrelated')));
  assert.throws(() => makeConfig(f.root, { ignored: true }), /未知/);
  assert.throws(() => makeConfig(f.root, { scope: { include: ['../x'], exclude: [] } }), /越界/);
  assert.throws(() => validateConfig({ ...config, frameworkVersion: 999 }), /不支持/);
});

test('默认不枚举、读取或沿引用检查自身；显式自治理仍排除生成物和运行状态', async t => {
  const f = await fixture(t); await f.put('docs/a.md', '# A\n[治理](../ai-governance/docs/rule.md)');
  await f.put('ai-governance/docs/rule.md', '# Rule'); await f.put('ai-governance/views/index.md', '# Generated'); await f.put('ai-governance/runtime/cache.md', '# State');
  const config = makeConfig(f.root), before = await snapshot(f.root);
  const first = await buildGraph(f.root, config);
  assert.deepEqual(first.documents.map(value => value.path), ['docs/a.md']);
  assert.equal(first.relations[0].status, 'excluded-self');
  assert(!first.coverage.discovery.inputs);
  await assert.rejects(buildGraph(f.root, config, { paths: ['ai-governance/docs/rule.md'] }), /自治理权限/);
  const allowed = await buildGraph(f.root, config, { selfGovernance: true });
  assert.deepEqual(allowed.documents.map(value => value.path), ['ai-governance/docs/rule.md', 'docs/a.md']);
  assert.deepEqual(await snapshot(f.root), before);
});

test('初始化关系网区分声明、链接、未知与语义未审；根目录位置可由项目适配', async t => {
  const f = await fixture(t);
  await f.put('docs/root.md', declared('根', metadata([])));
  await f.put('docs/a.md', declared('A', metadata([{ path: 'docs/root.md', relation: '承接' }]), '[根](root.md)\n[根](root.md)\n[不存在](missing.md)'));
  const config = makeConfig(f.root, { bindings: { blueprintRoots: ['docs/root.md'] } });
  const result = await buildGraph(f.root, config);
  const a = result.documents.find(value => value.path === 'docs/a.md');
  assert.equal(a.declaration.status, 'valid'); assert.equal(a.upward, 'declared-route-to-root');
  assert.equal(a.semanticReview, 'not-performed'); assert.equal(result.coverage.readIsAcknowledgment, false);
  assert(result.relations.some(value => value.basis === 'declared')); assert(result.relations.some(value => value.status === 'missing'));
  const count = result.referencesByTarget.find(value => value.path === 'docs/root.md'); assert.equal(count.sourceCount, 1); assert.equal(count.occurrences, 5);
  const partial = await buildGraph(f.root, config, { paths: ['docs/a.md'] });
  assert.equal(partial.documents[0].upward, 'declared-route-to-root');
  assert.equal((await buildGraph(f.root, makeConfig(f.root))).documents[0].upward, 'blueprint-unbound');
});

test('重复图查询不写文件，内容、发现清单与引用目标存在性变化使指纹变化', async t => {
  const f = await fixture(t); await f.put('docs/a.md', '# A\n[B](b.md)'); const config = makeConfig(f.root);
  const before = await snapshot(f.root), first = await buildGraph(f.root, config);
  assert.equal((await buildGraph(f.root, config)).fingerprint, first.fingerprint); assert.deepEqual(await snapshot(f.root), before);
  await f.put('docs/b.md', '# B'); const second = await buildGraph(f.root, config); assert.notEqual(second.fingerprint, first.fingerprint);
  await rename(path.join(f.root, 'docs/b.md'), path.join(f.root, 'docs/c.md')); const third = await buildGraph(f.root, config); assert.notEqual(third.fingerprint, second.fingerprint);
  await f.put('docs/a.md', '# A\n[C](c.md)'); assert.notEqual((await buildGraph(f.root, config)).fingerprint, third.fingerprint);
});

test('正文、发现和引用限额明确报告未覆盖，不把受限对象当作已读', async t => {
  const f = await fixture(t); await f.put('a.md', '# A\n[B](b.md)\n[B](b.md)'); await f.put('b.md', '# B');
  let config = makeConfig(f.root, { limits: { maxFiles: 1 } }); let result = await buildGraph(f.root, config);
  assert.equal(result.coverage.complete, false); assert.equal(result.documents[1].actual.status, 'limit');
  config = makeConfig(f.root, { limits: { maxBytes: 1 } }); result = await buildGraph(f.root, config); assert(result.documents.every(value => value.actual.status === 'limit'));
  config = makeConfig(f.root, { limits: { maxReferences: 1 } }); assert.equal((await buildGraph(f.root, config)).coverage.referencesLimited, true);
  config = makeConfig(f.root, { limits: { maxEntries: 1 } }); assert.equal((await discover(f.root, config)).complete, false);
});

test('不跟随文档链接或起点目录链接，显式越界和链接也不能读取', async t => {
  const f = await fixture(t), external = await fixture(t); await external.put('secret.md', '# Secret');
  await f.put('a.md', '# A\n[链接](linked/secret.md)');
  await symlink(external.root, path.join(f.root, 'linked'), 'junction');
  const config = makeConfig(f.root); const result = await buildGraph(f.root, config);
  assert.deepEqual(result.documents.map(value => value.path), ['a.md']); assert.equal(result.relations[0].status, 'error');
  await assert.rejects(buildGraph(f.root, config, { paths: ['../secret.md'] }), /越界/);
  assert.equal((await buildGraph(f.root, config, { paths: ['linked/secret.md'] })).documents[0].actual.status, 'error');
  const linked = makeConfig(f.root, { scope: { include: ['linked/**/*.md'], exclude: [] } }); assert.equal((await discover(f.root, linked)).complete, false);
});

test('CLI 预览、状态及图查询保持只读；未知或重复参数拒绝', async t => {
  const f = await fixture(t); await f.put('README.md', '# Project'); const before = await snapshot(f.root);
  assert.equal((await quiet(() => main(['init', '--root', f.root, '--check']))).code, 0); assert.deepEqual(await snapshot(f.root), before);
  assert.equal((await quiet(() => main(['init', '--root', f.root]))).code, 0); const after = await snapshot(f.root);
  for (const command of ['status', 'graph']) assert.equal((await quiet(() => main([command, '--root', f.root]))).code, 0);
  await assert.rejects(main(['graph', '--root', f.root, '--root', f.root]), /重复/);
  await assert.rejects(main(['graph', '--prune']), /未知/); await assert.rejects(main(['init', '--self-governance']), /未知/);
  assert.deepEqual(await snapshot(f.root), after);
});

test('仅复制框架到另一个不同目录结构的项目即可初始化；不携带来源项目身份和运行数据', async t => {
  const f = await fixture(t);
  const framework = fileURLToPath(new URL('../', import.meta.url));
  for (const directory of ['src']) await cp(path.join(framework, directory), path.join(f.root, 'ai-governance', directory), { recursive: true });
  await cp(path.join(framework, 'cli.mjs'), path.join(f.root, 'ai-governance/cli.mjs'));
  await f.put('handbook/core.md', '# 独立项目\n[入口](../START.md)'); await f.put('START.md', '# START');
  const other = await import(new URL('file:///' + path.join(f.root, 'ai-governance/cli.mjs').replace(/\\/g, '/')).href);
  assert.equal((await quiet(() => other.main(['init', '--root', f.root]))).code, 0);
  const output = await quiet(() => other.main(['graph', '--root', f.root])); const graph = JSON.parse(output.lines[0]);
  assert.deepEqual(graph.documents.map(value => value.path), ['START.md', 'handbook/core.md']);
  assert.equal(graph.relations[0].status, 'present'); assert.equal((await loadProject(f.root)).config.projectId, graph.projectId);
  assert.equal((await readFile(path.join(f.root, configPath), 'utf8')).includes('ai-document'), false);
});
