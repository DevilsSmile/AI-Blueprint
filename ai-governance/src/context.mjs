import { AsyncLocalStorage } from 'node:async_hooks';
import path from 'node:path';
import { loadProject } from './project.mjs';
import { nativePaths, validateExecution } from './execution-profile.mjs';
export { nativePaths, validateExecution } from './execution-profile.mjs';

const contexts = new AsyncLocalStorage();
export function context(root) {
  const value = contexts.getStore();
  if (root !== undefined && (!value || value.root !== path.resolve(root))) throw new Error('工具需要匹配的项目执行上下文；请通过统一入口调用。');
  return value;
}
export function locations(root) { return context(root)?.execution.paths ?? nativePaths; }

export async function withExecution(root, task, { selfGovernance = false } = {}) {
  root = path.resolve(root);
  const { config, hash: configHash } = await loadProject(root);
  const existing = context();
  if (existing?.root === root && existing.selfGovernance === selfGovernance && existing.configHash === configHash) return task();
  const execution = validateExecution(config.execution ?? { paths: { ...nativePaths } });
  return contexts.run({ root, config, configHash, execution, selfGovernance }, task);
}
