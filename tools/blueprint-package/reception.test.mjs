// 发行端隔离场景。只有测试夹具模拟 AI 的同步动作，接收命令本身不安装正式资料。
import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build, plan} from './package.mjs';
import {classify, reception} from '../../ai-governance/src/reception.mjs';

const anchor = 'ai-blueprint/README.md';
const base = 'ai-docs/02-project/blueprint-baseline.json';
const software = 'software-engineering';
function put(path, content) {
  mkdirSync(dirname(path), {recursive:true});
  writeFileSync(path, content);
}
function scenario(t, ids = []) {
  const root = mkdtempSync(join(tmpdir(), 'blueprint-receive-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const file = path => join(root, path);
  function pack(folder, domains) {
    const target = file(folder);
    const {record} = build(domains, target, plan(domains, target).record.snapshot);
    const run = (action, ...options) => reception([action, '--package', target, '--root', root, ...options]);
    function sync() {
      for (const {path} of record.files) if (path !== 'README.md') {
        mkdirSync(dirname(file(path)), {recursive:true});
        copyFileSync(join(target, path), file(path));
      }
    }
    return {target, record, run, sync};
  }
  function accept(pkg, ...opts) {
    const check = pkg.run('check', ...opts);
    assert.ok(check.expect, JSON.stringify(check));
    assert.equal(pkg.run('save', '--expect', check.expect, ...opts).baseline, base);
  }
  return {root, file, pack, accept, ...pack('Delivery', ids)};
}

test('三方相等、变动、当地缺失、撤销、位置冲突与独有对象', () => {
  const u = undefined;
  for (const [a,b,c,status] of [
    [1,1,1,'same'],[1,1,2,'updated'],[1,2,1,'custom'],[1,2,2,'aligned'],[1,2,3,'conflict'],
    [u,u,2,'added'],[u,1,1,'present'],[u,1,2,'collision'],[1,u,1,'missing'],[1,u,2,'missingChanged'],
    [1,1,u,'omitted'],[1,2,u,'omittedModified'],[1,u,u,'retired'],[u,1,u,'localOnly'],
  ]) assert.equal(classify(a,b,c),status);
});

test('在无 Git、无配置的目标独立接收，换包名不触发正式文件更新', async t => {
  const p = scenario(t);
  const cli = await import(pathToFileURL(join(p.target, 'ai-governance/cli.mjs')));
  assert.equal(await cli.main(['reception','verify']), 0);
  assert.equal(await cli.main(['reception','compare','--root',p.root]), 0);
  assert.deepEqual(readdirSync(p.root), ['Delivery']);
  assert.ok(p.run('check').blocked);
  assert.equal(existsSync(p.file(base)), false);
  p.sync();
  mkdirSync(dirname(p.file(base)), {recursive:true});
  p.accept(p);
  const saved = JSON.parse(readFileSync(p.file(base)));
  assert.deepEqual(Object.keys(saved), ['schemaVersion','version','domains','files']);
  assert.equal(Object.keys(saved.files).length, p.record.files.length-1);
  assert.equal(saved.files['README.md'], undefined);
  rmSync(p.target,{recursive:true});
  const next = p.pack('Another', []);
  assert.notEqual(next.record.snapshot, p.record.snapshot);
  assert.deepEqual(next.run('compare','--changed').files, []);
  assert.equal(next.run('compare').counts.same, next.record.files.length-1);
  assert.deepEqual(readdirSync(dirname(p.file(base))),['blueprint-baseline.json']);
});

test('缺基线只报现场，跨版本和同号变化可查，重命名仅作候选', t => {
  const p = scenario(t);
  const prev = p.file('ai-blueprint/old.md');
  put(p.file(anchor), 'old');
  assert.equal(p.run('compare','--path',anchor).file.status,'untrackedDifferent');
  p.sync();
  mkdirSync(dirname(p.file(base)), {recursive:true});
  p.accept(p);
  const data = JSON.parse(readFileSync(p.file(base)));
  data.files[anchor] = 'a'.repeat(64);
  put(p.file(base),JSON.stringify(data));
  assert.equal(p.run('compare','--path',anchor).file.status,'aligned');
  data.version = '0.1.0';
  const guide = 'ai-blueprint/project-upgrade.md';
  data.files['ai-blueprint/old.md'] = data.files[guide];
  delete data.files[guide];
  put(p.file(base),JSON.stringify(data));
  renameSync(p.file(guide),prev);
  assert.deepEqual(p.run('compare','--path',guide).file.movedFrom,['ai-blueprint/old.md']);
  assert.ok(p.run('check').blocked);
  renameSync(prev,p.file(guide));
  p.accept(p);
  assert.equal(JSON.parse(readFileSync(p.file(base))).version,p.record.version);
});

test('先公共后专业，反向拒绝降为公共，缺基线也要检查已接收领域', t => {
  const p = scenario(t);
  p.sync();
  mkdirSync(dirname(p.file(base)), {recursive:true});
  p.accept(p);
  const next = p.pack('Full', [software]);
  assert.deepEqual(next.run('compare').addedDomains,[software]);
  next.sync();
  p.accept(next);
  const saved = readFileSync(p.file(base));
  assert.deepEqual(p.run('compare').missingDomains,[software]);
  assert.ok(p.run('save','--expect','1'.repeat(64)).blocked);
  assert.deepEqual(readFileSync(p.file(base)),saved);
  rmSync(p.file(base));
  assert.ok(p.run('compare').blocked);
});

test('保护当地适配、用户扩展、旧图及未完成现场，禁止过期确认', t => {
  const p = scenario(t);
  p.sync();
  const nav = 'ai-governance/tasks/README.md';
  const original = 'tools/workflow-map/index.html';
  put(p.file(original), '旧图');
  put(p.file('ai-docs/03-local/note.md'), '当地资料');
  mkdirSync(dirname(p.file(base)), {recursive:true});
  p.accept(p);
  put(p.file(nav),'有当地巡检');
  assert.ok(p.run('check').blocked);
  const args = ['--adapted',nav];
  const {expect} = p.run('check', ...args);
  put(p.file(nav),'并行变化');
  assert.throws(()=>p.run('save','--expect',expect,...args),/现场已变化/);
  p.accept(p,...args);
  assert.equal(p.run('compare','--path',nav).file.status,'custom');
  put(p.file(anchor),'改写');
  assert.throws(()=>p.run('check','--adapted',anchor),/无法豁免/);
  assert.equal(readFileSync(p.file(original),'utf8'),'旧图');
  assert.equal(readFileSync(p.file('ai-docs/03-local/note.md'),'utf8'),'当地资料');
});

test('无效基线、路径穿越、包内额外文件或内容篡改均不得静默通过', t => {
  const p = scenario(t);
  put(p.file(base),'{}');
  assert.throws(()=>p.run('compare'),/基线/);
  put(p.file(base),JSON.stringify({schemaVersion:1,version:'1',domains:[],files:{'ai-blueprint/../x':'b'.repeat(64)}}));
  assert.throws(()=>p.run('compare'),/路径不安全/);
  put(join(p.target,'extra.md'),'私人笔记');
  assert.throws(()=>p.run('compare'),/清单外/);
  rmSync(join(p.target,'extra.md'));
  put(join(p.target,anchor),'unexpected');
  assert.throws(()=>p.run('compare'),/内容变化/);
});

test('独立配方必须核实，不能用当地配方选项绕过专业范围', t => {
  const p = scenario(t);
  put(p.file('ai-cookbook/notes/README.md'), '自建');
  assert.deepEqual(p.run('compare').reviewLocalRecipes, ['notes']);
  assert.equal(p.run('compare','--local-recipe','notes').blocked, undefined);
  const mismatch = p.run('compare','--existing-domain',software,'--local-recipe',software);
  assert.deepEqual(mismatch.missingDomains,[software]);
  assert.ok(mismatch.blocked);
  assert.throws(() => p.run('compare','--changed','--path',anchor), /reception/);
  assert.throws(() => p.run('save'), /expect/);
  assert.throws(() => reception(['compare','--package',p.target,'--root',p.target]), /重叠/);
  assert.ok(p.record.files.some(f => f.path.endsWith('/workflow-map-consistency.md')));
  assert.match(readFileSync(join(p.target,'ai-governance/tasks/README.md'),'utf8'), /FLOW-MAP-001/);
});

test('专业项目的一份当地变更只返回该条，升级前后的清单不含图和用户资料', t => {
  const p = scenario(t,[software]);
  p.sync();
  mkdirSync(dirname(p.file(base)), {recursive:true});
  p.accept(p);
  const path = 'ai-governance/tasks/README.md';
  put(p.file(path),'当地定制');
  put(p.file('tools/workflow-map/data.json'),'{}');
  put(p.file('ai-governance/tasks/project/mine.md'),'项目巡检');
  const summary = p.run('compare');
  assert.equal(summary.files, undefined);
  assert.equal(summary.counts.same, summary.assets - 1);
  assert.deepEqual(p.run('compare','--changed').files,[{path,status:'custom',movedFrom:undefined}]);
  assert.deepEqual(p.run('compare','--conflicts').files,[]);
  assert.ok(!Object.hasOwn(JSON.parse(readFileSync(p.file(base))).files,'tools/workflow-map/data.json'));
});

test('旧手册及当地修改先列差异，不能借换版删除或让旧文件混入新基线', t => {
  const p = scenario(t);
  p.sync();
  mkdirSync(dirname(p.file(base)), {recursive:true});
  p.accept(p);
  const old = JSON.parse(readFileSync(p.file(base)));
  old.version = '1.1.0';
  const path = 'ai-manual/index.html';
  const privateFile = 'ai-manual/local.md';
  old.files[path] = createHash('sha256').update('old').digest('hex');
  put(p.file(base), JSON.stringify(old));
  put(p.file(path), 'old');
  assert.equal(p.run('compare','--path',path).file.status, 'omitted');
  put(p.file(path), 'custom');
  put(p.file(privateFile), 'local');
  assert.equal(p.run('compare','--path',path).file.status, 'omittedModified');
  assert.equal(p.run('compare','--path',privateFile).file.status, 'localOnly');
  assert.ok(p.run('check').blocked);
  assert.throws(() => p.run('check','--adapted',path), /无法豁免/);
  assert.equal(readFileSync(p.file(path),'utf8'), 'custom');
  assert.deepEqual(JSON.parse(readFileSync(p.file(base))), old);
  renameSync(p.file('ai-manual'), p.file('preserved'));
  assert.equal(p.run('compare','--path',path).file.status, 'retired');
  p.accept(p);
  assert.ok(!JSON.parse(readFileSync(p.file(base))).files[path]);
  assert.equal(readFileSync(p.file('preserved/local.md'),'utf8'), 'local');
});
