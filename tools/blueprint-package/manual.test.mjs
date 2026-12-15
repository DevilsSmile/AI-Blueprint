import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { build, plan } from './package.mjs';

const tabs = ['运作流程图', '目录架构', '使用指南', '使用示例', '常见问题'];
const viewports = [
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];

// 以本批实际交付的主题和示例为准，新增内容不需要同步调整数量断言。
function prepare(dir, domains) {
  const target = join(dir, domains[0] || 'common');
  const { record, files } = plan(domains, target);
  build(domains, target, record.snapshot);
  const graphs = [];
  const prompts = [];
  for (const [file, data] of files) {
    assert.ok(
      !file.startsWith('tools/blueprint-package/') && !/\/(manual-spec\.md|manual\.test\.mjs)$/.test(file),
      file,
    );
    if (file.startsWith('ai-manual/guide/diagrams/'))
      graphs.push('#flow/' + file.split('/').pop().slice(0, -3));
    if (file.startsWith('ai-manual/guide/examples/')) {
      const items = JSON.parse(data.toString().match(/= (\[[\s\S]*\]);\s*$/)[1]);
      for (const item of items) prompts.push('#examples/' + item.id);
    }
  }
  assert.equal(files.has('ai-manual/guide/examples/software-engineering.js'), domains.length > 0);
  const styles = ['manual.css', 'diagram.css'].map((name) => {
    const path = 'ai-manual/guide/' + name;
    const source = readFileSync(new URL('../../' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    const packed = readFileSync(join(target, path), 'utf8');
    assert.ok(Buffer.byteLength(packed) < Buffer.byteLength(source), name + ' 未压缩');
    return { name, source, packed };
  });
  return { url: pathToFileURL(join(target, 'ai-manual/index.html')).href, graphs, prompts, styles };
}

// 使用相同的浏览器解析器比较实际交付的规则，包括伪元素、主题和打印样式。
async function checkStyles(page, styles) {
  for (const { name, source, packed } of styles) {
    const [original, delivered] = await page.evaluate(
      (texts) =>
        texts.map((css) => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(css);
          return Array.from(sheet.cssRules, (rule) => rule.cssText);
        }),
      [source, packed],
    );
    assert.ok(original.length, name);
    assert.deepEqual(delivered, original, name + ' 压缩后样式规则发生变化');
  }
}

async function checkLayout(page) {
  const issues = await page.evaluate(() => {
    const errors = [];
    const root = document.documentElement;
    if (root.scrollWidth !== innerWidth || root.clientWidth !== innerWidth)
      errors.push('页面横向溢出或滚动条占宽');
    if (
      getComputedStyle(root).scrollbarWidth !== 'none' &&
      getComputedStyle(root, '::-webkit-scrollbar').width !== '0px'
    )
      errors.push('滚动条未隐藏');
    for (const el of document.querySelectorAll('.atlas, .library')) {
      const [left, main, right] = Array.from(el.children, (child) => child.getBoundingClientRect());
      if (
        left.right > main.left + 1 ||
        main.right > right.left + 1 ||
        !left.width ||
        !right.width ||
        main.width <= Math.max(left.width, right.width)
      )
        errors.push('三栏顺序或宽度异常');
    }
    for (const el of document.querySelectorAll(
      '.drawing, .chapter, .topics, .inspector, .diagram-node, .request',
    )) {
      if (el.scrollWidth > el.clientWidth + 1) errors.push(el.className + ' 内容溢出');
    }
    return errors;
  });
  assert.deepEqual(issues, [], page.url() + ' ' + issues.join('、'));
}

async function checkDrawing(page) {
  await checkLayout(page);
  const issues = await page.locator('.drawing').evaluate((board) => {
    const errors = [];
    const bounds = board.getBoundingClientRect();
    const nodes = [...board.querySelectorAll('.diagram-node')];
    const edges = [...board.querySelectorAll('.wires g path')];
    if (!nodes.length || !edges.length || edges.some((e) => !e.getTotalLength()))
      errors.push('缺少节点或连线');
    for (const node of nodes) {
      if (!node.querySelector('b') || node.querySelector(':not(b, code)'))
        errors.push('节点内容异常 ' + node.innerText);
    }
    for (const el of board.querySelectorAll('.diagram-node b, .wire-label')) {
      const r = el.getBoundingClientRect(),
        css = getComputedStyle(el);
      if (
        css.writingMode !== 'horizontal-tb' ||
        r.height > parseFloat(css.lineHeight) + 3 ||
        r.left < bounds.left - 1 ||
        r.right > bounds.right + 1
      )
        errors.push('文字换行或出界 ' + el.innerText);
      if (
        el.matches('.wire-label') &&
        nodes.some((node) => {
          const n = node.getBoundingClientRect();
          return n.left < r.right && r.left < n.right && n.top < r.bottom && r.top < n.bottom;
        })
      )
        errors.push('连线文字遮挡节点 ' + el.innerText);
    }
    return errors;
  });
  assert.deepEqual(issues, [], page.url() + ' ' + issues.join('、'));
}

async function choose(page, hash, menu = '.topics') {
  const link = menu + ' a[href="' + hash + '"]';
  await page.locator(link).click();
  await page.locator(link + (menu === 'nav' ? '.selected' : '.chosen')).waitFor();
}

async function followAndReturn(page, link, origin) {
  const expected = (await link.getAttribute('href')).split('?')[0].split('/').pop();
  await link.click();
  const marked = page.locator('.diagram-node.marked');
  await marked.waitFor();
  assert.equal(await marked.getAttribute('data-id'), expected);
  assert.ok(
    await marked.evaluate((el) => {
      const css = getComputedStyle(el);
      return parseFloat(css.borderWidth) > 0 && css.borderColor === css.color && css.boxShadow !== 'none';
    }),
    '缺少节点边框标记',
  );
  await page.locator('.return[href="' + origin + '"]').click();
  await page.waitForURL((url) => url.hash === origin);
}

async function checkExamples(page, prompts) {
  await choose(page, '#examples', 'nav');
  assert.deepEqual(
    (await page.locator('.topics a').evaluateAll((links) => links.map((a) => a.hash))).sort(),
    [...prompts].sort(),
  );
  for (const hash of prompts) {
    await choose(page, hash);
    assert.ok(await page.locator('.request button').count(), hash);
    assert.ok(await page.locator('.connections a').count(), hash);
    await checkLayout(page);
  }
  await choose(page, '#examples/skill');
  const first = page.locator('.request').first();
  assert.equal(await first.locator('b').innerText(), '正式指令');
  await first.locator('button').click();
  await first.getByText('已复制', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.copied), await first.locator('p').innerText());
  await page.evaluate(() => {
    window.deny = true;
  });
  const last = page.locator('.request').last();
  await last.locator('button').click();
  await last.getByText('已选中，请手动复制', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => getSelection().toString()), await last.locator('p').innerText());
  await followAndReturn(page, page.locator('.connections a').first(), '#examples/skill');
  await page.locator('.chosen[href="#examples/skill"]').waitFor();
}

async function exercise(page, pkg) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (request) => errors.push(request.url()));
  // 只验证页面写入的内容和拒绝时的反馈，保留用户的系统剪贴板。
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(text) {
          if (window.deny) throw new Error('模拟剪贴板权限受限');
          window.copied = text;
        },
      },
    }),
  );
  await page.goto(pkg.url);
  if (page.viewportSize().width === viewports[0][0]) await checkStyles(page, pkg.styles);
  assert.deepEqual(errors, []);
  assert.deepEqual(await page.locator('nav a').allTextContents(), tabs);
  assert.equal(await page.locator('html.dark nav .selected').innerText(), tabs[0]);
  assert.equal(await page.locator('body').evaluate((el) => getComputedStyle(el).minWidth), '1440px');
  const menu = await page.locator('.topics a').evaluateAll((links) => links.map((a) => a.hash));
  assert.deepEqual(menu.sort(), [...pkg.graphs].sort());
  for (const hash of menu) {
    await choose(page, hash);
    await checkDrawing(page);
  }
  await choose(page, '#home', 'nav');
  await checkDrawing(page);
  await page.locator('.drawing a[href="#read/ai-blueprint/"]').click();
  const doc = 'ai-blueprint/workflow-design.md';
  await page.locator('[data-path="' + doc + '"]').click();
  await followAndReturn(page, page.locator('.connections a[href^="#flow/initialization/"]'), '#read/' + doc);
  await page.locator('.node.active[data-path="' + doc + '"]').waitFor();
  await choose(page, '#guide', 'nav');
  for (const hash of await page.locator('.topics a').evaluateAll((links) => links.map((a) => a.hash))) {
    await choose(page, hash);
    assert.ok(await page.locator('.chapter section').count(), hash);
    await checkLayout(page);
  }
  await choose(page, '#faq', 'nav');
  const question = page.locator('details').first();
  await question.locator('summary').click();
  assert.equal(await question.evaluate((el) => el.open), false);
  await question.locator('summary').click();
  assert.equal(await question.evaluate((el) => el.open), true);
  const dark = await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.locator('#theme').click();
  await page.locator('html:not(.dark) details[open]').first().waitFor();
  assert.notEqual(await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor), dark);
  await checkExamples(page, pkg.prompts);
  await page.locator('#theme').click();
  await page.locator('html.dark .request').first().waitFor();
  assert.deepEqual(errors, []);
}

test('发行端离线手册', async (t) => {
  const channel =
    process.env.MANUAL_BROWSER_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome');
  const browser = await chromium.launch({ channel, headless: true });
  const dir = mkdtempSync(join(tmpdir(), 'blueprint-manual-'));
  try {
    for (const domains of [[], ['software-engineering']]) {
      const pkg = prepare(dir, domains);
      for (const [width, height] of viewports) {
        await t.test((domains.length ? '软件工程包' : '公共包') + ' · ' + width + 'px', async () => {
          const page = await browser.newPage({ offline: true, viewport: { width, height } });
          page.setDefaultTimeout(4000);
          try {
            await exercise(page, pkg);
          } finally {
            await page.close();
          }
        });
      }
    }
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
