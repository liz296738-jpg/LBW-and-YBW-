import {classify} from './quality.mjs';
import {certify} from './exact.mjs';
import {normal,resultant,solveReduced} from '../planar/assembly.mjs';
import {zeros,mv,mul,transpose,dot} from '../planar/frame-element.mjs';
const max=a=>Math.max(0,...a.map(Math.abs));
// Column order = unknown order. Rectangular systems also report dependent rows.
export function linear(A,b=A.map(()=>0)){
 const n=A.length,m=A[0].length,R=A.map((row,i)=>[...row,b[i]]);
 const tol=max(A.flat())*Number.EPSILON*32*Math.max(n,m);
 let rank=0,minPivot=Infinity;
 for(let j=0;j<m&&rank<n;j++){
  let p=rank;
  for(let i=rank+1;i<n;i++)if(Math.abs(R[i][j])>Math.abs(R[p][j]))p=i;
  if(Math.abs(R[p][j])<=tol)continue;
  [R[p],R[rank]]=[R[rank],R[p]];
  const a=R[rank];minPivot=Math.min(minPivot,Math.abs(a[j]));
  for(let i=rank+1;i<n;i++){
   const f=R[i][j]/a[j];if(!f)continue;
   for(let k=j;k<=m;k++)R[i][k]-=f*a[k];
  }
  rank++;
 }
 if(rank<m)return {rank,minPivot};
 const x=Array(m);
 for(let i=m-1;i>=0;i--){
  let v=R[i][m];
  for(let k=i+1;k<m;k++)v-=R[i][k]*x[k];
  x[i]=v/R[i][i];
 }
 return {rank,minPivot,x,error:max(mv(A,x).map((v,i)=>v-b[i]))};
}
export const directions=r=>r.type==='pin'?[[1,0],[0,1]]:[normal(r.normalDeg)];
export function truss(m,t){
 const j=m.nodes.length,n=2*j,off=new Map(m.nodes.map((a,i)=>[a.id,2*i])),count=m.members.length;
 const axes=m.supports.flatMap(r=>directions(r).map(d=>({node:r.node,d})));
 const r=axes.length,B=zeros(n,count+r),K=zeros(n),terms=Array.from({length:n},()=>[]);
 const bars=m.members.map((e,k)=>{
  const a=t.nodes.get(e.startNode),b=t.nodes.get(e.endNode),i=off.get(a.id),l=off.get(b.id);
  const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),c=dx/L,s=dy/L;
  const E=t.materials.get(e.material).E,A=t.sections.get(e.section).A,EA=E&&A?E*A*100:null;
  const g=[-c,-s,c,s],idx=[i,i+1,l,l+1];
  idx.forEach((u,p)=>{
   B[u][k]=-g[p];
   if(EA)idx.forEach((v,q)=>K[u][v]+=EA/L*g[p]*g[q]);
  });
  return {id:e.id,i,l,c,s,L,EA};
 });
 const origin=m.nodes[0],size=Math.max(...bars.map(e=>e.L));
 const bad=message=>({status:'Warning',message});
 if(!bars.every(e=>Number.isFinite(e.L)&&e.L>size*1e-12&&(e.EA===null||Number.isFinite(e.EA/e.L)&&e.EA/e.L>0)))return bad('杆长或刚度比例超出数值范围');
 for(const l of m.loads){const i=off.get(l.node);terms[i].push(l.fx);terms[i+1].push(l.fy)}
 const F=terms.map(resultant);
 const arm=(p,x,y)=>(p.x-origin.x)*y-(p.y-origin.y)*x;
 const rigid=axes.map(({node,d:[x,y]},k)=>{
  const i=off.get(node);B[i][count+k]=x;B[i+1][count+k]=y;
  return [x,y,arm(t.nodes.get(node),x,y)/size];
 });
 const stat=linear(B,F.map(x=>-x)),rank=stat.rank,rigidModes=3-(r?linear(rigid).rank:0);
 const structure={m:count,j,r,D:count+r-n,rank,mechanisms:n-rank,rigidModes};
 const stop=(status,message)=>({status,message,structure});
 if(rank<n)return stop('Unstable',rigidModes?'支座方向或数量不足，整体刚体自由度 '+rigidModes:'存在局部或内部机构，尚不能定位。请检查共线节点、铰链和斜撑');
 if(stat.minPivot<1e-8)return stop('Warning','平衡矩阵接近奇异，请检查节点与支座方向');
 const elastic=bars.every(e=>e.EA!==null);
 if(!elastic&&structure.D)return stop('Unsupported','稳定超静定桁架需要为全部杆件提供 E 和 A');
 let U=null,minPivot=null,elasticForces=[],constraint=null,compatibility=null;
 if(elastic){
  const columns=[];
  for(const {id} of m.nodes){
   const h=m.supports.find(s=>s.node===id);
   if(h?.type==='pin')continue;
   const [x,y]=h?normal(h.normalDeg):[0,0];
   for(const [u,v] of h?[[-y,x]]:[[1,0],[0,1]]){
    const col=Array(n).fill(0),i=off.get(id);col[i]=u;col[i+1]=v;columns.push(col);
   }
  }
  const Q=columns.length?transpose(columns):zeros(n,0);
  ({U,minPivot}=solveReduced({Q,A:columns.length?mul(mul(columns,K),Q):[],b:mv(columns,F)}));
  const R=mv(K,U).map((v,i)=>v-F[i]);
  const project=(v,{node,d})=>dot(v.slice(off.get(node),off.get(node)+2),d);
  constraint=max(axes.map(a=>project(U,a)));
  elasticForces=bars.map(({i,l,c,s,L,EA})=>EA/L*((U[l]-U[i])*c+(U[l+1]-U[i+1])*s)).concat(axes.map(a=>project(R,a)));
  if(bars.some(({i,l,L})=>Math.hypot(U[l]-U[i],U[l+1]-U[i+1])>.05*L))return stop('Warning','位移超出小变形范围，请核对单位及刚度');
 }
 const raw=stat.x??elasticForces;
 const limit=128*Number.EPSILON*n*max(raw);
 const certified=stat.x&&raw.some(v=>Math.abs(v)<=limit)?certify(m):null;
 if(certified&&max(raw.map((v,i)=>v-certified[i]))>1e-8*max(raw))return stop('Warning','精确平衡与数值解冲突，请检查几何尺度');
 const f=raw.map((v,i)=>certified&&Math.abs(v)<=limit?certified[i]:v);
 const nodes=m.nodes.map(({id},i)=>({id,ux:U?U[2*i]:null,uy:U?U[2*i+1]:null}));
 const scaleUnknown=v=>limit>0&&Math.abs(v)<=limit;
 const members=bars.map(({id,L,c,s,i,l},k)=>({id,L,c,s,N:f[k],rawN:raw[k],certified:!!certified,uncertain:!certified&&scaleUnknown(raw[k]),V:0,M:0,elasticN:elasticForces[k]??null,extension:U?c*(U[l]-U[i])+s*(U[l+1]-U[i+1]):null}));
 if(U)compatibility=max(members.map((e,k)=>e.extension-e.N*e.L/bars[k].EA));
 let k=count;const total=F.slice();
 const reactions=m.supports.map(h=>{
  let fx=0,fy=0;for(const [x,y] of directions(h)){fx+=f[k]*x;fy+=f[k++]*y}
  const i=off.get(h.node);total[i]+=fx;total[i+1]+=fy;
  return {id:h.id,node:h.node,fx,fy};
 });
 const local=max(mv(B,f).map((v,i)=>v+F[i]));
 const sum=fn=>m.nodes.reduce((v,p,i)=>v+fn(p,total[2*i],total[2*i+1]),0);
 const forceX=sum((p,x)=>x),forceY=sum((p,x,y)=>y),moment=sum(arm);
 const difference=max(elasticForces.map((v,i)=>v-f[i]));
 const scale=Math.max(max(F),max(f));
 const diagnostics={local,forceX,forceY,moment,difference,scale,compatibility,constraint,minPivot,staticPivot:stat.minPivot};
 if(![...f,...(U||[]),...Object.values(diagnostics).filter(x=>x!==null)].every(Number.isFinite)||
  max([local,forceX,forceY,moment/size,difference])>1e-8*scale||U&&max([constraint,compatibility])>1e-8*max(U))
   return stop('Warning','平衡或位移协调未通过，请检查载荷和刚度量级');
 return classify(m,{status:'Success',message:'平衡校核通过',analysis:elastic?'elastic':'equilibrium',structure,nodes,members,reactions,diagnostics},raw,certified,limit);
}
