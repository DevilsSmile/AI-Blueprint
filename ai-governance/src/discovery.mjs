import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { relativePath, safePath, hashText, encodeJson } from './filesystem.mjs';
import { matches } from './project.mjs';

const ignoredSegments = new Set(['.git', 'node_modules', '.codegraph', '.expo']);
export function isSelf(value) { return value === 'ai-governance' || value.startsWith('ai-governance/'); }
export function accepted(value, config, { selfGovernance = false } = {}) {
  relativePath(value);
  if (value.split('/').some(part => ignoredSegments.has(part))) return false;
  if (isSelf(value) && !selfGovernance) return false;
  // 生成视图、运行状态不作为正文再次登记；授权自治理也不改变其数据身份。
  if (/^ai-governance\/(?:runtime|views|data)(?:\/|$)/.test(value)) return false;
  return value.endsWith('.md') && config.scope.include.some(glob => matches(value, glob))
    && !config.scope.exclude.some(glob => matches(value, glob));
}

export async function discover(root, config, options = {}) {
  const absolute = path.resolve(root), stats = await lstat(absolute);
  if (!stats.isDirectory() || stats.isSymbolicLink()) throw new Error('项目根必须为真实目录。');
  const paths = [], inputs = [], errors = [];
  let entries = 0, complete = true;
  const prefixes = [...new Set(config.scope.include.filter(glob => /[*?]/.test(glob)).map(glob => {
    const segments = glob.split('/');
    const wildcard = segments.findIndex(part => /[*?]/.test(part));
    return wildcard < 0 ? segments.slice(0, -1).join('/') : segments.slice(0, wildcard).join('/');
  }))].sort();
  const roots = prefixes.filter((prefix, index) => !prefixes.some((other, j) => j !== index && (other === '' || prefix.startsWith(other + '/'))));
  async function visit(relative) {
    if (!complete) return;
    if (relative && (relative.split('/').some(part => ignoredSegments.has(part)) || (isSelf(relative) && !options.selfGovernance)
      || /^ai-governance\/(?:runtime|views|data)(?:\/|$)/.test(relative))) return;
    if (relative && config.scope.exclude.some(glob => glob.endsWith('/**') && (relative === glob.slice(0, -3) || matches(relative, glob)))) return;
    try {
      const directory = relative ? await safePath(absolute, relative) : absolute;
      let directoryStats;
      try { directoryStats = await lstat(directory); }
      catch (error) { if (error.code !== 'ENOENT') throw error; inputs.push([relative, 'missing']); return; }
      if (!directoryStats.isDirectory() || directoryStats.isSymbolicLink()) throw new Error('发现起点不是普通目录。');
      const children = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
      inputs.push([relative, children.map(entry => [entry.name, entry.isSymbolicLink() ? 'link' : entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other'])]);
      for (const entry of children) {
        if (++entries > config.limits.maxEntries) { complete = false; break; }
        const child = relative ? `${relative}/${entry.name}` : entry.name;
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) await visit(child);
        else if (entry.isFile() && accepted(child, config, options)) paths.push(child);
        if (!complete) break;
      }
    } catch (error) { errors.push({ path: relative, reason: error.message }); inputs.push([relative, 'error', error.message]); }
  }
  for (const literal of config.scope.include.filter(glob => !/[*?]/.test(glob))) {
    if (!accepted(literal, config, options)) continue;
    if (++entries > config.limits.maxEntries) { complete = false; break; }
    try {
      const file = await safePath(absolute, literal);
      const value = await lstat(file);
      inputs.push([literal, value.isFile() ? 'file' : 'other']);
      if (value.isFile()) paths.push(literal);
    } catch (error) {
      inputs.push([literal, error.code === 'ENOENT' ? 'missing' : 'error']);
      if (error.code !== 'ENOENT') errors.push({ path: literal, reason: error.message });
    }
  }
  for (const start of roots) await visit(start);
  return { paths: [...new Set(paths)].sort(), complete: complete && errors.length === 0, limited: !complete, entries, errors,
    fingerprint: hashText(encodeJson({ scope: config.scope, limits: config.limits, selfGovernance: !!options.selfGovernance, inputs })), inputs };
}
