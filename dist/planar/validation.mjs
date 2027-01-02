import schema from './schema.mjs';
export function fail(message,status='Invalid'){throw Object.assign(new Error(message),{status})}
const unsupported=msg=>fail(msg,'Unsupported');
const labels={nodes:'节点',members:'杆件',materials:'材料',sections:'截面',supports:'支座',loads:'荷载',loadCases:'工况'};
function shape(v,r,path){
 if(r.oneOf){
  const alt=r.oneOf.find(a=>{const t=a.properties.type;return t.const===v?.type||t.enum?.includes(v?.type)});
  if(!alt)unsupported(path+' 的类型暂不支持');
  return shape(v,alt,path);
 }
 if('const' in r&&v!==r.const)unsupported(path+' 仅支持 '+r.const);
 if(r.enum&&!r.enum.includes(v))unsupported(path+' 暂不支持');
 if(!r.type)return;
 if(Array.isArray(r.type))return v===null?undefined:shape(v,{...r,type:'number'},path);
 if(r.type==='array'){
  if(!Array.isArray(v)||v.length<r.minItems)fail(path+' 至少需要 '+r.minItems+' 项');
  if(r.uniqueItems&&new Set(v).size!==v.length)fail(path+' 包含重复项');
  if(v.length>r.maxItems)unsupported(path+' 当前最多支持 '+r.maxItems+' 项');
  for(let i=0;i<v.length;i++)shape(v[i],r.items,path+'['+(i+1)+']');
 }else if(r.type==='object'){
  if(!v||typeof v!=='object'||Array.isArray(v))fail(path+' 必须是对象');
  for(const key of r.required)if(!Object.hasOwn(v,key))fail(path+' 缺少 '+key);
  for(const key of Object.keys(v)){
   if(!Object.hasOwn(r.properties,key))unsupported(path+' 未支持字段 '+key);
   shape(v[key],r.properties[key],path+'.'+(Object.hasOwn(labels,key)?labels[key]:key));
  }
 }else if(r.type==='number'){
  if(!Number.isFinite(v)||v<=r.exclusiveMinimum)fail(path+' 必须是'+(r.exclusiveMinimum===0?'正':'有限')+'数');
 }else if(typeof v!=='string'||[...v].length>r.maxLength||r.pattern&&!new RegExp(r.pattern).test(v))fail(path+' 文本或编号不合法');
}
export function validate(m){
 const truss=Array.isArray(m?.members)&&m.members.some(e=>e?.type==='truss2d');
 if(truss){
  if(m.members.some(e=>e?.type!=='truss2d'))unsupported('暂不支持混合单元，请分别建立纯桁架或纯刚架');
  if((Array.isArray(m.loads)&&m.loads.some(l=>l?.type!=='force'||!l.node||Object.keys(l).some(k=>!['id','node','fx','fy','type','caseId','system'].includes(k))))||m.memberLoads)
   unsupported('理想桁架只能承受节点集中力。力偶、偏心或杆上荷载请改用适用的刚架模型，或经明确等效后输入节点力');
 }
 shape(m,schema.oneOf[truss?1:0],'结构');
 const tables={};
 for(const key of Object.keys(labels)){
  const map=new Map();tables[key]=map;
  for(const v of m[key]){
   if(map.has(v.id))fail(labels[key]+'编号重复 '+v.id);
   map.set(v.id,v);
  }
 }
 const get=(key,id)=>{if(!tables[key].has(id))fail('找不到'+labels[key]+' '+id);return tables[key].get(id)};
 const graph=new Map(m.nodes.map(n=>[n.id,new Set()])),held=new Set();
 for(const e of m.members){
  const a=get('nodes',e.startNode),b=get('nodes',e.endNode);
  get('materials',e.material);get('sections',e.section);
  if(a.x===b.x&&a.y===b.y)fail('杆件 '+e.id+' 长度为零');
  if(graph.get(a.id).has(b.id))fail('重复杆件 '+e.id);
  graph.get(a.id).add(b.id);graph.get(b.id).add(a.id);
 }
 for(const r of m.supports){
  get('nodes',r.node);if(held.has(r.node))fail('节点 '+r.node+' 支座冲突');held.add(r.node);
 }
 get('loadCases',m.analysis.caseId);
 for(const l of m.loads){
  get('loadCases',l.caseId);
  if(!l.member){get('nodes',l.node);continue}
  const e=get('members',l.member),a=get('nodes',e.startNode),b=get('nodes',e.endNode),L=Math.hypot(b.x-a.x,b.y-a.y);
  if(l.type==='lineLoad'?(l.x<0||l.x>=l.end||l.end>L*(1+8*Number.EPSILON)||l.x>=L):!(l.x>0&&l.x<L))
   fail('荷载 '+l.id+' 位置超界，请按距 i 端的弧长输入，端点集中作用请用节点荷载');
 }
 for(const [n,adj] of graph)if(!adj.size)fail('孤立节点 '+n);
 const reached=new Set([m.nodes[0].id]);
 for(const n of reached)for(const t of graph.get(n))reached.add(t);
 if(reached.size!==m.nodes.length)fail('存在相互独立的子结构，请核对节点连接');
 return tables;
}
export function readJSON(text){
 if(typeof text!=='string'||text.length>524288)fail('模型文件须小于 512 K 字符');
 let m;try{m=JSON.parse(text.replace(/^\uFEFF/,''))}catch{fail('JSON 语法错误，请检查括号、逗号和引号')}
 validate(m);return m;
}
