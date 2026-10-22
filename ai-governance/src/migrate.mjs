import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';
import { locations, context, nativePaths, withExecution } from './context.mjs';
import { configPath, validateConfig } from './project.mjs';
import { history, files, renderLog } from './document-changes.mjs';
import { renderMarkdown } from './update-document-index.mjs';
import { readBatches, parseBatches } from './document-governance-records.mjs';
import { checkpointPath } from './checkpoint.mjs';
import { recordDependencies } from './record-dependencies.mjs';
import { withPublishLock } from './document-sync-utils.mjs';
import { encodeJson, hashText, readOptional, writeAtomic, writeExclusive, removeExact } from './filesystem.mjs';

const receiptPath = 'ai-governance/data/migration.json';
const require = (value, message) => { if (!value) throw new Error(message); };

async function prepare(root) {
  const current = context(root), from = locations(root), to = { ...nativePaths, guidePath: from.guidePath };
  if (isDeepStrictEqual(from, to)) return { report: { status: 'already-migrated', projectId: current.config.projectId } };
  const source = await history(root), catalog = await readBatches(root), parsed = parseBatches(catalog);
  require(parsed.complete && !catalog.unfinishedRetirements.length, '治理记录不完整或回收尚未结束，不能迁移。');
  await recordDependencies(root, source.graph);
  const entries = [];
  const add = async (oldPath, newPath, { required = false } = {}) => {
    const raw = await readOptional(root, oldPath);
    require(!required || raw !== null, `缺少必要输入：${oldPath}`);
    if (raw !== null) entries.push({ source: oldPath, destination: newPath, raw, content: raw });
  };
  await add(from.ledgerPath, to.ledgerPath, { required: true });
  await add(from.logPath, to.logPath);
  await add(from.indexJsonPath, to.indexJsonPath);
  await add(from.indexMarkdownPath, to.indexMarkdownPath);
  const counts = {};
  for (const name of ['captureDirectory', 'pendingDirectory', 'sessionDirectory', 'governanceDirectory']) {
    const collection = await files(root, from[name]); counts[name] = collection.length;
    for (const file of collection) entries.push({ source: file.relative, destination: `${to[name]}/${path.posix.basename(file.relative)}`, raw: file.raw, content: file.raw });
  }
  const checkpoint = await readOptional(root, checkpointPath(from.governanceDirectory));
  if (checkpoint !== null) {
    const data = JSON.parse(checkpoint);
    const map = value => value.startsWith(from.governanceDirectory + '/') ? to.governanceDirectory + value.slice(from.governanceDirectory.length) : value;
    for (const file of data.retiredFiles) file.path = map(file.path);
    data.retention.keepFiles = data.retention.keepFiles.map(map);
    entries.push({ source: checkpointPath(from.governanceDirectory), destination: checkpointPath(to.governanceDirectory), raw: checkpoint, content: encodeJson(data) });
  }
  const nextConfig = validateConfig({ ...current.config, execution: { paths: to, tracking: current.execution.tracking } });
  // 只按既有 JSON 快照重建相对链接，不扫描正文或刷新旧索引的内容版本。
  const nextContext = { ...current, config: nextConfig, execution: nextConfig.execution };
  const ledgerEntry = entries.find(entry => entry.source === from.ledgerPath), indexEntry = entries.find(entry => entry.source === from.indexJsonPath);
  const rendered = await renderAt(root, nextContext, () => ({ log: renderLog(JSON.parse(ledgerEntry.raw)),
    index: indexEntry ? renderMarkdown(JSON.parse(indexEntry.raw)) : null }));
  const setView = (sourcePath, destination, content) => {
    if (content === null) return;
    const entry = entries.find(entry => entry.destination === destination);
    if (entry) entry.content = content;
    else entries.push({ source: sourcePath, destination, raw: null, content });
  };
  setView(from.logPath, to.logPath, rendered.log);
  setView(from.indexMarkdownPath, to.indexMarkdownPath, rendered.index);
  const configRaw = encodeJson(nextConfig);
  const inputs = entries.map(entry => ({ source: entry.source, destination: entry.destination,
    sourceHash: entry.raw === null ? null : hashText(entry.raw), destinationHash: hashText(entry.content) }));
  const planHash = hashText(encodeJson({ projectId: current.config.projectId, configHash: current.configHash, configAfter: hashText(configRaw), inputs }));
  const report = { status: 'prepared', projectId: current.config.projectId, planHash, counts: { published: source.ledger.records.length,
    combined: source.graph.byId.size, ...counts, governanceEvents: parsed.signals.length + parsed.reviews.length + parsed.actions.length },
    mappings: inputs, from, to, configHash: current.configHash, configAfter: hashText(configRaw),
    notice: '数据迁移不登记、发布或裁决正文；原ID、事件内容和未发布状态保留。实际切换前需暂停相关写入并核对消费者。' };
  return { report, entries, configRaw, nextConfig, sourceGraph: source.graph, sourceCatalog: catalog };
}

// 只切换渲染时的上下文，不写配置；对外仍只有一个已采用执行位置。
async function renderAt(root, value, task) {
  const { runContext } = await import('./context.mjs');
  return runContext({ ...value, root }, task);
}

export async function migrate(root, { apply = false, planHash, quiescent = false, consumerReview, copy = writeExclusive, remove = removeExact } = {}) {
  const operation = async () => {
    const prepared = await prepare(root);
    if (prepared.report.status === 'already-migrated') return resume(root, { apply, planHash, quiescent, consumerReview });
    if (!apply) return prepared.report;
    require(quiescent && typeof consumerReview === 'string' && consumerReview.trim(), '实际切换需要明确暂停写入并提供消费者核对依据；不替其他会话认定已暂停。');
    require(planHash === prepared.report.planHash, '迁移输入变化；重新预览，不写入。');
    const existingReceipt = await readOptional(root, receiptPath);
    if (existingReceipt !== null) {
      const previous = JSON.parse(existingReceipt);
      require(previous.phase === 'copying' && previous.planHash === planHash && previous.projectId === prepared.report.projectId,
        '已有不同或已切换迁移凭据，先核对恢复条件，不覆盖。');
    }
    const receipt = { protocol: 1, phase: 'copying', projectId: prepared.report.projectId, planHash, mappings: prepared.report.mappings, from: prepared.report.from, to: prepared.report.to,
      configHash: prepared.report.configHash, configAfter: prepared.report.configAfter, consumerReview };
    // 先排除非本次准备阶段拥有的目标；失败重试只能接续同一份输入。
    for (const entry of prepared.entries) {
      const destination = await readOptional(root, entry.destination);
      require(destination === null || existingReceipt !== null && destination === entry.content, `目标已存在，不能覆盖：${entry.destination}`);
    }
    await writeAtomic(root, receiptPath, encodeJson(receipt));
    for (const entry of prepared.entries) {
      if (await readOptional(root, entry.destination) === null) await copy(root, entry.destination, entry.content);
      require(await readOptional(root, entry.destination) === entry.content, `目标核对失败：${entry.destination}`);
    }
    require((await prepare(root)).report.planHash === planHash, '迁移期间输入变化，原配置未切换；保留准备结果。');
    await writeAtomic(root, configPath, prepared.configRaw);
    // 切换后新入口只读取新位置；验证失败不回退覆盖后来产生的数据。
    await withExecution(root, async () => {
      const copied = await history(root), records = parseBatches(await readBatches(root));
      require([...prepared.sourceGraph.byId].every(([id, record]) => isDeepStrictEqual(copied.graph.byId.get(id), record)) && records.complete,
        '已切换，但身份或输出未通过验证；保留两边供恢复。');
    });
    receipt.phase = 'switched'; await writeAtomic(root, receiptPath, encodeJson(receipt));
    // 迁移保留全部事件，这里只移除已核对的旧载体，不执行历史淘汰。
    for (const entry of prepared.entries) {
      if (entry.raw === null) continue;
      if ([prepared.report.from.logPath, prepared.report.from.indexMarkdownPath].includes(entry.source)) {
        require(await readOptional(root, entry.source) === entry.raw, '旧导航发生变化，保留现场。');
        const target = path.posix.relative(path.posix.dirname(entry.source), entry.destination);
        await writeAtomic(root, entry.source, `# 已迁移的生成视图\n\n当前视图由项目配置唯一指定，请读取[新位置](${target})。本页不保存历史快照或第二份台账。\n`);
      } else await remove(root, entry.source, entry.raw);
    }
    receipt.phase = 'complete'; await writeAtomic(root, receiptPath, encodeJson(receipt));
    return { ...prepared.report, status: 'migrated', receipt: receiptPath };
  };
  return apply ? withPublishLock(root, operation) : operation();
}

async function resume(root, { apply, planHash, quiescent, consumerReview }) {
  const raw = await readOptional(root, receiptPath), current = context(root);
  if (raw === null) return { status: 'already-migrated', projectId: current.config.projectId, receipt: null };
  const receipt = JSON.parse(raw);
  require(receipt.protocol === 1 && receipt.projectId === current.config.projectId
    && ['copying', 'switched', 'complete'].includes(receipt.phase) && Array.isArray(receipt.mappings), '迁移凭据与当前配置不符；保留现场，不自动回退。');
  if (receipt.phase === 'complete') return { status: 'already-migrated', projectId: current.config.projectId, receipt: receiptPath };
  require(receipt.configAfter === current.configHash, '未完成迁移后的配置又有变化；先核对恢复范围。');
  const remaining = [], inputs = [];
  for (const entry of receipt.mappings) {
    const destination = await readOptional(root, entry.destination);
    const source = await readOptional(root, entry.source);
    inputs.push([entry.source, source === null ? null : hashText(source), entry.destination, destination === null ? null : hashText(destination)]);
    if (source === null) continue;
    const target = path.posix.relative(path.posix.dirname(entry.source), entry.destination);
    const redirect = `# 已迁移的生成视图\n\n当前视图由项目配置唯一指定，请读取[新位置](${target})。本页不保存历史快照或第二份台账。\n`;
    if ([receipt.from.logPath, receipt.from.indexMarkdownPath].includes(entry.source) && source === redirect) continue;
    require(hashText(source) === entry.sourceHash && destination !== null && hashText(destination) === entry.destinationHash, `恢复条件已变化：${entry.source}；不覆盖后来数据。`);
    remaining.push({ ...entry, raw: source, redirect: [receipt.from.logPath, receipt.from.indexMarkdownPath].includes(entry.source) ? redirect : null });
  }
  const report = { status: 'cleanup-pending', receipt: receiptPath, remaining: remaining.map(entry => entry.source),
    planHash: hashText(encodeJson({ receipt: hashText(raw), config: current.configHash, inputs })) };
  if (!apply) return report;
  require(quiescent && typeof consumerReview === 'string' && consumerReview.trim() && planHash === report.planHash, '恢复切换需重新核对暂停状态、消费者和最新指纹。');
  for (const entry of remaining) {
    if (entry.redirect) await writeAtomic(root, entry.source, entry.redirect); else await removeExact(root, entry.source, entry.raw);
  }
  receipt.phase = 'complete'; await writeAtomic(root, receiptPath, encodeJson(receipt));
  return { ...report, status: 'migrated' };
}
