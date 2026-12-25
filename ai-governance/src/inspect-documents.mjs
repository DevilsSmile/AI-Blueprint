import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { context } from './context.mjs';
import { buildGraph } from './graph.mjs';
import { relativePath } from './filesystem.mjs';

const positive = n => Number.isSafeInteger(n) && n > 0;
export async function inspect(root, options = {}) {
  const current = context(root);
  const allowed = ['paths', 'candidates', 'discover', 'maxFiles', 'maxBytes', 'maxReferences', 'maxDiscoveryEntries'];
  if (Object.keys(options).some(key => !allowed.includes(key))) throw new Error('未知检查选项。');
  const limits = { maxFiles: 50, maxBytes: 2097152, maxReferences: 5000, maxEntries: 10000, ...current.config.limits };
  for (const [option, key] of [['maxFiles', 'maxFiles'], ['maxBytes', 'maxBytes'], ['maxReferences', 'maxReferences'], ['maxDiscoveryEntries', 'maxEntries']]) {
    if (options[option] !== undefined) limits[key] = options[option];
  }
  if (!Object.values(limits).every(positive)) throw new Error('读取预算必须为正整数。');
  const requested = [...new Set([...(options.paths ?? []), ...(options.candidates ?? [])])];
  if (!requested.length && !options.discover) throw new Error('至少指定一个明确路径或 --discover。');
  requested.forEach(relativePath);
  const graph = await buildGraph(root, { ...current.config, limits }, { paths: requested.length ? requested : undefined, selfGovernance: current.selfGovernance });
  const findings = [
    ...graph.documents.filter(d => d.actual.status !== 'present').map(d => ({ code: 'body-unavailable', path: d.path, status: d.actual.status })),
    ...graph.documents.filter(d => ['invalid', 'unsupported'].includes(d.declaration.status)).map(d => ({ code: 'declaration-invalid', path: d.path })),
    ...graph.relations.filter(r => r.kind === 'knowledge-source' && r.consumerAnchorStatus !== 'present')
      .map(r => ({ code: 'knowledge-target-unavailable', path: r.source, anchor: r.consumerAnchor, status: r.consumerAnchorStatus })),
    ...graph.relations.filter(r => r.kind === 'knowledge-source' && !['present', 'missing', 'unsafe', 'error', 'unresolved'].includes(r.status))
      .map(r => ({ code: 'knowledge-source-unavailable', path: r.source, target: r.raw, status: r.status })),
    ...graph.relations.filter(r => ['missing', 'unsafe', 'error', 'unresolved'].includes(r.status) || r.anchorStatus === 'missing').map(r => ({ code: 'reference-unavailable', path: r.source, target: r.target,
      ...(r.kind === 'knowledge-source' ? { anchor: r.anchor, consumerAnchor: r.consumerAnchor } : {}) })),
  ];
  return { schemaVersion: 1, protocol: 5, mode: 'read-only', inputFingerprint: graph.fingerprint,
    scope: { requested: graph.documents.map(d => d.path), checked: graph.documents.filter(d => d.actual.status === 'present').map(d => d.path),
      unchecked: graph.documents.filter(d => d.actual.status !== 'present').map(d => d.path), limits,
      usage: { bodyFiles: graph.coverage.bodyFiles, bodyBytes: graph.coverage.bodyBytes }, discovery: graph.coverage.discovery,
      fullCollectionChecked: !!options.discover && graph.coverage.complete, limited: !graph.coverage.complete },
    summary: { status: findings.length || !graph.coverage.complete ? 'attention' : 'no-findings-in-scope', documents: graph.documents.length },
    // 显式路径检查不递归打开来源，单列尚未完成两端定位的关系。
    uncheckedKnowledgeSources: graph.relations.filter(r => r.kind === 'knowledge-source'
      && r.status === 'present' && r.anchorStatus === 'not-checked')
      .map(r => ({ path: r.source, anchor: r.consumerAnchor, source: r.raw })),
    coverage: graph.coverage, documents: graph.documents, relations: graph.relations, referencesByTarget: graph.referencesByTarget, cycles: graph.cycles,
    findings, boundaries: graph.limitations };
}
export async function main(args = process.argv.slice(2)) {
  if (args.includes('--help')) { console.log('轻量文档检查：inspect --path <正文>（可重复）或 --discover；--candidate 标记候选路径；预算 --max-files／--max-bytes／--max-references／--max-discovery-entries。只读检查当前声明、链接、锚点和关系，不读取历史治理记录。'); return 0; }
  const options = { paths: [], candidates: [] }, seen = new Set(); let root = fileURLToPath(new URL('../../', import.meta.url));
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (!['--path', '--candidate'].includes(flag) && seen.has(flag)) throw new Error('重复参数：' + flag); seen.add(flag);
    if (flag === '--discover') { options.discover = true; continue; }
    if (!['--path', '--candidate', '--root', '--max-files', '--max-bytes', '--max-references', '--max-discovery-entries'].includes(flag) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('未知参数或缺少值：' + flag);
    const value = args[++i];
    if (flag === '--root') root = path.resolve(value);
    else if (flag === '--path') options.paths.push(value);
    else if (flag === '--candidate') options.candidates.push(value);
    else options[{ '--max-files': 'maxFiles', '--max-bytes': 'maxBytes', '--max-references': 'maxReferences', '--max-discovery-entries': 'maxDiscoveryEntries' }[flag]] = Number(value);
  }
  const result = await inspect(root, options); console.log(JSON.stringify(result, null, 2)); return result.summary.status === 'attention' ? 1 : 0;
}
