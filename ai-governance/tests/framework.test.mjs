import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, rename, symlink } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { matches, loadProject, validateConfig, configPath } from '../src/project.mjs';
import { discover } from '../src/discovery.mjs';
import { buildGraph } from '../src/graph.mjs';
import { declaration, references } from '../src/markdown.mjs';
import { hashText } from '../src/filesystem.mjs';
import { withExecution } from '../src/context.mjs';
import { inspect } from '../src/inspect-documents.mjs';
import { main } from '../cli.mjs';
import { makeConfig } from './config-fixture.mjs';

test('手册隐藏声明沿用顶部唯一声明协议，保留引用且拒绝混合、重复与提前闭合', () => {
  const doc = declared('手册', metadata([{ path: 'docs/start.md', relation: '引导' }]));
  const hidden = doc.replace('document-metadata -->', 'document-metadata').replace('<!-- /document-metadata', '/document-metadata');
  const parse = s => declaration(s, 'docs/manual.md');
  const result = parse(hidden.replaceAll('\n', '\r\n'));
  assert.equal(result.status, 'valid');
  assert.deepEqual(result, parse(doc));
  assert.deepEqual(references(hidden, result, 10).refs.map(r => r.raw), ['docs/start.md', 'docs/root.md', 'docs/root.md']);
  for (const invalid of [doc + '\n' + hidden, hidden.replace('/document-metadata', '<!-- /document-metadata'),
    hidden.replace('样本职责', '-->'), hidden.replace('样本职责', '<!--'), '正文\n' + hidden]) {
    assert.equal(parse(invalid).status, 'invalid');
  }
});

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'Blueprint-governance-portable-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir())); assert(path.basename(root).startsWith('Blueprint-governance-portable-')); await rm(root, { recursive: true, force: true }); });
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

test('派生知识只接受明确的本地出处和落点，历史声明及隐藏声明兼容', () => {
  const source = 'docs/task.md';
  const base = metadata([{ path: 'docs/root.md', relation: '执行' }]);
  const item = { source: 'docs/rules.md#尺寸', target: '实施', scope: '间距与例外' };
  const parse = knowledgeSources => declaration(declared('执行', { ...base, knowledgeSources }), source);
  assert.equal(parse(undefined).status, 'valid');
  for (const invalid of [null, {}, [], [null], [item, item], [{ ...item, scope: ' ' }], [{ ...item, target: '#实施' }],
    ...['docs/rules.md', 'docs/rules.md#', 'docs/task.md#尺寸', '../other.md#x', '/tmp/x.md#x', 'https://x.md#y',
      'docs/%2e%2e/rules.md#x', 'docs/rules.md#x#y', 'docs/rules.json#x'].map(s => [{ ...item, source: s }])]) {
    assert.equal(parse(invalid).status, 'invalid', JSON.stringify(invalid));
  }
  const doc = declared('执行', { ...base, knowledgeSources: [item] }, '## 实施')
    .replace('document-metadata -->', 'document-metadata').replace('<!-- /document-metadata', '/document-metadata');
  const result = references(doc, declaration(doc, source), 2);
  assert.equal(result.truncated, true);
  assert.equal(result.refs[1].consumerAnchorStatus, 'present');
  assert.equal(result.refs[1].kind, 'knowledge-source');
});

test('知识关系双端定位、反向消费者及未读边界独立于职责链和语义判断', async t => {
  const f = await fixture(t);
  await f.put(configPath, JSON.stringify(makeConfig(f.root, { scope: { include: ['docs/**/*.md'], exclude: [] } })));
  const item = { source: 'docs/rules.md#尺寸', target: '实施', scope: '间距与例外' };
  const task = body => declared('开发', { ...metadata([{ path: 'docs/root.md', relation: '执行' }]), knowledgeSources: [item] }, body);
  await f.put('docs/root.md', '# 入口');
  await f.put('docs/task.md', task('## 实施\n间距为 4'));
  const check = (options = { discover: true }) => withExecution(f.root, () => inspect(f.root, options));
  assert((await check()).findings.some(x => x.code === 'reference-unavailable' && x.anchor === '尺寸'));
  await f.put('docs/rules.md', '# 规范\n## 尺寸\n间距为 4');
  const partial = await check({ paths: ['docs/task.md'] });
  assert.deepEqual(partial.uncheckedKnowledgeSources, [{ path: 'docs/task.md', anchor: '实施', source: item.source }]);
  assert.deepEqual(partial.scope.checked, ['docs/task.md']);
  const full = await check();
  assert.deepEqual(full.findings, []);
  assert.deepEqual(full.uncheckedKnowledgeSources, []);
  const incoming = full.relations.filter(r => r.target === 'docs/rules.md');
  assert.deepEqual(incoming.map(r => [r.kind, r.source, r.consumerAnchor, r.scope, r.anchorStatus]),
    [['knowledge-source', 'docs/task.md', '实施', item.scope, 'present']]);
  assert.equal(full.referencesByTarget.find(r => r.path === 'docs/rules.md').sourceCount, 1);
  await f.put('docs/rules.md', '# 规范\n## 尺寸\n改为 8\n## 新要求');
  const changed = await check();
  assert.notEqual(changed.inputFingerprint, full.inputFingerprint);
  assert.deepEqual(changed.findings, []);
  assert.equal(changed.coverage.semanticReviewPerformed, false);
  await f.put('docs/rules.md', '# 规范\n## 已改名');
  await f.put('docs/task.md', task('```md\n## 实施\n```'));
  const broken = await check();
  assert(broken.findings.some(x => x.code === 'knowledge-target-unavailable' && x.anchor === '实施'));
  assert(broken.findings.some(x => x.code === 'reference-unavailable' && x.anchor === '尺寸'));
});

test('inspect 双路径只读核对规则，来源不能替代职责上游', async t => {
  const f = await fixture(t);
  await f.put(configPath, JSON.stringify(makeConfig(f.root, { bindings: { blueprintRoots: ['docs/rules.md'] } })));
  await f.put('docs/root.md', '# 入口');
  await f.put('docs/rules.md', '# 规范\n## 尺寸');
  await f.put('docs/task.md', declared('开发', {
    ...metadata([{ path: 'docs/root.md', relation: '执行' }]),
    knowledgeSources: [{ source: 'docs/rules.md#尺寸', target: '实施', scope: '间距与例外' }],
  }, '## 实施'));
  const before = await snapshot(f.root);
  const result = await quiet(() => main(['inspect', '--root', f.root, '--path', 'docs/task.md', '--path', 'docs/rules.md']));
  assert.equal(result.code, 0);
  const report = JSON.parse(result.lines[0]);
  assert.deepEqual(report.uncheckedKnowledgeSources, []);
  assert.equal(report.relations.find(r => r.kind === 'knowledge-source').anchorStatus, 'present');
  assert.equal(report.documents.find(d => d.path === 'docs/task.md').upward, 'unknown-coverage');
  const full = await withExecution(f.root, () => inspect(f.root, { discover: true }));
  assert.equal(full.documents.find(d => d.path === 'docs/task.md').upward, 'no-declared-route-in-scope');
  assert.deepEqual(await snapshot(f.root), before);
});

test('读取正式配置只校验和返回原身份，不创建、覆盖或修复文件', async t => {
  const f = await fixture(t); const before = await snapshot(f.root);
  await assert.rejects(loadProject(f.root), /缺少正式项目配置/); assert.deepEqual(await snapshot(f.root), before);
  const config = makeConfig(f.root); await f.put(configPath, JSON.stringify(config)); const present = await snapshot(f.root);
  assert.equal((await loadProject(f.root)).config.projectId, config.projectId);
  assert.deepEqual(await snapshot(f.root), present);
  await f.put(configPath, '{broken'); const broken = await snapshot(f.root);
  await assert.rejects(loadProject(f.root), SyntaxError); assert.deepEqual(await snapshot(f.root), broken);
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

test('当前关系网区分声明、链接、未知与语义未审；根目录位置可由项目适配', async t => {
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

test('CLI状态及图查询只读，初始化命令与未知／重复参数拒绝', async t => {
  const f = await fixture(t); await f.put('README.md', '# Project');
  await f.put(configPath, JSON.stringify(makeConfig(f.root))); const before = await snapshot(f.root);
  for (const command of ['status', 'graph']) assert.equal((await quiet(() => main([command, '--root', f.root]))).code, 0);
  await assert.rejects(main(['graph', '--root', f.root, '--root', f.root]), /重复/);
  await assert.rejects(main(['graph', '--prune']), /未知/); await assert.rejects(main(['init', '--root', f.root, '--check']), /未知命令/);
  assert.deepEqual(await snapshot(f.root), before);
});
