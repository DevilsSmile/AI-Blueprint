// 共享 Markdown 声明、引用和闭环解析；不读盘，不产生审核结论。
const marker = '<!-- document-metadata -->';
const endMarker = '<!-- /document-metadata -->';
// 手册用一条跨行 HTML 注释包住同样的 JSON 围栏，避免渲染出维护字段。
const hiddenMarker = '<!-- document-metadata';
const hiddenEndMarker = '/document-metadata -->';
const natures = ['规范与方法', '事实与工作对象', '方案与安排', '过程与证据', '索引与导航', '参考资料'];
const layers = ['通用蓝图', '项目映射与认知入口', '项目工作流', '工作对象与任务安排', '执行与检查记录'];
const lives = ['草稿', '维护中', '冻结', '归档'];
const adoptions = ['候选', '已采用', '被替代', '已撤销', '不适用'];
const text = value => typeof value === 'string' && !!value.trim();
const object = value => value && typeof value === 'object' && !Array.isArray(value);

export function declaration(content, source, { blueprintRoots = ['ai-blueprint/README.md'], skillRoots = ['.agents/skills'] } = {}) {
  const normalized = content.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const visible = outsideCode(normalized);
  const lines = visible.split('\n');
  const starts = lines.filter(line => line === marker || line === hiddenMarker).length;
  const ends = lines.filter(line => line === endMarker || line === hiddenEndMarker).length;
  if (!starts && !ends) return { status: 'not-declared', value: null,
    format: skillRoots.some(root => source.startsWith(root + '/')) ? 'existing-skill-contract' : 'legacy-or-undeclared' };
  const hidden = lines[2] === hiddenMarker;
  const match = hidden
    ? normalized.match(/^# [^\n]+\n\n<!-- document-metadata\n```json\n([\s\S]*?)\n```\n\/document-metadata -->(?:\n|$)/)
    : normalized.match(/^# [^\n]+\n\n<!-- document-metadata -->\n```json\n([\s\S]*?)\n```\n<!-- \/document-metadata -->(?:\n|$)/);
  if (starts !== 1 || ends !== 1 || !match) return { status: 'invalid', value: null, errors: ['声明位置、标记数量或 JSON 围栏不符合协议'] };
  if (hidden && /<!--|--!?>/.test(match[1])) return { status: 'invalid', value: null, errors: ['隐藏声明中不能嵌套或提前结束 HTML 注释'] };
  let value;
  try { value = JSON.parse(match[1]); } catch (error) { return { status: 'invalid', value: null, errors: [error.message] }; }
  if (!object(value)) return { status: 'invalid', value: null, errors: ['声明必须为对象'] };
  if (value.schemaVersion !== 1) return { status: 'unsupported', value, errors: ['未知声明版本'] };
  const errors = [];
  const require = (condition, name) => { if (!condition) errors.push(name); };
  require(natures.includes(value.nature), 'nature'); require(layers.includes(value.layer), 'layer');
  require(Array.isArray(value.topics) && value.topics.length > 0 && value.topics.every(text), 'topics');
  require(text(value.responsibility) && text(value.scope), 'responsibility/scope');
  require(value.subtype === undefined || text(value.subtype), 'subtype');
  require(Array.isArray(value.upstream) && value.upstream.every(item => object(item) && text(item.path) && text(item.relation))
    && (value.upstream.length > 0 || blueprintRoots.includes(source)), 'upstream');
  // 派生关系只表达出处，不改变职责上游。来源和本地段均使用原始 Markdown 锚点。
  if (value.knowledgeSources !== undefined) {
    const items = value.knowledgeSources;
    require(Array.isArray(items) && items.length > 0, 'knowledgeSources');
    if (Array.isArray(items)) {
      const seen = new Set();
      for (const [i, item] of items.entries()) {
        const key = 'knowledgeSources[' + i + ']';
        if (!object(item)) { errors.push(key); continue; }
        const [file, anchor, ...extra] = text(item.source) ? item.source.split('#') : [];
        const validFile = file?.endsWith('.md') && !/[\\:?%\x00-\x1f]/.test(file)
          && file.split('/').every(part => part.trim() === part && !['', '.', '..'].includes(part));
        require(validFile && file !== source && text(anchor) && !/[\s%?]/.test(anchor) && !extra.length, key + '.source');
        require(text(item.target) && !/[\s#]/.test(item.target), key + '.target');
        require(text(item.scope), key + '.scope');
        if (text(item.source) && text(item.target)) {
          const pair = JSON.stringify([item.source, item.target]);
          require(!seen.has(pair), key + ' 重复来源和落点');
          seen.add(pair);
        }
      }
    }
  }
  require(object(value.owner) && text(value.owner.role) && text(value.owner.policy), 'owner');
  require(object(value.lifecycle) && lives.includes(value.lifecycle.state) && text(value.lifecycle.policy), 'lifecycle');
  require(object(value.adoption) && adoptions.includes(value.adoption.status) && text(value.adoption.scope)
    && Array.isArray(value.adoption.evidence) && value.adoption.evidence.every(text)
    && (value.adoption.status === '不适用' || value.adoption.status === '候选' || value.adoption.evidence.length > 0), 'adoption');
  require(!['path', 'hash', 'documentId', 'createdAt', 'processedAt', 'reviewedAt', 'executor'].some(key => Object.hasOwn(value, key)), '运行事实不能抄入声明');
  return { status: errors.length ? 'invalid' : 'valid', value, errors };
}

function outsideCode(content, inline = true) {
  let fence = null;
  return content.split('\n').map(line => {
    const start = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (!fence && start) { fence = start[1]; return ' '.repeat(line.length); }
    if (fence) {
      if (new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`).test(line)) fence = null;
      return ' '.repeat(line.length);
    }
    return inline ? line.replace(/(`+)([^`]*?)\1/g, match => ' '.repeat(match.length)) : line;
  }).join('\n');
}

// 支持行内链接（含一层括号）、引用式链接及有效顶部声明。示例、裸路径和 HTML 不猜测。
export function references(content, metadata, limit) {
  const normalized = content.replace(/\r\n/g, '\n');
  let body = outsideCode(normalized);
  const refs = [], offsets = [0];
  for (let i = 0; i < body.length; i++) if (body[i] === '\n') offsets.push(i + 1);
  const lineAt = index => { let lo = 0, hi = offsets.length; while (lo < hi) { const mid = (lo + hi) >>> 1; if (offsets[mid] <= index) lo = mid + 1; else hi = mid; } return lo; };
  let truncated = false;
  const add = ref => { if (refs.length < limit) refs.push(ref); else truncated = true; };
  if (metadata.status === 'valid') {
    const d = metadata.value;
    for (const item of d.upstream) add({ kind: 'upstream', raw: item.path, line: null, relation: item.relation, rootRelative: true });
    if (d.knowledgeSources) {
      const headings = headingIds(normalized);
      for (const item of d.knowledgeSources) {
        const consumerAnchorStatus = headings.ids.has(item.target) ? 'present' : headings.complete ? 'missing' : 'not-checked';
        add({ kind: 'knowledge-source', raw: item.source, line: null, rootRelative: true,
          consumerAnchor: item.target, consumerAnchorStatus, scope: item.scope });
      }
    }
    for (const [kind, raw] of [['owner-policy', d.owner.policy], ['lifecycle-policy', d.lifecycle.policy], ...d.adoption.evidence.map(p => ['adoption-evidence', p])]) {
      add({ kind, raw, line: null, rootRelative: true });
    }
  }
  const definitions = new Map();
  const key = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
  body = body.replace(/^ {0,3}\[([^\]\n]+)\]:\s*(?:<([^>\n]+)>|(\S+))[^\n]*$/gm, (whole, label, angle, raw) => {
    if (!definitions.has(key(label))) definitions.set(key(label), angle ?? raw);
    return ' '.repeat(whole.length);
  });
  body = body.replace(/!?\[((?:\\.|[^\]\\\n])*)\]\(\s*(?:<([^>\n]+)>|((?:\\.|[^\s\\()]|\((?:\\.|[^()])*\))+))(?:\s+["'][^\n]*?["'])?\s*\)/g,
    (whole, label, angle, raw, index) => { add({ kind: whole.startsWith('!') ? 'image' : 'link', raw: angle ?? raw, line: lineAt(index) }); return ' '.repeat(whole.length); });
  body = body.replace(/!?\[([^\]\n]*)\]\[([^\]\n]*)\]/g, (whole, label, reference, index) => {
    const raw = definitions.get(key(reference || label));
    add({ kind: 'link', raw: raw ?? null, unresolvedLabel: raw ? undefined : reference || label, line: lineAt(index) });
    return ' '.repeat(whole.length);
  });
  for (const m of body.matchAll(/!?\[([^\]\n]+)\](?![([])/g)) {
    const raw = definitions.get(key(m[1]));
    if (raw) add({ kind: m[0].startsWith('!') ? 'image' : 'link', raw, line: lineAt(m.index) });
  }
  return { refs, truncated };
}

export function headingIds(content) {
  const ids = new Set(), counts = new Map();
  let complete = true;
  for (const line of outsideCode(content, false).split('\n')) {
    if (/^ {0,3}(?:=+|-+)\s*$/.test(line)) complete = false; // Setext 标题未作完整 Markdown 解析。
    const m = line.match(/^#{1,6}\s+(.+?)(?:\s+#+)?$/);
    if (m) {
      if (/\[|&[a-z#]/i.test(m[1])) complete = false;
      const slug = m[1].replace(/<[^>]*>/g, '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu, '').replace(/\s/g, '-');
      const n = counts.get(slug) ?? 0; counts.set(slug, n + 1); ids.add(slug + (n ? `-${n}` : ''));
    }
    for (const a of line.matchAll(/<a\s+(?:id|name)=["']([^"']+)["']/g)) ids.add(a[1]);
  }
  return { ids, complete };
}

// 仅报告已观察到的闭环证据，不用导航环直接判定职责循环或正文错误。
export function cycles(edges) {
  const adjacency = new Map();
  for (const { source, target } of edges) { if (!adjacency.has(source)) adjacency.set(source, new Set()); adjacency.get(source).add(target); }
  const done = new Set(), active = new Map(), found = [];
  let truncated = false;
  for (const start of adjacency.keys()) {
    if (done.has(start)) continue;
    const route = [start], stack = [[start, [...(adjacency.get(start) ?? [])][Symbol.iterator]()]];
    active.set(start, 0);
    while (stack.length) {
      const [current, iterator] = stack.at(-1), next = iterator.next();
      if (next.done) { done.add(current); active.delete(current); stack.pop(); route.pop(); continue; }
      if (active.has(next.value)) {
        if (found.length < 30) found.push([...route.slice(active.get(next.value)), next.value]); else truncated = true;
      } else if (!done.has(next.value)) {
        active.set(next.value, route.length); route.push(next.value);
        stack.push([next.value, [...(adjacency.get(next.value) ?? [])][Symbol.iterator]()]);
      }
    }
  }
  return { observed: found, truncated, exhaustive: false };
}
