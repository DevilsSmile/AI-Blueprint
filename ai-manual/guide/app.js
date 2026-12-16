'use strict';

// 相对路径连接目录和图表。目录小节只用于阅读，不决定文件在图中的位置。
const view = document.getElementById('view');
const paths = Object.keys(catalog);
const tools = 'tools/workflow-map/';
const parent = (path) => (path === tools ? '' : path.replace(/[^/]+\/?$/, ''));
const children = (path) => paths.filter((key) => parent(key) === path);
const byId = (id) => document.getElementById(id);
const theme = byId('theme');
const trimPath = (path) => path.replace(/\/$/, '');
const shortPath = (path) => trimPath(path.slice(parent(path).length));

function card(path, selected = '') {
  const item = catalog[path];
  const active = selected === path;
  const pathLabel = shortPath(path);
  return `<a class="node${active ? ' active' : ''}" href="#read/${path}" title="${path}" data-path="${path}">
    <b>${item.title}</b><code>${pathLabel}</code></a>`;
}

function home() {
  view.replaceChildren(byId('overview').content.cloneNode(true));
  drawDiagram(view.querySelector('.canvas'), 'architecture', null, true);
}

function breadcrumbs(path) {
  let parts = [];
  for (let next = path; next; next = parent(next)) {
    parts.unshift(`<a href="#read/${next}">${catalog[next].title}</a>`);
  }
  return (
    '<div class="crumbs"><a href="#home">目录架构</a>' +
    parts.map((p) => '<span>/</span>' + p).join('') +
    '</div>'
  );
}

function relation(path) {
  const extra = catalog[path].related;
  return extra ? `<a class="secondary" href="#read/${extra}">关联阅读 · ${catalog[extra].title}</a>` : '';
}

function read(path) {
  const branch = children(path).length ? path : parent(path);
  const folder = catalog[branch],
    item = catalog[path];
  const entries = children(branch);
  const sections = new Map();
  for (const key of entries) {
    const section = catalog[key].section || '';
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(card(key, path));
  }
  const directory = [...sections]
    .map(
      ([title, cards]) =>
        (title ? '<h3>' + title + '</h3>' : '') + '<div class="grid">' + cards.join('') + '</div>',
    )
    .join('');
  const focused = path !== branch;
  const question = item.example.startsWith('“');
  const direct = path.endsWith('.md') && !path.startsWith('ai-docs/');
  const fallback =
    branch === 'ai-cookbook/' && entries.length === 1
      ? '<p class="empty">本手册随公共包交付，本批未附专业配方。可以按通用蓝图从真实任务起步。已有专业领域的项目请使用包含这些领域的完整包。</p>'
      : '';
  view.innerHTML = `${breadcrumbs(path)}
    <div class="heading"><h1>${folder.title}</h1><code>${branch}</code></div>
    <p class="intro">${folder.what}</p>
    <section class="panel split">
      <div class="contents">
        <div class="figure-head"><h2>目录内容</h2><a class="minor" href="#read/${branch}">目录说明</a></div>
        ${directory}${fallback}
      </div>
      <aside class="info">
        <div class="eyebrow">${focused ? '节点说明' : '目录说明'}</div>
        <h2>${item.title}</h2>
        <code>${path}</code>
        <p>${focused ? item.what : '点选目录中的条目查看用途，或选择下方的流程图了解这个目录怎样参与工作。'}</p>
        <div class="ask"><b>${question ? '试着这样问 AI' : '举个例子'}</b><p>${item.example}</p></div>
        ${connections(path)}
        <div class="related">${readingLinks(path)}${relation(path)}${direct ? `<a class="secondary" href="../${path}">查看 Markdown 原文</a>` : ''}</div>
      </aside>
    </section>`;
}

// 相同资料可以出现在多张图中。纯参考资料只定位到最近的上级，并明确提示。
function connections(path, from = path) {
  let owner = path;
  while (owner && !places(owner).length) owner = parent(owner);
  if (!owner) return '';
  const label = owner === path ? '查看所在流程' : '查看上级「' + catalog[owner].title + '」所在流程';
  const links = places(owner)
    .map(
      ({ id, graph, node }) =>
        `<a href="${diagramUrl(id, node)}?from=${encodeURIComponent(from)}">${graph.title}</a>`,
    )
    .join('');
  return `<div class="connections"><h3>${label}</h3>${links}</div>`;
}

function flow(route) {
  const [where, query] = route.split('?');
  const [name, selected] = where.split('/');
  const legacy = Object.hasOwn(catalog, where) ? places(where)[0] : null;
  const id = legacy?.id || (Object.hasOwn(diagrams, name) ? name : 'evolution');
  const graph = diagrams[id];
  const node = legacy?.node || diagramNodes(graph).find((n) => n.id === selected);
  const from = new URLSearchParams(query).get('from');
  const back = libraryOrigin(from);
  const origin = back || Object.hasOwn(catalog, from) ? from : '';
  const groups = [...new Set(Object.values(diagrams).map((g) => g.group))];
  const list = groups
    .map((group) => {
      const links = Object.entries(diagrams)
        .filter(([, g]) => g.group === group)
        .map(([key, g]) => `<a class="${id === key ? 'chosen' : ''}" href="#flow/${key}">${g.title}</a>`)
        .join('');
      return `<h3>${group}</h3>${links}`;
    })
    .join('');
  const intro = origin
    ? `<a class="return" href="#${back ? origin : 'read/' + origin}">返回「${back || catalog[origin].title}」${back ? '' : '说明'}</a>`
    : '';
  view.innerHTML = `
    <div class="flow-top"><h1>运作流程图</h1>${intro}</div>
    <section class="panel atlas">
      <div class="topics">${list}</div>
      <div class="sheet">
        <div class="sheet-head"><h2>${graph.title}</h2><p>${graph.summary}</p></div>
        <div id="drawing"></div>
        <div class="key"><span>实线表示主要关系</span><span>虚线表示按需或有条件</span></div>
      </div>
      <aside class="inspector"></aside>
    </section>`;
  drawDiagram(byId('drawing'), id, node?.id);
  const info = view.querySelector('.inspector');
  const open = diagramNodes(graph).filter((n) => n.open);
  if (origin) {
    for (const a of view.querySelectorAll('.drawing a')) a.hash += '?from=' + encodeURIComponent(origin);
  }
  if (!node) {
    info.innerHTML = `<h2>怎样读这张图</h2><p>沿箭头看工作怎样衔接。点选方格，用边框标记位置，查看说明和相关流程。</p>
      ${open.length ? '<h3>继续展开</h3>' : ''}
      ${open.map((n) => `<a href="#flow/${n.open}">${diagrams[n.open].title}</a>`).join('')}`;
    return;
  }
  const item = catalog[node.path];
  const other = node.path ? places(node.path).filter((p) => p.id !== id && p.id !== node.open) : [];
  info.innerHTML = `
    <div class="mark-head">已标记<a href="#flow/${id}">清除标记</a></div>
    <h2>${diagramTitle(node)}</h2>
    ${item ? `<code>${node.path}</code>` : ''}
    <p>${node.note || item.what}</p>
    ${node.open ? `<a class="primary" href="#flow/${node.open}">展开${diagrams[node.open].title}</a>` : ''}
    ${item ? `<a href="#read/${node.path}">查看${item.title}说明</a>` : ''}
    ${readingLinks(node.path)}
    ${other.length ? '<h3>也出现在</h3>' : ''}
    ${other.map((p) => `<a href="${diagramUrl(p.id, p.node)}">${p.graph.title}</a>`).join('')}`;
}

function route() {
  drawingObserver?.disconnect();
  const scroll = window.scrollY;
  const previous = view.querySelector('.topics .chosen')?.hash;
  const [kind, ...parts] = location.hash.slice(1).split('/');
  const path = parts.join('/');
  const valid = Object.hasOwn(catalog, path);
  const isFlow = kind === '' || kind === 'flow';
  const isDetail = kind === 'read' && valid;
  const tab = isFlow ? 'flow' : ['guide', 'examples', 'faq'].includes(kind) ? kind : 'home';
  byId('examples').hidden = tab !== 'home' || isDetail;
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('selected', a.hash === '#' + tab));
  if (isFlow) flow(path);
  else if (isDetail) read(path);
  else if (tab !== 'home') library(tab, path);
  else home();
  document.title =
    (isDetail ? catalog[path].title : view.querySelector('h1').textContent) + ' · 蓝图产品手册';
  window.scrollTo(window.scrollX, 0);
  if (isFlow) {
    const target = view.querySelector('.diagram-node.marked');
    const same = previous === view.querySelector('.topics .chosen')?.hash;
    if (same) window.scrollTo(window.scrollX, scroll);
    if (target) {
      const r = target.getBoundingClientRect();
      if (r.top < 8 || r.bottom > innerHeight - 10 || r.left < 0 || r.right > innerWidth)
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    document.title = view.querySelector('.sheet h2').textContent + ' · 蓝图产品手册';
  }
  if (isDetail) {
    const current = view.querySelector('.node.active');
    current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

document.querySelectorAll('[data-case]').forEach(
  (button) =>
    (button.onclick = () => {
      document.querySelectorAll('[data-case]').forEach((b) => b.classList.toggle('active', b === button));
      document
        .querySelectorAll('.case')
        .forEach((section) => (section.hidden = section.id !== button.dataset.case));
    }),
);
theme.onclick = () => {
  theme.textContent = document.documentElement.classList.toggle('dark') ? '浅色模式' : '深色模式';
};
history.scrollRestoration = 'manual';
window.addEventListener('hashchange', route);
route();
