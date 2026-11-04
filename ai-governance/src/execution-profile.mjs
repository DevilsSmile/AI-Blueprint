import { relativePath } from './filesystem.mjs';
import { matches } from './scope.mjs';

export const nativePaths = Object.freeze({
  indexJsonPath: 'ai-governance/views/document-index.json', indexMarkdownPath: 'ai-governance/views/document-index.md',
  governanceDirectory: 'ai-governance/data/events', writeLock: 'ai-governance/runtime/write.lock',
});
export function validateExecution(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !['paths', 'indexScope'].includes(k))) throw new Error('执行上下文格式无效。');
  if (!value.paths || Object.keys(value.paths).sort().join(',') !== Object.keys(nativePaths).sort().join(',')) throw new Error('执行路径字段不完整或包含未知字段。');
  const paths = Object.values(value.paths).map(relativePath);
  if (new Set(paths.map(p => p.toLowerCase())).size !== paths.length) throw new Error('执行路径不能重叠。');
  for (const [key, location] of Object.entries(value.paths)) {
    if (location.split('/').some(p => ['.git','node_modules','.codegraph','.agents'].includes(p))) throw new Error('执行输出不能指向仓库或工具控制目录。');
    if (key === 'indexJsonPath' && !location.endsWith('.json')) throw new Error('索引必须使用 JSON 路径。');
    if (key === 'indexMarkdownPath' && !location.endsWith('.md')) throw new Error('索引视图必须使用 Markdown。');
    if (key !== 'governanceDirectory' && location.startsWith(value.paths.governanceDirectory + '/')) throw new Error('数据目录不能包含其他执行路径。');
  }
  const scope = value.indexScope;
  if (!scope || Object.keys(scope).sort().join(',') !== 'exclude,include' || !Array.isArray(scope.include) || !scope.include.length || !Array.isArray(scope.exclude)) throw new Error('缺少索引范围。');
  for (const glob of [...scope.include,...scope.exclude]) matches('validation.md',glob);
  return value;
}
