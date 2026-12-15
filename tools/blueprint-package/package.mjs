import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, parse, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaration, references, headingIds } from '../../ai-governance/src/markdown.mjs';
import { compactManualCss, pagesFile, renderPages } from './manual.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const config = fileURLToPath(new URL('./config/', import.meta.url));
const blueprint = 'ai-blueprint/README.md';
const cookbook = 'ai-cookbook/README.md';
const manualCatalog = 'ai-manual/guide/catalog.js';
const manual = 'ai-manual/index.html';
const exampleFile = (id) => 'ai-manual/guide/examples/' + id + '.js';
const tasks = 'ai-governance/tasks/';
const map = 'tools/workflow-map/';
const sha = (input) => createHash('sha256').update(input).digest('hex');
const ensure = (condition, message) => {
  if (!condition) throw new Error(message);
};
const utf8 = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const readJson = (p) => JSON.parse(utf8(readFileSync(p)));
const common = readJson(join(config, 'common.json'));
export const commonCapabilities =
  '蓝图构建与升级、协作与会话、Git 管理、决策与文档治理、项目管家、Skill 适配、通用巡检、全景图和产品手册';
const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const mapFiles = [
  'README.md',
  'generate.mjs',
  'schema.json',
  'templates/panorama.html',
  'templates/example.json',
];

// 配置只能缩小发行范围。项目目录、发行器、运行数据和成品不属于合法来源。
function safeName(name) {
  ensure(
    /^[\p{L}\p{N}_.-]+$/u.test(name) &&
      !name.endsWith('.') &&
      !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name),
    '路径不安全 ' + name,
  );
}
function inspect(p) {
  const stat = lstatSync(p);
  ensure(!stat.isSymbolicLink() && (stat.isDirectory() || stat.isFile()), '不允许链接或特殊对象 ' + p);
  return stat;
}
export function domains() {
  const dir = join(config, 'domains');
  return readdirSync(dir)
    .sort()
    .filter((f) => f.endsWith('.json'))
    .map((file) => {
      const spec = readJson(join(dir, file));
      ensure(
        spec.id !== 'common' &&
          spec.id !== 'general' &&
          spec.id !== 'generated' &&
          idPattern.test(spec.id) &&
          file === spec.id + '.json' &&
          spec.name &&
          spec.description,
        '领域配置错误 ' + file,
      );
      return spec;
    });
}
function permitted(file, id) {
  if (id && file === exampleFile(id)) return true;
  if (id)
    return (
      (file.startsWith('ai-cookbook/' + id + '/') || file.startsWith(tasks + 'professional-' + id + '/')) &&
      file.endsWith('.md')
    );
  return (
    file === cookbook ||
    file === manual ||
    (file.startsWith('ai-manual/guide/') && common.required.includes(file)) ||
    mapFiles.some((f) => file === map + f) ||
    /^(?:ai-blueprint|ai-manual|ai-governance\/(?:docs|tasks\/general))\/.+\.md$/.test(file) ||
    /^ai-governance\/(?:README\.md|cli\.mjs|\.gitignore|(?:src|tests)\/.+\.mjs)$/.test(file)
  );
}
function collect(base, spec, domainExamples) {
  const files = new Set();
  function visit(file) {
    const stat = inspect(join(base, file));
    if (stat.isDirectory()) {
      for (const name of readdirSync(join(base, file)).sort()) {
        safeName(name);
        ensure(!name.startsWith('.'), '发行目录混入隐藏文件 ' + file + '/' + name);
        visit(file + '/' + name);
      }
    } else {
      // 通用手册递归收录，但专业示例只从对应领域配置进入。
      if (!spec.id && domainExamples.has(file)) return;
      ensure(permitted(file, spec.id), '超出标准发行范围 ' + file);
      files.add(file);
    }
  }
  for (const entry of spec.include) {
    const file = entry.replace(/\/$/, '');
    let current = base;
    for (const part of file.split('/')) {
      safeName(part);
      current = join(current, part);
      inspect(current);
    }
    ensure(inspect(current).isDirectory() === entry.endsWith('/'), '配置与文件类型不符 ' + entry);
    visit(file);
  }
  for (const required of spec.required) ensure(files.has(required), '缺少必需文件 ' + required);
  return [...files].sort();
}

// 目录数据在浏览器中由本地脚本加载。发行端只解析 JSON，不执行手册代码。
function parseCatalog(text) {
  const match = /^const catalog = (\{[\s\S]*\});$/.exec(text.trim());
  ensure(match, '手册目录数据格式错误');
  return JSON.parse(match[1]);
}

function convert(file, source, selected) {
  let s = source;
  if (file === 'ai-manual/guide/manual.css' || file === 'ai-manual/guide/diagram.css') {
    return compactManualCss(source);
  }
  if (file === manual) {
    return s.replace(/^ *<script defer src="guide\/examples\/([a-z0-9-]+)\.js"><\/script>\n/gm, (line, id) =>
      id === 'general' || selected.some((d) => d.id === id) ? line : '',
    );
  }
  if (file === manualCatalog) {
    const entries = parseCatalog(s);
    for (const path of Object.keys(entries)) {
      const domain =
        path.match(/^ai-cookbook\/([^/]+)\//)?.[1] ??
        path.match(/^ai-governance\/tasks\/professional-([^/]+)\//)?.[1];
      if (domain && !selected.some((item) => item.id === domain)) delete entries[path];
    }
    return 'const catalog = ' + JSON.stringify(entries) + ';\n';
  }
  if (file === 'ai-blueprint/decisions/architecture.md') s = s.replace('SourceProject 第三版', '原始项目第三版');
  if (file.startsWith('ai-governance/tests/')) s = s.replaceAll('SourceProject-', 'Blueprint-');
  if (file === blueprint) {
    ensure(/^\*\*蓝图身份：原始蓝图\*\*$/m.test(s), '只能从原始蓝图发行');
    s = s.replace(/^\*\*蓝图身份：原始蓝图\*\*$/m, '**蓝图身份：迁移蓝图**');
  }
  if (file === cookbook) {
    const rows = selected.map(
      (d) => '| [' + d.name + '](' + d.id + '/README.md) | ' + d.description + ' | 按项目条件采用 |',
    );
    ensure(s.includes('<!-- domain-index -->') && s.includes('<!-- /domain-index -->'), '缺少配方导航边界');
    s = s.replace(/<!-- domain-index -->[\s\S]*?<!-- \/domain-index -->/, () =>
      rows.length
        ? '| 领域 | 当前内容 | 状态与边界 |\n| --- | --- | --- |\n' + rows.join('\n')
        : '本批仅含公共能力，未附专业配方。',
    );
  }
  if (file.endsWith('.md')) {
    const meta = declaration(s, file);
    if (meta.status === 'valid' && meta.value.adoption.status === '已采用') {
      const data = meta.value;
      data.adoption = { status: '不适用', scope: '交付方法，目标项目独立决定采用及验证范围', evidence: [] };
      s = s.replace(
        /(```json\n)[\s\S]*?(\n```)/,
        (_, start, end) => start + JSON.stringify(data, null, 2) + end,
      );
    }
  }
  return s;
}

function taskIndex(files, selected) {
  const ids = new Set();
  const lines = [
    '# 项目巡检清单',
    '',
    '按[公共方法](../docs/inspection.md)读取对应配置。展示不执行，默认由用户发起只读巡检。初始化及升级复用目录结构核对。以下方法已随包提供。当地入口和条件核实后可按配置执行，项目适配和执行证据在当地维护。',
  ];
  for (const [dir, name] of [
    ['general', '通用巡检'],
    ...selected.map((d) => ['professional-' + d.id, d.name + '巡检']),
  ]) {
    const group = [...files.keys()].filter((p) => p.startsWith(tasks + dir + '/'));
    if (!group.length) continue;
    lines.push('', '## ' + name, '');
    for (const p of group.sort()) {
      const text = utf8(files.get(p));
      const id = text.match(/\b[A-Z][A-Z-]+-\d{3}\b/)?.[0];
      const title = text.match(/^# (.+)$/m)?.[1];
      ensure(id && title && !ids.has(id), '任务 ID 缺失或重复 ' + p);
      ids.add(id);
      const meta = declaration(text, p).value;
      ensure(meta?.responsibility && meta.scope, '缺少巡检用途或范围 ' + p);
      lines.push(
        '- [' + title + '](' + p.slice(tasks.length) + ') · ' + id,
        '  - ' + meta.responsibility + '。',
        '  - 范围为' + meta.scope + '。',
      );
    }
  }
  ensure(ids.size > 0, '通用巡检为空');
  return lines.join('\n') + '\n';
}

function startup(folder, version) {
  return `# 项目蓝图 ${version}

将整个 \`${folder}/\` 作为独立临时目录放在目标项目根目录下，保留项目已有文件。不要与旧包混放。新建会话并发送下面这句话。

> 请阅读 ${folder}/README.md，开始初始化。

AI 先核对同目录的[交付清单](manifest.md)、[蓝图身份](ai-blueprint/README.md#蓝图身份与修改)和目标已有记录，再按[初始化分流](ai-blueprint/initialization.md)按[接收方法](ai-blueprint/package-reception.md#3-目标项目接收与继续建设)继续“蓝图构建”。核对真实文件和清单指纹。先展示本次调整、正式去向与临时目录清理范围，按有效授权执行。不要把本页覆盖到项目 README。

完成后按[退出条件](ai-blueprint/package-reception.md#4-接收完成与临时包退出)检查独立接手、包外原版和剩余差异，在授权内仅删除本批临时目录。中断、混放或发现额外修改时保留现场。使用方法见[产品手册](ai-manual/README.md)。
`;
}

// 检查图表的声明、下钻目标和相邻行连线。公共包必须能完全脱离专业配方运行。
function checkDiagrams(files, entries) {
  const html = utf8(files.get(manual));
  const topics = new Map();
  for (const [path, bytes] of files) {
    if (!path.startsWith('ai-manual/guide/diagrams/')) continue;
    const match = /^diagrams\.([a-z]+) = (\{[\s\S]*\});$/.exec(utf8(bytes).trim());
    ensure(match && path.endsWith('/' + match[1] + '.js'), '流程图名称或数据错误 ' + path);
    ensure(html.includes('src="' + path.slice('ai-manual/'.length) + '"'), '手册未载入流程图 ' + path);
    topics.set(match[1], JSON.parse(match[2]));
  }
  ensure(topics.has('architecture') && topics.has('evolution'), '缺少流程图主入口');
  for (const [id, graph] of topics) {
    const rows = new Map();
    ensure(graph.title && graph.summary && graph.group && graph.rows.length, '流程图说明不完整 ' + id);
    graph.rows.forEach((row, index) => {
      ensure(row.length, '空白图层 ' + id);
      for (const n of row) {
        ensure(/^[a-z][a-z0-9-]*$/.test(n.id) && !rows.has(n.id), '流程节点标识错误 ' + id);
        ensure(
          n.path ? Object.hasOwn(entries, n.path) : n.title && n.note,
          '缺少流程节点说明 ' + id + '/' + n.id,
        );
        ensure(!n.open || topics.has(n.open), '子图不存在 ' + n.open);
        rows.set(n.id, index);
      }
    });
    const connected = new Set();
    for (const { from, to, type } of graph.edges) {
      const distance = rows.get(to) - rows.get(from);
      ensure(
        type === 'back' ? distance < 0 : Math.abs(distance) === 1,
        '流程图连线无效 ' + id + '/' + from + ' → ' + to,
      );
      connected.add(from);
      connected.add(to);
    }
    ensure(connected.size === rows.size, '有孤立流程节点 ' + id);
  }
}

function checkLibrary(files, entries) {
  const read = (path) => {
    ensure(files.has(path), '缺少手册内容 ' + path);
    return utf8(files.get(path));
  };
  const html = read(manual);
  ensure(read(pagesFile) === renderPages(read), '手册正文已变化，请重新生成离线指南');
  const scripts = [...html.matchAll(/<script defer src="(guide\/[^"]+)"><\/script>/g)].map(
    (m) => 'ai-manual/' + m[1],
  );
  const library = scripts.indexOf('ai-manual/guide/library.js');
  const general = scripts.indexOf(exampleFile('general'));
  ensure(
    general >= 0 &&
      scripts.includes(pagesFile) &&
      scripts.indexOf(pagesFile) < library &&
      scripts.indexOf('ai-manual/guide/app.js') > library,
    '手册脚本加载顺序错误',
  );
  const ids = new Set();
  for (const path of files.keys()) {
    if (!path.startsWith('ai-manual/guide/examples/')) continue;
    const source = read(path).trim();
    const init = 'const examples = {};\n';
    const base = path === exampleFile('general');
    ensure(source.startsWith(init) === base, '手册示例初始化错误 ' + path);
    const match = /^examples\["([a-z0-9-]+)"\] = (\[[\s\S]*\]);$/.exec(
      base ? source.slice(init.length) : source,
    );
    ensure(match && path === exampleFile(match[1]), '手册示例格式错误 ' + path);
    ensure(match[1] === 'general' || entries['ai-cookbook/' + match[1] + '/'], '缺少示例领域 ' + path);
    const items = JSON.parse(match[2]);
    const index = scripts.indexOf(path);
    ensure(
      items.length && index >= general && index < library && scripts.lastIndexOf(path) === index,
      '手册示例加载错误 ' + path,
    );
    for (const item of items) {
      ensure(
        typeof item.id === 'string' &&
          idPattern.test(item.id) &&
          !ids.has(item.id) &&
          [item.title, item.description, item.result].every(
            (s) => typeof s === 'string' && s.trim() && !s.includes('<'),
          ) &&
          Array.isArray(item.prompts) &&
          item.prompts.length &&
          item.prompts.every((s) => typeof s === 'string' && s.trim()),
        '手册示例缺项或重复 ' + path,
      );
      ensure(Object.hasOwn(entries, item.path), '示例关联节点失效 ' + item.path);
      ids.add(item.id);
    }
  }
  for (const id of ['project', 'workflow', 'inspect', 'upgrade'])
    ensure(ids.has(id), '指南缺少对应示例 ' + id);
}

// 复用治理框架的链接、声明与锚点解析。所有依据都必须能在本包中找到。
function checkContent(files) {
  const keys = new Set(),
    headings = new Map();
  let count = 0;
  function link(file, raw, absolute = false) {
    ensure(raw, '无法解析引用 ' + file);
    if (/^(?:https?:|mailto:)/i.test(raw)) return;
    const [part, anchor] = decodeURIComponent(raw).split('#');
    ensure(!/^(?:[a-z]+:|[\\/])/i.test(part), '引用绝对路径 ' + file + ' ' + raw);
    const target = part ? posix.normalize(posix.join(absolute ? '' : posix.dirname(file), part)) : file;
    ensure(files.has(target), file + ' 缺少依赖 ' + raw);
    if (anchor && target.endsWith('.md')) {
      if (!headings.has(target)) headings.set(target, headingIds(utf8(files.get(target))).ids);
      ensure(headings.get(target).has(anchor), file + ' 锚点失效 ' + raw);
    }
    count++;
  }
  for (const [file, bytes] of files) {
    const key = file.normalize('NFC').toLowerCase();
    ensure(!keys.has(key), '路径重复 ' + file);
    keys.add(key);
    const text = utf8(bytes);
    ensure(text.trim(), '空文件 ' + file);
    if (file.endsWith('.json')) JSON.parse(text);
    if (file === manual) {
      for (const [, dep] of text.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)) {
        ensure(dep.startsWith('guide/'), '手册依赖须随包提供 ' + dep);
        link(file, dep);
      }
    }
    if (file === manualCatalog) {
      const entries = parseCatalog(text);
      checkDiagrams(files, entries);
      checkLibrary(files, entries);
      for (const key of ['ai-blueprint/', 'ai-manual/', 'ai-cookbook/', 'ai-docs/', 'ai-governance/', map]) {
        ensure(Object.hasOwn(entries, key), '缺少手册入口 ' + key);
      }
      for (const [path, item] of Object.entries(entries)) {
        const parent = posix.dirname(path) + '/';
        if (parent !== './' && parent !== 'tools/')
          ensure(Object.hasOwn(entries, parent), '缺少手册上级目录 ' + path);
        ensure(item.title && item.what && item.example, '手册节点不完整 ' + path);
        if (item.related) ensure(Object.hasOwn(entries, item.related), '手册关联节点失效 ' + path);
        if (path.endsWith('.md') && !path.startsWith('ai-docs/')) link(file, path, true);
      }
    }
    if (file.endsWith('.mjs')) {
      for (const [, dep] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g))
        link(file, dep);
    }
    if (!file.endsWith('.md')) continue;
    ensure(
      !text.includes('tools/blueprint-package/') &&
        !/^(?:\|\s*|[-*]\s*|#+\s*)[`“*]*蓝图迁移(?:[`”*\s|]|$)/m.test(text),
      '包含发行端操作入口 ' + file,
    );
    ensure(!/(?:[A-Za-z]:[\\/](?!\/)|\/(?:Users|home)\/[^/\s]+\/)/.test(text), '含本机路径 ' + file);
    const meta = declaration(text, file);
    ensure(['valid', 'not-declared'].includes(meta.status), '声明错误 ' + file + ' ' + meta.errors);
    ensure(meta.value?.adoption.status !== '已采用', '保留了来源采用状态 ' + file);
    const result = references(text, meta, 10000);
    ensure(!result.truncated, '引用过多 ' + file);
    for (const r of result.refs) link(file, r.raw, r.rootRelative);
  }
  return count;
}

// 按实际交付字节计算版本快照。无需访问 .git，工作区未提交的发行文件同样纳入。
function manifest(record) {
  return `# 蓝图交付清单

- 来源为原始蓝图工作区快照，蓝图版本 ${record.version}，交付身份为迁移蓝图。
- 批次 \`${record.batch}\`，专业领域为${record.domains.map((d) => d.name).join('、') || '无（仅公共包）'}。
- 公共能力包含${commonCapabilities}。各领域共用公共文件。具体成员及交付位置见下方 \`files\`，按领域标识归属。
- 纯文档阅读无须安装。Git、会话和专业工作按当地环境启用。全景图和治理脚本需要 Node.js，统计和关系检查另需当地治理配置。巡检不自动调度。
- 副本转换包括蓝图身份、来源采用声明、来源项目名称、测试临时目录前缀、手册中的专业节点、专业导航和巡检入口。项目业务、项目巡检、配置与统计数据、全景图数据和成品、发行工具与配置均不交付。
- 仅授权交付所选资料。目标项目核对正式入口、已有决定与覆盖范围后再接收。保留可恢复的原版，按[接收基线](ai-blueprint/project-upgrade.md#2-接收基线与升级待办)记录。文件校验不能替代原版或当地验证。
- 本批核对文件范围、声明、引用与身份。SHA-256 按原始字节计算，清单自身除外。source 为转换前来源摘要，生成文件没有来源摘要。snapshot 标识本批内容，包含当时工作区实际修改。

\`\`\`json
${JSON.stringify(record, null, 2)}
\`\`\`
`;
}

function versionOf(files) {
  const lines = utf8(files.get(blueprint)).split('\n');
  ensure(lines[2] === '**蓝图身份：迁移蓝图**', '交付身份不正确');
  const version = lines[4]?.match(/^\*\*蓝图版本：([\w.-]+)\*\*$/)?.[1];
  ensure(version, '未找到蓝图版本');
  return version;
}
function snapshot(record) {
  return sha(JSON.stringify([record.version, record.identity, record.domains, record.files]));
}
function outputPath(location, writing) {
  ensure(location, '需要明确的独立输出目录');
  const target = resolve(location);
  safeName(basename(target));
  const first = relative(resolve(root), target).split(sep)[0].toLowerCase();
  const reserved = [
    '',
    '.git',
    '.agents',
    'tools',
    'ai-blueprint',
    'ai-manual',
    'ai-cookbook',
    'ai-docs',
    'ai-governance',
  ];
  ensure(
    !reserved.includes(first) && !reserved.includes(basename(target).toLowerCase()),
    '不能使用正式目录或其子目录',
  );
  let p = parse(target).root;
  for (const part of target.slice(p.length).split(sep)) {
    p = join(p, part);
    const stat = lstatSync(p, { throwIfNoEntry: false });
    if (stat) ensure(stat.isDirectory() && !stat.isSymbolicLink(), '输出路径不是独立目录 ' + p);
  }
  ensure(existsSync(dirname(target)), '请指定已有的父目录');
  if (writing && existsSync(target)) ensure(!readdirSync(target).length, '目标目录非空，不能混放批次');
  return target;
}

export function plan(ids, location, base = root) {
  ensure(Array.isArray(ids), '必须显式选择公共包或专业领域');
  const all = domains();
  const selected = all.filter((d) => ids.includes(d.id));
  ensure(selected.length === new Set(ids).size, '存在未知专业领域，请先查看 list');
  const target = outputPath(location, true);
  const files = new Map(),
    sources = new Map(),
    owners = new Map();
  const domainExamples = new Set(all.map((d) => exampleFile(d.id)));
  for (const spec of [common, ...selected]) {
    for (const file of collect(base, spec, domainExamples)) {
      if (files.has(file)) continue;
      const raw = readFileSync(join(base, file));
      const content = convert(file, utf8(raw).replaceAll('\r\n', '\n'), selected);
      files.set(file, Buffer.from(content));
      sources.set(file, sha(raw));
      owners.set(file, spec.id ?? 'common');
    }
  }
  for (const filename of mapFiles) ensure(files.has(map + filename), '全景图缺失 ' + filename);
  const version = versionOf(files);
  files.set(tasks + 'README.md', Buffer.from(taskIndex(files, selected)));
  files.set('README.md', Buffer.from(startup(basename(target), version)));
  const record = {
    version,
    identity: '迁移蓝图',
    domains: selected.map(({ id, name, description }) => ({ id, name, description })),
    files: [...files.keys()].sort().map((path) => ({
      path,
      owner: owners.get(path) ?? 'generated',
      ...(sources.has(path) ? { source: sources.get(path) } : {}),
      sha256: sha(files.get(path)),
    })),
  };
  record.snapshot = snapshot(record);
  record.batch = new Date().toISOString().replace(/[-:.]/g, '') + '-' + record.snapshot.slice(0, 12);
  files.set('manifest.md', Buffer.from(manifest(record)));
  const links = checkContent(files);
  return { target, files, record, links };
}

export function verify(location) {
  const dir = outputPath(location, false);
  const files = new Map();
  function walk(folder) {
    for (const name of readdirSync(join(dir, folder))) {
      safeName(name);
      const file = posix.join(folder, name),
        full = join(dir, file);
      if (inspect(full).isDirectory()) {
        ensure(readdirSync(full).length, '发现清单外空目录 ' + file);
        walk(file);
      } else files.set(file, readFileSync(full));
    }
  }
  walk('');
  ensure(files.has('manifest.md'), '缺少交付清单');
  const body = utf8(files.get('manifest.md'));
  const record = JSON.parse(body.match(/```json\n([\s\S]+?)\n```/)?.[1] ?? 'null');
  ensure(record && body === manifest(record) && record.snapshot === snapshot(record), '清单内容或快照不匹配');
  const expected = new Set(['manifest.md']);
  for (const item of record.files) {
    const { path, owner } = item;
    ensure(!expected.has(path), '清单路径重复 ' + path);
    expected.add(path);
    ensure(
      owner === 'generated'
        ? ['README.md', tasks + 'README.md'].includes(path)
        : permitted(path, owner === 'common' ? null : owner) &&
            (owner === 'common' || record.domains.some((d) => d.id === owner)),
      '文件不属于交付范围 ' + path,
    );
    ensure(files.has(path) && sha(files.get(path)) === item.sha256, '缺失或内容变化 ' + path);
  }
  ensure(files.size === expected.size, '发现清单外文件');
  for (const name of [...common.required, ...mapFiles.map((f) => map + f), cookbook])
    ensure(files.has(name), '缺少公共交付内容 ' + name);
  for (const { id } of record.domains) {
    ensure(idPattern.test(id) && files.has('ai-cookbook/' + id + '/README.md'), '专业资料缺失 ' + id);
  }
  ensure(record.identity === '迁移蓝图' && versionOf(files) === record.version, '身份或版本不一致');
  ensure(utf8(files.get('README.md')) === startup(basename(dir), record.version), '目录名称与启动说明不符');
  ensure(utf8(files.get(tasks + 'README.md')) === taskIndex(files, record.domains), '任务清单不一致');
  return { record, links: checkContent(files), target: dir };
}

export function build(ids, location, approved) {
  const { files, target, record } = plan(ids, location);
  ensure(approved === record.snapshot, '预览后交付内容已变化，请更新预览');
  if (!existsSync(target)) mkdirSync(target);
  // 只创建新文件，清单最后写入。中断时保留现场，不删除或覆盖现有资料。
  for (const [file, data] of files) {
    const full = join(target, file);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, data, { flag: 'wx' });
  }
  return verify(target);
}
