import {linear,directions} from './solver.mjs';
import {collinear} from './exact.mjs';
const maximum=a=>Math.max(0,...a.map(Math.abs));
const other=(e,id)=>e.startNode===id?e.endNode:e.startNode;
const incidence=(m,id)=>m.members.filter(e=>e.startNode===id||e.endNode===id);
function unit(t,e,id){
 const p=t.pts.get(id),q=t.pts.get(other(e,id)),L=Math.hypot(q.x-p.x,q.y-p.y);
 return {node:id,id:e.id,type:'member',x:(q.x-p.x)/L,y:(q.y-p.y)/L};
}
function applied(t,set){
 return [...t.m.loads.map(a=>({...a,type:'load'})),...t.reactions.items.map(a=>({...a,type:'reaction'}))]
 .filter(a=>set.has(a.node)).map(({node,id,type,fx,fy})=>({node,id,type,x:fx,y:fy}));
}
function localRules(t){
 const {m,pts}=t,zeros=new Map();
 let changed=true;
 while(changed){
  changed=false;
  for(const p of m.nodes){
   if(m.supports.some(h=>h.node===p.id)||m.loads.some(l=>l.node===p.id&&(l.fx||l.fy)))continue;
   const links=incidence(m,p.id).filter(e=>!zeros.has(e.id));
   const same=(i,j)=>collinear(p,pts.get(other(links[i],p.id)),pts.get(other(links[j],p.id)));
   const mark=(i,rule)=>{zeros.set(links[i].id,{kind:'local',reason:p.id+' 无其他作用，'+rule});changed=true};
   if(links.length===2&&!same(0,1)){
    mark(0,'两杆不共线，两个分力方程要求两杆均为零');mark(1,'两杆不共线，两个分力方程要求两杆均为零');
   }
   if(links.length===3)for(const [i,j,k] of [[0,1,2],[1,2,0],[0,2,1]]){
    if(same(i,j)&&!same(i,k)){mark(k,links[i].id+'、'+links[j].id+' 共线，垂直投影只剩第三杆');break}
   }
  }
 }
 return zeros;
}
function moment(t,a,o){
 const p=t.pts.get(a.node);
 return (p.x-o.x)*a.y-(p.y-o.y)*a.x;
}
function balance(t,terms,origin){
 const unknown=terms.filter(a=>a.value==null&&a.type==='member'),known=terms.filter(a=>!unknown.includes(a));
 const keys=origin?['x','y','arm']:['x','y'];
 if(origin)for(const a of terms)a.arm=moment(t,a,origin);
 const rows=keys.map(k=>unknown.map(a=>a[k]));
 const rhs=keys.map(k=>-known.reduce((s,a)=>s+a[k]*(a.value??1),0));
 const size=origin?Math.max(...terms.map(a=>{const p=t.pts.get(a.node);return Math.hypot(p.x-origin.x,p.y-origin.y)}))||1:1;
 const div=[1,1,size],ls=linear(rows.map((row,i)=>row.map(v=>v/div[i])),rhs.map((v,i)=>v/div[i]));
 const ok=!!ls.x&&ls.minPivot>1e-9&&ls.error<=1e-9*Math.max(t.r.diagnostics.scale,maximum(rhs.map((v,i)=>v/div[i])));
 const answer=new Map(ok?unknown.map((a,i)=>[a.id,ls.x[i]]):[]);
 return {ok,terms,unknown,rows,rhs,rank:ls.rank,answer,origin};
}
function supportSolution(t){
 const {m,r}=t;
 const reactions=m.supports.flatMap(a=>directions(a).map(([x,y],i)=>({node:a.node,x,y,type:'member',id:a.id+'_'+(a.type==='roller'?'n':i?'y':'x')})));
 const ext=m.loads.map(a=>({id:a.id,node:a.node,x:a.fx,y:a.fy,type:'load'}));
 const eq=balance(t,[...reactions,...ext],m.nodes[0]);
 if(!eq.ok)return {source:r.structure.D?'刚度法':'联立全部节点',items:r.reactions,eq};
 const items=m.supports.map(a=>{
  let fx=0,fy=0;
  for(const b of reactions.filter(v=>v.node===a.node)){
   fx+=b.x*eq.answer.get(b.id);fy+=b.y*eq.answer.get(b.id);
  }
  return {node:a.node,id:a.id,fx,fy};
 });
 for(const [i,a] of items.entries()){
  const ref=r.reactions[i];
  for(const key of ['fx','fy'])if(ref.quality[key].status==='zero')a[key]=0;
  if(Math.hypot(ref.fx-a.fx,ref.fy-a.fy)>1e-8*r.diagnostics.scale)return {source:'联立全部节点',items:r.reactions,eq:{...eq,ok:false}};
 }
 return {source:'整体平衡',items:r.reactions,eq};
}
function analyseJoint(t,id,known){
 const terms=incidence(t.m,id).map(e=>({...unit(t,e,id),value:known.get(e.id)}));
 return {id,known:new Map(known),...balance(t,[...terms,...applied(t,new Set([id]))])};
}
export function study(m,r){
 if(!r.members)throw Error('需先通过结构校核');
 const t={m,r,pts:new Map(m.nodes.map(p=>[p.id,p])),steps:[],near:new Set()};
 t.reactions=supportSolution(t);
 t.zeros=localRules(t);
 const known=new Map([...t.zeros.keys()].map(id=>[id,0]));
 t.initial=new Map(known);
 for(const e of r.members){
  if(t.zeros.has(e.id))continue;
  if(e.uncertain)t.near.add(e.id);
  else if(e.N===0)t.zeros.set(e.id,{kind:'global',reason:e.certified?'全部节点联立后，十进制平衡方程的精确分子为零':'当前工况外载合量为零，稳定线弹性解为零'});
 }
 // Only previously derived forces can enter the next joint.
 while(!r.structure.D&&known.size<m.members.length){
  const candidates=m.nodes.map(p=>analyseJoint(t,p.id,known)).filter(q=>q.ok&&q.unknown.length);
  candidates.sort((a,b)=>a.unknown.length-b.unknown.length);
  const next=candidates[0];if(!next)break;
  t.steps.push(next);
  for(const [id,x] of next.answer){
   const ref=r.members.find(e=>e.id===id);
   known.set(id,t.zeros.has(id)?0:ref.quality.status==='confirmed'?ref.N:x);
  }
 }
 t.stalled=m.members.filter(e=>!known.has(e.id)).map(e=>e.id);
 t.final=known;return t;
}
export function joint(t,id){
 const stage=t.steps.find(a=>a.id===id);
 if(stage)return stage;
 const fresh=analyseJoint(t,id,t.initial);
 if(fresh.ok&&fresh.unknown.length&&!t.r.structure.D)return {...fresh,alternate:true};
 return analyseJoint(t,id,t.final);
}
export function cut(t,ids,center){
 const set=new Set(ids),origin=t.pts.get(center);
 if(!origin||!ids.length||set.size!==ids.length||ids.some(id=>!t.pts.has(id))||set.size===t.m.nodes.length)
  return {ok:false,reason:'请选择部分节点，不能重复、为空或保留整架。'};
 const inside=[],unknown=[];
 for(const e of t.m.members){
  const a=set.has(e.startNode),b=set.has(e.endNode);
  if(a&&b)inside.push(e);
  else if(a||b)unknown.push(unit(t,e,a?e.startNode:e.endNode));
 }
 if(new Set(unknown.map(a=>a.id)).size!==unknown.length)return {ok:false,reason:'存在重复未知量，核对杆号。'};
 const reached=new Set([ids[0]]);
 for(const id of reached)for(const e of inside)if([e.startNode,e.endNode].includes(id))reached.add(other(e,id));
 if(reached.size!==set.size)return {ok:false,reason:'保留部分不连通，请分别截取独立自由体。'};
 const q={inside,set,...balance(t,[...unknown,...applied(t,set)],origin)};
 if(!q.ok){
  const parallel=unknown.every(a=>Math.abs(a.x*unknown[0].y-a.y*unknown[0].x)<1e-10);
  q.reason=(unknown.length>3?'未知量超过三个':parallel?'作用线平行或重合，独立方程不足':q.rank<unknown.length?'作用线共点或相关，独立方程不足':'方程接近奇异或残差过大')+'。请调整保留范围或联立其他节点。';
 }
 return q;
}
