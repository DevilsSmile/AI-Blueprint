import { randomUUID } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withExecution, context, locations } from './context.mjs';
import { accepted, discover } from './discovery.mjs';
import { withWriteLock } from './document-utils.mjs';
import { readOptional, safePath, writeAtomic, encodeJson } from './filesystem.mjs';
import { boundedRead } from './graph.mjs';

export const purposes = ['development', 'requirements', 'cases', 'testing', 'design', 'coordination', 'inspection', 'indexing'];
const maintenance = new Set(['inspection', 'indexing']);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const dateKey = time => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(time);
const coverage = '仅统一read入口及会话明确补记；直接文件读取、提示词注入和其他工具可能漏记。未观察到使用不等于从未使用，不据此自动删除。';

// 与现有治理写入共用锁；运行数据的位置从项目已绑定的锁目录派生。
export function usagePath(root) { return path.posix.join(path.posix.dirname(locations(root).writeLock), 'document-usage/state.json'); }

function validateState(state, projectId) {
  assert(object(state) && state.schemaVersion === 1 && state.projectId === projectId, '统计数据协议或项目身份不匹配，保留原数据。');
  assert(timestamp(state.startedAt) && object(state.documents) && Array.isArray(state.periods), '统计数据结构损坏，保留原数据。');
  for (const [source, days] of Object.entries(state.documents)) {
    assert(source.endsWith('.md') && object(days), '文档记录损坏。');
    for (const [day, sessions] of Object.entries(days)) {
      assert(/^\d{4}-\d\d-\d\d$/.test(day) && object(sessions), '日期记录损坏。');
      for (const [session, uses] of Object.entries(sessions)) {
        assert(uuid.test(session) && Array.isArray(uses) && uses.length > 0 && uses.every(use => purposes.includes(use)) && new Set(uses).size === uses.length, '会话或用途记录损坏。');
      }
    }
  }
  const names = new Set();
  for (const period of state.periods) {
    assert(object(period) && uuid.test(period.id) && typeof period.name === 'string' && !names.has(period.name)
      && timestamp(period.startedAt) && timestamp(period.endedAt) && Array.isArray(period.documents), '周期记录损坏。');
    names.add(period.name);
  }
  return state;
}

async function loadState(root) {
  const raw = await readOptional(root, usagePath(root));
  if (raw === null) return null;
  return validateState(JSON.parse(raw), context(root).config.projectId);
}

async function documentSource(root, source) {
  const file = await safePath(root, source);
  const canonical = path.relative(await realpath(root), await realpath(file)).split(path.sep).join('/');
  assert(accepted(canonical, context(root).config), `文档不在当前统计范围：${source}`);
  return canonical;
}

function metrics(documents, includeMaintenance = false) {
  return Object.entries(documents).map(([source, dates]) => {
    const sessions = new Set(), days = new Set(), byPurpose = {}, allSessions = new Set();
    let dailyRecords = 0, allDailyRecords = 0;
    for (const [day, readers] of Object.entries(dates)) for (const [session, uses] of Object.entries(readers)) {
      allSessions.add(session); allDailyRecords += uses.length;
      for (const use of uses) {
        if (!includeMaintenance && maintenance.has(use)) continue;
        sessions.add(session); days.add(day); dailyRecords++;
        byPurpose[use] = (byPurpose[use] ?? 0) + 1;
      }
    }
    return { path: source, sessionCount: sessions.size, dayCount: days.size, dailyRecords,
      lastUsedDate: [...days].sort().at(-1) ?? null, byPurpose, allSessionCount: allSessions.size, allDailyRecords };
  }).sort((a, b) => a.sessionCount - b.sessionCount || a.path.localeCompare(b.path));
}

export async function recordUsage(root, { source, session, purpose, now }) {
  assert(typeof session === 'string' && uuid.test(session), '需要真实会话UUID：--session或CODEX_THREAD_ID；不得编造。');
  assert(purposes.includes(purpose), `用途必须为：${purposes.join(', ')}`);
  source = await documentSource(root, source);
  // 锁内重新加载，不能把调用方旧快照写回覆盖并行结果。
  return withWriteLock(root, async () => {
    now ??= new Date();
    const time = now.toISOString();
    const state = await loadState(root) ?? { schemaVersion: 1, projectId: context(root).config.projectId, startedAt: time, documents: {}, periods: [] };
    assert(time >= state.startedAt, '系统时钟早于当前累计阶段，未写入。');
    const day = dateKey(now);
    state.documents[source] ??= {};
    state.documents[source][day] ??= {};
    const uses = state.documents[source][day][session] ??= [];
    if (uses.includes(purpose)) return { recorded: false, reason: 'duplicate', path: source, day, session, purpose };
    uses.push(purpose); uses.sort();
    await writeAtomic(root, usagePath(root), encodeJson(state));
    return { recorded: true, path: source, day, session, purpose };
  }, { waitMs: 10000 });
}

export async function usageReport(root, { includeMaintenance = false, period } = {}) {
  const state = await loadState(root);
  if (period) {
    const saved = state?.periods.find(item => item.name === period);
    assert(saved, `找不到周期：${period}`);
    return saved;
  }
  // 只遍历文件名称，不读取正文；扫描不产生使用记录。
  const found = await discover(root, context(root).config);
  const known = new Map(metrics(state?.documents ?? {}, includeMaintenance).map(item => [item.path, item]));
  return { enabled: true, startedAt: state?.startedAt ?? null, timeZone: 'Asia/Shanghai', coverage,
    discovery: { complete: found.complete, limited: found.limited, errors: found.errors },
    includeMaintenance, documents: found.paths.map(source => known.get(source) ?? {
      path: source, sessionCount: 0, dayCount: 0, dailyRecords: 0, lastUsedDate: null, byPurpose: {}, allSessionCount: 0, allDailyRecords: 0,
    }).sort((a, b) => a.sessionCount - b.sessionCount || a.path.localeCompare(b.path)),
    inactiveCandidates: found.paths.filter(source => !known.get(source)?.sessionCount),
    noLongerInScope: [...known.keys()].filter(source => !found.paths.includes(source)),
    periods: (state?.periods ?? []).map(({ id, name, startedAt, endedAt }) => ({ id, name, startedAt, endedAt })) };
}

export async function closePeriod(root, name, { now } = {}) {
  assert(typeof name === 'string' && name.trim() === name && name.length > 0 && name.length <= 100 && !/[\x00-\x1f]/.test(name), '周期名称须为1～100字符，不含控制字符。');
  return withWriteLock(root, async () => {
    now ??= new Date();
    const state = await loadState(root);
    assert(state && Object.keys(state.documents).length > 0, '当前没有待结算记录，未创建空周期。');
    assert(!state.periods.some(item => item.name === name), '周期名称已存在，未重复结算。');
    assert(now.toISOString() >= state.startedAt, '系统时钟早于当前累计阶段，未结算。');
    const found = await discover(root, context(root).config);
    assert(found.complete, '文档范围发现不完整，未结算或清理数据。');
    const documents = metrics(state.documents);
    const active = new Set(documents.filter(item => item.sessionCount > 0).map(item => item.path));
    const period = { id: randomUUID(), name, startedAt: state.startedAt, endedAt: now.toISOString(), timeZone: 'Asia/Shanghai', coverage,
      scope: context(root).config.scope, documentCount: found.paths.length,
      inactiveCandidates: found.paths.filter(source => !active.has(source)),
      documents, includingMaintenance: metrics(state.documents, true) };
    // 汇总和清空处于同一次原子替换：失败保留旧明细，成功不再重复保存逐日记录。
    const next = { ...state, startedAt: period.endedAt, documents: {}, periods: [...state.periods, period] };
    validateState(next, context(root).config.projectId);
    await writeAtomic(root, usagePath(root), encodeJson(next));
    return period;
  }, { waitMs: 10000 });
}

export async function main(args) {
  const command = args[0], values = {}, flags = new Set();
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    assert(!flags.has(flag), `重复参数：${flag}`); flags.add(flag);
    if (flag === '--include-maintenance') { values.includeMaintenance = true; continue; }
    assert(['--root', '--path', '--session', '--purpose', '--from', '--to', '--name', '--period'].includes(flag), `未知参数：${flag}`);
    assert(args[i + 1] && !args[i + 1].startsWith('--'), `缺少参数值：${flag}`);
    values[flag.slice(2)] = args[++i];
  }
  if (command === '--help' || command === 'help' || !command) {
    console.log('usage read|record --path 文档 --purpose 用途 [--session UUID] [--from 行 --to 行]；report [--include-maintenance] [--period 周期名]；close --name 周期名。支持 --root。record仅补记会话已实际读取的内容；close仅限用户明确结算指令。');
    return 0;
  }
  const allowed = { read: ['root', 'path', 'purpose', 'session', 'from', 'to'], record: ['root', 'path', 'purpose', 'session'], report: ['root', 'includeMaintenance', 'period'], close: ['root', 'name'] };
  assert(allowed[command] && Object.keys(values).every(key => allowed[command].includes(key)), '命令或参数组合无效。');
  const root = values.root ? path.resolve(values.root) : fileURLToPath(new URL('../../', import.meta.url));
  return withExecution(root, async () => {
    if (command === 'report') {
      const result = await usageReport(root, values); console.log(JSON.stringify(result, null, 2));
      return result.discovery?.complete === false ? 1 : 0;
    }
    if (command === 'close') { console.log(JSON.stringify(await closePeriod(root, values.name), null, 2)); return 0; }
    const source = await documentSource(root, values.path);
    const read = await boundedRead(root, source, context(root).config.limits.maxBytes);
    assert(read.status === 'present' && read.content.length > 0, `读取失败或超限／空文件：${source}（${read.status}）`);
    const lines = read.content.split(/\r?\n/), from = Number(values.from ?? 1), to = Number(values.to ?? Math.min(lines.length, from + 159));
    assert(Number.isSafeInteger(from) && Number.isSafeInteger(to) && from > 0 && to >= from && from <= lines.length, '行范围无效，未登记。');
    const result = await recordUsage(root, { source, session: values.session ?? process.env.CODEX_THREAD_ID, purpose: values.purpose });
    console.log(JSON.stringify({ ...result, ...(command === 'record' ? { attestation: '会话补记，工具不能验证此前阅读是否完成' } : {
      from, to: Math.min(to, lines.length), totalLines: lines.length, partial: from !== 1 || to < lines.length,
      content: lines.slice(from - 1, to).map((line, index) => `${from + index}: ${line}`).join('\n'),
    }) }, null, 2));
    return 0;
  });
}
