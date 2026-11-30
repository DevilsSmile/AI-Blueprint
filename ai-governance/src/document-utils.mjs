import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { configPath } from './project.mjs';
import { context, locations } from './context.mjs';
import { hashText, encodeJson, readOptional, writeExclusive, removeExact } from './filesystem.mjs';

const writeLocks = new AsyncLocalStorage();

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
