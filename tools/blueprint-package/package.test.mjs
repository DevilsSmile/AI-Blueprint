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
import { compactManualCss } from './manual.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const software = 'software-engineering';
const blueprint = 'ai-blueprint/README.md';
const index = 'ai-governance/tasks/README.md';
const guideCatalog = 'ai-manual/guide/catalog.js';

test('手册样式压缩保留后代选择器、计算式、引号内容和行内注释', () => {
  const css = [
    '/* 独立注释 */',
    '.card :hover, .card a {',
    '  width: calc(100% - 2px);',
    '  content: "  a, b: /* 保留 */  ";',
    "  font-family: 'A  B', sans-serif;",
    '  margin: 0/**/ 1px;',
    '}',
  ].join('\n');
  assert.equal(
    compactManualCss(css),
    '.card :hover, .card a{width:calc(100% - 2px);content:"  a, b: /* 保留 */  ";font-family:\'A  B\', sans-serif;margin:0/**/ 1px;}\n',
  );
});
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
    'ai-manual/README.md',
    'ai-manual/index.html',
    'ai-manual/guide/pages.js',
    'ai-manual/guide/examples/general.js',
    'ai-manual/guide/manual.css',
    'ai-manual/guide/app.js',
    guideCatalog,
    'ai-governance/cli.mjs',
    'ai-governance/tasks/general/directory-structure.md',
    'tools/workflow-map/generate.mjs',
    'tools/workflow-map/schema.json',
    'tools/workflow-map/templates/panorama.html',
    'tools/workflow-map/templates/example.json',
  ])
    assert.ok(files.has(file), file);
  assert.match(files.get('ai-cookbook/README.md').toString(), /未附专业配方/);
  assert.doesNotMatch(files.get(guideCatalog).toString(), /software-engineering/);
  assert.doesNotMatch(files.get('ai-manual/index.html').toString(), /software-engineering/);
  assert.ok(!files.has('ai-manual/guide/examples/software-engineering.js'));
  assert.ok(!files.has('ai-manual/architecture.html'));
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
    assert.match(files.get(guideCatalog).toString(), /ai-blueprint\/skill-adaptation\.md/);
    assert.match(files.get('ai-manual/advanced-usage.md').toString(), /Skill 适配/);
    for (const file of files.keys()) assert.doesNotMatch(file, /(^|\/)SKILL\.md$/i);
  }
});

test('同一领域选择去重，专业导航与实际巡检相符，构建后能独立复核', (t) => {
  const target = fixture(t);
  const one = plan([software], target),
    twice = plan([software, software], target);
  assert.equal(one.record.snapshot, twice.record.snapshot);
  assert.equal(twice.record.domains.length, 1);
  const guide = 'ai-manual/index.html';
  const examples = 'ai-manual/guide/examples/software-engineering.js';
  assert.equal(one.record.files.find((f) => f.path === examples)?.owner, software);
  assert.match(one.files.get(examples).toString(), /代码审查/);
  assert.equal(
    one.files.get(guide).toString(),
    readFileSync(join(root, guide), 'utf8').replaceAll('\r\n', '\n'),
  );
  assert.match(one.files.get(guideCatalog).toString(), /ai-cookbook\/software-engineering\/design\.md/);
  assert.match(one.files.get(guideCatalog).toString(), /professional-software-engineering/);
  assert.match(one.files.get('ai-cookbook/README.md').toString(), /software-engineering\/README.md/);
  assert.ok(one.files.has('ai-cookbook/software-engineering/decisions.md'));
  const menu = one.files.get(index).toString();
  for (const file of one.files.keys()) {
    if (file.startsWith('ai-governance/tasks/') && file !== index)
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
  const source = join(dirname(target), 'source');
  const { record } = plan([], target);
  for (const item of record.files.filter((f) => f.source)) {
    const dest = join(source, item.path);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(root, item.path), dest);
  }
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
  const guide = join(source, guideCatalog);
  const content = readFileSync(guide, 'utf8');
  writeFileSync(guide, content.replace('"related": "tools/workflow-map/"', '"related": "missing/"'));
  assert.throws(() => plan([], target, source), /手册关联节点失效/);
  writeFileSync(guide, content);
  const daily = join(source, 'ai-manual/daily-use.md');
  const before = readFileSync(daily, 'utf8');
  appendFileSync(daily, '\n正文已更新。\n');
  assert.throws(() => plan([], target, source), /重新生成离线指南/);
  writeFileSync(daily, before);
  const general = join(source, 'ai-manual/guide/examples/general.js');
  const examples = readFileSync(general, 'utf8');
  writeFileSync(general, examples.replace('ai-blueprint/project-steward.md', 'missing.md'));
  assert.throws(() => plan([], target, source), /示例关联节点失效/);
  writeFileSync(general, examples);
  const diagram = join(source, 'ai-manual/guide/diagrams/blueprint.js');
  const data = readFileSync(diagram, 'utf8');
  for (const [key, reason] of [
    ['to', /流程图连线无效/],
    ['open', /子图不存在/],
    ['path', /缺少流程节点说明/],
  ]) {
    writeFileSync(diagram, data.replace(new RegExp('"' + key + '": "[^"]+"'), '"' + key + '": "missing"'));
    assert.throws(() => plan([], target, source), reason);
  }
  writeFileSync(diagram, data);
  writeFileSync(join(source, 'ai-blueprint', 'private.json'), '{}');
  assert.throws(() => plan([], target, source), /超出标准/);
  assert.equal(existsSync(target), false);
});
