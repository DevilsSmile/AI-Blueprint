import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { configPath } from './project.mjs';
import { discover } from './discovery.mjs';
import { context, locations, trackingScope, observationScope, historicalPath, managedPath } from './context.mjs';
import { nativePaths } from './context.mjs';
import { hashText, encodeJson, readOptional, writeExclusive, removeExact, safePath, statsIfPresent } from './filesystem.mjs';
export * from './filesystem.mjs';
export { locations, trackingScope, observationScope } from './context.mjs';
export const defaultRoot = fileURLToPath(new URL('../../', import.meta.url));
export const documentPath = historicalPath;
export const { ledgerPath, logPath, pendingDirectory, captureDirectory } = nativePaths;
export const documentScanScope = ['**/*.md'];
export const statisticsScanScope = documentScanScope;
const publicationLocks = new AsyncLocalStorage();

export async function collectDocumentPaths(root, options = {}) {
  const current = context(root), paths = locations(root);
  const scope = options.includeBlueprint ? current.config.scope : current.execution.tracking;
  const result = await discover(root, { scope: { include: scope.include,
    exclude: [...scope.exclude, paths.logPath, paths.indexMarkdownPath,
      ...['captureDirectory', 'pendingDirectory', 'sessionDirectory', 'governanceDirectory'].map(key => paths[key] + '/**')] },
    limits: { maxEntries: options.maxEntries ?? Number.MAX_SAFE_INTEGER } }, { selfGovernance: current.selfGovernance });
  for (const [relative, entries] of result.inputs) if (Array.isArray(entries)) options.onDirectory?.(relative, entries);
  if (result.limited) options.onLimit?.('scope');
  for (const error of result.errors) {
    if (/符号链接|起点不是普通目录/.test(error.reason)) continue;
    if (options.onError) options.onError(error.path, new Error(error.reason)); else throw new Error(error.reason);
  }
  return result.paths;
}
export async function ensureRoot(root) {
  context(root);
  const file = await safePath(root, locations(root).ledgerPath);
  const stats = await statsIfPresent(file);
  if (stats && !stats.isFile()) throw new Error('历史输出必须是普通文件。');
}
export async function readDocument(root, relative) {
  managedPath(root, relative);
  const content = await readOptional(root, relative);
  return content === null ? null : { content, state: { path: relative, hash: hashText(content) } };
}
export async function withPublishLock(root, operation, { waitMs = 0 } = {}) {
  const lock = locations(root).publishLock, token = encodeJson({ operationId: randomUUID() });
  const key = root + '/' + lock;
  if (publicationLocks.getStore() === key) return operation();
  const deadline = Date.now() + waitMs;
  for (;;) {
    try { await writeExclusive(root, lock, token); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) throw new Error('已有发布锁；确认没有发布进程后才可人工处理。');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  try {
    const current = context(root);
    if (current.configHash && hashText(await readOptional(root, configPath) ?? '') !== current.configHash) throw new Error('项目配置已变化；重新进入当前上下文再执行，未写入旧位置。');
    return await publicationLocks.run(key, operation);
  } finally { await removeExact(root, lock, token); }
}
