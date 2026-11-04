import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { configPath } from './project.mjs';
import { discover } from './discovery.mjs';
import { context, locations, indexScope, observationScope, documentPath, managedPath } from './context.mjs';
import { hashText, encodeJson, readOptional, writeExclusive, removeExact, safePath, statsIfPresent } from './filesystem.mjs';
export * from './filesystem.mjs';
export { locations, indexScope, observationScope } from './context.mjs';
export const defaultRoot = fileURLToPath(new URL('../../', import.meta.url));
export { documentPath } from './context.mjs';
export const documentScanScope = ['**/*.md'];
export const statisticsScanScope = documentScanScope;
const writeLocks = new AsyncLocalStorage();

export async function collectDocumentPaths(root, options = {}) {
  const current = context(root), paths = locations(root);
  const scope = options.includeBlueprint ? current.config.scope : current.execution.indexScope;
  const result = await discover(root, { scope: { include: scope.include,
    exclude: [...scope.exclude, paths.indexMarkdownPath,
      ...['governanceDirectory'].map(key => paths[key] + '/**')] },
    limits: { maxEntries: options.maxEntries ?? Number.MAX_SAFE_INTEGER } }, { selfGovernance: current.selfGovernance });
  for (const [relative, entries] of result.inputs) if (Array.isArray(entries)) options.onDirectory?.(relative, entries);
  if (result.limited) options.onLimit?.('scope');
  for (const error of result.errors) {
    if (/符号链接|起点不是普通目录/.test(error.reason)) continue;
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
