import assert from 'node:assert/strict';
import { mkdtemp,mkdir,readFile,readdir,rm,writeFile,rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { initializeProject } from '../src/project.mjs';
import { withExecution,nativePaths } from '../src/context.mjs';
import { main } from '../cli.mjs';
import { inspect } from '../src/inspect-documents.mjs';
import { writeBatch,readBatches,parseBatches } from '../src/document-governance-records.mjs';
import { hashText } from '../src/filesystem.mjs';
import { readDocument } from '../src/document-utils.mjs';
async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'SourceProject-governance-current-'));
 t.after(async()=>{assert.equal(path.dirname(root),path.resolve(tmpdir()));assert(path.basename(root).startsWith('SourceProject-governance-current-'));await rm(root,{recursive:true,force:true});});
 const put=async(p,s)=>{await mkdir(path.dirname(path.join(root,p)),{recursive:true});await writeFile(path.join(root,p),s);};
 await put('docs/a.md','# A');await put('docs/rule.md','# Rule');await put('docs/task.md','# Task');
 await initializeProject(root,{scope:{include:['docs/**/*.md'],exclude:[]}});
 return {root,put,run:task=>withExecution(root,task)};
}
async function quiet(task){const old=console.log;console.log=()=>{};try{return await task();}finally{console.log=old;}}
function audit(){const target={path:'docs/a.md',status:'present',hash:hashText('# A')};return {schemaVersion:1,recordProtocol:1,batchId:randomUUID(),executor:'fixture',signals:[],actions:[],reviews:[{id:randomUUID(),targets:[target],task:{path:'docs/task.md',status:'present',hash:hashText('# Task'),id:'TEST'},rules:[{path:'docs/rule.md',status:'present',hash:hashText('# Rule')}],coverage:{kind:'full-document',detail:'实际全文'},outcome:'no-issue',evidence:['样本核验'],signalIds:[],signalResults:[]}]};}
test('没有版本台账也能生成索引、查关系、写留证及核对审查覆盖',async t=>{
 const f=await fixture(t);assert.equal(await quiet(()=>main(['index','--root',f.root])),0);
 assert.equal(await quiet(()=>main(['index','--root',f.root,'--check'])),0);
 assert.equal((await f.run(()=>readDocument(f.root,'docs/a.md'))).state.hash,hashText('# A'));
 const b=audit();await f.run(()=>writeBatch(f.root,b));
 const report=await f.run(()=>inspect(f.root,{facts:true,discover:true,reviewDependencies:true}));
 assert.equal(report.summary.status,'no-findings-in-scope');
 assert.equal(report.facts.documents.find(d=>d.path==='docs/a.md').reviewEvidence.taskCoverage[0].status,'covered');
 assert(!('tracking' in report.facts.documents[0]));assert(!('published' in report.facts.sources));
 const top=await readdir(path.join(f.root,'ai-governance/data'));assert.deepEqual(top,['events']);
 const index=JSON.parse(await readFile(path.join(f.root,nativePaths.indexJsonPath),'utf8'));assert.equal(index.documents.length,3);
 await f.put('docs/a.md','# Changed');const changed=await f.run(()=>inspect(f.root,{facts:true,paths:['docs/a.md','docs/rule.md','docs/task.md']}));
 assert.equal(changed.facts.documents.find(d=>d.path==='docs/a.md').reviewEvidence.taskCoverage[0].status,'stale');
});
test('旧版本ID只保留为历史附注，缺少台账不阻塞留证且不能跨路径继承覆盖',async t=>{
 const f=await fixture(t),b=audit();b.reviews[0].targets[0].documentId=randomUUID();b.reviews[0].targets[0].recordId=randomUUID();
 await f.run(()=>writeBatch(f.root,b));assert.equal((await f.run(async()=>parseBatches(await readBatches(f.root)))).reviews.length,1);
 await rename(path.join(f.root,'docs/a.md'),path.join(f.root,'docs/moved.md'));
 const r=await f.run(()=>inspect(f.root,{facts:true,paths:['docs/moved.md','docs/rule.md','docs/task.md']}));
 assert.equal(r.facts.documents.find(d=>d.path==='docs/moved.md').reviewEvidence.records.length,0);
});
test('退役命令拒绝执行；图查询与统计保持只读，证据损坏如实标记',async t=>{
 const f=await fixture(t);
 for(const command of ['changes','retention','dashboard','migrate'])await assert.rejects(main([command,'--root',f.root]),/未知命令/);
 await f.put(nativePaths.governanceDirectory+'/bad.json','{broken');
 const report=await f.run(()=>inspect(f.root,{facts:true,paths:['docs/a.md']}));assert.equal(report.summary.status,'attention');assert.equal(report.scope.fullCollectionChecked,false);
 assert.equal(report.facts.documents[0].actual.hash,hashText('# A'));assert.equal(report.facts.governance.complete,false);
 assert.equal(await quiet(()=>main(['graph','--root',f.root])),0);
});
