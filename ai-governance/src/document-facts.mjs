import { locations, context } from './context.mjs';
import path from 'node:path';
import { lstat } from 'node:fs/promises';
import { hashText, relativePath, safePath } from './document-sync-utils.mjs';
import { parseBatches, reviewCoverage, signalCoverage } from './document-governance-records.mjs';

// 无 CLI、无写入；由现有巡检入口提供同一份正文、读取预算和输入指纹。
export const factsProtocol = 3;
import { declaration, references, headingIds, cycles } from './markdown.mjs';
export { declaration, references } from './markdown.mjs';
const hashes = /^[0-9a-f]{64}$/;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const text = value => typeof value === 'string' && !!value.trim();
const object = value => value && typeof value === 'object' && !Array.isArray(value);

function governanceRecords(directory) {
  const strict = parseBatches({ ...directory, directory: locations().governanceDirectory, values: directory.values.filter(f => f.value?.recordProtocol !== undefined) });
  const signals = [], reviews = [], actions = [], errors = [], seen = new Set();
  let complete = directory.complete;
  for (const file of directory.values.filter(f => f.value?.recordProtocol === undefined)) {
    const batch = file.value;
    const valid = batch?.schemaVersion === 1 && typeof batch.batchId === 'string' && uuid.test(batch.batchId) && text(batch.executor)
      && file.relative.endsWith(`/${batch.batchId}.json`) && ['signals', 'reviews', 'actions'].every(k => Array.isArray(batch[k]))
      && ['signals', 'reviews', 'actions'].some(k => batch[k].length);
    if (!valid) { complete = false; errors.push({ path: file.relative, reason: '批次核心格式不支持或不可读' }); continue; }
    for (const [kind, output, required] of [['signals', signals, ['kind', 'targets', 'related', 'reason', 'evidence', 'processedAt']],
      ['reviews', reviews, ['task', 'targets', 'rules', 'coverage', 'outcome', 'evidence', 'signalIds', 'reviewedAt']],
      ['actions', actions, ['targets', 'reviewIds', 'decision', 'authorization', 'before', 'after', 'status', 'validation', 'recovery']]]) {
      for (const event of batch[kind]) {
        const targets = event?.targets;
        const targetValid = Array.isArray(targets) && targets.length > 0 && targets.every(t => object(t) && text(t.path)
          && ((typeof t.hash === 'string' && hashes.test(t.hash)) || t.hash === null)
          && (t.documentId === undefined || (typeof t.documentId === 'string' && uuid.test(t.documentId))));
        const time = kind === 'signals' ? event?.processedAt : kind === 'reviews' ? event?.reviewedAt : null;
        const validTime = kind === 'actions' || (typeof time === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(time) && Number.isFinite(Date.parse(time)));
        if (!object(event) || typeof event.id !== 'string' || !uuid.test(event.id) || seen.has(event.id) || !required.every(k => Object.hasOwn(event, k)) || !targetValid || !validTime) {
          complete = false; errors.push({ path: file.relative, id: event?.id ?? null, reason: '事件重复、字段或时间无效；不用于覆盖判断' }); continue;
        }
        try { for (const target of targets) relativePath(target.path); } catch { complete = false; errors.push({ path: file.relative, id: event.id, reason: '目标路径无效' }); continue; }
        seen.add(event.id); output.push({ ...event, recordProtocol: 0, batchId: batch.batchId, source: file.relative });
      }
    }
  }
  complete &&= strict.complete;
  for (const e of [...strict.signals, ...strict.reviews, ...strict.actions]) if (seen.has(e.id)) { complete = false; errors.push({ id: e.id, reason: '旧记录与完整协议记录重复身份' }); }
  return { status: complete ? 'complete-in-scope' : 'incomplete', complete,
    signals: [...signals, ...strict.signals], reviews: [...reviews, ...strict.reviews], actions: [...actions, ...strict.actions],
    errors: [...errors, ...strict.errors], superseded: strict.superseded };
}

export async function buildFacts(root, documents, reads, recordFiles, { maxReferences = 5000, inputs }) {
  const { ledgerPath, pendingDirectory, indexJsonPath, governanceDirectory } = locations(root);
  const relations = [], facts = [], targetCache = new Map(), anchors = new Map();
  const records = governanceRecords(recordFiles);
  const normalize = t => t.replace(/\r\n/g, '\n');
  let referencesLimited = false;
  async function target(raw, source, rootRelative) {
    if (!raw) return { status: 'unresolved', target: null, anchor: null };
    if (/^[a-z][a-z\d+.-]*:/i.test(raw) || raw.startsWith('//')) return { status: 'external', target: null, anchor: null };
    let decoded;
    try { decoded = decodeURIComponent(raw.replace(/\\([()[\] ])/g, '$1')); } catch { return { status: 'unresolved', target: null, anchor: null }; }
    const [location, fragment] = decoded.split('#');
    const file = location.split('?')[0];
    const relative = file ? path.posix.normalize(path.posix.join(rootRelative || file.startsWith('/') ? '' : path.posix.dirname(source), file.replace(/^\//, ''))) : source;
    try { relativePath(relative); } catch { return { status: 'unsafe', target: relative, anchor: fragment ?? null }; }
    if (relative.startsWith('ai-governance/') && !context(root).selfGovernance) return { status: 'excluded-self', target: relative, anchor: fragment ?? null, anchorStatus: 'not-checked' };
    if (!targetCache.has(relative)) {
      let result;
      try {
        const stats = await lstat(await safePath(root, relative));
        result = { status: stats.isFile() ? 'present' : stats.isDirectory() ? 'directory' : 'unsupported' };
      } catch (error) { result = { status: error.code === 'ENOENT' ? 'missing' : 'error', ...(error.code === 'ENOENT' ? {} : { reason: error.message }) }; }
      targetCache.set(relative, result); inputs.push(['reference-target', relative, result]);
    }
    const result = targetCache.get(relative);
    let anchorStatus = fragment ? 'not-checked' : 'not-applicable';
    const read = reads.get(relative);
    if (fragment && read?.status === 'present' && relative.endsWith('.md')) {
      if (!anchors.has(relative)) anchors.set(relative, headingIds(normalize(read.content)));
      const parsed = anchors.get(relative);
      anchorStatus = parsed.ids.has(fragment) ? 'present' : parsed.complete ? 'missing' : 'not-checked';
    }
    return { ...result, target: relative, anchor: fragment ?? null, anchorStatus };
  }
  for (const document of documents) {
    const read = reads.get(document.path);
    const metadata = read?.status === 'present' ? declaration(read.content, document.path, context(root).config.bindings) : { status: 'not-read', value: null };
    let parsed = { refs: [], truncated: false };
    if (read?.status === 'present') parsed = references(read.content, metadata, Math.max(0, maxReferences - relations.length));
    referencesLimited ||= parsed.truncated;
    for (const ref of parsed.refs) relations.push({ source: document.path, ...ref, ...await target(ref.raw, document.path, ref.rootRelative) });
    const identities = new Set([...document.registered.heads, ...document.published.heads].map(h => h.documentId));
    const matchesTarget = t => identities.size && t.documentId ? identities.has(t.documentId) : t.path === document.path;
    const related = event => event.targets.some(matchesTarget);
    const subject = { path: document.path, actual: document.actual, documentId: identities.size === 1 ? [...identities][0] : undefined };
    const reviewEntries = records.reviews.filter(related).map(review => ({ ...review,
      targetVersion: review.targets.find(matchesTarget)?.hash === document.actual.hash ? 'matches' : 'different-or-unknown',
      identityBasis: identities.size && review.targets.find(matchesTarget)?.documentId ? 'document-id' : 'path-only',
      scopeInterpretation: 'recorded-claim-only', rulesRechecked: false,
      ...(review.recordProtocol === 1 ? { versionCoverage: reviewCoverage(review, subject, reads), superseded: records.superseded.includes(review.id) } : {}) }));
    const currentReviews = records.complete ? reviewEntries.filter(r => r.versionCoverage?.status === 'covered' && !r.superseded) : [];
    const taskCoverage = [...new Set(reviewEntries.filter(r => r.recordProtocol === 1).map(r => r.task.id))].map(task => {
      const active = reviewEntries.filter(r => r.recordProtocol === 1 && r.task.id === task && !r.superseded);
      const full = active.filter(r => r.coverage.kind === 'full-document');
      const matching = records.complete ? full.filter(r => r.versionCoverage.status === 'covered') : [];
      const conflict = new Set(matching.map(r => r.outcome)).size > 1;
      return { task, status: !records.complete ? 'unknown' : conflict ? 'conflict' : matching.length ? 'covered'
        : active.some(r => r.versionCoverage.status === 'stale') ? 'stale' : active.some(r => r.versionCoverage.status === 'partial') ? 'partial' : 'unknown',
      lastMatchingFullReviewAt: conflict || !matching.length ? null : matching.map(r => r.reviewedAt).sort().at(-1),
      latestRecordedFullReviewAt: full.length ? full.map(r => r.reviewedAt).sort().at(-1) : null };
    });
    facts.push({ path: document.path, actual: document.actual, declaration: metadata,
      tracking: { supported: document.trackedScope, index: document.index, published: document.published, registered: document.registered },
      reviewEvidence: { status: records.complete ? 'records-enumerated-not-semantic-proof' : 'unknown-coverage',
        records: reviewEntries, taskCoverage, fullDocumentReviews: currentReviews.map(r => ({ id: r.id, task: r.task.id, reviewedAt: r.reviewedAt })),
        conflictingTasks: [...new Set(currentReviews.map(r => r.task.id))].filter(task => new Set(currentReviews.filter(r => r.task.id === task).map(r => r.outcome)).size > 1) },
      processingSignals: records.signals.filter(signal => related(signal) || signal.related?.some(matchesTarget)).map(signal => ({ ...signal,
        linkedReviews: records.reviews.filter(review => Array.isArray(review.signalIds) && review.signalIds.includes(signal.id)).map(review => review.id),
        verification: signal.recordProtocol === 1 ? signalCoverage(signal, records, reads) : { status: 'unknown', reason: '旧记录只有核心字段，不升级为已核验' } })) });
  }
  const docRelations = relations.filter(r => r.target?.endsWith('.md') && ['present', 'missing', 'error'].includes(r.status));
  const referencesByTarget = [...new Set(docRelations.map(r => r.target))].sort().map(p => {
    const incoming = docRelations.filter(r => r.target === p && r.source !== p);
    return { path: p, sourceCount: new Set(incoming.map(r => r.source)).size, occurrences: incoming.length,
      selfOccurrences: docRelations.filter(r => r.target === p && r.source === p).length };
  });
  return { schemaVersion: 1, protocol: factsProtocol,
    sources: { bodies: 'current-workspace', declarations: 'top-document-metadata-block',
      index: indexJsonPath, published: ledgerPath,
      pending: pendingDirectory, governance: governanceDirectory },
    coverage: { bodies: documents.filter(d => d.actual.status === 'present').map(d => d.path), referencesLimited,
      referenceSyntax: 'inline-and-reference-markdown-plus-valid-declarations; no-bare-path-or-html-inference',
      governance: records.status, semanticReviewPerformed: false, readIsAcknowledgment: false },
    documents: facts, relations, referencesByTarget,
    cycles: { references: cycles(docRelations.filter(r => r.status === 'present')), upstream: cycles(docRelations.filter(r => r.kind === 'upstream' && r.status === 'present')) },
    governance: { ...records, checkpointHash: recordFiles.checkpointHash ?? null },
    versioning: { hashAlgorithm: 'sha256', normalization: 'only-CRLF-to-LF', snapshot: 'observed-inputs-not-transactional', cache: 'none',
      contentFingerprint: hashText(JSON.stringify(documents.map(d => [d.path, d.actual.status, d.actual.hash ?? null]))) } };
}
