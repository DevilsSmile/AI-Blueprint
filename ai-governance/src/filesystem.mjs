import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';

export const hashText = content => createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex');
export const encodeJson = value => `${JSON.stringify(value, null, 2)}\n`;

export function relativePath(value) {
  if (typeof value !== 'string' || !value || /[\\:\x00-\x1f]/.test(value)
    || value.startsWith('/') || value.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error(`必须使用仓库相对路径和 /，不得越界：${value}`);
  }
  return value;
}

export async function statsIfPresent(file) {
  try { return await lstat(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function safePath(root, relative) {
  relativePath(relative);
  let current = path.resolve(root);
  const rootStats = await lstat(current);
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) throw new Error('仓库根目录必须为真实目录。');
  const parts = relative.split('/');
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    const stats = await statsIfPresent(current);
    if (stats?.isSymbolicLink()) throw new Error(`不允许符号链接：${relative}`);
    if (stats && index < parts.length - 1 && !stats.isDirectory()) throw new Error(`路径父级不是目录：${relative}`);
  }
  return current;
}

export async function readOptional(root, relative) {
  const file = await safePath(root, relative);
  const stats = await statsIfPresent(file);
  if (!stats) return null;
  if (!stats.isFile()) throw new Error(`必须为普通文件：${relative}`);
  return readFile(file, 'utf8');
}

export async function writeExclusive(root, relative, content) {
  const file = await safePath(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  const handle = await open(file, 'wx');
  try { await handle.writeFile(content, 'utf8'); }
  finally { await handle.close(); }
}

export async function writeAtomic(root, relative, content) {
  const file = await safePath(root, relative);
  const stats = await statsIfPresent(file);
  if (stats && !stats.isFile()) throw new Error(`输出必须为普通文件：${relative}`);
  const temporary = `${relative}.publish-${randomUUID()}`;
  try {
    await writeExclusive(root, temporary, content);
    await rename(await safePath(root, temporary), file);
  } finally {
    const tempFile = await safePath(root, temporary);
    if (await statsIfPresent(tempFile)) await unlink(tempFile);
  }
}

export async function removeExact(root, relative, expected) {
  if (await readOptional(root, relative) !== expected) throw new Error(`文件已变化，保留供核对：${relative}`);
  await unlink(await safePath(root, relative));
}
