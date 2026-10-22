import { relativePath } from './filesystem.mjs';
const require = (value, message) => { if (!value) throw new Error(message); };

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
