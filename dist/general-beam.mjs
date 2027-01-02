// Plane straight Euler–Bernoulli beam, constant EA and EI, small displacement. Units m, kN, kN·m.
// v positive up, theta=dv/dx positive CCW; P and q positive DOWN; C positive CCW.
// Mixed force/displacement equations at discontinuities, with independent rotations at hinges.
export const componentTypes={
 fixed:{name:'固定支座',category:'support',description:'限制水平、竖向位移与转角；传递水平力、竖向力及反力矩。'},
 pin:{name:'固定铰支座',category:'support',description:'限制水平、竖向位移，允许转动；梁若穿过支座仍保持连续。'},
 roller:{name:'滚动支座',category:'support',directional:true,description:'限制垂直于滚动面的位移，沿滚动面可移动并可转动；不切断梁。'},
 link:{name:'链杆支座',category:'support',directional:true,description:'两端铰接的理想刚性二力杆；沿杆轴约束位移，横向与转角自由，只传递轴向拉力或压力。'},
 guide:{name:'定向支座',category:'support',description:'水平导向的滑动固定支座：允许水平移动，限制竖向位移与转角，可传递竖向力及反力矩。'},
 hinge:{name:'内铰',category:'hinge',description:'梁在此连接两段；水平、竖向位移连续，两侧转角独立，弯矩为零。'},point:{name:'集中力',category:'load',unit:'kN'},udl:{name:'均布荷载',category:'load',unit:'kN/m'},linear:{name:'线性分布荷载',category:'load',unit:'kN/m'},couple:{name:'集中力矩',category:'load',unit:'kN·m'}
};
import {extraLessons} from './lesson-extra.mjs';
export const beamExamples={
 simple:{name:'简支 · 集中力',L:6,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:6},{kind:'point',x:3,value:12}]},
 triangular:{name:'简支 · 三角形荷载',L:6,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:6},{kind:'linear',x:0,end:6,value:0,endValue:6}]},
 angled:{name:'简支 · 斜向集中力',L:6,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:6},{kind:'point',x:3,value:12,fx:8}]},
 uniform:{name:'简支 · 均布荷载',L:6,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:6},{kind:'udl',x:0,end:6,value:4}]},
 cantilever:{name:'悬臂 · 混合荷载',L:6,E:206,I:8000,components:[{kind:'fixed',x:0},{kind:'point',x:6,value:8},{kind:'udl',x:0,end:4,value:3}]},
 overhang:{name:'外伸梁',L:8,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:5},{kind:'point',x:8,value:10},{kind:'udl',x:1,end:5,value:3}]},
 continuous:{name:'连续梁 · 三支座',L:8,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:4},{kind:'roller',x:8},{kind:'udl',x:0,end:8,value:5}]},
 linkDemo:{name:'铰支 · 斜链杆',L:6,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'link',x:6,angle:45},{kind:'point',x:3,value:12}]},
 guideDemo:{name:'水平导向 · 滑动固定端',L:6,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'guide',x:6},{kind:'point',x:3,value:12}]},
 gerber:{name:'内铰组合梁',L:8,E:206,I:8000,components:[{kind:'fixed',x:0},{kind:'hinge',x:4},{kind:'roller',x:8},{kind:'udl',x:0,end:8,value:4}]},
 endMoment:{name:'简支 · 端部力偶',L:4,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:4},{kind:'couple',x:4,value:8}]},
 reverseTriangle:{name:'简支 · 反向三角形',L:4,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:4},{kind:'linear',x:0,end:4,value:0,endValue:-6}]},
 trapezoid:{name:'简支 · 梯形载荷',L:4,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:4},{kind:'linear',x:0,end:4,value:2,endValue:6}]},
 signedLinear:{name:'简支 · 变号线性荷载',L:4,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:4},{kind:'linear',x:0,end:4,value:3,endValue:-3}]},
 mixedOverlap:{name:'简支 · 重叠分布荷载',L:4,E:206,I:8000,components:[{kind:'pin',x:0},{kind:'roller',x:4},{kind:'udl',x:0,end:3,value:2},{kind:'udl',x:1,end:4,value:4}]},
 hingePoint:{name:'内铰 · 右跨集中力',L:8,E:206,I:8000,components:[{kind:'fixed',x:0},{kind:'hinge',x:4},{kind:'roller',x:8},{kind:'point',x:6,value:8}]},
 ...extraLessons
};
export function exampleBeam(id='simple'){const e=beamExamples[id]??beamExamples.simple;return {L:e.L,E:e.E,I:e.I,A:e.A??100,components:e.components.map((c,i)=>({...c,id:i+1}))};}
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const fail=message=>{throw new Error(message)};
export const isDistributed=c=>['udl','linear'].includes(typeof c==='string'?c:c.kind);
const endQ=c=>c.kind==='linear'?c.endValue:c.value;
const epsilon=L=>Math.max(1e-10,L*1e-10);
// Subtraction can round an exact 1 mm gap down (e.g. 1.001 - 1).
// Only allow coordinate round-off here. Node coalescing has a separate tolerance.
export function beamSpanTooShort(a,b,L){
 const minimum=Math.max(.001,L*1e-5);
 const roundoff=4*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b),minimum);
 return b-a<minimum-roundoff;
}
export function supportDirection(c){
 const angle=c.angle??90, rad=angle*Math.PI/180;
 const clean=v=>Math.abs(v)<1e-12?0:v;
 return {angle,nx:clean(Math.cos(rad)),ny:clean(Math.sin(rad))};
}
const locksRotation=s=>s.kind==='fixed'||s.kind==='guide';
const locksAxial=s=>s.kind==='fixed'||s.kind==='pin';
// Placement conflict rule: last added or edited support wins at the same coordinate.
// Loads and internal hinges are different component categories and are never removed.
export function placeBeamComponent(components,part,L){
 const replace=componentTypes[part.kind]?.category==='support';
 const replaced=replace?components.filter(c=>c.id!==part.id&&componentTypes[c.kind]?.category==='support'&&Math.abs(c.x-part.x)<=epsilon(L)):[];
 const removed=new Set(replaced.map(c=>c.id));
 const exists=components.some(c=>c.id===part.id);
 let inserted=false;
 const next=[];
 for(const c of components){
  if(c.id===part.id){next.push(part);inserted=true;continue;}
  if(removed.has(c.id)){
   if(!exists&&!inserted){next.push(part);inserted=true;}
   continue;
  }
  next.push(c);
 }
 if(!inserted)next.push(part);
 return {components:next,replaced};
}

export function validateBeamModel(model,{allowMissingProperties=false}={}){
 const {L,E,I,A=100,components}=model;
 if(!finite(L)||L<.5||L>50)fail('梁长须在 0.5–50 m 之间。');
 const property=(v,min,max)=>allowMissingProperties&&v===null||finite(v)&&v>=min&&v<=max;
 if(!property(E,.01,1000)||!property(I,.01,1e8))fail('请输入有效的正弹性模量和截面惯性矩。');
 if(!property(A,.01,1e6))fail('截面面积 A 须在 0.01–1,000,000 cm²。');
 if(!Array.isArray(components)||components.length>40)fail('最多支持 40 个构件或荷载。');
 const ids=new Set();
 const eps=epsilon(L),at=(a,b)=>Math.abs(a-b)<=eps,supports=[],hinges=[];
 for(const c of components){
  if(!c||typeof c!=='object'||!Number.isSafeInteger(c.id)||c.id<1||ids.has(c.id))fail('构件编号必须为唯一正整数。');ids.add(c.id);
  if(!Object.hasOwn(componentTypes,c.kind)||!finite(c.x)||c.x<0||c.x>L)fail('所有构件须位于梁的范围内。');
  const category=componentTypes[c.kind].category;
  if(category==='support'){if(componentTypes[c.kind].directional&&c.angle!==undefined&&(!finite(c.angle)||c.angle<0||c.angle>180))fail('约束方向须为 0–180°。');if(supports.some(s=>at(s.x,c.x)))fail('同一位置只能有一个支座。');supports.push(c)}
  if(c.kind==='hinge'){
   if(c.x<=eps||L-c.x<=eps)fail('内铰须在梁的内部。');
   if(hinges.some(h=>at(h.x,c.x)))fail('同一位置只能有一个内铰。');hinges.push(c);
  }
  if(category==='load'&&(!finite(c.value)||Math.abs(c.value)>1e6))fail('荷载必须是有限数值，绝对值不超过 1,000,000。');
  if(c.kind==='point'&&c.fx!==undefined&&(!finite(c.fx)||Math.abs(c.fx)>1e6))fail('集中力 #'+c.id+' 的水平分量超出范围。');
  if(c.kind==='linear'&&(!finite(c.endValue)||Math.abs(c.endValue)>1e6))fail('线性荷载 #'+c.id+' 的终点强度超出范围。');
  if(isDistributed(c)&&(!finite(c.end)||c.end>L||beamSpanTooShort(c.x,c.end,L)))fail('分布荷载终点须在起点之后至少 1 mm，并位于梁的范围内。');
 }
 for(const h of hinges){
  if(supports.some(s=>locksRotation(s)&&at(s.x,h.x)))fail('固定或定向支座不能与内铰重合。');
  if(components.some(c=>c.kind==='couple'&&at(c.x,h.x)))fail('集中力矩不能直接作用在内铰处：该位置有两个独立转角。请稍微移开。');
 }
 return {supports,hinges,eps};
}
// A free horizontal translation may be removed only for self-balanced axial loads.
// Compensate cancellation and bound round-off in kN using horizontal forces alone.
function beamAxialBalance(components,supports){
 const axialFree=!supports.some(s=>locksAxial(s)||componentTypes[s.kind].directional&&supportDirection(s).nx!==0);
 // Exact opposite pairs contribute neither a resultant nor rounding uncertainty.
 const remaining=[];
 for(const c of components){
  if(c.kind!=='point'||!c.fx)continue;
  const opposite=remaining.indexOf(-c.fx);
  if(opposite<0)remaining.push(c.fx);else remaining.splice(opposite,1);
 }
 let sum=0,correction=0,magnitude=0;
 for(const fx of remaining){
  const next=sum+fx;
  correction+=Math.abs(sum)>=Math.abs(fx)?(sum-next)+fx:(fx-next)+sum;
  sum=next;magnitude+=Math.abs(fx);
 }
 const loadX=sum+correction;
 if(axialFree&&Math.abs(loadX)>Number.EPSILON*magnitude)
  fail('结构缺少水平约束，水平外力不平衡。请检查支座方向或使水平合力为零。');
 return {axialFree,loadX};
}
// Use the same event positions in both solvers and in the free-body calculation.
// Keep the user's model intact, including every coincident load and its ID.
const nodeLocator=(coords,eps)=>x=>coords.find(a=>Math.abs(a-x)<=eps)??x;
export function beamNodeLocator(solution){
 // Older results and JSON snapshots contain element boundaries but no functions.
 return solution.nodeX??nodeLocator([0,...solution.elements.map(e=>e.b)],epsilon(solution.L));
}
export function atBeamNodes(c,nodeX){
 const x=nodeX(c.x),end=isDistributed(c)?nodeX(c.end):undefined;
 if(x===c.x&&end===c.end)return c;
 return isDistributed(c)?{...c,x,end}:{...c,x};
}
// A solved beam owns the event coordinates. This index only records provenance;
// it never performs a second geometric clustering pass or mutates the model.
export function beamNodeMap(model,solution){
 const locate=beamNodeLocator(solution),coords=[0,...solution.elements.map(e=>e.b)];
 const nodes=coords.map((x,id)=>({id,x,merged:false,sources:[]}));
 const byX=new Map(nodes.map(n=>[n.x,n]));
 const components=model.components.map(c=>{
  const resolved=atBeamNodes(c,locate);
  for(const field of isDistributed(c)?['x','end']:['x']){
   const node=byX.get(resolved[field]),input=c[field];
   node.sources.push({id:c.id,field,input});
   if(input!==node.x)node.merged=true;
  }
  return resolved;
 });
 const mergeNote=nodes.filter(n=>n.merged).map(n=>'#'+n.sources.map(s=>s.id).join('、#')+' 归并至 '+n.x+' m').join('。');
 return {locate,nodes,coords,components,mergeNote};
}
export function prepareBeamAnalysis(model,options){
 const {eps,supports}=validateBeamModel(model,options),{L}=model;
 if(!supports.length)fail('请至少添加支座；无支承梁无法静力平衡。');
 const axial=beamAxialBalance(model.components,supports);
 const raw=[0,L,...model.components.flatMap(c=>isDistributed(c)?[c.x,c.end]:[c.x])].sort((a,b)=>a-b);
 const coords=[];
 // Near-equality is not transitive. Bound the diameter from the first member,
 // never from the previous raw point. Keep both physical beam ends exact.
 for(const x of raw){
  const last=coords.at(-1);
  if(last!==undefined&&x-last<=eps)continue;
  coords.push(x);
 }
 coords[coords.length-1]=L;
 if(coords.some((x,i)=>i&&beamSpanTooShort(coords[i-1],x,L)))
  fail('节点坐标过近。若在同一位置，请使用完全相同的坐标；否则请将节点分开至少 1 mm。');
 const nodeX=nodeLocator(coords,eps);
 const components=model.components.map(c=>atBeamNodes(c,nodeX));
 return {...axial,eps,coords,nodeX,components,supports:components.filter(c=>componentTypes[c.kind].category==='support'),
  hinges:components.filter(c=>c.kind==='hinge')};
}
// The mixed system is indefinite. Equilibrate each equation, then pivot by column.
// Rows couple only neighboring nodes, so skip zeros in the elimination.
function solveBeamSystem(rows){
 const n=rows.length,lu=rows.map(r=>r.slice(0,n)),order=rows.map((_,i)=>i);
 const singular=()=>fail('结构不稳定、约束不足或短跨计算精度不足。请检查支座、内铰和节点间距。');
 const scales=lu.map(row=>{
  let scale=0;
  for(const v of row)scale=Math.max(scale,Math.abs(v));
  if(!scale)singular();
  for(let j=0;j<n;j++)row[j]/=scale;
  return scale;
 });
 for(let j=0;j<n;j++){
  let p=j;
  for(let i=j+1;i<n;i++)if(Math.abs(lu[i][j])>Math.abs(lu[p][j]))p=i;
  [lu[p],lu[j]]=[lu[j],lu[p]];
  [order[p],order[j]]=[order[j],order[p]];
  const pivot=lu[j];
  if(Math.abs(pivot[j])<64*Number.EPSILON)singular();
  for(let i=j+1;i<n;i++){
   const row=lu[i];
   if(!row[j])continue;
   const factor=row[j]/pivot[j];
   row[j]=factor;
   for(let k=j+1;k<n;k++)row[k]-=factor*pivot[k];
  }
 }
 function solve(rhs){
  const z=Float64Array.from(order,i=>rhs[i]/scales[i]);
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)z[i]-=lu[i][j]*z[j];
  for(let i=n-1;i>=0;i--){
   for(let j=i+1;j<n;j++)z[i]-=lu[i][j]*z[j];
   z[i]/=lu[i][i];
   if(!Number.isFinite(z[i]))singular();
  }
  return z;
 }
 const z=solve(rows.map(r=>r[n]));
 // One refinement with the same factors. Sum the original equation residuals
 // with compensation to retain small actions next to much larger terms.
 const residual=rows.map(row=>{
  let sum=row[n],correction=0;
  for(let j=0;j<n;j++){
   if(!row[j])continue;
   const term=-row[j]*z[j],next=sum+term;
   correction+=Math.abs(sum)>=Math.abs(term)?(sum-next)+term:(term-next)+sum;
   sum=next;
  }
  return sum+correction;
 });
 const dz=solve(residual);
 return z.map((x,i)=>x+dz[i]);
}
function quadraticRoots(a,b,c){
 const scale=Math.max(Math.abs(a),Math.abs(b),Math.abs(c),1e-30);
 if(Math.abs(a)<1e-13*scale)return Math.abs(b)<1e-13*scale?[]:[-c/b];
 const d=b*b-4*a*c;if(d<0)return [];
 const t=-.5*(b+Math.sign(b||1)*Math.sqrt(d));
 return t===0?[-b/(2*a)]:[t/a,c/t];
}
function valueAt(e,t){
 const x=Math.max(0,Math.min(e.l,t)),k=e.qSlope??0,V=e.V0-e.q*x-k*x*x/2,M=e.M0+e.V0*x-e.q*x*x/2-k*x**3/6;
 const w=e.EI==null?null:e.v0+e.theta0*x+(e.M0*x*x/2+e.V0*x**3/6-e.q*x**4/24-k*x**5/120)/e.EI;
 const slope=e.EI==null?null:e.theta0+(e.M0*x+e.V0*x*x/2-e.q*x**3/6-k*x**4/24)/e.EI;
 return {x:e.a+x,N:e.N??0,u:e.EA==null?null:e.u0+(e.N??0)*x/e.EA,V,M,w,slope};
}
// Roots on monotone partitions, including stationary tangencies (numerical tolerance).
function rootsOn(e,key,bounds){
 const out=[],f=t=>valueAt(e,t)[key],scale=Math.max(1e-30,...bounds.map(t=>Math.abs(f(t)))),tol=1e-10*scale;
 const put=t=>{if(t>1e-10&&t<e.l-1e-10&&!out.some(x=>Math.abs(x-t)<1e-9*e.l))out.push(t)};
 for(let i=0;i<bounds.length-1;i++){let a=bounds[i],b=bounds[i+1],fa=f(a),fb=f(b);
  if(Math.abs(fa)<=tol&&Math.abs(fb)<=tol)continue;
  if(Math.abs(fa)<=tol)put(a);if(Math.abs(fb)<=tol)put(b);
  // A stationary zero at the element boundary already terminates this
  // monotone branch. Roundoff there can counterfeit a second root.
  if(key==='M' && b===e.l && Math.abs(fb)<=16*Number.EPSILON*scale &&
    Math.abs(valueAt(e,b).V)<=16*Number.EPSILON*(Math.abs(e.V0)+Math.abs(e.q*b)+Math.abs(e.qSlope*b*b/2))) continue;
  if(fa*fb<0){for(let n=0;n<55;n++){const m=(a+b)/2,fm=f(m);if(fa*fm<=0){b=m;fb=fm}else{a=m;fa=fm}}put((a+b)/2);}
 }
 return out.sort((a,b)=>a-b);
}
function exactCritical(e){
 const k=e.qSlope,zeroQ=k?-e.q/k:NaN,qr=zeroQ>0&&zeroQ<e.l?[zeroQ]:[];
 const vr=rootsOn(e,'V',[0,...qr,e.l]);
 const mr=rootsOn(e,'M',[0,...vr,e.l]);
 const wr=e.EI==null?[]:rootsOn(e,'slope',[0,...mr,e.l]);
 return [...new Set([0,e.l,...qr,...vr,...mr,...wr])].sort((a,b)=>a-b);
}
export function beamKeyPoints(solution){
 const raw=solution.elements.flatMap(e=>exactCritical(e).map(t=>e.a+t)).sort((a,b)=>a-b);
 return raw.filter((x,i)=>!i||x-raw[i-1]>epsilon(solution.L)).map(x=>({x,...solution.probe(x)}));
}
export function beamSegmentAt(solution,x,side='right'){
 x=beamNodeLocator(solution)(x);
 return solution.elements.find(e=>side==='left'?x>e.a&&x<=e.b:x>=e.a&&x<e.b)??solution.elements.find(e=>x>=e.a&&x<=e.b);
}
// Only one fixed support, no transverse load or hinge. Equilibrium of
// the free side fixes V exactly and gives M without subtracting the reaction.
// Preserve the original solution for diagnostics. Neither compatibility
// checks nor the cancellation guard can be bypassed by this recovery.
function recoverCantilever(L,parts,reactions,elements){
 const r=reactions[0],loads=parts.filter(c=>c.kind==='couple');
 if(reactions.length!==1||r.kind!=='fixed'||!loads.length||
    parts.some(c=>(isDistributed(c)&&(c.value!==0||endQ(c)!==0))||
    c.kind==='hinge'||(c.kind==='point'&&c.value!==0)))return;
 const sum=list=>{
  let a=0,b=0;
  for(const {value:v} of list){
   const t=a+v;
   b+=Math.abs(a)>=Math.abs(v)?(a-t)+v:(v-t)+a;a=t;
  }
  return a+b;
 };
 const C=-sum(loads),expected=elements.map(e=>e.a>=r.x?
   sum(loads.filter(c=>c.x>=e.b)):-sum(loads.filter(c=>c.x<=e.a)));
 const scaleM=loads.reduce((a,c)=>a+Math.abs(c.value),0);
 const limitM=64*Number.EPSILON*(loads.length+elements.length+1)*scaleM;
 const raw={R:r.R,C:r.C,segments:elements.map(e=>[e.V0,e.M0]),limitM,limitV:limitM/L};
 const mismatch=Math.max(Math.abs(r.R)*L,Math.abs(r.C-C),...elements.map((e,i)=>
   Math.abs(e.V0)*L+Math.abs(e.M0-expected[i])));
 if(!Number.isFinite(mismatch)||mismatch>limitM)
  return {...raw,mismatch,issue:'悬臂截面平衡与弹性解不一致，结果精度不足，暂停判分与结果导出。'};
 r.R=0;r.C=C;
 elements.forEach((e,i)=>{e.V0=0;e.M0=expected[i]});
 return {...raw,mismatch};
}

export function solveGeneralBeam(model){
 const {L,E,I,A=100}=model,EI=E*I*.01,EA=E*A*100;
 const {components,supports,hinges,coords,nodeX,axialFree,loadX}=prepareBeamAnalysis(model);
 // Balance the shortest and longest length scales. Using the full beam
 // length here can make the cubic terms of a 1 mm span smaller than a pivot.
 const shortest=Math.min(...coords.slice(1).map((x,i)=>x-coords[i]));
 const H=Math.sqrt(shortest*L);
 // Scaled unknowns U=EA*u/H, W=EI*w/H³, T=EI*theta/H² and N, V, B=M/H
 // all have force units. Each segment keeps its own actions as unknowns:
 // no subtraction of end displacements multiplied by EI/l³ on short spans.
 let size=0;
 const nodes=coords.map((x,i)=>{
  const u=size++,w=size++,left=size++,right=hinges.some(h=>h.x===x)?size++:left;
  const segment=i+1<coords.length?{N:size++,V:size++,B:size++}:null;
  return {x,u,w,left,right,segment,fx:0,fy:0,couple:0};
 });
 const nodeAt=x=>nodes.find(n=>n.x===x);
 const rows=Array.from({length:size},()=>new Float64Array(size+1)),elements=[];
 for(const c of components){
  if(c.kind==='point'){const n=nodeAt(c.x);n.fx+=c.fx??0;n.fy-=c.value;}
  if(c.kind==='couple')nodeAt(c.x).couple+=c.value;
 }
 for(const n of nodes){
  rows[n.u][size]=n.fx;rows[n.w][size]=n.fy;rows[n.left][size]=n.couple/H;
 }
 for(let i=0;i<nodes.length-1;i++){
  const a=nodes[i],b=nodes[i+1],{N,V,B}=a.segment,l=b.x-a.x,t=l/H;
  const active=components.filter(c=>isDistributed(c)&&c.x<=a.x&&b.x<=c.end);
  const qAt=x=>active.reduce((sum,c)=>sum+c.value+(endQ(c)-c.value)*(x-c.x)/(c.end-c.x),0);
  const q=qAt(a.x),q1=qAt(b.x);
  elements.push({a:a.x,b:b.x,l,q,qSlope:(q1-q)/l,EI,EA});

  // Nodal equilibrium. The two rotation rows at a hinge each impose zero moment.
  rows[a.u][N]=-1;rows[b.u][N]=1;
  rows[a.w][V]=1;rows[b.w][V]=-1;rows[b.w][size]-=l*(q+q1)/2;
  rows[a.right][B]=-1;rows[b.left][B]=1;rows[b.left][V]=t;
  rows[b.left][size]+=l*t*(2*q+q1)/6;

  // Integrate u'=N/EA and EI*w''=M exactly for a linearly varying load.
  const du=rows[N],dw=rows[V],dt=rows[B];
  du[b.u]=1;du[a.u]=-1;du[N]=-t;
  dt[b.left]=1;dt[a.right]=-1;dt[B]=-t;dt[V]=-t*t/2;
  dt[size]=-l*t*t*(3*q+q1)/24;
  dw[b.w]=1;dw[a.w]=-1;dw[a.right]=-t;dw[B]=-t*t/2;dw[V]=-(t**3)/6;
  dw[size]=-l*t**3*(4*q+q1)/120;
 }

 // Replace constrained equilibrium rows by prescribed displacements. A sloping
 // support retains the tangential equilibrium equation in physical force units.
 const locked=new Set();
 for(const s of supports){
  const n=nodeAt(s.x);n.support=s;
  if(componentTypes[s.kind].directional){
   n.direction=supportDirection(s);
   const {nx,ny}=n.direction;
   if(!nx)locked.add(n.w);
   else if(!ny)locked.add(n.u);
   else{
    const horizontal=rows[n.u],vertical=rows[n.w];
    for(let j=0;j<=size;j++)vertical[j]=nx*vertical[j]-ny*horizontal[j];
    horizontal.fill(0);horizontal[n.u]=nx*EI/(EA*H*H);horizontal[n.w]=ny;
   }
  }else{
   locked.add(n.w);
   if(locksAxial(s))locked.add(n.u);
   if(locksRotation(s))locked.add(n.left);
  }
 }
 if(axialFree)locked.add(nodes[0].u);
 // Remove known zeros before scaling, including the arbitrary axial datum.
 for(const k of locked){
  for(const row of rows)row[k]=0;
  rows[k].fill(0);rows[k][k]=1;
 }
 const z=solveBeamSystem(rows);
 for(const [i,e] of elements.entries()){
  const a=nodes[i],b=nodes[i+1],{N,V,B}=a.segment;
  Object.assign(e,{N:z[N],V0:z[V],M0:H*z[B],u0:H*z[a.u]/EA,v0:H**3*z[a.w]/EI,theta0:H*H*z[a.right]/EI});
  const end=valueAt(e,e.l);
  a.start=valueAt(e,0);b.end=end;
  // A zero end moment may be the difference of large terms. Only their
  // floating-point round-off belongs in the local jump check below.
  const ql=Math.abs(e.q)*e.l,kl2=Math.abs(e.qSlope)*e.l**2;
  b.shearScale=Math.abs(e.V0)+ql+kl2/2;
  b.momentScale=Math.abs(e.M0)+e.l*(Math.abs(e.V0)+ql/2+kl2/6);
  for(const [actual,expected] of [[end.u,H*z[b.u]/EA],[end.w,H**3*z[b.w]/EI],[end.slope,H*H*z[b.left]/EI]]){
   if(!finite(actual)||Math.abs(actual-expected)>1e-8*Math.max(1,Math.abs(actual),Math.abs(expected)))
    fail('位移或转角连续性校验未通过，请检查短跨或极端参数。');
  }
 }

 // Recover only physical support reactions. Check each local jump independently
 // of the total vertical load, including the omitted free-translation equation.
 const zero={N:0,V:0,M:0};
 const mismatch=(v,expected,scale)=>!finite(v)||Math.abs(v-expected)>1e-10*Math.max(1,Math.abs(expected))+64*Number.EPSILON*scale;
 for(const n of nodes){
  const l=n.end??zero,r=n.start??zero,s=n.support,d=n.direction;
  const fx=l.N-r.N-n.fx,fy=r.V-l.V-n.fy,couple=l.M-r.M-n.couple;
  let Rx=0,R=0,C=0;
  if(s){
   if(d){
    const S=fx*d.nx+fy*d.ny;
    Rx=d.nx?S*d.nx:0;R=d.ny?S*d.ny:0;
    const normalU=d.nx*H*z[n.u]/EA,normalW=d.ny*H**3*z[n.w]/EI;
    if(mismatch(normalU+normalW,0,Math.abs(normalU)+Math.abs(normalW)))
     fail('支座法向位移校验未通过，请检查约束方向或参数尺度。');
    n.reaction={id:s.id,kind:s.kind,x:s.x,Rx,R,C,S,angle:d.angle};
   }else{
    if(locksAxial(s))Rx=fx;
    R=fy;if(locksRotation(s))C=couple;
    n.reaction={id:s.id,kind:s.kind,x:s.x,Rx,R,C};
   }
  }
  const momentScale=(n.momentScale??0)+Math.abs(r.M)+Math.abs(n.couple)+Math.abs(C);
  if(mismatch(l.N-r.N,n.fx+Rx,Math.abs(l.N)+Math.abs(r.N)+Math.abs(n.fx)+Math.abs(Rx))||
     mismatch(r.V-l.V,n.fy+R,(n.shearScale??0)+Math.abs(r.V)+Math.abs(n.fy)+Math.abs(R))||
     mismatch(l.M-r.M,n.couple+C,momentScale)||
     n.left!==n.right&&mismatch(Math.max(Math.abs(l.M),Math.abs(r.M)),0,momentScale))
   fail('节点内力跳变或内铰弯矩校验未通过，当前短跨的计算精度不足。');
 }
 const reactions=supports.map(s=>nodeAt(s.x).reaction);
 const equilibriumRecovery=recoverCantilever(L,components,reactions,elements);
 const eqX=reactions.reduce((s,r)=>s+r.Rx,loadX);
 const loadF=components.reduce((s,c)=>s+(c.kind==='point'?c.value:isDistributed(c)?(c.value+endQ(c))*(c.end-c.x)/2:0),0);
 const loadM=components.reduce((s,c)=>s+(c.kind==='point'?-c.value*c.x:isDistributed(c)?-(c.end-c.x)*((c.value+endQ(c))*c.x/2+(c.end-c.x)*(c.value+2*endQ(c))/6):c.kind==='couple'?c.value:0),0);
 const eqF=reactions.reduce((s,r)=>s+r.R,-loadF),eqM=reactions.reduce((s,r)=>s+r.R*r.x+r.C,loadM);
 const forceScale=1+components.reduce((s,c)=>s+(c.kind==='point'?Math.abs(c.value)+Math.abs(c.fx??0):isDistributed(c)?(Math.abs(c.value)+Math.abs(endQ(c)))*(c.end-c.x)/2:c.kind==='couple'?Math.abs(c.value)/L:0),0)+reactions.reduce((s,r)=>s+Math.abs(r.R)+Math.abs(r.Rx)+Math.abs(r.C)/L,0);
 if(![eqX,eqF,eqM].every(finite)||Math.max(Math.abs(eqF),Math.abs(eqM)/L,Math.abs(eqX))>1e-8*forceScale)
  fail('求解平衡校验未通过，请检查短跨或极端参数。');
 const result=beamResponse({L,EI,EA,reactions,elements,eqX,eqF,eqM,axialFree,nodeX});
 if(equilibriumRecovery)result.equilibriumRecovery=equilibriumRecovery;
 return result;
}

export function beamResponse({L,EI,EA,reactions,elements,eqX,eqF,eqM,axialFree,nodeX=x=>x}){
 const samples=elements.flatMap(e=>{
  const steps=Math.max(16,Math.ceil(120*e.l/L)),ts=[...Array.from({length:steps+1},(_,i)=>e.l*i/steps),...exactCritical(e)].sort((a,b)=>a-b);
  return ts.map(t=>valueAt(e,t));
 });
 const maxAbs=key=>samples.reduce((a,b)=>Math.abs(b[key])>Math.abs(a[key])?b:a,samples[0]);
 const extrema={N:maxAbs('N'),V:maxAbs('V'),M:maxAbs('M'),w:EI==null?null:maxAbs('w'),slope:EI==null?null:maxAbs('slope')};
 const probe=x=>{
  x=nodeX(Math.min(L,Math.max(0,x)));
  let left=elements.find(e=>x>e.a&&x<=e.b),right=elements.find(e=>x>=e.a&&x<e.b);
  left??=right;right??=left;
  return {left:valueAt(left,x-left.a),right:valueAt(right,x-right.a)};
 };
 return {L,EI,EA,reactions,elements,samples,extrema,probe,nodeX,eqX,eqF,eqM,axialFree,analysis:EI==null?'statics':'elastic',smallDeflection:EI==null?null:Math.abs(extrema.w.w)<=L/40&&Math.abs(extrema.slope.slope)<=.1&&elements.every(e=>Math.abs(e.N/EA)<=.02)};
}
