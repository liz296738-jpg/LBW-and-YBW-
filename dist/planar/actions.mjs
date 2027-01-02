import {empty,member,support} from './model.mjs';
const base=(id,type,x)=>({id,type,x,member:'AB',system:'global',caseId:'LC1'});
export const point=(x,fx,fy)=>({...base('P','memberForce',x),fx,fy});
export const couple=(x,mz)=>({...base('C','memberMoment',x),mz});
export const strip=(x,end,fy,endFy=fy)=>({...base('q','lineLoad',x),end,fx:0,fy,endFx:0,endFy});
export function span(type='simple'){
 const m=empty();m.nodes=[{id:'A',x:0,y:0},{id:'B',x:4,y:0}];m.members=[member('AB','A','B')];
 m.supports=[support('R1','A',type==='simple'?'pin':'fixed')];
 if(type!=='cantilever')m.supports.push(support('R2','B',type==='fixed'?'fixed':'roller'));
 m.loads=[strip(0,4,-3)];return m;
}
export function length(m,e){
 const [a,b]=[e.startNode,e.endNode].map(id=>m.nodes.find(p=>p.id===id));return Math.hypot(b.x-a.x,b.y-a.y);
}
export function localize({c,s,L},a){
 const out={...a};
 if(a.type==='lineLoad'&&Math.abs(a.end-L)<=8*Number.EPSILON*L)out.end=L;
 if(a.system==='global'&&a.type!=='memberMoment'){
  const local=(x,y)=>[x*c+y*s,-x*s+y*c];
  [out.fx,out.fy]=local(a.fx,a.fy);
  if(a.type==='lineLoad')[out.endFx,out.endFy]=local(a.endFx,a.endFy);
 }
 out.system='local';return out;
}
export function equivalent(f,loads){
 const L=f.L,p=Array(6).fill(0);
 // Axial linear and transverse Hermite interpolation. Couples act on dv/dx.
 function add(x,X,Y,M,w){
  const t=x/L,h=1-t;
  const u=[h,0,0,t,0,0],v=[0,h*h*(1+2*t),L*t*h*h,0,t*t*(3-2*t),-L*t*t*h];
  const r=[0,-6*t*h/L,h*(1-3*t),0,6*t*h/L,t*(3*t-2)];
  for(let i=0;i<6;i++)p[i]+=w*(X*u[i]+Y*v[i]+M*r[i]);
 }
 for(const a of loads){
  if(a.type==='memberMoment')add(a.x,0,0,a.mz,1);
  else if(a.type==='memberForce')add(a.x,a.fx,a.fy,0,1);
  else{
   // Three-point Gauss integrates the degree-four products exactly.
   const Lq=a.end-a.x;
   for(const [z,w] of [[-Math.sqrt(.6),5/9],[0,8/9],[Math.sqrt(.6),5/9]]){
    const t=(z+1)/2;
    add(a.x+Lq*t,a.fx*(1-t)+a.endFx*t,a.fy*(1-t)+a.endFy*t,0,w*Lq/2);
   }
  }
 }
 return p;
}
export function reverse(m,index){
 const e=m.members[index],L=length(m,e);
 for(const a of m.loads.filter(a=>a.member===e.id)){
  if(a.type==='lineLoad'){
   [a.x,a.end]=[L-a.end,L-a.x];
   if(Math.abs(a.x)<=8*Number.EPSILON*L)a.x=0;
   [a.fx,a.endFx]=[a.endFx,a.fx];[a.fy,a.endFy]=[a.endFy,a.fy];
  }else a.x=L-a.x;
  if(a.system==='local')for(const k of ['fx','fy','endFx','endFy'])if(k in a)a[k]=-a[k];
 }
 [e.startNode,e.endNode]=[e.endNode,e.startNode];e.releases=e.releases.map(k=>k==='i'?'j':'i');
}
export function transfer(m,e,right,id,x,a,b,L){
 const next=[],used=new Set(m.loads.map(v=>v.id));
 for(const q of m.loads){
  if(q.member!==e.id){next.push(q);continue}
  if(q.type!=='lineLoad'&&q.x===x){
   if(q.type==='memberMoment')throw Error('力偶恰在拟插铰点，无法无损迁移。请先处理该力偶。');
   const c=(b.x-a.x)/L,s=(b.y-a.y)/L;
   const [fx,fy]=q.system==='local'?[c*q.fx-s*q.fy,s*q.fx+c*q.fy]:[q.fx,q.fy];
   next.push({id:q.id,type:'force',caseId:q.caseId,node:id,system:'global',fx,fy});
  }else if(q.x>=x)next.push({...q,member:right.id,x:q.x-x,...(q.end!=null?{end:q.end-x}:{})});
  else if(q.end>x){
   const t=(x-q.x)/(q.end-q.x),fx=q.fx*(1-t)+t*q.endFx,fy=q.fy*(1-t)+t*q.endFy;
   let i=1;while(used.has('part'+i))i++;used.add('part'+i);
   next.push({...q,end:x,endFx:fx,endFy:fy},{...q,id:'part'+i,member:right.id,x:0,end:q.end-x,fx,fy});
  }else next.push(q);
 }
 if(next.length>512)throw Error('拆分将超过荷载数量上限');
 m.loads=next;
}
