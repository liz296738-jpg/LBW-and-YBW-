// Independent rigid-body equilibrium, split ONLY at explicit hinges. No assumed stiffness.
import {componentTypes,isDistributed,supportDirection,validateBeamModel,beamResponse} from './general-beam.mjs';
const isSupport=c=>componentTypes[c.kind].category==='support';
const endQ=c=>c.kind==='linear'?c.endValue:c.value;
export function distributedPart(c,a,b,about=0){
 const start=Math.max(a,c.x),end=Math.min(b,c.end);if(end<=start)return null;
 const k=(endQ(c)-c.value)/(c.end-c.x),q0=c.value+k*(start-c.x),q1=c.value+k*(end-c.x),l=end-start;
 // force is signed upward; moment is exact integral, even when net force is zero.
 const force=-(q0+q1)*l/2,moment=force*(start-about)-l*l*(q0+2*q1)/6;
 return {start,end,q0,q1,force,moment,center:Math.abs(force)>1e-12*Math.max(1,Math.abs(q0*l),Math.abs(q1*l))?about+moment/force:null};
}
// The coefficient matrix is equilibrium of n rigid pieces; transpose is the
// kinematic constraints on their 3 rigid-body DOFs. Rank reveals mechanisms.
// Moments scaled by total L; no stiffness or fictitious constraint is introduced.
function equilibrium(A,b){
 const m=A.length,n=A[0]?.length??0,T=A.map((r,i)=>[...r,b[i]]),pivots=[];let rank=0;
 for(let j=0;j<n&&rank<m;j++){
  let p=rank;for(let i=rank+1;i<m;i++)if(Math.abs(T[i][j])>Math.abs(T[p][j]))p=i;
  if(Math.abs(T[p][j])<1e-10)continue;
  [T[p],T[rank]]=[T[rank],T[p]];const d=T[rank][j];for(let k=j;k<=n;k++)T[rank][k]/=d;
  for(let i=0;i<m;i++)if(i!==rank){const f=T[i][j];for(let k=j;k<=n;k++)T[i][k]-=f*T[rank][k];}
  pivots.push(j);rank++;
 }
 const scale=Math.max(1,...b.map(Math.abs)),inconsistent=T.slice(rank).some(r=>Math.abs(r[n])>1e-8*scale);
 const x=new Array(n).fill(0);pivots.forEach((j,i)=>x[j]=T[i][n]);
 return {rank,x,inconsistent};
}
export function solveBeamStatics(model){
 const {supports,hinges,eps}=validateBeamModel(model,{allowMissingProperties:true}),{L,components}=model;
 if(!supports.length)throw Error('无支承梁无法静力平衡。');
 const coords=[0,L,...components.flatMap(c=>isDistributed(c)?[c.x,c.end]:[c.x])].sort((a,b)=>a-b).filter((x,i,a)=>!i||x-a[i-1]>eps);
 if(coords.some((x,i)=>i&&x-coords[i-1]<Math.max(.001,L*1e-5)))throw Error('节点距离过近（最小 1 mm 或梁长的 0.001%），请将位置分开。');
 const cuts=[0,...hinges.map(c=>c.x).sort((a,b)=>a-b),L],n=cuts.length-1;
 const row=()=>Array(3*n).fill(0),cols=[],rhs=row(),segment=x=>Math.max(0,cuts.findIndex((t,i)=>i>0&&x<=t+eps)-1);
 const axes=(i,x,fx,fy,M)=>{const v=row();v[3*i]=fx;v[3*i+1]=fy;v[3*i+2]=(fy*(x-cuts[i])+M)/L;return v;};
 const add=(id,kind,x,fx,fy,C,angle)=>cols.push({id,kind,fx,fy,C,angle,v:axes(segment(x),x,fx,fy,C)});
 for(const s of supports){
  if(componentTypes[s.kind].directional){const d=supportDirection(s);add(s.id,s.kind,s.x,d.nx,d.ny,0,d.angle);}
  else{if(['pin','fixed'].includes(s.kind))add(s.id,s.kind,s.x,1,0,0);add(s.id,s.kind,s.x,0,1,0);if(['fixed','guide'].includes(s.kind))add(s.id,s.kind,s.x,0,0,1);}
 }
 for(let i=1;i<n;i++)for(const [fx,fy] of [[1,0],[0,1]]){
  const a=axes(i-1,cuts[i],fx,fy,0),b=axes(i,cuts[i],-fx,-fy,0);
  cols.push({v:a.map((x,j)=>x+b[j])});
 }
 const accumulate=(i,x,fx,fy,M)=>axes(i,x,fx,fy,M).forEach((v,j)=>rhs[j]-=v);
 for(const c of components){
  if(c.kind==='point')accumulate(segment(c.x),c.x,c.fx??0,-c.value,0);
  else if(c.kind==='couple')accumulate(segment(c.x),c.x,0,0,c.value);
  else if(isDistributed(c))for(let i=0;i<n;i++){const q=distributedPart(c,cuts[i],cuts[i+1],cuts[i]);if(q)accumulate(i,cuts[i],0,q.force,q.moment);}
 }
 const axialFree=!supports.some(s=>['fixed','pin'].includes(s.kind)||componentTypes[s.kind].directional&&supportDirection(s).nx!==0);
 const targetRank=3*n-(axialFree?1:0),matrix=rhs.map((_,i)=>cols.map(c=>c.v[i]));
 const {rank,x,inconsistent}=equilibrium(matrix,rhs);
 if(inconsistent)throw Error(axialFree?'外力不平衡：可能缺少水平约束或存在机构。':'结构不满足刚体平衡（可能存在机构）。');
 if(rank<targetRank)throw Error('结构存在不允许的刚体运动或机构，无法进行静定分析。');
 if(rank<cols.length)throw Error('超静定结构：纯平衡方程不足以确定反力。请补齐 E、A、I 后进行弹性求解。');
 const reactions=supports.map(s=>({id:s.id,kind:s.kind,x:s.x,Rx:0,R:0,C:0,...(componentTypes[s.kind].directional?{S:0,angle:s.angle??90}:{})}));
 cols.forEach((c,i)=>{if(c.id===undefined)return;const r=reactions.find(r=>r.id===c.id);r.Rx+=c.fx*x[i];r.R+=c.fy*x[i];r.C+=c.C*x[i];if(c.angle!==undefined)r.S=x[i];});
 const external=[...reactions.map(r=>({x:r.x,fx:r.Rx,fy:r.R,M:r.C})),...components.flatMap(c=>c.kind==='point'?[{x:c.x,fx:c.fx??0,fy:-c.value,M:0}]:c.kind==='couple'?[{x:c.x,fx:0,fy:0,M:c.value}]:[])];
 const dist=components.filter(isDistributed);
 const sums=(a,include=true)=>{let fx=0,fy=0,M=0;for(const r of external)if(r.x<a-eps||include&&r.x<=a+eps){fx+=r.fx;fy+=r.fy;M+=r.M+r.fy*(r.x-a);}for(const c of dist){const q=distributedPart(c,0,a,a);if(q){fy+=q.force;M+=q.moment;}}return {fx,fy,M};};
 const elements=coords.slice(0,-1).map((a,i)=>{const b=coords[i+1],l=b-a,mid=(a+b)/2,active=dist.filter(c=>mid>c.x&&mid<c.end),qAt=x=>active.reduce((v,c)=>v+c.value+(endQ(c)-c.value)*(x-c.x)/(c.end-c.x),0),s=sums(a);
  return {a,b,l,q:qAt(a),qSlope:(qAt(b)-qAt(a))/l,N:-s.fx,V0:s.fy,M0:-s.M,EI:null,EA:null,u0:null,v0:null,theta0:null};});
 const s=sums(L),forceScale=1+external.reduce((v,r)=>v+Math.abs(r.fx)+Math.abs(r.fy)+Math.abs(r.M)/L,0)+dist.reduce((v,c)=>v+(Math.abs(c.value)+Math.abs(endQ(c)))*(c.end-c.x)/2,0);
 if(Math.max(Math.abs(s.fx),Math.abs(s.fy),Math.abs(s.M)/L)>1e-8*forceScale)throw Error('整体平衡残差过大。');
 const sol=beamResponse({L,EI:null,EA:null,reactions,elements,eqX:s.fx,eqF:s.fy,eqM:s.M,axialFree});
 // The hinge check uses independently recovered internal moments.
 for(const h of hinges){const q=sol.probe(h.x);if(Math.max(Math.abs(q.left.M),Math.abs(q.right.M))>1e-8*forceScale*L)throw Error('内铰弯矩残差非零。');}
 return sol;
}
export function solveBeamForAvailableData(model){
 return ['E','A','I'].some(k=>model[k]===null)?solveBeamStatics(model):solveElastic(model);
}
import {solveGeneralBeam as solveElastic} from './general-beam.mjs';
