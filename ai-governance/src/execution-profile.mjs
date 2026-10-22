import { relativePath } from './filesystem.mjs';
import { matches } from './scope.mjs';

export const nativePaths = Object.freeze({
  ledgerPath: 'ai-governance/data/document-change-log.json', logPath: 'ai-governance/views/document-change-log.md',
  indexJsonPath: 'ai-governance/views/document-index.json', indexMarkdownPath: 'ai-governance/views/document-index.md',
  captureDirectory: 'ai-governance/runtime/captures', pendingDirectory: 'ai-governance/runtime/pending',
  sessionDirectory: 'ai-governance/runtime/sessions', governanceDirectory: 'ai-governance/data/events',
  publishLock: 'ai-governance/runtime/publish.lock', guidePath: 'ai-governance/docs/synchronization.md',
});

export function validateExecution(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some(key => !['paths', 'tracking'].includes(key))) throw new Error('执行上下文格式无效。');
  if (!value.paths || Object.keys(value.paths).sort().join(',') !== Object.keys(nativePaths).sort().join(',')) throw new Error('执行路径字段不完整或包含未知字段。');
  const values = Object.values(value.paths).map(relativePath);
  for (const [key, location] of Object.entries(value.paths)) {
    if (key !== 'guidePath' && location.split('/').some(part => ['.git', 'node_modules', '.codegraph', '.agents'].includes(part))) throw new Error('执行输出不能指向仓库或工具控制目录。');
    if (['ledgerPath', 'indexJsonPath'].includes(key) && !location.endsWith('.json')) throw new Error('结构化台账必须使用 JSON 路径。');
    if (['logPath', 'indexMarkdownPath', 'guidePath'].includes(key) && !location.endsWith('.md')) throw new Error('正文／视图路径必须是 Markdown。');
  }
  if (new Set(values.map(value => value.toLowerCase())).size !== values.length) throw new Error('执行路径不能重叠。');
  for (const directory of ['captureDirectory', 'pendingDirectory', 'sessionDirectory', 'governanceDirectory']) {
    for (const [key, valuePath] of Object.entries(value.paths)) if (key !== directory && valuePath.startsWith(value.paths[directory] + '/')) throw new Error('数据目录不能包含其他执行路径。');
  }
  if (!value.tracking || Object.keys(value.tracking).sort().join(',') !== 'exclude,include'
    || !Array.isArray(value.tracking.include) || !value.tracking.include.length || !Array.isArray(value.tracking.exclude)) throw new Error('缺少登记范围。');
  for (const glob of [...value.tracking.include, ...value.tracking.exclude]) matches('validation.md', glob);
  return value;
}
