import { Buffer } from 'node:buffer';
import { readOptional, relativePath, hashText } from './filesystem.mjs';

export const configPath = 'ai-governance/project/config.json';
export const frameworkVersion = 1;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const require = (value, message) => { if (!value) throw new Error(message); };
const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string' && item.trim());
const keys = (value, allowed) => require(object(value) && Object.keys(value).every(key => allowed.includes(key)), '配置包含未知字段或不是对象。');

export function pattern(value) {
  relativePath(value);
  require(!/[\[\]{}!]/.test(value), `范围只支持路径段中的 *、? 和独立 **：${value}`);
  require(value.split('/').every(segment => !segment.includes('**') || segment === '**'), `** 必须独占路径段：${value}`);
  return value;
}

export function matches(value, glob) {
  const parts = pattern(glob).split('/');
  const source = parts.map((part, index) => part === '**'
    ? index === parts.length - 1 ? '.*' : '(?:[^/]+/)*'
    : part.replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + (index < parts.length - 1 ? '/' : '')).join('');
  return new RegExp(`^${source}$`).test(value);
}

export const nativePaths = Object.freeze({ writeLock: 'ai-governance/runtime/write.lock' });
export function validateExecution(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).join(',') !== 'paths') throw new Error('执行上下文只允许 paths。');
  if (!value.paths || Object.keys(value.paths).join(',') !== 'writeLock') throw new Error('执行路径只允许 writeLock。');
  const location = relativePath(value.paths.writeLock);
  if (location.split('/').some(p => ['.git', 'node_modules', '.codegraph', '.agents'].includes(p))) throw new Error('执行输出不能指向仓库或工具控制目录。');
  return value;
}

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

export async function loadProject(root) {
  const raw = await readOptional(root, configPath);
  require(raw !== null, `缺少正式项目配置：${configPath}。请按配置协议准备文件，再运行 status 校验。`);
  require(Buffer.byteLength(raw) <= 1024 * 1024, '项目配置超过 1 MiB。');
  return { config: validateConfig(JSON.parse(raw)), raw, hash: hashText(raw) };
}
