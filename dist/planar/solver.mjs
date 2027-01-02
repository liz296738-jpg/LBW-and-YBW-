import {hasMechanism} from './release.mjs';
import {section,critical} from './response.mjs';
import {truss} from '../truss/solver.mjs';
import {validate,fail,readJSON} from './validation.mjs';
import {assemble,reduce,solveReduced,normal} from './assembly.mjs';
import {mv,transpose} from './frame-element.mjs';
const max=a=>a.reduce((s,x)=>Math.max(s,Math.abs(x)),0);
const sum=a=>a.reduce((s,x)=>s+Math.abs(x),0);
const ratio=(e,s)=>s?Math.abs(e)/s:e===0?0:Infinity;
function analyse(m){
 const t=validate(m);if(m.members[0].type==='truss2d')return truss(m,t);
 const a=assemble(m,t),{K,F,off,elements}=a;
 const L=Math.max(...elements.map(e=>e.L)),sys=reduce(m,t,a,L);
 if(elements.some(e=>e.S.length)&&hasMechanism(elements,sys.Q,L))fail('释放后的结构存在内部机构，请检查铰与支座','Unstable');
 const {U,minPivot}=solveReduced(sys);
 // Compare physical load magnitudes, invariant under rotation. A nearly
 // horizontal force does not become two independent loads in this check.
 const actions=m.loads.map(l=>'mz' in l?Math.abs(l.mz)/L:Math.max(Math.hypot(l.fx,l.fy),Math.hypot(l.endFx??0,l.endFy??0))*(l.type==='lineLoad'?l.end-l.x:1)).filter(v=>v!==0);
 if(actions.length&&Math.min(...actions)<=32*Number.EPSILON*Math.max(...actions))
  fail('载荷跨度超过可靠有效位，请复核输入数量级','Warning');
 const residual=mv(K,U).map((x,i)=>x-F[i]),free=sys.b.length?mv(transpose(sys.Q),residual):[];
 const nodes=m.nodes.map(({id},i)=>({id,ux:U[3*i],uy:U[3*i+1],theta:a.idle.has(id)?null:U[3*i+2]}));
 let constraint=0,compatibility=0,memberResidual=0,memberError=0;
 const reactions=m.supports.map(r=>{
  const i=off.get(r.node);let [fx,fy,mz]=residual.slice(i,i+3);
  if(r.type==='roller'){
   const [x,y]=normal(r.normalDeg),n=x*fx+y*fy;
   fx=x*n;fy=y*n;constraint=Math.max(constraint,Math.abs(x*U[i]+y*U[i+1]));
  }else constraint=Math.max(constraint,Math.abs(U[i]),Math.abs(U[i+1]));
  if(r.type!=='fixed')mz=0;else constraint=Math.max(constraint,L*Math.abs(U[i+2]));
  return {id:r.id,node:r.node,fx,fy,mz};
 });
 const members=elements.map(e=>{
  const {id,index,T,k,c,s,L:l}=e,global=index.map(i=>U[i]),u=e.recover(mv(T,global)),f=mv(k,u).map((x,k)=>x-e.p[k]);
  const diff=mv(transpose(T),u).map((v,i)=>e.S.includes(i)?0:(v-global[i])*(i%3===2?l:1));
  compatibility=Math.max(compatibility,max(diff));
  const h=f.map((v,i)=>v+e.p[i]);
  const err=max([h[0]+h[3],h[1]+h[4],(h[2]+h[5])/l+h[4],...e.S.map(q=>f[q]/l)]);
  memberResidual=Math.max(memberResidual,err);
  // Backward error of the end-force dot products. Rigid motion of a
  // load-free extension may have nonzero k_ij u_j but exactly zero resultant.
  const workScale=max(e.p.map((v,i)=>v/(i%3===2?l:1)).concat(k.map((row,i)=>sum(row.map((v,j)=>v*u[j]))/(i%3===2?l:1))));
  memberError=Math.max(memberError,ratio(err,workScale));
  const rawEndForces=f.slice();
  // A released end has exactly zero moment. Preserve unmodified values
  // for the residual checks and for independent inspection.
  for(const q of e.S)f[q]=0;
  return {id,L:l,c,s,rawEndForces,loads:e.internal,released:e.S,EA:e.EA,EI:e.EI,localDisplacements:u,endForces:f,N:-f[0],V:f[1],Mi:-f[2],Mj:f[5]};
 });
 const origin=m.nodes[0],R=F.slice();
 for(const r of reactions){const i=off.get(r.node);R[i]+=r.fx;R[i+1]+=r.fy;R[i+2]+=r.mz}
 let forceX=0,forceY=0,moment=0,scale=0,mScale=0;
 for(const [j,p] of m.nodes.entries()){
  const i=3*j,x=p.x-origin.x,y=p.y-origin.y;
  forceX+=R[i];forceY+=R[i+1];moment+=R[i+2]+x*R[i+1]-y*R[i];
  const w=sum([F[i],F[i+1],F[i+2]/L,R[i]-F[i],R[i+1]-F[i+1],(R[i+2]-F[i+2])/L]);
  scale+=w;mScale+=w*Math.max(L,Math.abs(x),Math.abs(y));
 }
 const vScale=max(U.map((v,i)=>i%3===2?L*v:v)),freeResidual=max(free.map((v,i)=>{
  const rot=sys.Q.some((row,j)=>j%3===2&&row[i]!==0);return rot?v/L:v;
 }));
 const equilibrium=Math.max(ratio(max([forceX,forceY,freeResidual,memberResidual]),scale),ratio(moment,mScale));
 const motion=ratio(Math.max(compatibility,constraint),vScale);
 const diagnostics={minPivot,freeResidual,forceX,forceY,moment,scale,mScale,constraint,compatibility,memberResidual,memberError,equilibrium,motion};
 if(![...Object.values(diagnostics),...U,...residual,...members.flatMap(e=>e.endForces)].every(Number.isFinite)||
   equilibrium>1e-8||motion>1e-10||memberError>1e-7||scale>0&&max(U)===0&&max(sys.b)>0)
  return {status:'Warning',message:'数值残差或尺度超出验证范围，请复核单位、约束与载荷',diagnostics};
 for(const e of members)if(e.loads.length){
  for(const x of new Set([...critical(e),...critical(e,'u'),...critical(e,'theta')])){
   const q=section(e,x);
   if(!Object.values(q).every(Number.isFinite)||Math.abs(q.theta)>.1||Math.hypot(q.u-e.localDisplacements[0],q.v-e.localDisplacements[1])>.05*e.L)
    return {status:'Warning',message:'杆件 '+e.id+' 内部位移或转角超出小变形范围',diagnostics};
  }
 }
 if(max(nodes.map(n=>n.theta))>.1||members.some(e=>Math.hypot(e.localDisplacements[3]-e.localDisplacements[0],e.localDisplacements[4]-e.localDisplacements[1])>.05*e.L||Math.abs(e.localDisplacements[2])>.1||Math.abs(e.localDisplacements[5])>.1))
  return {status:'Warning',message:'位移或转角超出小变形教学范围',diagnostics};
 return {id:'Result-'+m.analysis.id,status:'Success',message:'通过平衡与协调检查',caseId:m.analysis.caseId,eliminated:[...a.idle].map(node=>({node,reason:"全部杆端释放且无外加力偶，节点转角解耦"})),nodes,reactions,members,diagnostics};
}
export function solve(input){
 try{return analyse(typeof input==='string'?readJSON(input):input)}
 catch(e){if(!e.status)throw e;return {status:e.status,message:e.message}}
}
