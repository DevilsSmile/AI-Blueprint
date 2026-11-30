import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { configPath } from './project.mjs';
import { discover } from './discovery.mjs';
import { context, locations, managedPath } from './context.mjs';
import { hashText, encodeJson, readOptional, writeExclusive, removeExact } from './filesystem.mjs';
export * from './filesystem.mjs';
export { locations, documentPath } from './context.mjs';
export const defaultRoot = fileURLToPath(new URL('../../', import.meta.url));
const writeLocks = new AsyncLocalStorage();

// 旧脚本的只读接口继续使用同一范围，不再维护单独索引范围。
export async function collectDocumentPaths(root, options = {}) {
  const current = context(root);
  const result = await discover(root, { ...current.config, limits: { ...current.config.limits, maxEntries: options.maxEntries ?? current.config.limits.maxEntries } }, { selfGovernance: current.selfGovernance });
  for (const [relative, entries] of result.inputs) if (Array.isArray(entries)) options.onDirectory?.(relative, entries);
  if (result.limited) options.onLimit?.('scope');
  for (const error of result.errors) {
    if (options.onError) options.onError(error.path, new Error(error.reason)); else throw new Error(error.reason);
  }
  return result.paths;
}
export async function readDocument(root, relative) {
  managedPath(root, relative);
  const content = await readOptional(root, relative);
  return content === null ? null : { content, state: { path: relative, hash: hashText(content) } };
}
export async function withWriteLock(root, operation, { waitMs = 0 } = {}) {
  const lock = locations(root).writeLock, token = encodeJson({ operationId: randomUUID() });
  const key = root + '/' + lock;
  if (writeLocks.getStore() === key) return operation();
  const deadline = Date.now() + waitMs;
  for (;;) {
    try { await writeExclusive(root, lock, token); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) throw new Error('已有写入锁；确认没有写入进程后才可人工处理。');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  try {
    const current = context(root);
    if (current.configHash && hashText(await readOptional(root, configPath) ?? '') !== current.configHash) throw new Error('项目配置已变化；重新进入当前上下文再执行，未写入旧位置。');
    return await writeLocks.run(key, operation);
  } finally { await removeExact(root, lock, token); }
}
