import { commonCapabilities, domains, plan, build, verify } from './package.mjs';

function main([command, ...args]) {
  if (command === 'list' && !args.length) {
    console.log(`默认携带${commonCapabilities}。可只选公共包，建议一个项目只用一个专业领域。升级包必须包含项目已接收的全部领域。`);
    for (const d of domains()) console.log(d.id + ' · ' + d.name + ' — ' + d.description);
    return;
  }
  const ids = [];
  let common = false,
    out,
    snapshot;
  while (args.length) {
    const arg = args.shift();
    if (arg !== '--common' && (!args[0] || args[0].startsWith('--'))) throw new Error('参数缺失 ' + arg);
    if (arg === '--common' && !common) common = true;
    else if (arg === '--domain' && args.length) ids.push(args.shift());
    else if (arg === '--out' && args.length && !out) out = args.shift();
    else if (arg === '--snapshot' && args.length && !snapshot) snapshot = args.shift();
    else throw new Error('参数缺失或无法识别 ' + arg);
  }
  if (!out || !['plan', 'build', 'verify'].includes(command))
    throw new Error('请用 list，或 plan / build / verify --out <独立目录>');
  if (command === 'verify' ? common || ids.length || snapshot : common === Boolean(ids.length))
    throw new Error('预览与构建须明确使用 --common 或 --domain <领域>，核验只需 --out');
  if (snapshot && command !== 'build') throw new Error('--snapshot 仅供 build 使用');
  if (command === 'build' && !snapshot) throw new Error('请提供 plan 返回的 --snapshot');
  const result =
    command === 'verify' ? verify(out) : command === 'plan' ? plan(ids, out) : build(ids, out, snapshot);
  const { target, record, links } = result;
  console.log(
    JSON.stringify(
      {
        action: command,
        target,
        version: record.version,
        identity: record.identity,
        domains: record.domains.map((x) => x.name),
        fileCount: record.files.length + 1,
        links,
        snapshot: record.snapshot,
        ...(command === 'plan' ? { files: [...result.files.keys()] } : { batch: record.batch }),
      },
      null,
      2,
    ),
  );
}
try {
  main(process.argv.slice(2));
} catch (error) {
  console.error('蓝图交付未完成：' + error.message);
  process.exitCode = 1;
}
