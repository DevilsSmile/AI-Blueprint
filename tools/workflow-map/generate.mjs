// 只依赖 Node 内置模块。生成和检查共用同一份模板、数据契约与关系检查。
import { readFileSync, writeFileSync, existsSync, lstatSync, renameSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const here = name => fileURLToPath(new URL(name, import.meta.url));
const read = name => readFileSync(here(name), 'utf8').replaceAll('\r\n', '\n');
const schema = JSON.parse(read('schema.json'));
const template = read('templates/panorama.html');
const slot = '<script id="data" type="application/json">';
const marker = slot + '{}</script>';
// 正式版式调整并验收后才更新指纹。统一换行，兼容 Windows 检出。
const templateHash = 'dd90fac25626f2373953e9e1c4cba5808a2c526798a2ad42e02254ae938cba6b';

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

// 仅实现本工具 schema.json 使用的约束，避免要求目标项目安装校验库。
function check(value, rule, path) {
  if (rule.$ref) return check(value, schema.definitions[rule.$ref.split('/').at(-1)], path);
  if (rule.oneOf) {
    // 这两种联合类型的分支均以字符串 ID 和另一种结构区分。
    return check(value, rule.oneOf[typeof value === 'string' ? 0 : 1], path);
  }
  if (rule.enum) {
    requireThat(rule.enum.includes(value), path + ' 取值不在允许范围');
    return;
  }
  switch (rule.type) {
    case 'object': {
      requireThat(value && typeof value === 'object' && !Array.isArray(value), path + ' 应为对象');
      const fields = rule.properties ?? {};
      for (const key of rule.required ?? []) requireThat(Object.hasOwn(value, key), path + ' 缺少 ' + key);
      for (const [key, item] of Object.entries(value)) {
        if (rule.propertyNames) check(key, rule.propertyNames, path + '.' + key);
        const child = Object.hasOwn(fields, key) ? fields[key] : rule.additionalProperties;
        requireThat(child, path + ' 不允许字段 ' + key);
        check(item, child, path + '.' + key);
        for (const other of Object.hasOwn(rule.dependencies ?? {}, key) ? rule.dependencies[key] : []) {
          requireThat(Object.hasOwn(value, other), path + '.' + key + ' 缺少 ' + other);
        }
      }
      break;
    }
    case 'array':
      requireThat(Array.isArray(value) && value.length >= rule.minItems &&
        value.length <= (rule.maxItems ?? Infinity), path + ' 数组类型或长度不符');
      if (rule.uniqueItems) requireThat(new Set(value).size === value.length, path + ' 存在重复项');
      value.forEach((item, i) => check(item, rule.items, path + '[' + i + ']'));
      break;
    case 'string':
      requireThat(typeof value === 'string' && new RegExp(rule.pattern).test(value), path + ' 为空或格式错误');
      break;
    case 'integer':
      requireThat(Number.isInteger(value) && value >= rule.minimum, path + ' 需要正整数');
      break;
    case 'boolean':
      requireThat(typeof value === 'boolean', path + ' 需要布尔值');
      break;
    default: throw new Error('无法校验 ' + path);
  }
}

function index(items) {
  const map = new Map();
  for (const item of items) {
    requireThat(!map.has(item.id), '标识重复 ' + item.id);
    map.set(item.id, item);
  }
  return map;
}

function checkFlow(id, columns, edges, drawn) {
  const nodes = columns.flat();
  const fork = columns.findIndex(Array.isArray);
  const branched = fork >= 0;
  requireThat(new Set(nodes).size === nodes.length, id + ' 重复放置节点');
  requireThat(!branched || (fork > 0 && fork >= columns.length - 2 &&
    columns.filter(Array.isArray).length === 1), id + ' 请把多重分支拆为子流程');
  const local = edges.filter(e => e.kind !== 'jump' && nodes.includes(e.from) && nodes.includes(e.to));
  const back = local.filter(e => e.kind === 'back');
  requireThat(back.length <= (branched ? 0 : 1), id + ' 该结构无法放置这些返回线');
  for (const e of back) {
    requireThat(nodes.indexOf(e.from) > nodes.indexOf(e.to), e.id + ' 返回方向错误');
    drawn.add(e.id);
  }
  for (let i = 1; i < columns.length; i++) {
    for (const from of [columns[i - 1]].flat()) {
      for (const to of [columns[i]].flat()) {
        const step = local.filter(e => e.from === from && e.to === to && e.kind !== 'back');
        requireThat(step.length === 1, id + ' 需要唯一交接 ' + from + ' → ' + to);
        drawn.add(step[0].id);
      }
    }
  }
}

export function validate(data) {
  check(data, schema, 'data');
  const nodes = index(data.nodes);
  const edges = index(data.edges);
  const warnings = [];
  const drawn = new Set();
  const jump = new Set();
  const roots = new Set();
  const sections = new Set();
  const children = new Map();
  const node = id => requireThat(nodes.has(id), '找不到节点 ' + id);
  const link = id => {
    requireThat(edges.has(id), '找不到交接 ' + id);
    jump.add(id);
  };
  for (const obj of [...nodes.values(), ...edges.values()]) {
    for (const key of [...obj.refs, ...(obj.proofRefs ?? [])]) {
      requireThat(Object.hasOwn(data.sources, key), obj.id + ' 缺少依据 ' + key);
    }
  }
  for (const e of edges.values()) {
    node(e.from);
    node(e.to);
    requireThat(e.from !== e.to && !nodes.has(e.id), e.id + ' 自连或标识重复');
    if (e.short.length > 5) warnings.push(e.id + ' 交接标签建议不超过 5 字');
  }
  for (const s of data.sections) {
    const ids = typeof s === 'string' ? [s] : s.items;
    for (const id of ids) {
      node(id);
      requireThat(!roots.has(id), '首页重复分区或入口 ' + id);
      roots.add(id);
    }
    if (typeof s === 'string') {
      sections.add(s);
      requireThat(nodes.get(s).columns, s + ' 首页流程缺少 columns');
    }
  }
  for (const x of nodes.values()) {
    const {id, columns, overview, items, actions} = x;
    requireThat(!(columns && items), id + ' 流程与独立列表不能混用');
    requireThat(sections.has(id) || !(overview || actions || x.sectionName || x.tag), id + ' 仅首页流程可设分区属性');
    const list = [...(columns ?? []).flat(), ...(overview ?? []).flat(), ...(items ?? [])];
    list.forEach(node);
    children.set(id, list);
    for (const flow of [columns, overview]) if (flow) checkFlow(id, flow, data.edges, drawn);
    x.related?.forEach(node);
    x.links?.forEach(link);
    actions?.forEach(a => link(a.edge));
    if (x.name.length > 7 || (x.compact ?? x.short).length > 12) warnings.push(id + ' 标题或短说明较长，请检查窄屏');
  }

  // 反馈线可回退，包含关系必须无环。弱关联和交接跳转不算父子关系。
  const done = new Set();
  const stack = new Set();
  function visit(id) {
    requireThat(!stack.has(id), id + ' 父子循环');
    if (done.has(id)) return;
    stack.add(id);
    children.get(id).forEach(visit);
    stack.delete(id);
    done.add(id);
  }
  nodes.forEach(x => visit(x.id));
  for (const e of edges.values()) {
    requireThat(e.kind === 'jump' ? jump.has(e.id) : drawn.has(e.id), '交接没有展示入口 ' + e.id);
  }
  // 只从可见入口扩展，不能用一组相互引用的孤岛冒充已接入。
  const reachable = new Set(roots);
  for (const id of reachable) {
    const x = nodes.get(id);
    for (const child of [...children.get(id), ...(x.related ?? [])]) reachable.add(child);
    for (const key of [...(x.links ?? []), ...(x.actions ?? []).map(a => a.edge)]) {
      reachable.add(edges.get(key).from);
      reachable.add(edges.get(key).to);
    }
  }
  for (const id of nodes.keys()) requireThat(reachable.has(id), '节点没有入口 ' + id);
  return warnings;
}

export function generate(data) {
  const warnings = validate(data);
  requireThat(template.split(slot).length === 2 && template.includes(marker), '模板需要唯一的空数据槽');
  requireThat(createHash('sha256').update(template).digest('hex') === templateHash, '模板与已确认版式不符，请恢复配套模板');
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  const html = template.replace(marker, () => slot + json + '</script>');
  return { html, warnings };
}

function main(args) {
  requireThat(!args.length || (args.length === 1 && args[0] === '--check'), '用法：node generate.mjs [--check]');
  const data = JSON.parse(read('data.json'));
  const {html, warnings} = generate(data);
  for (const message of warnings) console.warn('提示：' + message);
  const target = here('index.html');
  if (args.length) {
    requireThat(read('index.html') === html, '成品与当前模板或数据不符，请重新生成');
  } else {
    if (existsSync(target)) {
      requireThat(lstatSync(target).isFile(), '目标位置不是普通文件，已保留原文件');
      const previous = read('index.html');
      requireThat(previous.includes('<title>工作流全景图</title>') && previous.includes(slot),
        '目标位置不是标准全景图，已保留原文件，请先确认旧资料的处理方式');
    }
    const temp = target + '.' + randomUUID() + '.part';
    try {
      writeFileSync(temp, html, {flag: 'wx'});
      renameSync(temp, target);
    } finally {
      if (existsSync(temp)) unlinkSync(temp);
    }
  }
  console.log((args.length ? '校验通过' : '已生成 index.html') + '，' + data.nodes.length + ' 个节点，' + data.edges.length + ' 条交接');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error('全景图未完成：' + error.message);
    process.exitCode = 1;
  }
}
