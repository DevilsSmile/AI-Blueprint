import { open, lstat } from 'node:fs/promises';
import path from 'node:path';
import { accepted, discover, isSelf } from './discovery.mjs';
import { declaration, references, headingIds, cycles } from './markdown.mjs';
import { safePath, relativePath, hashText, encodeJson } from './filesystem.mjs';

export async function boundedRead(root, source, budget) {
  try {
    const file = await safePath(root, source);
    const handle = await open(file, 'r');
    try {
      const stats = await handle.stat();
      if (!stats.isFile()) throw new Error('不是普通文件。');
      if (stats.size > budget) return { status: 'limit' };
      const chunks = []; let total = 0;
      while (total <= budget) {
        const buffer = Buffer.alloc(Math.min(65536, budget + 1 - total));
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
        if (!bytesRead) return { status: 'present', content: Buffer.concat(chunks).toString('utf8'), bytes: total };
        total += bytesRead; chunks.push(buffer.subarray(0, bytesRead));
      }
      return { status: 'limit' };
    } finally { await handle.close(); }
  } catch (error) { return { status: error.code === 'ENOENT' ? 'missing' : 'error', reason: error.message }; }
}

export async function buildGraph(root, config, options = {}) {
  const discovery = options.paths?.length ? null : await discover(root, config, options);
  const requested = [...new Set(options.paths?.length ? options.paths : discovery.paths)].sort();
  for (const source of requested) if (!accepted(source, config, options)) throw new Error(`路径被范围或自治理权限排除：${source}`);
  const reads = options.reads ?? new Map(), documents = [], relations = [], targetCache = new Map(), input = [];
  let bytes = 0, files = 0, referencesLimited = false;
  for (const source of requested) {
    const read = files >= config.limits.maxFiles ? { status: 'limit' } : await boundedRead(root, source, config.limits.maxBytes - bytes);
    if (read.status === 'present') { bytes += read.bytes; files++; }
    reads.set(source, read);
    input.push([source, read.status, read.content === undefined ? read.reason ?? null : hashText(read.content)]);
    documents.push({ path: source, actual: { status: read.status, hash: read.content === undefined ? null : hashText(read.content), bytes: read.bytes ?? null, reason: read.reason ?? null },
      declaration: read.status === 'present' ? declaration(read.content, source, config.bindings) : { status: 'not-read', value: null }, semanticReview: 'not-performed' });
  }
  for (const document of documents) {
    const read = reads.get(document.path);
    if (read.status !== 'present') continue;
    const parsed = references(read.content, document.declaration, Math.max(0, config.limits.maxReferences - relations.length));
    referencesLimited ||= parsed.truncated;
    for (const ref of parsed.refs) {
      const relation = { source: document.path, ...ref, basis: ref.rootRelative ? 'declared' : 'parsed-link', semanticStatus: 'not-verified', target: null, status: 'unresolved', anchorStatus: 'not-checked' };
      if (!ref.raw) { relations.push(relation); continue; }
      if (/^[a-z][a-z\d+.-]*:/i.test(ref.raw) || ref.raw.startsWith('//')) { relations.push({ ...relation, status: 'external' }); continue; }
      let decoded;
      try { decoded = decodeURIComponent(ref.raw.replace(/\\([()[\] ])/g, '$1')); }
      catch { relations.push(relation); continue; }
      const [location, anchor] = decoded.split('#'), file = location.split('?')[0];
      const target = file ? path.posix.normalize(path.posix.join(ref.rootRelative || file.startsWith('/') ? '' : path.posix.dirname(document.path), file.replace(/^\//, ''))) : document.path;
      relation.target = target; relation.anchor = anchor ?? null;
      try { relativePath(target); }
      catch { relations.push({ ...relation, status: 'unsafe' }); continue; }
      if (isSelf(target) && !options.selfGovernance) { relations.push({ ...relation, status: 'excluded-self' }); continue; }
      if (!targetCache.has(target)) {
        let result;
        try { const stats = await lstat(await safePath(root, target)); result = stats.isFile() ? 'present' : stats.isDirectory() ? 'directory' : 'unsupported'; }
        catch (error) { result = error.code === 'ENOENT' ? 'missing' : 'error'; }
        targetCache.set(target, result); input.push(['target', target, result]);
      }
      relation.status = targetCache.get(target);
      if (!anchor) relation.anchorStatus = 'not-applicable';
      else if (reads.get(target)?.status === 'present' && target.endsWith('.md')) {
        const headings = headingIds(reads.get(target).content.replace(/\r\n/g, '\n'));
        relation.anchorStatus = headings.ids.has(anchor) ? 'present' : headings.complete ? 'missing' : 'not-checked';
      }
      relations.push(relation);
    }
  }
  const local = relations.filter(ref => ref.target?.endsWith('.md') && ['present', 'missing', 'error'].includes(ref.status));
  const counts = [...new Set(local.map(ref => ref.target))].sort().map(target => {
    const incoming = local.filter(ref => ref.target === target && ref.source !== target);
    return { path: target, sourceCount: new Set(incoming.map(ref => ref.source)).size, occurrences: incoming.length,
      selfOccurrences: local.filter(ref => ref.target === target && ref.source === target).length };
  });
  const loaded = new Set(documents.filter(document => document.actual.status === 'present').map(document => document.path));
  const upstreamEdges = local.filter(ref => ref.kind === 'upstream');
  const upward = new Map();
  for (const edge of upstreamEdges) { if (!upward.has(edge.source)) upward.set(edge.source, []); upward.get(edge.source).push(edge); }
  const rootSet = new Set(config.bindings.blueprintRoots);
  const reachability = source => {
    const queue = [source], seen = new Set(); let unknown = false;
    while (queue.length) {
      const current = queue.pop(); if (rootSet.has(current)) return 'declared-route-to-root';
      if (seen.has(current)) continue; seen.add(current);
      if (!loaded.has(current)) { unknown = true; continue; }
      for (const edge of upward.get(current) ?? []) {
        if (edge.status !== 'present') unknown = true;
        else queue.push(edge.target);
      }
    }
    return unknown ? 'unknown-coverage' : 'no-declared-route-in-scope';
  };
  const complete = (!discovery || discovery.complete) && documents.every(document => document.actual.status === 'present') && !referencesLimited;
  return { schemaVersion: 1, protocol: 1, projectId: config.projectId, source: 'current-workspace',
    coverage: { complete, discovery: discovery ? { ...discovery, inputs: undefined } : { mode: 'explicit-paths', complete: false },
      selfGovernance: !!options.selfGovernance, bodyFiles: files, bodyBytes: bytes, referencesLimited,
      semanticReviewPerformed: false, readIsAcknowledgment: false, bindings: config.bindings },
    fingerprint: hashText(encodeJson({ config, paths: requested, selfGovernance: !!options.selfGovernance, discovery: discovery?.fingerprint ?? null, input })),
    documents: documents.map(document => ({ ...document, upward: !rootSet.size ? 'blueprint-unbound' : document.actual.status === 'present' ? reachability(document.path) : 'unknown-coverage' })),
    relations, referencesByTarget: counts, cycles: { references: cycles(local), upstream: cycles(upstreamEdges) },
    limitations: ['只解析受支持的 Markdown 链接和有效声明，不推断裸路径、HTML 或内容相似度。',
      '关系存在及声明可达不证明职责正确、正式采用或允许删除。未递归读取引用目标；无入链不证明闲置。',
      '多文件读取不是事务快照；实际处置前重新核对。此输出不创建变更身份、审核记录或会话基线。'] };
}
