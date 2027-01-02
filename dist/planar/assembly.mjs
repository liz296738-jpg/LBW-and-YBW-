import {prepare} from './release.mjs';
import {zeros,frame,transpose,mul,mv} from './frame-element.mjs';
import {rigidity} from './model.mjs';
import {fail} from './validation.mjs';
import {decimalZero} from '../decimal-sum.mjs';
const warn=msg=>fail(msg,'Warning');
const eps=Number.EPSILON;
export function normal(degrees){
 const a=degrees%360;
 if(a%90===0)return [[1,0],[0,1],[-1,0],[0,-1]][(a/90+4)%4];
 return [Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];
}
export function resultant(terms){
 // Remove exact opposites before estimating cancellation. Do not lose a
 // significant term just because an intermediate floating sum rounded it off.
 const rest=[];let scale=0;
 for(const x of terms){
  scale+=Math.abs(x);
  const i=rest.indexOf(-x);if(i>=0)rest.splice(i,1);else if(x)rest.push(x);
 }
 let s=0,error=0;
 for(const v of rest){
  const next=s+v;
  error+=Math.abs(s)>=Math.abs(v)?(s-next)+v:(v-next)+s;
  s=next;
 }
 const sum=s+error;
 // Only a proven decimal identity at this node and component is zero.
 if(rest.length>1&&Number.isFinite(scale)&&Math.abs(sum)<=32*eps*terms.length*scale&&decimalZero(rest))return 0;
 if(!Number.isFinite(scale)||!Number.isFinite(sum)||rest.length&&Math.abs(sum)<=32*eps*terms.length*scale)
  warn('同一节点作用严重抵消或溢出，请核算后合并载荷');
 return sum;
}
export function assemble(m,t){
 const n=m.nodes.length*3,K=zeros(n),terms=Array.from({length:n},()=>[]);
 const off=new Map(m.nodes.map((a,i)=>[a.id,3*i]));
 const elements=m.members.map(e=>{
  const a=t.nodes.get(e.startNode),b=t.nodes.get(e.endNode),i=off.get(a.id),j=off.get(b.id);
  const base=frame(a,b,rigidity(t.materials.get(e.material),t.sections.get(e.section)));
  const f=prepare(base,e,a,b,m.loads);
  if(![f.EA,f.EI,f.L,f.k[0][0],f.k[1][1],f.k[2][2]].every(v=>v>0&&Number.isFinite(v)))warn('刚度或长度超出数值范围');
  if(f.L<128*eps*Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(b.x),Math.abs(b.y)))warn('坐标尺度使杆长精度不足');
  const index=[i,i+1,i+2,j,j+1,j+2];
  index.forEach((p,r)=>terms[p].push(f.external[r]));
  index.forEach((p,r)=>index.forEach((q,c)=>K[p][q]+=f.K[r][c]));
  return {...f,id:e.id,index};
 });
 for(const l of m.loads){
  if(l.member)continue;
  const i=off.get(l.node);
  if(l.type==='moment')terms[i+2].push(l.mz);
  else{terms[i].push(l.fx);terms[i+1].push(l.fy)}
 }
 const F=terms.map(resultant);
 const ranges=['EA','EI','L'].map(k=>elements.map(e=>e[k]));
 if(ranges.some(a=>Math.max(...a)/Math.min(...a)>1e12))warn('杆长或刚度尺度相差过大，请检查单位并分段复核');
 const idle=new Set(m.nodes.filter(p=>!elements.some(e=>[2,5].some(q=>e.index[q]===off.get(p.id)+2&&!e.S.includes(q)))).map(p=>p.id));
 for(const id of idle)if(F[off.get(id)+2]!==0)fail('节点 '+id+' 所有端部均释放，无法平衡外力偶','Unstable');
 return {off,K,F,elements,idle};
}
// U = Q d, with one tangent translation for each roller.
// Rigid-body test uses the exact three global modes of a connected rigid-joint frame.
export function reduce(m,t,{K,F,off,idle},L){
 const n=F.length,columns=[],rows=[],origin=m.nodes[0],supports=new Map(m.supports.map(r=>[r.node,r]));
 function add(i,a,b,c){const v=Array(n).fill(0);v.splice(i,3,a,b,c);columns.push(v)}
 for(const p of m.nodes){
  const i=off.get(p.id),s=supports.get(p.id),x=(p.x-origin.x)/L,y=(p.y-origin.y)/L;
  if(!s){add(i,1,0,0);add(i,0,1,0)}
  else if(s.type==='roller'){
   const [a,b]=normal(s.normalDeg);add(i,-b,a,0);rows.push([a,b,x*b-y*a]);
  }else rows.push([1,0,-y],[0,1,x]);
  if(idle.has(p.id))continue;
  if(s?.type==='fixed')rows.push([0,0,1]);else add(i,0,0,1);
 }
 let rank=0;
 for(let j=0;j<3&&rank<rows.length;j++){
  let p=rank;for(let i=rank+1;i<rows.length;i++)if(Math.abs(rows[i][j])>Math.abs(rows[p][j]))p=i;
  if(Math.abs(rows[p][j])<32*eps)continue;
  [rows[p],rows[rank]]=[rows[rank],rows[p]];
  for(let i=rank+1;i<rows.length;i++){
   const f=rows[i][j]/rows[rank][j];
   for(let k=j;k<3;k++)rows[i][k]-=f*rows[rank][k];
  }
  rank++;
 }
 if(rank<3)fail('约束不足，存在平移或转动自由度，请检查支座法线','Unstable');
 if(!columns.length)return {Q:zeros(n,0),A:[],b:[]};
 const Q=transpose(columns);
 return {Q,A:mul(mul(columns,K),Q),b:mv(columns,F)};
}
// Symmetric diagonal equilibration followed by Cholesky. No added stiffness.
export function solveReduced({Q,A,b}){
 const n=A.length;
 if(!n)return {U:Q.map(()=>0),minPivot:1};
 const d=A.map((r,i)=>Math.sqrt(r[i])),l=zeros(n);
 let minPivot=1;
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  let v=A[i][j]/d[i]/d[j];
  for(let k=0;k<j;k++)v-=l[i][k]*l[j][k];
  if(i===j){
   if(!Number.isFinite(v)||v<=1e-11)warn('自由刚度矩阵接近奇异，请核对约束方向、杆长和刚度比例');
   minPivot=Math.min(minPivot,v);l[i][j]=Math.sqrt(v);
  }else l[i][j]=v/l[j][j];
 }
 const z=b.map((v,i)=>v/d[i]);
 for(let i=0;i<n;i++){
  for(let j=0;j<i;j++)z[i]-=l[i][j]*z[j];
  z[i]/=l[i][i];
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)z[i]-=l[j][i]*z[j];
  z[i]/=l[i][i];
 }
 return {U:mv(Q,z.map((v,i)=>v/d[i])),minPivot};
}
