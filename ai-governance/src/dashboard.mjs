import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { context } from './context.mjs';
import { accepted } from './discovery.mjs';
import { inspect } from './inspect-document-sync.mjs';
import { history } from './document-changes.mjs';
import { hashText, encodeJson, readOptional, safePath, writeAtomic } from './filesystem.mjs';
import { withPublishLock } from './document-sync-utils.mjs';
import { renderDashboard } from './dashboard-view.mjs';

export const dashboardPaths = Object.freeze({ state: 'ai-governance/runtime/dashboard.json', html: 'ai-governance/views/dashboard.html' });
export const sampleLimit = 90;
const day = 86400000;
const maintenanceKinds = new Set(['编辑', '吸收', '合并', '迁移', '退出']);
const maintenanceOperations = new Set(['修订', '吸收', '迁移', '归档', '删除']);
const require = (condition, message) => { if (!condition) throw new Error(message); };
const directory = source => source.includes('/') ? source.slice(0, source.lastIndexOf('/')) : '(根目录)';
const topDirectory = source => source.includes('/') ? source.split('/')[0] : '(根目录)';
const same = (a, b) => a.documentId && b.documentId ? a.documentId === b.documentId : a.path === b.path;
const key = subject => subject.documentId ?? `path:${subject.path}`;

export function subjectsOf(facts) {
  return facts.documents.filter(doc => doc.actual.status === 'present').map(doc => {
    const ids = new Set(doc.tracking.registered.heads.filter(h => h.after?.path === doc.path).map(h => h.documentId));
    return { path: doc.path, hash: doc.actual.hash, documentId: ids.size === 1 && ['match', 'different'].includes(doc.tracking.registered.status) ? [...ids][0] : null };
  });
}

// 只沿可靠身份识别迁移；无身份对象只按路径比较，不靠相同 hash 猜身份。
export function compareSubjects(subjects, baseline) {
  const available = new Set(baseline.map((_, i) => i)), matched = new Set(), added = new Set(), moved = new Set();
  for (const subject of subjects) {
    let index = baseline.findIndex((old, i) => available.has(i) && subject.documentId && old.documentId === subject.documentId);
    if (index < 0) index = baseline.findIndex((old, i) => available.has(i) && old.path === subject.path && (!old.documentId || !subject.documentId));
    if (index < 0) added.add(subject.path);
    else { available.delete(index); matched.add(subject.path); if (baseline[index].path !== subject.path) moved.add(subject.path); }
  }
  return { matched, added, moved, exited: [...available].map(i => baseline[i]) };
}

export function aggregateDashboard(facts, subjects, baseline, records, now) {
  const changes = compareSubjects(subjects, baseline);
  const existing = new Set(subjects.map(s => s.path));
  const superseded = new Set(facts.governance.superseded ?? []);
  const flags = new Map();
  const identityByPath = new Map();
  for (const subject of [...baseline, ...subjects, ...facts.governance.signals.flatMap(e => e.targets), ...facts.governance.reviews.flatMap(e => e.targets), ...facts.governance.actions.flatMap(e => e.targets)]) {
    if (!subject.documentId) continue;
    if (!identityByPath.has(subject.path)) identityByPath.set(subject.path, new Set());
    identityByPath.get(subject.path).add(subject.documentId);
  }
  const evidenceKey = subject => subject.documentId ?? (identityByPath.get(subject.path)?.size === 1 ? [...identityByPath.get(subject.path)][0] : key(subject));
  for (const doc of facts.documents.filter(d => existing.has(d.path))) {
    const subject = subjects.find(s => s.path === doc.path);
    const direct = event => event.targets.some(target => same(target, subject));
    const maintained = facts.governance.signals.some(e => maintenanceKinds.has(e.kind) && direct(e))
      || facts.governance.actions.some(e => ['applied', 'verified'].includes(e.status) && maintenanceOperations.has(e.decision.operation) && direct(e));
    const reviews = doc.reviewEvidence.records;
    const currentReviewed = doc.reviewEvidence.fullDocumentReviews.length > 0 && doc.reviewEvidence.conflictingTasks.length === 0;
    const conflict = doc.reviewEvidence.conflictingTasks.length > 0;
    flags.set(doc.path, { maintained: +maintained,
      reviewedEver: +reviews.some(e => e.recordProtocol === 1 && e.coverage.kind === 'full-document'),
      currentReviewed: +currentReviewed, reviewConflict: +conflict,
      reviewStale: +(!currentReviewed && !conflict && reviews.some(e => !e.superseded && e.versionCoverage?.status === 'stale')),
      reviewPartial: +(!currentReviewed && !conflict && reviews.some(e => !e.superseded && e.coverage.kind === 'partial')),
      reviewUnknown: +(!currentReviewed && !conflict && !reviews.some(e => !e.superseded && ['stale', 'partial'].includes(e.versionCoverage?.status))),
      noReviewRecord: +(reviews.length === 0) });
  }
  const blank = name => ({ directory: name, total: 0, existing: 0, added: 0, exited: 0, moved: 0,
    maintained: 0, reviewedEver: 0, currentReviewed: 0, reviewStale: 0, reviewPartial: 0, reviewUnknown: 0, reviewConflict: 0, noReviewRecord: 0 });
  const aggregate = grouping => {
    const groups = new Map();
    const row = source => { const name = grouping(source); if (!groups.has(name)) groups.set(name, blank(name)); return groups.get(name); };
    for (const subject of subjects) {
      const item = row(subject.path); item.total++; item.existing += +changes.matched.has(subject.path);
      item.added += +changes.added.has(subject.path); item.moved += +changes.moved.has(subject.path);
      for (const [field, value] of Object.entries(flags.get(subject.path))) item[field] += value;
    }
    for (const old of changes.exited) row(old.path).exited++;
    return [...groups.values()].sort((a, b) => b.total - a.total || a.directory.localeCompare(b.directory));
  };
  const top = aggregate(topDirectory), direct = aggregate(directory);
  const total = top.reduce((sum, item) => { for (const field of Object.keys(sum)) if (field !== 'directory') sum[field] += item[field]; return sum; }, blank('总计'));
  const periods = [7, 30].map(days => {
    const enrollments = new Set(), maintained = new Set(), reviewed = new Set(), partial = new Set();
    const within = stamp => Number.isFinite(Date.parse(stamp)) && Date.parse(stamp) >= now.getTime() - days * day && Date.parse(stamp) <= now.getTime();
    const roots = records.filter(r => ['baseline', 'add'].includes(r.kind) && r.parents.length === 0 && r.after && within(r.registeredAt));
    for (const record of roots) enrollments.add(record.documentId);
    const addTargets = (set, targets) => { for (const target of targets) set.add(evidenceKey(target)); };
    for (const event of facts.governance.signals) if (maintenanceKinds.has(event.kind) && within(event.processedAt)) addTargets(maintained, event.targets);
    for (const event of facts.governance.actions) if (['applied', 'verified'].includes(event.status) && maintenanceOperations.has(event.decision.operation) && within(event.recordedAt)) addTargets(maintained, event.targets);
    for (const event of facts.governance.reviews) if (event.recordProtocol === 1 && within(event.reviewedAt)) {
      if (event.coverage.kind === 'full-document') addTargets(reviewed, event.targets);
      else if (event.coverage.kind === 'partial') addTargets(partial, event.targets);
    }
    return { days, firstEnrolled: enrollments.size, maintained: maintained.size, reviewed: reviewed.size, partiallyReviewed: partial.size };
  });
  return { total, directories: { top, direct }, periods,
    evidence: { signals: facts.governance.signals.length, reviews: facts.governance.reviews.length, actions: facts.governance.actions.length,
      superseded: superseded.size, retainedRecordsOnly: true } };
}

function validateState(value, projectId, scopeHash) {
  require(value?.protocol === 1 && value.projectId === projectId && value.scopeHash === scopeHash,
    '统计状态版本、项目身份或范围已变化；保留原面板，核对后显式 --reset-baseline。');
  require(value.baseline && Number.isFinite(Date.parse(value.baseline.at)) && Array.isArray(value.baseline.subjects)
    && value.baseline.subjects.length <= 10000 && value.baseline.subjects.every(s => typeof s.path === 'string' && /^[a-f0-9]{64}$/.test(s.hash)
      && (s.documentId === null || typeof s.documentId === 'string')) && new Set(value.baseline.subjects.map(s => s.path)).size === value.baseline.subjects.length,
  '统计基线损坏，不能自动重建。');
  require(Array.isArray(value.samples) && value.samples.length <= sampleLimit && value.samples.every(s => s && Number.isFinite(Date.parse(s.at))
    && typeof s.fingerprint === 'string' && s.total && ['total', 'added', 'exited', 'maintained', 'reviewedEver', 'currentReviewed'].every(k => Number.isSafeInteger(s.total[k]) && s.total[k] >= 0)), '统计趋势损坏，不能自动覆盖。');
  return value;
}

export async function updateDashboard(root, { maxFiles = 1000, maxBytes = 16 * 1024 * 1024, resetBaseline = false, now = new Date() } = {}) {
  require(Number.isFinite(now.getTime()), '统计时间无效。');
  return withPublishLock(root, async () => {
    const { config } = context(root);
    const paths = context(root).execution.paths;
    for (const output of Object.values(dashboardPaths)) require(!Object.values(paths).includes(output)
      && !['captureDirectory', 'pendingDirectory', 'sessionDirectory', 'governanceDirectory'].some(k => output.startsWith(paths[k] + '/')),
    '面板固定输出与现有执行存储冲突，未写入。');
    const report = await inspect(root, { facts: true, discover: true, reviewDependencies: true, maxFiles, maxBytes, maxDiscoveryEntries: config.limits.maxEntries, maxReferences: config.limits.maxReferences });
    require(report.scope.metadataComplete && report.facts.coverage.discoveryComplete && report.facts.coverage.bodyInputsComplete && report.facts.coverage.reviewDependencies.complete,
      '统计采集不完整，未覆盖面板或基线。请核对元数据、发现／正文预算和读取错误。');
    const facts = report.facts;
    facts.documents = facts.documents.filter(d => accepted(d.path, config));
    // 范围外及框架自身的留证不计入用户的文档活动总数。
    for (const group of ['signals', 'reviews', 'actions']) facts.governance[group] = facts.governance[group].map(event => ({ ...event,
      targets: event.targets.filter(target => accepted(target.path, config)) })).filter(event => event.targets.length);
    const source = await history(root);
    const subjects = subjectsOf(facts);
    require(subjects.length <= 10000, '比较基线超过当前容量，未写入。');
    const scopeHash = hashText(encodeJson({ protocol: 1, scope: config.scope, tracking: context(root).execution.tracking }));
    const raw = await readOptional(root, dashboardPaths.state);
    require(raw === null || Buffer.byteLength(raw) <= 8 * 1024 * 1024, '统计状态超过容量，未覆盖。');
    const previous = raw === null || resetBaseline ? null : validateState(JSON.parse(raw), config.projectId, scopeHash);
    const oldHtml = await readOptional(root, dashboardPaths.html);
    require(raw !== null || oldHtml === null || oldHtml.includes('name="ai-governance-dashboard" content="1"'), '面板目标已有来源不明的文件，不能覆盖。');
    const baseline = previous?.baseline ?? { at: now.toISOString(), subjects };
    const records = source.graph.ordered.filter(r => r.after && accepted(r.after.path, config));
    const summary = aggregateDashboard(facts, subjects, baseline.subjects, records, now);
    const fingerprint = hashText(encodeJson({ scopeHash, subjects, summary }));
    const samples = [...previous?.samples ?? []];
    if (samples.at(-1)?.fingerprint !== fingerprint) samples.push({ at: now.toISOString(), fingerprint, total: summary.total });
    const state = { protocol: 1, projectId: config.projectId, scopeHash, baseline, samples: samples.slice(-sampleLimit) };
    const page = { name: config.name, at: now.toISOString(), baselineAt: baseline.at, ...summary,
      samples: state.samples, coverage: { complete: true, observedDocuments: subjects.length,
        trackedDocuments: facts.documents.filter(d => d.actual.status === 'present' && d.tracking.supported).length,
        withoutStableIdentity: subjects.filter(s => !s.documentId).length, maxFiles, maxBytes },
      scope: config.scope, sampleLimit };
    const stateText = encodeJson(state);
    require(Buffer.byteLength(stateText) <= 8 * 1024 * 1024, '统计状态超过容量，未覆盖。');
    const html = renderDashboard(page);
    // 固定状态先保存；HTML失败后重试复用基线和采样，不创建第二套历史或回执。
    if (raw !== stateText) await writeAtomic(root, dashboardPaths.state, stateText);
    await writeAtomic(root, dashboardPaths.html, html);
    return { status: 'updated', path: await safePath(root, dashboardPaths.html), total: summary.total.total, metrics: summary.total,
      baselineAt: baseline.at, samples: state.samples.length, generatedAt: page.at };
  });
}

export async function viewDashboard(root) {
  require(await readOptional(root, dashboardPaths.html) !== null, '尚未生成面板，请先明确执行 dashboard update。');
  return { status: 'available', path: await safePath(root, dashboardPaths.html), rescanned: false };
}

export async function main(args = process.argv.slice(2)) {
  if (args.includes('--help')) { console.log('数据面板：dashboard update [--max-files 1000] [--max-bytes 16777216] [--reset-baseline]；dashboard view 只定位已有HTML。均支持 --root。更新不审核、登记、发布、发送或清理历史；比较基线首次生成，显式重设会重新开始90次有界趋势。'); return 0; }
  const action = args[0]; require(['update', 'view'].includes(action), '请选择 dashboard update 或 dashboard view。');
  let root = fileURLToPath(new URL('../../', import.meta.url)); const options = {}, seen = new Set();
  for (let i = 1; i < args.length; i++) {
    const flag = args[i]; require(!seen.has(flag), `重复参数：${flag}`); seen.add(flag);
    if (flag === '--reset-baseline' && action === 'update') { options.resetBaseline = true; continue; }
    require((flag === '--root' || action === 'update' && ['--max-files', '--max-bytes'].includes(flag)) && args[i + 1] && !args[i + 1].startsWith('--'), `未知参数或缺少值：${flag}`);
    const value = args[++i]; if (flag === '--root') root = path.resolve(value); else options[flag === '--max-files' ? 'maxFiles' : 'maxBytes'] = Number(value);
  }
  const result = action === 'update' ? await updateDashboard(root, options) : await viewDashboard(root);
  console.log(encodeJson(result)); return 0;
}
