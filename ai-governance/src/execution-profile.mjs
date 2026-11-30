import { relativePath } from './filesystem.mjs';

export const nativePaths = Object.freeze({ writeLock: 'ai-governance/runtime/write.lock' });
export function validateExecution(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).join(',') !== 'paths') throw new Error('执行上下文只允许 paths。');
  if (!value.paths || Object.keys(value.paths).join(',') !== 'writeLock') throw new Error('执行路径只允许 writeLock。');
  const location = relativePath(value.paths.writeLock);
  if (location.split('/').some(p => ['.git', 'node_modules', '.codegraph', '.agents'].includes(p))) throw new Error('执行输出不能指向仓库或工具控制目录。');
  return value;
}
