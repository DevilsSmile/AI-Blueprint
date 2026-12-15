import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, validate } from './generate.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const sample = () => JSON.parse(read('templates/example.json'));
const slot = /(<script id="data" type="application\/json">)([^<]*)(<\/script>)/;

test('相同数据可重复生成，只有 JSON 区域发生变化', () => {
  const data = sample();
  const copy = structuredClone(data);
  const {html} = generate(data);
  assert.equal(generate(data).html, html);
  assert.deepEqual(data, copy);
  assert.equal(html.replace(slot, '$1{}$3'), read('templates/panorama.html'));
  assert.deepEqual(JSON.parse(html.match(slot)[2]), data);
});

test('特殊文本只作为数据嵌入，不能提前结束数据块', () => {
  const data = sample();
  data.nodes[0].what = '</script><b>"示例"</b> $& $1';
  const {html} = generate(data);
  assert.deepEqual(JSON.parse(html.match(slot)[2]), data);
  assert.equal(html.replace(slot, '$1{}$3'), read('templates/panorama.html'));
});

for (const [name, change, error] of [
  ['未定义字段', d => { d.nodes[0].style = 'red'; }, /不允许字段/],
  ['缺少交接条件', d => { delete d.edges[0].when; }, /缺少 when/],
  ['重复标识', d => { d.edges[0].id = d.nodes[0].id; }, /重复/],
  ['缺少节点', d => { d.edges[0].to = 'absent'; }, /找不到节点/],
  ['伪造状态', d => { d.nodes[0].levels = [0, 1, 2]; }, /缺少 proof/],
  ['缺少依据', d => { d.nodes[0].refs = ['missing']; }, /缺少依据/],
  ['缺少交接', d => { d.edges.shift(); }, /需要唯一交接/],
  ['非法标识', d => { d.nodes[0].id = 'x"'; }, /格式错误/],
  ['三路分支', d => { d.nodes[0].columns[1] = ['a','b','c']; }, /长度/],
  ['父子循环', d => { d.nodes[1].items = [d.nodes[0].id]; }, /父子循环/],
  ['失联节点', d => { d.nodes.push({...d.nodes[1], id:'alone'}); }, /没有入口/],
  ['跨区跳转无入口', d => { d.edges.push({...d.edges[0],id:'orphan',kind:'jump'}); }, /没有展示入口/],
]) {
  test('拦截' + name, () => {
    const data = sample();
    change(data);
    assert.throws(() => generate(data), error);
  });
}

test('独立工作不要求虚构交接，长文案仅提示', () => {
  const data = sample();
  const node = data.nodes[1];
  node.name = '这是一个名称比较长的独立工作';
  data.sections = [{name:'编辑', items:[node.id]}];
  data.nodes = [node];
  data.edges = [];
  assert.equal(validate(data).length, 1);
});
