import assert from 'node:assert/strict';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, plan, verify } from './package.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const software = 'software-engineering';
const blueprint = 'ai-blueprint/README.md';
const index = 'ai-governance/tasks/README.md';
const decisionDiagram = 'ai-blueprint/adoption-check.mmd';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'blueprint-export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'AI-Blueprint-Package');
}
function emit(target, ids = []) {
  const preview = plan(ids, target);
  const result = build(ids, target, preview.record.snapshot);
  assert.equal(result.record.snapshot, preview.record.snapshot);
  assert.equal(result.links, preview.links);
  return result;
}

function sourceCopy(target, ids = []) {
  const source = join(dirname(target), 'source');
  for (const item of plan(ids, target).record.files.filter((f) => f.source)) {
    const dest = join(source, item.path);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(root, item.path), dest);
  }
  return source;
}

test('两种包都能从建设指南定位适配源图，读回复核能发现源图改动', (t) => {
  for (const ids of [[], [software]]) {
    const target = fixture(t);
    const { record } = emit(target, ids);
    assert.equal(record.files.find((item) => item.path === decisionDiagram)?.owner, 'common');
    assert.match(readFileSync(join(target, 'ai-blueprint/project-adoption.md'), 'utf8'), /\(adoption-check\.mmd\)/);
    const graph = readFileSync(join(target, decisionDiagram), 'utf8');
    for (const id of ['enough', 'unknown', 'missing']) {
      assert.ok(graph.includes(id + '@-->') && graph.includes('%% 连接 ' + id + ' |'));
    }
    appendFileSync(join(target, decisionDiagram), '\n%% 变更\n');
    assert.throws(() => verify(target), /内容变化/);
  }
});

test('两种包均从总纲导航源图，节点与连接说明齐全，帮助不依赖离线手册', t => {
  for (const ids of [[], [software]]) {
    const { files } = plan(ids, fixture(t));
    assert.ok(![...files.keys()].some(path => path.startsWith('ai-manual/')));
    assert.match(files.get('README.md').toString(), /ai-blueprint\/user-guidance\.md/);
    const index = files.get(blueprint).toString();
    const graphs = [...files.keys()].filter(path => /^ai-blueprint\/[^/]+\.mmd$/.test(path));
    assert.ok(graphs.includes('ai-blueprint/upgrade.mmd'));
    for (const path of graphs) {
      assert.ok(index.includes('(' + path.split('/')[1] + ')'), path);
      const source = files.get(path).toString();
      const ids = pattern => [...source.matchAll(pattern)].map(match => match[1]).sort();
      const nodes = ids(/(?:^|\s)(\w+)[\[{]"/gm);
      const edges = ids(/(\w+)@(?:-->|-\.->)/g);
      assert.ok(nodes.length && edges.length, path);
      assert.deepEqual(ids(/^%% (\w+) \|/gm), [...new Set(nodes)], path);
      assert.deepEqual(ids(/^%% 连接 (?!ID )(\w+) \|/gm), edges, path);
      assert.equal(new Set(edges).size, edges.length, path);
      assert.ok(nodes.includes(source.match(/^%% 导航 .+ \| (\w+)$/m)?.[1]), path);
    }
    if (ids.length) {
      const recipe = 'ai-cookbook/software-engineering/design.md';
      assert.ok(files.has(recipe));
    }
  }
});

test('按领域收录源图，核对正文、连接与子图依赖，巡检配图不生成额外任务', (t) => {
  const target = fixture(t);
  const source = sourceCopy(target, [software]);
  const recipe = 'ai-cookbook/software-engineering/recipe.mmd';
  const sidecar = 'ai-governance/tasks/general/check.mmd';
  const child = '%% task | book | ../../ai-blueprint/adoption-check | 核对 | 输入 | 结果';
  const edge = '%% 连接 ready | 已核实 | 交接 | 接收 | 退回 | README.md、testing.md §1';
  writeFileSync(join(source, recipe), ['%% 正文 README.md', child, edge, 'flowchart LR', 'task ready@--> done'].join('\n'));
  writeFileSync(join(source, sidecar), '%% 正文 workflow-consistency.md\nflowchart TB\n  a --> b\n');
  const common = plan([], target, source).files;
  assert.ok(!common.has(recipe) && common.has(sidecar));
  assert.doesNotMatch(common.get(index).toString(), /check\.mmd/);
  const selected = plan([software], target, source);
  assert.equal(selected.record.files.find((item) => item.path === recipe)?.owner, software);
  for (const [note, error] of [
    ['%% 正文 missing.md', /缺少依赖/],
    ['%% 正文 README.md#absent', /锚点失效/],
    [child.replace('adoption-check', 'absent.mmd'), /缺少依赖/],
    [child.replace('adoption-check', 'README.md#test'), /子图路径无效/],
    [edge.replace('testing.md', 'absent.md'), /缺少依赖/],
    [edge.replace('README.md、testing.md §1', ''), /正文引用无效/],
  ]) {
    writeFileSync(join(source, recipe), note + '\nflowchart TB\n  a --> b\n');
    assert.throws(() => plan([software], target, source), error);
  }
  writeFileSync(join(source, recipe), 'flowchart TB\n  a --> b\n');
  appendFileSync(join(source, decisionDiagram), '\n%% 正文 ../ai-cookbook/software-engineering/README.md\n');
  assert.throws(() => plan([software], target, source), /越过领域边界/);
  assert.throws(() => plan([], target, source), /缺少依赖/);
  assert.equal(existsSync(target), false);
});

test('公共预览只读，副本切换身份并保持来源版本，排除当地资料和发行工具', (t) => {
  const target = fixture(t);
  const original = readFileSync(join(root, blueprint), 'utf8');
  const { record, files } = plan([], target);
  assert.equal(existsSync(target), false);
  assert.match(original, /蓝图身份：原始蓝图/);
  assert.equal(readFileSync(join(root, blueprint), 'utf8'), original);
  assert.match(files.get(blueprint).toString(), /蓝图身份：迁移蓝图/);
  assert.ok(original.includes('蓝图版本：' + record.version + '**'));
  assert.deepEqual(record.domains, []);
  assert.deepEqual(files.get('ai-blueprint/LICENSE.md'), readFileSync(join(root, 'LICENSE')));
  for (const file of [
    'ai-blueprint/git-management.md',
    'ai-blueprint/package-reception.md',
    'ai-blueprint/project-upgrade.md',
    'ai-blueprint/skill-adaptation.md',
    'ai-governance/cli.mjs',
    'ai-governance/tasks/general/directory-structure.md',
    'tools/workflow-map/generate.mjs',
    'tools/workflow-map/schema.json',
    'tools/workflow-map/templates/panorama.html',
    'tools/workflow-map/templates/example.json',
  ])
    assert.ok(files.has(file), file);
  assert.match(files.get('ai-cookbook/README.md').toString(), /未附专业配方/);
  assert.match(files.get('ai-blueprint/user-guidance.md').toString(), /💡 蓝图提示/);
  const guide = files.get('ai-blueprint/project-adoption.md').toString();
  assert.match(guide, /user-guidance\.md#11-蓝图提示/);
  assert.match(guide, /initialization\.md#3-有界问答参考回答与成果进度/);
  assert.match(files.get('README.md').toString(), /package-reception\.md#4-接收完成与临时包退出/);
  assert.match(files.get('manifest.md').toString(), /project-upgrade\.md#2-接收基线与升级待办/);
  assert.match(files.get(index).toString(), /DOC-STRUCTURE-001/);
  assert.doesNotMatch(files.get(index).toString(), /professional-|project\//);
  for (const [file, bytes] of files) {
    assert.doesNotMatch(
      file,
      /^(?:ai-docs\/|AGENTS\.md|tools\/blueprint-package\/|ai-cookbook\/software-engineering\/|ai-governance\/(?:project\/|tasks\/(?:professional-|project\/))|tools\/workflow-map\/(?:data\.json|index\.html))/,
    );
    assert.doesNotMatch(bytes.toString(), /SourceProject|tools\/blueprint-package\//, file);
  }
});

test('公共包和专业包都能从建设指南找到 Skill 适配提示，不携带来源项目的 Skill', (t) => {
  for (const ids of [[], [software]]) {
    const { files } = plan(ids, fixture(t));
    const guide = files.get('ai-blueprint/project-adoption.md').toString();
    assert.match(guide, /\(skill-adaptation\.md#3-调用异常与提示\)/);
    assert.match(files.get('ai-blueprint/skill-adaptation.md').toString(), /💡 蓝图提示/);
    for (const file of files.keys()) assert.doesNotMatch(file, /(^|\/)SKILL\.md$/i);
  }
});

test('同一领域选择去重，专业导航与实际巡检相符，构建后能独立复核', (t) => {
  const target = fixture(t);
  const one = plan([software], target),
    twice = plan([software, software], target);
  assert.equal(one.record.snapshot, twice.record.snapshot);
  assert.equal(twice.record.domains.length, 1);
  assert.match(one.files.get('ai-cookbook/README.md').toString(), /software-engineering\/README.md/);
  assert.ok(one.files.has('ai-cookbook/software-engineering/decisions.md'));
  const menu = one.files.get(index).toString();
  for (const file of one.files.keys()) {
    if (file.startsWith('ai-governance/tasks/') && file !== index && file.endsWith('.md'))
      assert.ok(menu.includes('(' + file.slice('ai-governance/tasks/'.length) + ')'));
  }
  assert.match(menu, /professional-software-engineering/);
  assert.match(menu, /排除用户扩展/);
  assert.doesNotMatch(menu, /code-color-compliance|code-spacing-simplicity/);
  const built = emit(target, [software]);
  assert.deepEqual(verify(target), built);
});

test('未知领域、正式目录和预览后换选领域均拒绝，未写入文件', (t) => {
  const target = fixture(t);
  assert.throws(() => plan(['unknown-domain'], target), /未知专业领域/);
  assert.throws(() => plan([], join(root, 'ai-docs', 'export')), /正式目录/);
  assert.throws(() => plan([], join(dirname(target), 'AI-Blueprint')), /正式目录/);
  assert.throws(() => build([software], target, plan([], target).record.snapshot), /预览后/);
  assert.throws(() => build([], target), /预览后/);
  assert.equal(existsSync(target), false);
});

test('非空目录拒绝写入，已有文件保持原样', (t) => {
  const target = fixture(t);
  mkdirSync(target);
  const { record } = plan([], target);
  const old = join(target, 'README.md');
  writeFileSync(old, 'original');
  assert.throws(() => build([], target, record.snapshot), /非空/);
  assert.equal(readFileSync(old, 'utf8'), 'original');
});

for (const [name, change, reason] of [
  ['混入额外文件', (p) => writeFileSync(join(p, 'other.txt'), 'extra'), /清单外文件/],
  ['新增空目录', (p) => mkdirSync(join(p, 'extra')), /空目录/],
  ['移走正式文件', (p) => renameSync(join(p, blueprint), join(p, 'backup.md')), /缺失/],
  ['修改正式文件', (p) => appendFileSync(join(p, index), 'changed'), /内容变化/],
  ['篡改交付说明', (p) => appendFileSync(join(p, 'manifest.md'), 'changed'), /清单内容/],
])
  test('读回复核发现' + name, (t) => {
    const target = fixture(t);
    emit(target);
    change(target);
    assert.throws(() => verify(target), reason);
  });

test('来源副本缺失依赖、错误锚点、交付身份和目录混入均在写入前拦截', (t) => {
  const target = fixture(t);
  const source = sourceCopy(target);
  const doc = join(source, blueprint),
    original = readFileSync(doc, 'utf8');
  for (const [text, reason] of [
    [original + '\n[test](missing.md)\n', /缺少依赖/],
    [original + '\n[test](#missing)\n', /锚点失效/],
    [original.replace('身份：原始蓝图', '身份：迁移蓝图'), /只能从原始/],
    [original + '\n- 蓝图迁移\n', /发行端操作/],
  ]) {
    writeFileSync(doc, text);
    assert.throws(() => plan([], target, source), reason);
  }
  writeFileSync(doc, original);
  writeFileSync(join(source, 'ai-blueprint', 'private.json'), '{}');
  assert.throws(() => plan([], target, source), /超出标准/);
  assert.equal(existsSync(target), false);
});
