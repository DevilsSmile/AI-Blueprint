// 随包提供。仅依赖 Node 内置模块，不读取项目治理配置，也不安装、删除发行文件。
import { createHash, randomUUID } from 'node:crypto';
import {
  lstatSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, parse, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseline = 'ai-docs/02-project/blueprint-baseline.json';
const blueprint = 'ai-blueprint/README.md';
const domainId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => hash(JSON.stringify(value));
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const key = path => path.normalize('NFC').toLowerCase();
const required = [blueprint, 'ai-manual/index.html', 'ai-cookbook/README.md',
  'ai-governance/tasks/README.md', 'ai-governance/cli.mjs', 'tools/workflow-map/generate.mjs'];

function ensure(ok, message) {
  if (!ok) throw new Error(message);
}

function validatePath(path) {
  ensure(typeof path === 'string' && path.split('/').every(name =>
    /^[\p{L}\p{N}_.-]+$/u.test(name) && !name.endsWith('.') &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)), '路径不安全 ' + path);
}

function official(path) {
  validatePath(path);
  ensure(/^(?:ai-(?:blueprint|manual|cookbook)\/|ai-governance\/(?:README\.md$|cli\.mjs$|\.gitignore$|src\/|docs\/|tests\/|tasks\/(?:README\.md$|general\/|professional-[^/]+\/))|tools\/workflow-map\/(?:README\.md$|generate\.mjs$|schema\.json$|templates\/))/.test(path),
    '超出发行范围 ' + path);
}

// 每一级均使用 lstat，避免通过符号链接、目录联接或非普通对象读取包外资料。
function stat(path) {
  const item = lstatSync(path, { throwIfNoEntry: false });
  if (item) ensure(!item.isSymbolicLink() && (item.isFile() || item.isDirectory()), '拒绝链接或特殊对象 ' + path);
  return item;
}

function directory(location) {
  let current = parse(location).root;
  for (const part of location.slice(current.length).split(sep)) {
    current = join(current, part);
    ensure(stat(current)?.isDirectory(), '目录不存在 ' + current);
  }
  return current;
}

function readLocal(root, path) {
  let current = root;
  for (const part of path.split('/')) {
    current = join(current, part);
    if (!stat(current)) return undefined;
  }
  ensure(stat(current).isFile(), '预期普通文件 ' + current);
  return readFileSync(current);
}

function validateDomains(ids) {
  ensure(Array.isArray(ids) && new Set(ids).size === ids.length &&
    ids.every(id => typeof id === 'string' && domainId.test(id)), '专业领域无效或重复');
}

export function snapshot(record) {
  return digest([record.version, record.identity, record.domains, record.files]);
}

// 包根启动页参与传输校验，只有正式交付文件参与项目比较。
export function readDelivery(location) {
  const dir = directory(resolve(location));
  // 先读清单，再枚举路径。误指定项目根目录或包内混入当地文件时，不读取额外文件内容。
  const manifest = readLocal(dir, 'manifest.md');
  ensure(manifest, '缺少交付清单');
  const files = new Map([['manifest.md', manifest]]);
  const paths = new Set(), seen = new Set();
  function walk(folder) {
    const names = readdirSync(join(dir, folder));
    ensure(names.length, '发现清单外空目录 ' + folder);
    for (const name of names) {
      const path = folder ? folder + '/' + name : name;
      validatePath(path);
      ensure(!seen.has(key(path)), '路径别名冲突 ' + path);
      seen.add(key(path));
      const full = join(dir, path);
      if (stat(full).isDirectory()) walk(path);
      else paths.add(path);
    }
  }
  const body = manifest.toString('utf8');
  const split = body.indexOf('```json\n');
  ensure(split > 0, '缺少交付清单或 JSON');
  const intro = body.slice(0, split);
  const end = body.lastIndexOf('\n```');
  ensure(end > split, '交付清单 JSON 不完整');
  const record = JSON.parse(body.slice(split + 8, end));
  ensure(record && Array.isArray(record.files) && Array.isArray(record.domains) &&
    typeof record.batch === 'string' && intro.includes('`' + record.batch + '`') &&
    record.summarySha256 === hash(intro) &&
    body === intro + '```json\n' + JSON.stringify(record, null, 2) + '\n```\n' &&
    record.snapshot === snapshot(record) && record.batch.endsWith('-' + record.snapshot.slice(0, 12)),
    '清单内容或快照不匹配');
  const ids = record.domains.map(d => d.id);
  validateDomains(ids);
  walk('');
  const expected = new Set(['manifest.md']);
  for (const {path, sha256, owner} of record.files) {
    if (path !== 'README.md') official(path);
    const domain = path.match(/^ai-cookbook\/([^/]+)\/|^ai-governance\/tasks\/professional-([^/]+)\/|^ai-manual\/guide\/examples\/(?!general\.js$)([^/]+)\.js$/);
    const id = domain?.slice(1).find(Boolean);
    const generated = ['README.md', 'ai-governance/tasks/README.md'].includes(path);
    ensure(id ? ids.includes(id) && owner === id : owner === (generated ? 'generated' : 'common'),
      '文件归属异常 ' + path);
    ensure(!expected.has(path), '清单路径重复 ' + path);
    expected.add(path);
    ensure(paths.has(path), '缺失 ' + path);
    const data = readFileSync(join(dir, path));
    ensure(hash(data) === sha256, '内容变化 ' + path);
    files.set(path, data);
  }
  ensure(paths.size === expected.size, '发现清单外文件');
  for (const path of ['README.md', ...required, ...ids.map(id => 'ai-cookbook/' + id + '/README.md')])
    ensure(files.has(path), '缺少交付内容 ' + path);
  const lines = files.get(blueprint).toString().split('\n');
  ensure(record.identity === '迁移蓝图' && lines[2] === '**蓝图身份：迁移蓝图**' &&
    lines[4] === '**蓝图版本：' + record.version + '**', '身份或版本不一致');
  ensure(files.get('README.md').toString().includes('请阅读 ' + basename(dir) + '/README.md'), '目录名称与启动说明不符');
  return {record, files};
}

function readBaseline(bytes) {
  if (!bytes) return null;
  const data = JSON.parse(bytes);
  ensure(data?.schemaVersion === 1 && typeof data.version === 'string' && data.version &&
    data.files && typeof data.files === 'object' && !Array.isArray(data.files), '基线格式错误');
  validateDomains(data.domains);
  const names = new Set();
  for (const [path, sha] of Object.entries(data.files)) {
    official(path);
    ensure(validHash(sha) && !names.has(key(path)), '基线指纹或路径异常 ' + path);
    names.add(key(path));
  }
  ensure(required.every(p => data.files[p]) && data.domains.every(id => data.files['ai-cookbook/' + id + '/README.md']),
    '基线缺少必要成员，先核实接收范围');
  return data;
}

export function classify(a, b, c) {
  if (!c) return !a ? 'localOnly' : !b ? 'retired' : b === a ? 'omitted' : 'omittedModified';
  if (!a) return !b ? 'added' : b === c ? 'present' : 'collision';
  if (!b) return a === c ? 'missing' : 'missingChanged';
  if (a === b) return b === c ? 'same' : 'updated';
  if (a === c) return 'custom';
  return b === c ? 'aligned' : 'conflict';
}

function localInventory(root) {
  const files = new Set();
  // 只看发行目录。保留项目配置、运行状态、项目巡检、私有数据及成品，不遍历整个项目。
  function walk(folder) {
    const full = join(root, folder);
    if (!stat(full)) return;
    ensure(stat(full).isDirectory(), '目录冲突 ' + folder);
    for (const name of readdirSync(full)) {
      const path = folder + '/' + name;
      if (folder === 'ai-governance/tasks' && !/^(general|professional-.+|README\.md)$/.test(name)) continue;
      if (folder === 'tools' && name !== 'workflow-map') continue;
      if (folder === 'tools/workflow-map' && ['index.html', 'data.json'].includes(name)) continue;
      if (folder === 'ai-governance' && !/^(src|tests|tasks|docs|cli\.mjs|README\.md|\.gitignore)$/.test(name)) continue;
      const entry = stat(join(root, path));
      if (entry.isDirectory()) walk(path);
      else files.add(path);
    }
  }
  for (const folder of ['ai-blueprint', 'ai-manual', 'ai-cookbook', 'ai-governance', 'tools']) walk(folder);
  return files;
}

function compare(root, current, existing) {
  const bytes = readLocal(root, baseline);
  const previous = readBaseline(bytes);
  const inventory = localInventory(root);
  const before = previous?.files ?? {};
  const known = new Set([...(previous?.domains ?? []), ...existing]);
  for (const path of [...inventory, ...Object.keys(before)]) {
    const id = path.match(/^ai-governance\/tasks\/professional-([^/]+)\/|^ai-manual\/guide\/examples\/(?!general\.js$)([^/]+)\.js$/)?.slice(1).find(Boolean);
    if (id) known.add(id);
  }
  const missing = [...known].filter(id => !current.domains.includes(id));
  const added = current.domains.filter(id => !previous?.domains.includes(id) && !existing.includes(id));
  const candidates = [...inventory].filter(p => /^ai-cookbook\/[^/]+\/README\.md$/.test(p))
    .map(p => p.split('/')[1]).filter(id => !known.has(id) && !current.domains.includes(id));
  const rows = [], counts = {}, moves = new Map();
  const paths = new Set([...Object.keys(before), ...Object.keys(current.files), ...inventory]);
  const names = new Map();
  for (const path of paths) {
    const alias = key(path);
    ensure(!names.has(alias), '核实路径别名或大小写变化 ' + names.get(alias) + ' / ' + path);
    names.set(alias, path);
  }
  for (const path of [...paths].sort()) {
    const a = before[path], c = current.files[path];
    const local = a || c ? readLocal(root, path) : undefined;
    const b = local && hash(local);
    // 缺少 A 时只报告现场，不能推断此前未接收或自行删除。
    let status = classify(a, b, c);
    if (!previous && c && b && b !== c) status = 'untrackedDifferent';
    if (!previous && c && !b && inventory.size) status = 'untrackedMissing';
    counts[status] = (counts[status] ?? 0) + 1;
    const row = {path, status, a, b, c};
    rows.push(row);
    if (a && !c) {
      if (!moves.has(a)) moves.set(a, []);
      moves.get(a).push(path);
    }
  }
  for (const row of rows) if (!row.a && moves.has(row.c)) row.movedFrom = moves.get(row.c);
  return {bytes, previous, missing, added, candidates, rows, counts};
}

function writeBaseline(root, previousBytes, current) {
  const target = join(root, baseline);
  directory(dirname(target));
  const content = JSON.stringify(current, null, 2) + '\n';
  readBaseline(Buffer.from(content));
  const temp = target + '.' + randomUUID() + '.part';
  writeFileSync(temp, content, {flag: 'wx'});
  try {
    const actual = readLocal(root, baseline);
    ensure(previousBytes ? previousBytes.equals(actual ?? Buffer.alloc(0)) : !actual, '基线已经变化，请重新检查');
    renameSync(temp, target);
  } finally {
    if (stat(temp)) unlinkSync(temp);
  }
}

const conflicts = new Set(['conflict', 'collision', 'missingChanged', 'missing', 'omittedModified', 'untrackedDifferent']);
const filters = ['--changed', '--conflicts', '--path', '--summary'];
const help = 'reception verify | compare | check | save  [--package 包目录]  除 verify 外须 --root 目标项目。' +
  'compare 可选 --summary / --changed / --conflicts / --path 相对路径。' +
  '已有领域可补充 --existing-domain ID，独立配方用 --local-recipe 目录名。check 和 save 可重复 --adapted 正式路径。save 须 --expect 检查指纹。';

function parseArgs(args) {
  const action = args[0], opts = {existing: [], adapted: [], privateRecipes: []};
  ensure(['verify', 'compare', 'check', 'save'].includes(action), help);
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (filters.includes(flag)) {
      ensure(action === 'compare' && !opts.filter, help);
      opts.filter = flag;
      if (flag !== '--path') continue;
    }
    const value = args[++i];
    ensure(value && !value.startsWith('--'), help);
    if (flag === '--package' && !opts.location) opts.location = resolve(value);
    else if (action === 'verify') throw new Error(help);
    else if (flag === '--root' && !opts.root) opts.root = resolve(value);
    else if (flag === '--existing-domain') opts.existing.push(value);
    else if (flag === '--local-recipe') opts.privateRecipes.push(value);
    else if (flag === '--path') opts.path = value;
    else if (flag === '--adapted' && ['check','save'].includes(action)) opts.adapted.push(value);
    else if (flag === '--expect' && action === 'save' && validHash(value) && !opts.expect) opts.expect = value;
    else throw new Error(help);
  }
  ensure(action === 'verify' || opts.root, help);
  ensure(action !== 'save' || opts.expect, help);
  validateDomains(opts.existing);
  opts.location ??= resolve(fileURLToPath(new URL('../../', import.meta.url)));
  return {action, ...opts};
}

export function reception(args) {
  const {action, location, root, existing, adapted, privateRecipes, expect, filter, path} = parseArgs(args);
  const {record} = readDelivery(location);
  const current = {schemaVersion: 1, version: record.version, domains: record.domains.map(d => d.id),
    files: Object.fromEntries(record.files.filter(f => f.path !== 'README.md').map(f => [f.path, f.sha256]))};
  const report = {action, version: current.version, domains: current.domains, batch: record.batch,
    assets: Object.keys(current.files).length};
  if (action === 'verify') return report;
  directory(root);
  const rel = relative(key(root), key(location));
  ensure(rel && !['ai-docs','ai-manual','ai-blueprint','ai-cookbook','ai-governance','tools','.git','.agents'].includes(rel.split(sep)[0])
    && !key(root).startsWith(key(location) + sep), '临时包与正式位置重叠');
  const {bytes, previous, missing, added, candidates, rows, counts} = compare(root, current, existing);
  const unknown = candidates.filter(id => !privateRecipes.includes(id));
  Object.assign(report, {previous: previous?.version ?? null, previousDomains: previous?.domains ?? null, counts, missingDomains: missing, addedDomains: added,
    reviewLocalRecipes: unknown, multipleDomains: current.domains.length > 1});
  if (missing.length) report.blocked = '缺少已接收领域，停止接收并取得完整包';
  if (unknown.length) report.blocked ??= '请核对旧领域与当地独立配方的归属';
  if (action === 'compare') {
    if (filter === '--path') {
      report.file = rows.find(r => r.path === path);
      ensure(report.file, '不在比较范围 ' + path);
    } else if (filter && filter !== '--summary') {
      report.files = rows.filter(r => filter === '--changed' ? r.status !== 'same' : conflicts.has(r.status))
        .map(({path, status, movedFrom}) => ({path, status, movedFrom}));
    }
    return report;
  }
  // 通用蓝图和手册必须与发行内容完全一致。当地导航、工具等差异须逐项明确。
  const core = p => /^(ai-blueprint|ai-manual)\//.test(p);
  for (const p of adapted) ensure(rows.some(r => r.path === p && !core(p) && r.b && r.c && r.b !== r.c),
    '无法豁免此文件 ' + p);
  const issues = rows.filter(r => r.c ? r.b !== r.c && !adapted.includes(r.path)
    : core(r.path) && r.status !== 'retired');
  if (issues.length) {
    report.blocked ??= '正式文件缺少、不一致或有旧版残留';
    report.issues = issues.map(r => r.path);
  }
  if (report.blocked) return report;
  // 只对刚核对过的交付、现场和原基线写入。任何变化均须重新 check。
  const token = digest([root, location, record.batch, record.snapshot, bytes && hash(bytes), rows, existing, privateRecipes, adapted]);
  if (action === 'check') return {...report, expect: token};
  ensure(token === expect, '检查后现场已变化，请重新执行 check');
  if (JSON.stringify(previous) !== JSON.stringify(current)) writeBaseline(root, bytes, current);
  return {...report, baseline};
}

export function main(args) {
  if (args[0] === '--help') { console.log(help); return 0; }
  const report = reception(args);
  console.log(JSON.stringify(report, null, 2));
  return report.blocked ? 1 : 0;
}
