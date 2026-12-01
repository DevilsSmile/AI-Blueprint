import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generate} from './generate.mjs';
async function fixture(fn){const root=await mkdtemp(join(tmpdir(),'SourceProject-workflow-'));try{await writeFile(join(root,'source.md'),'# 正文\n离线内容 </script><script>bad()</script>\n');const map={title:'迁移试验',lanes:['工作'],nodes:[{id:'one',title:'节点',lane:0,parent:null,refs:[{path:'source.md',heading:'正文'}]}],edges:[],walkthroughs:[],coverage:{}};await fn(root,map);}finally{await rm(root,{recursive:true,force:true});}}
async function run(root,map,check=false){const file=join(root,'data.mjs');await writeFile(file,'export const map='+JSON.stringify(map));try{await generate(['--root',root,'--data',file,'--output',join(root,'map.html'),...(check?['--check']:[])]);return {status:0,stderr:''};}catch(e){return {status:1,stderr:e.message};}}
test('可迁移根目录、自包含输出与脚本注入转义',()=>fixture(async(root,map)=>{map.title='保留$&与$\u0027文本';const r=await run(root,map);assert.equal(r.status,0,r.stderr);const html=await readFile(join(root,'map.html'),'utf8');const payload=JSON.parse(html.match(/<script id="map-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);assert.equal(payload.title,map.title);assert.ok(html.includes('\\u003c/script>'));assert.ok(!/<script[^>]+src=|<link[^>]+href=/i.test(html));assert.ok(!/fetch\(|XMLHttpRequest|import\(/.test(html));assert.equal((await run(root,map,true)).status,0);}));
test('来源变化使过期检查失败且保留原输出',()=>fixture(async(root,map)=>{await run(root,map);const old=await readFile(join(root,'map.html'),'utf8');await writeFile(join(root,'source.md'),'# 正文\n已变更\n');assert.notEqual((await run(root,map,true)).status,0);assert.equal(await readFile(join(root,'map.html'),'utf8'),old);}));
test('缺失标题与文件明确失败',()=>fixture(async(root,map)=>{map.nodes[0].refs[0].heading='不存在';assert.notEqual((await run(root,map)).status,0);map.nodes[0].refs[0]={path:'missing.md',heading:'正文'};assert.notEqual((await run(root,map)).status,0);}));
test('父级循环与关系断链拒绝生成',()=>fixture(async(root,map)=>{map.nodes[0].parent='one';assert.match((await run(root,map)).stderr,/层级循环/);map.nodes[0].parent=null;map.edges=[{id:'broken',from:'one',to:'missing'}];assert.match((await run(root,map)).stderr,/关系端点缺失/);}));
test('重复ID与缺契约拒绝生成',()=>fixture(async(root,map)=>{map.nodes.push({...map.nodes[0]});assert.match((await run(root,map)).stderr,/节点ID重复/);map.nodes.pop();map.edges=[{id:'e',from:'one',to:'one'}];assert.match((await run(root,map)).stderr,/关系缺契约/);}));
test('禁止绝对路径与上级路径作为正文来源',()=>fixture(async(root,map)=>{for(const path of ['../outside.md','C:/secret.md','https://example.com/a']){map.nodes[0].refs[0].path=path;assert.match((await run(root,map)).stderr,/必须使用项目相对路径/);}}));
test('建设状态必须有依据，旧图映射必须指向真实节点',()=>fixture(async(root,map)=>{map.nodes[0].construction={blueprint:{state:'已定位',note:'不能凭颜色断言',refs:[]},project:{state:'待核实',note:'未知',refs:[]},practice:{state:'待核实',note:'未知',refs:[]}};assert.match((await run(root,map)).stderr,/建设状态缺依据/);delete map.nodes[0].construction;map.legacyMapping=[{label:'旧范围',nodes:['不存在']}];assert.match((await run(root,map)).stderr,/旧图映射节点缺失/);}));
test('状态图例禁止重复颜色及未定义状态',()=>fixture(async(root,map)=>{map.constructionStates=[{id:'a',label:'已定位',meaning:'依据可追溯',background:'#eaf1fc',color:'#315c98'},{id:'b',label:'待核实',meaning:'情况未知',background:'#eaf1fc',color:'#6e6c91'}];assert.match((await run(root,map)).stderr,/状态背景颜色重复/);map.constructionStates[1].background='#efedf7';assert.equal((await run(root,map)).status,0);const cell={state:'未定义',note:'未知状态',refs:[{path:'source.md',heading:'正文'}]};map.nodes[0].construction={blueprint:cell,project:cell,practice:cell};assert.match((await run(root,map)).stderr,/建设状态未定义/);}));
test('四段里程碑拒绝越级、无依据、重复颜色及失效正文引用',()=>fixture(async(root,map)=>{
 map.milestones=['outlined','documented','confirmed','verified'].map((id,i)=>({id,label:id,meaning:id,color:['#3878d3','#259ca1','#7962c5','#2a9c70'][i]}));
 map.constructionStates=[{id:'known',label:'已定位',meaning:'可追溯',background:'#eaf1fc',color:'#315c98'}];
 const c={state:'已定位',note:'',refs:[{path:'source.md',heading:'正文'}],milestones:[{id:'outlined',refs:[{path:'source.md',heading:'正文'}]}]};map.nodes[0].construction={blueprint:c,project:c,practice:c};
 assert.equal((await run(root,map)).status,0);
 c.milestones[0].id='verified';assert.match((await run(root,map)).stderr,/里程碑顺序或依据缺失/);
 c.milestones[0].id='outlined';c.milestones[0].refs=[];assert.match((await run(root,map)).stderr,/里程碑顺序或依据缺失/);
 c.milestones[0].refs=[{path:'missing-stage.md',heading:'正文'}];assert.notEqual((await run(root,map)).status,0);
 c.milestones[0].refs=c.refs;map.milestones[1].color=map.milestones[0].color;assert.match((await run(root,map)).stderr,/里程碑定义/);
}));
