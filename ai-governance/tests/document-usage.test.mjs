import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { makeConfig } from './config-fixture.mjs';
import { withExecution } from '../src/context.mjs';
import { usagePath, recordUsage, usageReport, closePeriod } from '../src/document-usage.mjs';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const first = new Date('2026-11-19T16:01:00.000Z');
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'SourceProject-document-usage-'));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(tmpdir()));
    assert(path.basename(root).startsWith('SourceProject-document-usage-'));
    await rm(root, { recursive: true, force: true });
  });
  await mkdir(path.join(root, 'ai-governance/project'), { recursive: true });
  await writeFile(path.join(root, 'ai-governance/project/config.json'), JSON.stringify(makeConfig(root, {
    scope: { include: ['docs/**/*.md'], exclude: [] },
  })));
  await mkdir(path.join(root, 'docs'));
  await writeFile(path.join(root, 'docs/a.md'), '# A\n正文\n下一行');
  await writeFile(path.join(root, 'docs/b.md'), '# B');
  return root;
}
const inside = (root, fn) => withExecution(root, fn);
const entry = (session, purpose = 'development', now = first) => ({ source: 'docs/a.md', session, purpose, now });

test('无访问时report只遍历名称，不初始化文件；仅有真实访问的文档创建节点', async t => {
  const root = await fixture(t);
  await inside(root, async () => {
    const report = await usageReport(root);
    assert.equal(report.startedAt, null);
    assert.deepEqual(report.inactiveCandidates, ['docs/a.md', 'docs/b.md']);
    await assert.rejects(readFile(path.join(root, usagePath(root))), { code: 'ENOENT' });
    await recordUsage(root, entry(randomUUID()));
    const state = JSON.parse(await readFile(path.join(root, usagePath(root)), 'utf8'));
    assert.deepEqual(Object.keys(state.documents), ['docs/a.md']);
  });
});

test('按上海日期、会话与用途去重；跨日不重复计算使用会话数', async t => {
  const root = await fixture(t), session = randomUUID();
  await inside(root, async () => {
    assert.equal((await recordUsage(root, entry(session))).day, '2026-11-20');
    const before = await readFile(path.join(root, usagePath(root)), 'utf8');
    assert.equal((await recordUsage(root, entry(session))).recorded, false);
    assert.equal(await readFile(path.join(root, usagePath(root)), 'utf8'), before);
    await recordUsage(root, entry(session, 'testing'));
    await recordUsage(root, entry(session, 'development', new Date('2026-11-20T16:01:00.000Z')));
    const item = (await usageReport(root)).documents[0];
    assert.equal(item.path, 'docs/b.md'); // 未使用者排前
    const used = (await usageReport(root)).documents.find(item => item.path === 'docs/a.md');
    assert.equal(used.sessionCount, 1); assert.equal(used.dayCount, 2); assert.equal(used.dailyRecords, 3);
  });
});

test('巡检和索引单列，不污染正常任务活跃度', async t => {
  const root = await fixture(t);
  await inside(root, async () => {
    await recordUsage(root, entry(randomUUID(), 'inspection'));
    assert.deepEqual((await usageReport(root)).inactiveCandidates, ['docs/a.md', 'docs/b.md']);
    assert.deepEqual((await usageReport(root, { includeMaintenance: true })).inactiveCandidates, ['docs/b.md']);
  });
});

test('周期结算保留汇总、清除每日明细；同日同会话进入新累计阶段', async t => {
  const root = await fixture(t), session = randomUUID();
  await inside(root, async () => {
    await recordUsage(root, entry(session));
    const period = await closePeriod(root, '第一轮', { now: new Date('2026-11-19T17:00:00.000Z') });
    assert.equal(period.documents[0].sessionCount, 1);
    const state = JSON.parse(await readFile(path.join(root, usagePath(root)), 'utf8'));
    assert.deepEqual(state.documents, {}); assert.equal(state.periods.length, 1);
    assert.deepEqual((await usageReport(root)).inactiveCandidates, ['docs/a.md', 'docs/b.md']);
    assert.equal((await usageReport(root, { period: '第一轮' })).name, '第一轮');
    await recordUsage(root, entry(session, 'development', new Date('2026-11-19T17:01:00.000Z')));
    const before = await readFile(path.join(root, usagePath(root)), 'utf8');
    await assert.rejects(closePeriod(root, '第一轮'), /已存在/);
    assert.equal(await readFile(path.join(root, usagePath(root)), 'utf8'), before);
  });
});

test('结算范围不完整或状态损坏时不清理数据', async t => {
  const root = await fixture(t);
  await inside(root, () => recordUsage(root, entry(randomUUID())));
  const configPath = path.join(root, 'ai-governance/project/config.json');
  const config = JSON.parse(await readFile(configPath, 'utf8')); config.limits.maxEntries = 1;
  await writeFile(configPath, JSON.stringify(config));
  await inside(root, async () => {
    const target = path.join(root, usagePath(root)), before = await readFile(target, 'utf8');
    await assert.rejects(closePeriod(root, '不完整'), /不完整/);
    assert.equal(await readFile(target, 'utf8'), before);
    await writeFile(target, '{broken');
    await assert.rejects(recordUsage(root, entry(randomUUID())));
    assert.equal(await readFile(target, 'utf8'), '{broken');
  });
});

test('拒绝无效身份、用途、越界路径、空文件及失败读取，均不创建记录', async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'docs/empty.md'), '');
  for (const args of [
    ['record', '--path', 'docs/a.md', '--purpose', 'development', '--session', 'fake'],
    ['read', '--path', 'docs/a.md', '--purpose', '随便写', '--session', randomUUID()],
    ['read', '--path', '../outside.md', '--purpose', 'testing', '--session', randomUUID()],
    ['read', '--path', 'docs/missing.md', '--purpose', 'testing', '--session', randomUUID()],
    ['read', '--path', 'docs/empty.md', '--purpose', 'testing', '--session', randomUUID()],
    ['read', '--path', 'docs/a.md', '--from', '99', '--purpose', 'testing', '--session', randomUUID()],
  ]) await assert.rejects(exec(process.execPath, [cli, 'usage', ...args, '--root', root]));
  await inside(root, async () => {
    await assert.rejects(readFile(path.join(root, usagePath(root))), { code: 'ENOENT' });
  });
});

test('CLI部分读取返回实际行范围、用途和登记结果', async t => {
  const root = await fixture(t);
  const { stdout } = await exec(process.execPath, [cli, 'usage', 'read', '--root', root, '--path', 'docs/a.md', '--purpose', 'development', '--session', randomUUID(), '--from', '2', '--to', '2']);
  const result = JSON.parse(stdout);
  assert.equal(result.content, '2: 正文'); assert.equal(result.partial, true); assert.equal(result.recorded, true);
});

test('多进程并行读写与结算：记录不覆盖，结算两侧总量守恒', async t => {
  const root = await fixture(t), session = randomUUID();
  const command = (...args) => exec(process.execPath, [cli, 'usage', ...args, '--root', root]);
  const record = id => command('record', '--path', 'docs/a.md', '--purpose', 'development', '--session', id);
  await Promise.all(Array.from({ length: 10 }, () => record(session)));
  const unique = Array.from({ length: 12 }, () => randomUUID());
  await Promise.all([...unique.map(record), command('close', '--name', '并发结算')]);
  await inside(root, async () => {
    const period = await usageReport(root, { period: '并发结算' });
    const current = await usageReport(root);
    const count = period.documents.reduce((sum, item) => sum + item.dailyRecords, 0)
      + current.documents.reduce((sum, item) => sum + item.dailyRecords, 0);
    assert.equal(count, 13);
  });
});
