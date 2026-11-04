import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { context, locations } from './context.mjs';
import { buildGraph, boundedRead } from './graph.mjs';
import { readBatches, parseBatches } from './document-governance-records.mjs';
import { buildFacts } from './document-facts.mjs';
import { hashText, encodeJson, relativePath } from './filesystem.mjs';

const positive = n => Number.isSafeInteger(n) && n > 0;
export async function inspect(root, options = {}) {
  const current = context(root), configured = { ...current.config, limits: { maxFiles:50,maxBytes:2097152,maxReferences:5000,maxEntries:10000,...current.config.limits } };
  const limits = { maxFiles: options.maxFiles ?? configured.limits.maxFiles, maxBytes: options.maxBytes ?? configured.limits.maxBytes,
    maxReferences: options.maxReferences ?? configured.limits.maxReferences, maxEntries: options.maxDiscoveryEntries ?? configured.limits.maxEntries };
  if (!Object.values(limits).every(positive)) throw new Error('读取预算必须为正整数。');
  const requested = [...new Set([...(options.paths ?? []),...(options.candidates ?? [])])];
  if (!requested.length && !options.discover) throw new Error('至少指定一个明确路径或 --discover。');
  for (const p of requested) relativePath(p);
  const paths = locations(root), reads = new Map();
  const config = { ...configured, limits, scope: { include: configured.scope.include,
    exclude: [...configured.scope.exclude, paths.indexMarkdownPath, paths.governanceDirectory + '/**'] } };
  const graph = await buildGraph(root, config, { paths: requested.length ? requested : undefined, selfGovernance: current.selfGovernance, reads });
  const recordRequested = !!options.facts || !!options.reviewDependencies;
  let records = { complete:true,directory:paths.governanceDirectory,values:[],checkpointHash:null };
  if (recordRequested) try { records = await readBatches(root, { allowLegacy: true }); }
  catch (error) { records = { complete: false, directory: paths.governanceDirectory, values: [], checkpointHash: null, errors: [{ path: paths.governanceDirectory, reason: error.message }] }; }
  const inputs = [['workspace',graph.fingerprint],['records',records.fingerprint ?? records.errors]];
  let extraFiles = 0, extraBytes = 0;
  if (options.reviewDependencies) {
    const parsed = parseBatches(records), selected = new Set(graph.documents.map(d => d.path));
    const dependencies = [...new Set(parsed.reviews.filter(r => !parsed.superseded.includes(r.id) && r.targets.some(t => selected.has(t.path)))
      .flatMap(r => [...r.rules,r.task]).filter(r => r.status === 'present').map(r => r.path))].sort();
    for (const p of dependencies) if (!reads.has(p)) {
      relativePath(p);
      const value = graph.coverage.bodyFiles + extraFiles >= limits.maxFiles ? { status: 'limit' } : await boundedRead(root,p,limits.maxBytes-graph.coverage.bodyBytes-extraBytes);
      reads.set(p,value); if (value.status === 'present') { extraFiles++; extraBytes += value.bytes; }
      inputs.push(['review-dependency',p,value.status,value.content === undefined ? null : hashText(value.content)]);
    }
  }
  const facts = await buildFacts(root,graph.documents,reads,records,{maxReferences:limits.maxReferences,inputs});
  if (records.errors) facts.governance.errors.push(...records.errors);
  const dependencyComplete = [...reads.values()].every(r => ['present','missing'].includes(r.status));
  const complete = graph.coverage.complete && records.complete && facts.governance.complete && dependencyComplete;
  const findings = [
    ...graph.documents.filter(d => d.actual.status !== 'present').map(d => ({ code:'body-unavailable',path:d.path,status:d.actual.status })),
    ...facts.documents.filter(d => ['invalid','unsupported'].includes(d.declaration.status)).map(d => ({code:'declaration-invalid',path:d.path})),
    ...facts.relations.filter(r => ['missing','unsafe','error'].includes(r.status) || r.anchorStatus === 'missing').map(r => ({code:'reference-unavailable',path:r.source,target:r.target})),
    ...facts.governance.errors.map(e => ({code:'governance-invalid',...e})),
  ];
  return { schemaVersion:1,protocol:4,mode:'read-only',inputFingerprint:hashText(encodeJson({inputs,limits})),
    scope:{requested:graph.documents.map(d=>d.path),checked:graph.documents.filter(d=>d.actual.status==='present').map(d=>d.path),
      unchecked:graph.documents.filter(d=>d.actual.status!=='present').map(d=>d.path),limits,
      usage:{bodyFiles:graph.coverage.bodyFiles+extraFiles,bodyBytes:graph.coverage.bodyBytes+extraBytes},
      discovery:graph.coverage.discovery,fullCollectionChecked:!!options.discover&&complete,limited:!complete},
    summary:{status:findings.length||!complete?'attention':'no-findings-in-scope',documents:graph.documents.length},
    documents:graph.documents,...(recordRequested ? {facts} : {}),findings,
    boundaries:['只核对当前工作区及实际治理证据，不读取版本台账或创建审核事件。','路径移动后需明确重新审查；旧版本ID不自动继承覆盖。','机械读取不证明AI理解、正式采用或可删除。'] };
}
export async function main(args = process.argv.slice(2)) {
  if (args.includes('--help')) { console.log('文档事实：inspect --path <正文>（可重复）或 --discover；--facts 附加治理证据（默认不读JSON证据）；--review-dependencies 核对直接规则版本；预算 --max-files／--max-bytes／--max-references／--max-discovery-entries。只读输出，不读取版本台账。'); return 0; }
  const options={paths:[],candidates:[]},seen=new Set();let root=fileURLToPath(new URL('../../',import.meta.url));
  for(let i=0;i<args.length;i++){
    const flag=args[i];if(!['--path','--candidate'].includes(flag)&&seen.has(flag))throw new Error('重复参数：'+flag);seen.add(flag);
    if(['--facts','--discover','--review-dependencies'].includes(flag)){options[{'--facts':'facts','--discover':'discover','--review-dependencies':'reviewDependencies'}[flag]]=true;continue;}
    if(!['--path','--candidate','--root','--max-files','--max-bytes','--max-references','--max-discovery-entries'].includes(flag)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('未知参数或缺少值：'+flag);
    const value=args[++i];if(flag==='--root')root=path.resolve(value);else if(flag==='--path')options.paths.push(value);else if(flag==='--candidate')options.candidates.push(value);else options[{'--max-files':'maxFiles','--max-bytes':'maxBytes','--max-references':'maxReferences','--max-discovery-entries':'maxDiscoveryEntries'}[flag]]=Number(value);
  }
  const result=await inspect(root,options);console.log(JSON.stringify(result,null,2));return result.summary.status==='attention'?1:0;
}
