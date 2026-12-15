import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const pagesFile = 'ai-manual/guide/pages.js';
const topics = ['daily-use', 'advanced-usage', 'maintenance', 'upgrade', 'faq'];

// 仅用于手册发行副本。跳过引号和转义内容，保留后代选择器、计算式等所需的空白。
export function compactManualCss(source) {
  const tokens = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\[\s\S]|\/\*[\s\S]*?\*\/|[ \t\n\r\f]+/g;
  return (
    source
      .replace(tokens, (token, start) => {
        const before = source[start - 1];
        const after = source[start + token.length];
        // 只移除独立的说明注释，保留行内分隔符和许可注释。
        if (token.startsWith('/*')) {
          const standalone =
            !source.slice(source.lastIndexOf('\n', start) + 1, start).trim() && after === '\n';
          return standalone && !token.startsWith('/*!') ? '' : token;
        }
        if (!/^[ \t\n\r\f]/.test(token)) return token;
        // 浏览器会保留含 var() 的渐变、阴影等值中逗号后的原始空白。
        if (before === ',') return token;
        if (!before || !after || '{};,'.includes(after) || '{};:'.includes(before)) return '';
        return ' ';
      })
      .trimStart() + '\n'
  );
}

// 离线页只转换手册实际使用的 Markdown 子集，拒绝未识别的链接和块结构。
function inline(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, path) => {
      const id = path.replace(/\.md$/, '');
      if (topics.includes(id))
        return '<a href="#' + (id === 'faq' ? 'faq' : 'guide/' + id) + '">' + label + '</a>';
      if (/^\.\.\/ai-blueprint\/[a-z-]+\.md$/.test(path))
        return '<a href="#read/' + path.slice(3) + '">' + label + '</a>';
      throw new Error('离线指南未识别链接 ' + path);
    });
}

function paragraph(line) {
  if (line.startsWith('| ')) {
    if (line.startsWith('| ---')) return '';
    const cells = line
      .slice(1, -1)
      .split('|')
      .map((s) => inline(s.trim()));
    return '<tr>' + cells.map((c) => '<td>' + c + '</td>').join('') + '</tr>';
  }
  if (line.startsWith('> ')) return '<blockquote>' + inline(line.slice(2)) + '</blockquote>';
  if (line.startsWith('- ')) return '<p class="point">' + inline(line.slice(2)) + '</p>';
  if (/^[#|`]/.test(line)) throw new Error('离线指南未识别段落 ' + line);
  return '<p>' + inline(line) + '</p>';
}

export function renderPages(read) {
  const pages = {};
  for (const topic of topics) {
    const source = read('ai-manual/' + topic + '.md').replaceAll('\r\n', '\n');
    const sections = source.split(/^## /m).slice(1);
    if (!sections.length) throw new Error('手册缺少章节 ' + topic);
    pages[topic] = sections.map((section) => {
      const [title, ...lines] = section.trim().split('\n');
      let html = '';
      if (topic === 'faq') {
        const answers = lines.join('\n').trim().split(/^### /m);
        if (answers.shift() || !answers.length) throw new Error('问答格式错误 ' + title);
        for (const answer of answers) {
          const [question, ...body] = answer.trim().split('\n');
          if (!body.join('').trim()) throw new Error('缺少答案 ' + question);
          html +=
            '<details><summary>' +
            inline(question) +
            '</summary>' +
            body.filter(Boolean).map(paragraph).join('') +
            '</details>';
        }
      } else {
        html = lines
          .filter(Boolean)
          .map(paragraph)
          .join('')
          .replace(/(?:<tr>.*?<\/tr>)+/g, '<table>$&</table>');
      }
      return [inline(title), html];
    });
  }
  return '// 由手册 Markdown 生成，请勿手改。\nconst pages = ' + JSON.stringify(pages) + ';\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = new URL('../../', import.meta.url);
  const content = renderPages((path) => readFileSync(new URL(path, root), 'utf8'));
  writeFileSync(new URL(pagesFile, root), content);
}
