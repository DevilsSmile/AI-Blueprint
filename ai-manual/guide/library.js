'use strict';

// 只使用随包数据。URL 只选择已知条目，不直接拼入页面。
const topicPath = (id) => 'ai-manual/' + id + '.md';
const topicIds = Object.keys(pages).filter((id) => id !== 'faq');
const samples = Object.values(examples).flat();
const sectionLink = (href, title, chosen) =>
  `<a href="#${href}" class="${chosen ? 'chosen' : ''}">${title}</a>`;

function readingLinks(path) {
  const links = [];
  const id = topicIds.find((key) => topicPath(key) === path);
  if (id) links.push(['guide/' + id, '阅读指南']);
  if (path === topicPath('faq')) links.push(['faq', '查看常见问题']);
  if (path === 'ai-manual/index.html') links.push(['flow', '打开运作流程图']);
  for (const item of samples) {
    if (item.path === path) links.push(['examples/' + item.id, '使用示例 · ' + item.title]);
  }
  return links.map(([hash, title]) => `<a class="secondary" href="#${hash}">${title}</a>`).join('');
}

function libraryOrigin(hash) {
  const sample = samples.find((item) => 'examples/' + item.id === hash);
  if (sample) return sample.title + '示例';
  const guide = topicIds.find((id) => 'guide/' + id === hash);
  if (guide) return catalog[topicPath(guide)].title;
  const question = pages.faq.find((_, i) => 'faq/' + (i + 1) === hash);
  return question?.[0];
}

function libraryFrame(title, nav, content, path, from, extra) {
  view.innerHTML = `<div class="flow-top"><h1>${title}</h1></div>
    <section class="panel library">
      <div class="topics">${nav}</div>
      <article class="chapter">${content}</article>
      <aside class="inspector">
        <h2>关联阅读</h2>
        <a href="#read/${path}">${catalog[path].title} · 目录说明</a>
        ${extra}${connections(path, from)}
      </aside>
    </section>`;
}

function library(tab, path) {
  if (tab === 'examples') return showExamples(path);
  if (tab === 'faq') {
    const index = pages.faq.findIndex((_, i) => String(i + 1) === path);
    const current = Math.max(index, 0);
    const menu = pages.faq.map(([title], i) => sectionLink('faq/' + (i + 1), title, i === current)).join('');
    const [title, answers] = pages.faq[current];
    libraryFrame(
      '常见问题',
      '<h3>按场景查找</h3>' + menu,
      '<h2>' + title + '</h2>' + answers,
      topicPath('faq'),
      'faq/' + (current + 1),
      '<a href="#guide">阅读使用指南</a><a href="#examples">浏览使用示例</a>',
    );
    view.querySelector('details').open = true;
    return;
  }
  const id = topicIds.includes(path) ? path : topicIds[0];
  const menu = topicIds
    .map((key) => sectionLink('guide/' + key, catalog[topicPath(key)].title, key === id))
    .join('');
  const sections = pages[id].map(
    ([heading, html]) => '<section><h3>' + heading + '</h3>' + html + '</section>',
  );
  const related = {
    'daily-use': 'project',
    'advanced-usage': 'workflow',
    maintenance: 'inspect',
    upgrade: 'upgrade',
  };
  libraryFrame(
    '使用指南',
    '<h3>按任务阅读</h3>' + menu,
    '<h2>' + catalog[topicPath(id)].title + '</h2>' + sections.join(''),
    topicPath(id),
    'guide/' + id,
    `<a href="#examples/${related[id]}">查看对应示例</a><a href="#faq">常见问题</a>`,
  );
}

function showExamples(path) {
  const active = samples.find((item) => item.id === path) || samples[0];
  const menu = Object.entries(examples)
    .map(([domain, group]) => {
      const title = domain === 'general' ? '蓝图公共能力' : catalog['ai-cookbook/' + domain + '/'].title;
      return (
        '<h3>' +
        title +
        '</h3>' +
        group.map((item) => sectionLink('examples/' + item.id, item.title, item === active)).join('')
      );
    })
    .join('');
  const request = (label) => `<div class="request">
    <div><b>${label}</b><button type="button">复制</button></div><p></p></div>`;
  const texts = active.command ? [active.command, ...active.prompts] : active.prompts;
  const prompts = texts
    .map((text, i) => {
      if (text === active.command) return request('正式指令');
      return request(['简单表达', '具体表达', '继续调整'][i] || '自然表达');
    })
    .join('');
  libraryFrame(
    '使用示例',
    menu,
    `<h2>${active.title}</h2><p>${active.description}</p>
    ${prompts}
    <section><h3>预期结果</h3><p>${active.result}</p></section>
    <p class="hint">正式指令以外的说法都可以改写。复制后发给 AI，实际能力以项目已接入的内容为准。</p>`,
    active.path,
    'examples/' + active.id,
    '<a href="#faq/3">遇到问题时</a>',
  );
  view.querySelectorAll('.request').forEach((box, i) => {
    const button = box.querySelector('button');
    const p = box.querySelector('p');
    p.textContent = texts[i];
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(p.textContent);
        button.textContent = '已复制';
      } catch {
        // 某些浏览器限制 file: 剪贴板权限，保留可直接手动复制的选区。
        const range = document.createRange();
        range.selectNodeContents(p);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = '已选中，请手动复制';
      }
      setTimeout(() => {
        button.textContent = '复制';
      }, 2200);
    };
  });
}
