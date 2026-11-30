import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { initializeProject, loadProject, frameworkVersion } from './src/project.mjs';
import { buildGraph } from './src/graph.mjs';
import { withExecution, nativePaths } from './src/context.mjs';

export async function main(args = process.argv.slice(2)) {
  const command = args[0];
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
    console.log('文档工具：init [--check] [--input JSON]；graph [--path 路径]；inspect；status；usage read／record／report／close，参数见usage --help。支持 --root；初始化、统计结算和自治理各按明确授权。'); return 0;
  }
  if (!['init', 'graph', 'status'].includes(command)) throw new Error('未知命令；请用 --help 查看统一入口。');
  let root = fileURLToPath(new URL('../', import.meta.url)), input, check = false, selfGovernance = false;
  const paths = [], seen = new Set();
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (flag !== '--path' && seen.has(flag)) throw new Error(`重复参数：${flag}`); seen.add(flag);
    if (flag === '--check' && command === 'init') check = true;
    else if (flag === '--self-governance' && command === 'graph') selfGovernance = true;
    else if (['--root', '--path', '--input'].includes(flag)) {
      if (flag === '--input' && command !== 'init' || flag === '--path' && command !== 'graph') throw new Error(`当前命令不支持 ${flag}`);
      const value = args[++i]; if (!value || value.startsWith('--')) throw new Error(`缺少参数值：${flag}`);
      if (flag === '--root') root = path.resolve(value);
      else if (flag === '--input') input = value;
      else paths.push(value);
    } else throw new Error(`未知参数：${flag}`);
  }
  if (command === 'init') {
    const draft = input ? JSON.parse(await readFile(path.resolve(root, input), 'utf8')) : undefined;
    const result = await initializeProject(root, draft, { check });
    const graph = await buildGraph(root, result.config);
    console.log(JSON.stringify({ ...result, graph }, null, 2));
    return graph.coverage.complete ? 0 : 1;
  }
  const { config, hash } = await loadProject(root);
  if (command === 'status') {
    console.log(JSON.stringify({ frameworkVersion, projectId: config.projectId, configHash: hash,
      available: ['init', 'graph', 'inspect', 'status', 'usage'], executionPaths: config.execution?.paths ?? nativePaths,
      legacyEngines: '旧脚本为同一引擎的兼容入口；数据位置由项目配置唯一指定',
      selfGovernanceDefault: false, semanticReview: '由 AI 按任务执行，统计不替代审核' }, null, 2)); return 0;
  }
  const graph = await buildGraph(root, config, { paths, selfGovernance });
  console.log(JSON.stringify(graph, null, 2));
  return graph.coverage.complete ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(code => { process.exitCode = code; }).catch(error => { console.error(error.message); process.exitCode = 2; });
}
