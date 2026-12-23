import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, parse, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { declaration, references, headingIds } from '../../ai-governance/src/markdown.mjs';
import { readDelivery, snapshot } from '../../ai-governance/src/reception.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const config = fileURLToPath(new URL('./config/', import.meta.url));
const blueprint = 'ai-blueprint/README.md';
const cookbook = 'ai-cookbook/README.md';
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
  '蓝图构建与升级、协作与会话、Git 管理、决策与文档治理、项目管家、Skill 适配、通用巡检、全景图、工作流源图和按需引导';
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
  if (id)
    return (
      (file.startsWith('ai-cookbook/' + id + '/') || file.startsWith(tasks + 'professional-' + id + '/')) &&
      /\.(?:md|mmd)$/.test(file)
    );
  return (
    file === cookbook ||
    mapFiles.some((f) => file === map + f) ||
    /^(?:ai-blueprint|ai-governance\/(?:docs|tasks\/general))\/.+\.(?:md|mmd)$/.test(file) ||
    /^ai-governance\/(?:README\.md|cli\.mjs|\.gitignore|(?:src|tests)\/.+\.mjs)$/.test(file)
  );
}
function collect(base, spec) {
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

function convert(file, source, selected) {
  let s = source;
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
    const group = [...files.keys()].filter((p) => p.startsWith(tasks + dir + '/') && p.endsWith('.md'));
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

确认包来源可信后，有 Node.js 时在目标项目根目录运行 \`node ${folder}/ai-governance/cli.mjs reception compare --root .\`，先看摘要。缺少已接收领域时停止并索取完整包。无 Node.js 时按[升级方法](ai-blueprint/project-upgrade.md)核对。

AI 先核对同目录的[交付清单](manifest.md)、[蓝图身份](ai-blueprint/README.md#蓝图身份与修改)和目标已有记录，再根据[初始化分流](ai-blueprint/initialization.md)和[接收方法](ai-blueprint/package-reception.md#3-目标项目接收与继续建设)继续“蓝图构建”。核对真实文件和清单指纹。先展示本次调整、正式去向与临时目录清理范围，按有效授权执行。不要把本页覆盖到项目 README。

完成后按[退出条件](ai-blueprint/package-reception.md#4-接收完成与临时包退出)检查独立接手、当前指纹基线和剩余差异，在授权内仅删除本批临时目录。中断、混放或发现额外修改时保留现场。

只想了解用法时，请告诉 AI 你手头的材料和期望结果。AI 按[用户引导](ai-blueprint/user-guidance.md)和[任务索引](ai-blueprint/README.md#按任务读源图)解释可行做法与限制，仅咨询时不启动接收或执行。
`;
}

// 只检查独立源图中明确声明的路径，不解释普通连线、布局或执行语义。
function checkDiagramRefs(file, text, link) {
  function documentRefs(value) {
    for (const ref of value.split('、')) {
      const path = ref.trim().split(/\s+§/)[0];
      ensure(/^[^:%#\\]+\.md(?:#[^#]+)?$/.test(path), file + ' 正文引用无效 ' + ref);
      link(file, path);
    }
  }
  for (const line of text.split('\n')) {
    const note = line.trim().match(/^%%\s+(.+)$/)?.[1];
    if (!note) continue;
    if (/^正文(?:\s|$)/.test(note)) {
      documentRefs(note.slice(2).trim());
      continue;
    }
    const fields = note.split('|').map((s) => s.trim());
    const key = fields[0];
    if (/^连接\s+/.test(key) && key !== '连接 ID') {
      ensure(fields.length === 6, file + ' 连接说明格式错误 ' + key);
      if (fields[5] !== '-') documentRefs(fields[5]);
    } else if (fields.length > 1 && /^[A-Za-z][\w-]*$/.test(key)) {
      ensure(fields.length === 6 && fields[2], file + ' 节点说明格式错误 ' + key);
      const child = fields[2];
      if (child === '-') continue;
      ensure(!/[:%#\\]/.test(child), file + ' 子图路径无效 ' + child);
      link(file, child.endsWith('.mmd') ? child : child + '.mmd');
    }
  }
}

// 复用治理框架的链接、声明与锚点解析。所有依据都必须能在本包中找到。
function checkContent(files, record, onLink) {
  const owners = new Map(record.files.map(({ path, owner }) => [path, owner]));
  const keys = new Set(),
    headings = new Map();
  let count = 0;
  function link(file, raw, absolute = false) {
    ensure(raw, '无法解析引用 ' + file);
    if (!file.endsWith('.mmd') && /^(?:https?:|mailto:)/i.test(raw)) return;
    const [part, anchor] = decodeURIComponent(raw).split('#');
    ensure(!/^(?:[a-z]+:|[\\/])/i.test(part), '引用绝对路径 ' + file + ' ' + raw);
    const target = part ? posix.normalize(posix.join(absolute ? '' : posix.dirname(file), part)) : file;
    ensure(files.has(target), file + ' 缺少依赖 ' + raw);
    if (file.endsWith('.mmd') || target.endsWith('.mmd')) {
      ensure(owners.get(target) === 'common' || owners.get(target) === owners.get(file),
        file + ' 源图依赖越过领域边界 ' + raw);
    }
    if (anchor && target.endsWith('.md')) {
      if (!headings.has(target)) headings.set(target, headingIds(utf8(files.get(target))).ids);
      ensure(headings.get(target).has(anchor), file + ' 锚点失效 ' + raw);
    }
    onLink?.(file, target);
    count++;
  }
  for (const [file, bytes] of files) {
    const key = file.normalize('NFC').toLowerCase();
    ensure(!keys.has(key), '路径重复 ' + file);
    keys.add(key);
    const text = utf8(bytes);
    ensure(text.trim(), '空文件 ' + file);
    if (file.endsWith('.json')) JSON.parse(text);
    if (file.endsWith('.mjs')) {
      for (const [, dep] of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g))
        link(file, dep);
    }
    if (!/\.(?:md|mmd)$/.test(file)) continue;
    ensure(
      !text.includes('tools/blueprint-package/') &&
        !/^(?:\|\s*|[-*]\s*|#+\s*)[`“*]*蓝图迁移(?:[`”*\s|]|$)/m.test(text),
      '包含发行端操作入口 ' + file,
    );
    ensure(!/(?:[A-Za-z]:[\\/](?!\/)|\/(?:Users|home)\/[^/\s]+\/)/.test(text), '含本机路径 ' + file);
    if (file.endsWith('.mmd')) {
      checkDiagramRefs(file, text, link);
      continue;
    }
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
  const sections = [
    ['ai-blueprint', '通用方法'], ['ai-cookbook', '配方与导航'],
    ['ai-governance', '治理工具和巡检'], ['tools/workflow-map', '全景图工具与模板'],
  ];
  const tree = sections.map(([path, role]) =>
    '- `' + path + '/` ' + role + '（' + record.files.filter(f => f.path.startsWith(path + '/')).length + '）');
  const intro = `# 蓝图交付清单

- 来源为原始蓝图工作区快照，蓝图版本 ${record.version}，交付身份为迁移蓝图。
- 批次 \`${record.batch}\`，专业领域为${record.domains.map((d) => d.name).join('、') || '无（仅公共包）'}。
- 公共能力包含${commonCapabilities}。各领域共用公共文件。具体成员及交付位置见下方 \`files\`，按领域标识归属。
- 纯文档阅读无须安装。Git、会话和专业工作按当地环境启用。全景图和治理脚本需要 Node.js，统计和关系检查另需当地治理配置。巡检不自动调度。
- 副本转换包括蓝图身份、来源采用声明、来源项目名称、测试临时目录前缀、专业导航和巡检入口。项目业务、项目巡检、配置与统计数据、全景图数据和成品、发行工具与配置均不交付。
- 仅授权交付所选资料。目标项目核对正式入口、已有决定与覆盖范围后再接收。只保留当前指纹，按[接收基线](ai-blueprint/project-upgrade.md#2-接收基线与升级待办)记录。缺少已有专业领域时停止，建议一个项目只用一个专业领域。
- 本批核对文件范围、声明、引用与身份。SHA-256 按原始字节计算，清单自身除外。source 为转换前来源摘要，生成文件没有来源摘要。snapshot 标识本批内容，包含当时工作区实际修改。

## 正式文件分区

${tree.join('\n')}

`;
  return intro + `\`\`\`json
${JSON.stringify({ ...record, summarySha256: sha(intro) }, null, 2)}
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
  const target = outputPath(location, true);
  return { target, ...prepare(ids, basename(target), base) };
}

// 供上层发行端在内存中组装独立子包。只使用接收目录名，不创建目录。
export function prepare(ids, folder, base = root) {
  safeName(folder);
  ensure(folder !== '.' && folder !== '..', '需要接收目录名');
  ensure(Array.isArray(ids), '必须显式选择公共包或专业领域');
  const all = domains();
  const selected = all.filter((d) => ids.includes(d.id));
  ensure(selected.length === new Set(ids).size, '存在未知专业领域，请先查看 list');
  const files = new Map(),
    sources = new Map(),
    owners = new Map();
  for (const spec of [common, ...selected]) {
    for (const file of collect(base, spec)) {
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
  files.set('README.md', Buffer.from(startup(folder, version)));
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
  const links = checkContent(files, record);
  return { files, record, links };
}

// 按已核实的引用取配方及其依据。只提供参考资料，不生成迁移入口或接收基线。
export function cookbookFiles(ids) {
  ensure(ids.length, '请选择配方领域');
  const { files, record } = prepare(ids, 'AI-Blueprint-Package');
  const dependencies = new Map();
  checkContent(files, record, (file, target) => {
    if (!dependencies.has(file)) dependencies.set(file, new Set());
    dependencies.get(file).add(target);
  });
  const selected = new Set(['ai-blueprint/LICENSE.md', ...[...files.keys()].filter(p => p.startsWith('ai-cookbook/'))]);
  for (const file of selected) {
    for (const target of dependencies.get(file) ?? []) selected.add(target);
  }
  ensure(!selected.has('README.md') && !selected.has('manifest.md'), '配方依赖迁移入口，不能单独交付');
  const result = new Map([...selected].map(file => [file, files.get(file)]));
  checkContent(result, record);
  return result;
}

export function verify(location) {
  const dir = outputPath(location, false);
  const { files, record } = readDelivery(dir);
  ensure(utf8(files.get('manifest.md')) === manifest(record), '清单内容不匹配');
  for (const { path, owner } of record.files) {
    if (owner !== 'generated')
      ensure(permitted(path, owner === 'common' ? null : owner), '文件不属于交付范围 ' + path);
  }
  for (const name of [...common.required, ...mapFiles.map((f) => map + f), cookbook])
    ensure(files.has(name), '缺少公共交付内容 ' + name);
  for (const { id } of record.domains) {
    ensure(idPattern.test(id) && files.has('ai-cookbook/' + id + '/README.md'), '专业资料缺失 ' + id);
  }
  ensure(record.identity === '迁移蓝图' && versionOf(files) === record.version, '身份或版本不一致');
  ensure(utf8(files.get('README.md')) === startup(basename(dir), record.version), '目录名称与启动说明不符');
  ensure(utf8(files.get(tasks + 'README.md')) === taskIndex(files, record.domains), '任务清单不一致');
  return { record, links: checkContent(files, record), target: dir };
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
