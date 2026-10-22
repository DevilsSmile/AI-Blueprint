import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readOptional, relativePath, encodeJson, hashText, writeExclusive } from './filesystem.mjs';
import { validateExecution } from './execution-profile.mjs';
import { pattern } from './scope.mjs';
export { pattern, matches } from './scope.mjs';

export const configPath = 'ai-governance/project/config.json';
export const frameworkVersion = 1;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const require = (value, message) => { if (!value) throw new Error(message); };
const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string' && item.trim());
const keys = (value, allowed) => require(object(value) && Object.keys(value).every(key => allowed.includes(key)), '配置包含未知字段或不是对象。');

export function validateConfig(value) {
  keys(value, ['schemaVersion', 'frameworkVersion', 'projectId', 'name', 'scope', 'bindings', 'limits', 'execution']);
  require(value.schemaVersion === 1 && value.frameworkVersion === frameworkVersion, '不支持的配置版本。');
  require(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value.projectId), '项目身份必须为 UUID。');
  require(typeof value.name === 'string' && value.name.trim(), '缺少项目名称。');
  keys(value.scope, ['include', 'exclude']);
  require(strings(value.scope.include) && value.scope.include.length > 0 && strings(value.scope.exclude), '范围必须是 include/exclude 路径模式数组。');
  [...value.scope.include, ...value.scope.exclude].forEach(pattern);
  keys(value.bindings, ['entries', 'authority', 'blueprintRoots', 'skillRoots']);
  for (const name of ['entries', 'authority', 'blueprintRoots', 'skillRoots']) {
    require(strings(value.bindings[name]), `缺少绑定数组：${name}`);
    value.bindings[name].forEach(relativePath);
  }
  keys(value.limits, ['maxEntries', 'maxFiles', 'maxBytes', 'maxReferences']);
  for (const name of ['maxEntries', 'maxFiles', 'maxBytes', 'maxReferences']) require(Number.isSafeInteger(value.limits[name]) && value.limits[name] > 0, `无效限额：${name}`);
  if (value.execution !== undefined) validateExecution(value.execution);
  return value;
}

export function makeConfig(root, input = {}) {
  keys(input, ['name', 'scope', 'bindings', 'limits', 'execution']);
  return validateConfig({ schemaVersion: 1, frameworkVersion, projectId: randomUUID(), name: input.name ?? path.basename(path.resolve(root)),
    scope: input.scope ?? { include: ['**/*.md'], exclude: ['dist/**', 'build/**', 'coverage/**'] },
    bindings: { entries: [], authority: [], blueprintRoots: [], skillRoots: [], ...input.bindings },
    limits: { maxEntries: 10000, maxFiles: 50, maxBytes: 2 * 1024 * 1024, maxReferences: 5000, ...input.limits },
    ...(input.execution ? { execution: input.execution } : {}) });
}

export async function loadProject(root) {
  const raw = await readOptional(root, configPath);
  require(raw !== null, `尚未初始化：${configPath}。先预览 init --check。`);
  require(Buffer.byteLength(raw) <= 1024 * 1024, '项目配置超过 1 MiB。');
  return { config: validateConfig(JSON.parse(raw)), raw, hash: hashText(raw) };
}

export async function initializeProject(root, input, { check = false } = {}) {
  const candidate = makeConfig(root, input);
  const raw = await readOptional(root, configPath);
  if (raw !== null) {
    const current = validateConfig(JSON.parse(raw));
    if (input === undefined) return { status: 'already-initialized', config: current, path: configPath };
    candidate.projectId = current.projectId;
    if (input.execution === undefined && current.execution) candidate.execution = current.execution;
    require(isDeepStrictEqual(current, candidate), '已存在不同配置；init 不覆盖。明确编辑项目适配后再检查。');
    return { status: 'already-initialized', config: current, path: configPath };
  }
  if (check) return { status: 'preview', config: candidate, path: configPath };
  try { await writeExclusive(root, configPath, encodeJson(candidate)); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return initializeProject(root, input, { check: true });
  }
  return { status: 'initialized', config: candidate, path: configPath };
}
