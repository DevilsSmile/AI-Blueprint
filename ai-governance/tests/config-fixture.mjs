import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { frameworkVersion, validateConfig } from '../src/project.mjs';

// 仅构造隔离测试样本；不写文件，不作为项目接入或配置生成API。
export function makeConfig(root, input = {}) {
  return validateConfig({ schemaVersion: 1, frameworkVersion, projectId: randomUUID(), name: path.basename(path.resolve(root)),
    scope: { include: ['**/*.md'], exclude: ['dist/**', 'build/**', 'coverage/**'] }, ...input,
    bindings: { entries: [], authority: [], blueprintRoots: [], skillRoots: [], ...input.bindings },
    limits: { maxEntries: 10000, maxFiles: 50, maxBytes: 2097152, maxReferences: 5000, ...input.limits } });
}
