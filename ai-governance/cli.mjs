import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProject, frameworkVersion } from './src/project.mjs';
import { buildGraph } from './src/graph.mjs';
import { withExecution, nativePaths } from './src/context.mjs';

export async function main(args = process.argv.slice(2)) {
  const command = args[0];
  if (command === 'reception') {
    const receiver = await import('./src/reception.mjs');
    return receiver.main(args.slice(1));
  }
  if (command === 'usage') {
    const { main: usageMain } = await import('./src/document-usage.mjs');
    return usageMain(args.slice(1));
  }
  if (command === 'inspect') {
    const { main: inspectMain } = await import('./src/inspect-documents.mjs');
    let root = fileURLToPath(new URL('../', import.meta.url));
    const passed = args.slice(1), rootFlags = passed.filter(arg => arg === '--root');
    if (rootFlags.length > 1) throw new Error('重复参数：--root');
    const rootIndex = passed.indexOf('--root');
    if (rootIndex >= 0) {
      if (!passed[rootIndex + 1] || passed[rootIndex + 1].startsWith('--')) throw new Error('缺少参数值：--root');
      root = path.resolve(passed[rootIndex + 1]);
    } else passed.push('--root', root);
    if (passed.filter(arg => arg === '--self-governance').length > 1) throw new Error('重复参数：--self-governance');
    const selfGovernance = passed.includes('--self-governance');
    return withExecution(root, () => inspectMain(passed.filter(arg => arg !== '--self-governance')), { selfGovernance });
  }
  if (command === '--help' || command === 'help') {
    console.log('文档工具：graph [--path 路径]；inspect；status；reception verify／compare／check／save；usage read／record／report／close，参数见usage --help。支持 --root；统计结算和自治理各按明确授权。'); return 0;
  }
  if (!['graph', 'status'].includes(command)) throw new Error('未知命令；请用 --help 查看统一入口。');
  let root = fileURLToPath(new URL('../', import.meta.url)), selfGovernance = false;
  const paths = [], seen = new Set();
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (flag !== '--path' && seen.has(flag)) throw new Error(`重复参数：${flag}`); seen.add(flag);
    if (flag === '--self-governance' && command === 'graph') selfGovernance = true;
    else if (['--root', '--path'].includes(flag)) {
      if (flag === '--path' && command !== 'graph') throw new Error(`当前命令不支持 ${flag}`);
      const value = args[++i]; if (!value || value.startsWith('--')) throw new Error(`缺少参数值：${flag}`);
      if (flag === '--root') root = path.resolve(value);
      else paths.push(value);
    } else throw new Error(`未知参数：${flag}`);
  }
  const { config, hash } = await loadProject(root);
  if (command === 'status') {
    console.log(JSON.stringify({ frameworkVersion, projectId: config.projectId, configHash: hash,
      available: ['graph', 'inspect', 'status', 'usage', 'reception'], executionPaths: config.execution?.paths ?? nativePaths,
      selfGovernanceDefault: false, semanticReview: '由 AI 按任务执行，统计不替代审核' }, null, 2)); return 0;
  }
  const graph = await buildGraph(root, config, { paths, selfGovernance });
  console.log(JSON.stringify(graph, null, 2));
  return graph.coverage.complete ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(code => { process.exitCode = code; }).catch(error => { console.error(error.message); process.exitCode = 2; });
}
