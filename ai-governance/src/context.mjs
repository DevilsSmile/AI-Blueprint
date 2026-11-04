import { AsyncLocalStorage } from 'node:async_hooks';
import path from 'node:path';
import { loadProject } from './project.mjs';
import { matches } from './scope.mjs';
import { nativePaths, validateExecution } from './execution-profile.mjs';
export { nativePaths, validateExecution } from './execution-profile.mjs';
import { relativePath } from './filesystem.mjs';

const contexts = new AsyncLocalStorage();
export function runContext(value, task) { return contexts.run(value, task); }
export function context(root) {
  const value = contexts.getStore();
  if (root !== undefined && (!value || value.root !== path.resolve(root))) throw new Error('工具需要匹配的项目执行上下文；请通过统一入口或兼容入口调用。');
  return value;
}
export function locations(root) { return context(root)?.execution.paths ?? nativePaths; }
export function indexScope(root) { return context(root).execution.indexScope.include; }
export function observationScope(root) { return context(root).config.scope.include; }

export async function withExecution(root, task, { fallback, selfGovernance = false } = {}) {
  root = path.resolve(root);
  const existing = context();
  if (existing?.root === root && existing.selfGovernance === selfGovernance) {
    const latest = await loadProject(root).catch(error => { if (fallback && error.message.startsWith('尚未初始化：')) return null; throw error; });
    if (!latest || latest.hash === existing.configHash) return task();
  }
  let config, configHash = null;
  try { const loaded = await loadProject(root); config = loaded.config; configHash = loaded.hash; }
  catch (error) {
    if (!fallback || !error.message.startsWith('尚未初始化：')) throw error;
    config = fallback;
  }
  const execution = validateExecution(config.execution ?? { paths: { ...nativePaths }, indexScope: config.scope });
  return contexts.run({ root, config, configHash, execution, selfGovernance }, task);
}

// 正文快照按实际路径定位，不维护独立文档身份。
export function documentPath(value) {
  relativePath(value);
  if (!value.endsWith('.md')) throw new Error('正文必须是 Markdown。');
  return value;
}
export function managedPath(root, value) {
  documentPath(value);
  const current = context(root), scope = current.execution.indexScope, paths = current.execution.paths;
  if (value.startsWith('ai-governance/') && !current.selfGovernance) throw new Error('默认排除 ai-governance，须明确授权自治理。');
  if (['indexJsonPath', 'indexMarkdownPath', 'writeLock'].some(key => paths[key] === value) || ['governanceDirectory'].some(key => value.startsWith(paths[key] + '/'))
    || !scope.include.some(glob => matches(value, glob)) || scope.exclude.some(glob => matches(value, glob))) throw new Error(`路径不属于正文收录范围：${value}`);
  return value;
}
