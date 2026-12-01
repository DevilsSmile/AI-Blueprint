import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const here=dirname(fileURLToPath(import.meta.url));
export async function generate(args=process.argv.slice(2)) {
function option(name,fallback){const i=args.indexOf(name);return i<0?fallback:args[i+1];}
const root=resolve(option('--root',resolve(here,'../..')));
const dataPath=resolve(option('--data',resolve(here,'project.mjs')));
const output=resolve(option('--output',resolve(here,'index.html')));
const dataVersion=createHash('sha256').update(await readFile(dataPath)).digest('hex');
const {map}=await import(pathToFileURL(dataPath).href+'?version='+dataVersion);
const hash=s=>createHash('sha256').update(s).digest('hex');
function safePath(root,path){
 if(typeof path!=='string'||isAbsolute(path)||/^[a-z]+:|\\|(^|\/)\.\.(\/|$)/i.test(path))throw Error('必须使用项目相对路径：'+path);
 const full=resolve(root,path),rel=relative(root,full);if(rel.startsWith('..')||isAbsolute(rel))throw Error('来源越界：'+path);return full;
}
function validate(data){
 const ids=new Set();for(const n of data.nodes){if(!n.id||ids.has(n.id))throw Error('节点ID重复／缺失');ids.add(n.id);if(!n.refs?.length)throw Error('节点缺来源：'+n.id);}
 const byId=new Map(data.nodes.map(n=>[n.id,n]));
 for(const n of data.nodes){if(n.parent&&!ids.has(n.parent))throw Error('父节点缺失');const seen=new Set([n.id]);let p=n.parent;while(p){if(seen.has(p))throw Error('层级循环');seen.add(p);p=byId.get(p)?.parent;}}
 const edges=new Set();for(const e of data.edges){if(edges.has(e.id)||ids.has(e.id))throw Error('关系ID冲突');edges.add(e.id);if(!ids.has(e.from)||!ids.has(e.to))throw Error('关系端点缺失：'+e.id);for(const k of ['delivery','receive','condition','back','impact'])if(!e[k])throw Error('关系缺契约：'+e.id);if(!e.refs?.length)throw Error('关系缺来源');}
 for(const walk of data.walkthroughs||[])for(const id of walk.route)if(!ids.has(id))throw Error('走读节点缺失');
 for(const item of data.legacyMapping||[])for(const id of item.nodes)if(!ids.has(id))throw Error('旧图映射节点缺失');
 const states=new Set(),colors=new Set(),stateIds=new Set();
 for(const s of data.constructionStates||[]){if(!s.id||!s.label||!s.meaning||states.has(s.label)||stateIds.has(s.id))throw Error('状态定义缺失或重复');for(const key of ['background','color'])if(!/^#[0-9a-f]{6}$/i.test(s[key]||''))throw Error('状态颜色格式无效');if(colors.has(s.background.toLowerCase()))throw Error('状态背景颜色重复');states.add(s.label);stateIds.add(s.id);colors.add(s.background.toLowerCase());}
 for(const n of data.nodes)if(n.construction)for(const key of ['blueprint','project','practice']){const c=n.construction[key];if(!c?.state||typeof c.note!=='string'||!Array.isArray(c.refs))throw Error('建设维度缺失：'+n.id);if(c.state!=='待核实'&&!c.refs.length)throw Error('建设状态缺依据：'+n.id);}
 for(const n of data.nodes)for(const c of Object.values(n.construction||{}))if(!states.has(c.state))throw Error('建设状态未定义：'+c.state);
 const stages=data.milestones||[],stageIds=new Set(),stageColors=new Set();
 if(stages.length&&stages.length!==4)throw Error('建设里程碑必须为四段');
 for(const m of stages){if(!m.id||!m.label||!m.meaning||stageIds.has(m.id)||!/^#[0-9a-f]{6}$/i.test(m.color||'')||stageColors.has(m.color.toLowerCase()))throw Error('里程碑定义缺失、重复或颜色重复');stageIds.add(m.id);stageColors.add(m.color.toLowerCase());}
 for(const n of data.nodes)for(const c of Object.values(n.construction||{})){
  if(c.badge&&!data.exceptionLabels?.includes(c.badge))throw Error('特殊标记未定义');
  for(const [i,m]of (c.milestones||[]).entries())if(stages[i]?.id!==m.id||!m.refs?.length)throw Error('里程碑顺序或依据缺失：'+n.id);
 }
}
validate(map);
const documents={};
const cells=map.nodes.flatMap(n=>Object.values(n.construction||{}));
const refs=[...map.nodes,...map.edges,...(map.walkthroughs||[]),...cells,...cells.flatMap(c=>c.milestones||[])].flatMap(x=>x.refs||[]);
for(const ref of refs){
 if(!documents[ref.path]){const raw=await readFile(safePath(root,ref.path),'utf8');documents[ref.path]={hash:hash(raw),sections:{}};}
 const doc=documents[ref.path];if(doc.sections[ref.heading])continue;
 const raw=await readFile(safePath(root,ref.path),'utf8');
 const lines=raw.split(/\r?\n/);const start=lines.findIndex(l=>/^#{1,6} /.test(l)&&l.replace(/^#+ /,'').trim()===ref.heading);
 if(start<0)throw Error(`来源标题不存在：${ref.path} # ${ref.heading}`);
 const depth=lines[start].match(/^#+/)[0].length;let end=start+1;
 while(end<lines.length&&!new RegExp(`^#{1,${depth}} `).test(lines[end]))end++;
 doc.sections[ref.heading]={line:start+1,text:lines.slice(start,end).join('\n')};
}
const assets=await Promise.all(['viewer.html','viewer.css','viewer.js'].map(n=>readFile(resolve(here,n),'utf8')));
const payload={...map,documents,generatedAt:new Date().toISOString(),documentBase:relative(dirname(output),root).replaceAll('\\','/')+'/',inputHash:hash(JSON.stringify({map,documents,assets}))};
if(args.includes('--check')){
 const old=await readFile(output,'utf8');if(!old.includes(`"inputHash":"${payload.inputHash}"`))throw Error('地图已过期，请复核摘要后重新生成。');console.log('地图与当前数据、来源片段及浏览器代码一致。');
}else{
 const json=JSON.stringify(payload).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
 const html=assets[0].replace('/* STYLE */',()=>assets[1]).replace('/* DATA */',()=>json).replace('/* SCRIPT */',()=>assets[2]);
 await mkdir(dirname(output),{recursive:true});await writeFile(output,html);console.log(`已生成 ${output}：${map.nodes.length}节点／${map.edges.length}关系／${Object.keys(documents).length}来源。`);
}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await generate();
