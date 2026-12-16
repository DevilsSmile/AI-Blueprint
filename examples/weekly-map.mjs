// 在独立临时目录生成周刊示例，保留项目自己的数据和成品。
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate } from '../tools/workflow-map/generate.mjs';

const example = new URL('../tools/workflow-map/templates/example.json', import.meta.url);
const { html, warnings } = generate(JSON.parse(readFileSync(example, 'utf8')));
for (const warning of warnings) console.warn(warning);
const output = join(mkdtempSync(join(tmpdir(), 'ai-blueprint-weekly-')), 'index.html');
writeFileSync(output, html, { flag: 'wx' });
console.log(output);
