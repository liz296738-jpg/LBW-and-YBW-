// Plane straight Euler–Bernoulli beam, constant EA and EI, small displacement. Units m, kN, kN·m.
// v positive up, theta=dv/dx positive CCW; P and q positive DOWN; C positive CCW.
// Direct stiffness at all discontinuities, with independent rotations at internal hinges.
export const componentTypes={
 fixed:{name:'固定支座',category:'support',description:'限制水平、竖向位移与转角；传递水平力、竖向力及反力矩。'},
 pin:{name:'固定铰支座',category:'support',description:'限制水平、竖向位移，允许转动；梁若穿过支座仍保持连续。'},
 roller:{name:'滚动支座',category:'support',directional:true,description:'限制垂直于滚动面的位移，沿滚动面可移动并可转动；不切断梁。'},
 link:{name:'链杆支座',category:'support',directional:true,description:'两端铰接的理想刚性二力杆；沿杆轴约束位移，横向与转角自由，只传递轴向拉力或压力。'},
 guide:{name:'定向支座',category:'support',description:'水平导向的滑动固定支座：允许水平移动，限制竖向位移与转角，可传递竖向力及反力矩。'},
 hinge:{name:'内铰',category:'hinge',description:'梁在此连接两段；水平、竖向位移连续，两侧转角独立，弯矩为零。'},point:{name:'集中力',category:'load',unit:'kN'},udl:{name:'均布荷载',category:'load',unit:'kN/m'},linear:{name:'线性分布荷载',category:'load',unit:'kN/m'},couple:{name:'集中力矩',category:'load',unit:'kN·m'}
};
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
 hingePoint:{name:'内铰 · 右跨集中力',L:8,E:206,I:8000,components:[{kind:'fixed',x:0},{kind:'hinge',x:4},{kind:'roller',x:8},{kind:'point',x:6,value:8}]}
};
export function exampleBeam(id='simple'){const e=beamExamples[id]??beamExamples.simple;return {L:e.L,E:e.E,I:e.I,A:e.A??100,components:e.components.map((c,i)=>({...c,id:i+1}))};}
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const fail=message=>{throw new Error(message)};
export const isDistributed=c=>['udl','linear'].includes(typeof c==='string'?c:c.kind);
const endQ=c=>c.kind==='linear'?c.endValue:c.value;
const epsilon=L=>Math.max(1e-10,L*1e-10);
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
  if(isDistributed(c)&&(!finite(c.end)||c.end>L||c.end-c.x<Math.max(.001,L*1e-5)))fail('分布荷载终点须在起点之后，并位于梁的范围内。');
 }
 for(const h of hinges){
  if(supports.some(s=>locksRotation(s)&&at(s.x,h.x)))fail('固定或定向支座不能与内铰重合。');
  if(components.some(c=>c.kind==='couple'&&at(c.x,h.x)))fail('集中力矩不能直接作用在内铰处：该位置有两个独立转角。请稍微移开。');
 }
 return {supports,hinges,eps};
}
// Solve positive definite reduced stiffness, with diagonal scaling; reject mechanisms.
function solveSPD(A,b){
 const n=b.length;if(!n)return [];
 const d=A.map((row,i)=>Math.sqrt(row[i]));if(d.some(v=>!(v>0)))fail('结构存在机构或缺少有效约束，请补充支座。');
 const C=Array.from({length:n},()=>new Float64Array(n)),scaled=b.map((v,i)=>v/d[i]);
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  let v=A[i][j]/(d[i]*d[j]);for(let k=0;k<j;k++)v-=C[i][k]*C[j][k];
  if(i===j){if(v<1e-10||!Number.isFinite(v))fail('结构不稳定或约束不足（也可能节点过近）。请调整支座、内铰或构件位置。');C[i][j]=Math.sqrt(v)}
  else C[i][j]=v/C[j][j];
 }
 const y=scaled.slice();for(let i=0;i<n;i++){for(let j=0;j<i;j++)y[i]-=C[i][j]*y[j];y[i]/=C[i][i]}
 const z=y.slice();for(let i=n-1;i>=0;i--){for(let j=i+1;j<n;j++)z[i]-=C[j][i]*z[j];z[i]/=C[i][i]}
 return z.map((v,i)=>v/d[i]);
}
function localK(l,EI){const a=EI/l**3;return [[12,6*l,-12,6*l],[6*l,4*l*l,-6*l,2*l*l],[-12,-6*l,12,-6*l],[6*l,2*l*l,-6*l,4*l*l]].map(r=>r.map(v=>v*a));}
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
 const eps=epsilon(solution.L);return solution.elements.find(e=>side==='left'?x>e.a+eps&&x<=e.b+eps:x>=e.a-eps&&x<e.b-eps)??solution.elements.find(e=>x>=e.a-eps&&x<=e.b+eps);
}
export function solveGeneralBeam(model){
 const {L,E,I,A=100,components}=model,{supports,hinges,eps}=validateBeamModel(model),EI=E*I*.01,EA=E*A*100;
 if(!supports.length)fail('请至少添加支座；无支承梁无法静力平衡。');
 const coord=[0,L,...components.flatMap(c=>isDistributed(c)?[c.x,c.end]:[c.x])].sort((a,b)=>a-b);
 const xs=coord.filter((x,i)=>i===0||x-coord[i-1]>eps);
 if(xs.some((x,i)=>i&&x-xs[i-1]<Math.max(.001,L*1e-5)))fail('节点距离过近（最小 1 mm），请将位置分开。');
 let count=0;
 const nodes=xs.map(x=>{const u=count++,w=count++,left=count++,right=hinges.some(h=>Math.abs(h.x-x)<=eps)?count++:left;return {x,u,w,left,right}});
 const nodeAt=x=>nodes.find(n=>Math.abs(n.x-x)<=eps);
 const K=Array.from({length:count},()=>new Float64Array(count)),F=new Float64Array(count),elements=[];
 // Use global L to scale rotations (generalized displacement = L * theta) for conditioning.
 const scales=[1,1/L,1,1/L];
 for(let i=0;i<nodes.length-1;i++){
  const n1=nodes[i],n2=nodes[i+1],l=n2.x-n1.x,mid=(n1.x+n2.x)/2;
  const active=components.filter(c=>isDistributed(c)&&mid>c.x-eps&&mid<c.end+eps);
  const qAt=x=>active.reduce((s,c)=>s+c.value+(endQ(c)-c.value)*(x-c.x)/(c.end-c.x),0),q=qAt(n1.x),q1=qAt(n2.x),qSlope=(q1-q)/l;
  const ids=[n1.w,n1.right,n2.w,n2.left],k=localK(l,EI),f=[-l*(7*q+3*q1)/20,-l*l*(3*q+2*q1)/60,-l*(3*q+7*q1)/20,l*l*(2*q+3*q1)/60];
  for(let a=0;a<4;a++){F[ids[a]]+=f[a]*scales[a];for(let b=0;b<4;b++)K[ids[a]][ids[b]]+=k[a][b]*scales[a]*scales[b]}
  const ax=EA/l;K[n1.u][n1.u]+=ax;K[n2.u][n2.u]+=ax;K[n1.u][n2.u]-=ax;K[n2.u][n1.u]-=ax;
  elements.push({a:n1.x,b:n2.x,l,q,qSlope,ids,k,f,EI,EA,u1:n1.u,u2:n2.u});
 }
 for(const c of components){
  if(c.kind==='point'){F[nodeAt(c.x).w]-=c.value;F[nodeAt(c.x).u]+=c.fx??0;}
  if(c.kind==='couple')F[nodeAt(c.x).left]+=c.value/L;
 }
 // Local constraint substitutions: for direction n, translation is t*(-ny,nx).
 // Each full DOF maps to one reduced variable or is fixed at zero.
 const map=Array.from({length:count},(_,i)=>({key:i,factor:1}));
 const lock=i=>{map[i]=null};
 for(const s of supports){
  const n=nodeAt(s.x);
  if(componentTypes[s.kind].directional){
   const {nx,ny}=supportDirection(s);
   map[n.u]=ny?{key:n.u,factor:-ny}:null;
   map[n.w]=nx?{key:n.u,factor:nx}:null;
  }else {lock(n.w);if(locksAxial(s))lock(n.u);}
  if(locksRotation(s)){lock(n.left);lock(n.right);}
 }
 // Purely transverse models may have a free rigid horizontal translation;
 // eliminate that arbitrary datum without inventing a horizontal reaction.
 const axialFree=!supports.some(s=>locksAxial(s)||componentTypes[s.kind].directional&&supportDirection(s).nx!==0);
 const loadX=components.reduce((s,c)=>s+(c.kind==='point'?(c.fx??0):0),0);
 if(axialFree&&Math.abs(loadX)>1e-8)fail('结构缺少水平约束，水平外力不平衡；请检查支座方向。');
 if(axialFree)lock(nodes[0].u);
 const keys=[...new Set(map.filter(Boolean).map(m=>m.key))],keyIndex=new Map(keys.map((k,i)=>[k,i]));
 const redK=Array.from({length:keys.length},()=>new Float64Array(keys.length)),redF=new Float64Array(keys.length);
 for(let i=0;i<count;i++){const mi=map[i];if(!mi)continue;const a=keyIndex.get(mi.key);redF[a]+=F[i]*mi.factor;
  for(let j=0;j<count;j++){const mj=map[j];if(mj)redK[a][keyIndex.get(mj.key)]+=K[i][j]*mi.factor*mj.factor;}
 }
 const z=solveSPD(redK,Array.from(redF)),u=Float64Array.from(map,m=>m?m.factor*z[keyIndex.get(m.key)]:0);
 const residual=K.map((row,i)=>row.reduce((sum,v,j)=>sum+v*u[j],-F[i]));
 const reactions=supports.map(c=>{const n=nodeAt(c.x),directional=componentTypes[c.kind].directional,d=directional?supportDirection(c):null;
  let Rx=locksAxial(c)||directional?residual[n.u]:0,R=residual[n.w],S=directional?Rx*d.nx+R*d.ny:undefined;
  return {id:c.id,kind:c.kind,x:c.x,Rx,R,C:locksRotation(c)?residual[n.left]*L:0,...(directional?{S,angle:d.angle}:{}),};
 });
 const projected=new Float64Array(keys.length);for(let i=0;i<count;i++){const m=map[i];if(m)projected[keyIndex.get(m.key)]+=m.factor*residual[i];}
 const eqX=reactions.reduce((s,r)=>s+r.Rx,loadX);
 const loadF=components.reduce((s,c)=>s+(c.kind==='point'?c.value:isDistributed(c)?(c.value+endQ(c))*(c.end-c.x)/2:0),0);
 const loadM=components.reduce((s,c)=>s+(c.kind==='point'?-c.value*c.x:isDistributed(c)?-(c.end-c.x)*((c.value+endQ(c))*c.x/2+(c.end-c.x)*(c.value+2*endQ(c))/6):c.kind==='couple'?c.value:0),0);
 const eqF=reactions.reduce((s,r)=>s+r.R,-loadF),eqM=reactions.reduce((s,r)=>s+r.R*r.x+r.C,loadM);
 const forceScale=1+components.reduce((s,c)=>s+(c.kind==='point'?Math.abs(c.value)+Math.abs(c.fx??0):isDistributed(c)?(Math.abs(c.value)+Math.abs(endQ(c)))*(c.end-c.x)/2:c.kind==='couple'?Math.abs(c.value)/L:0),0)+reactions.reduce((s,r)=>s+Math.abs(r.R)+Math.abs(r.Rx)+Math.abs(r.C)/L,0);
 if(!Number.isFinite(eqF)||!Number.isFinite(eqM)||Math.abs(eqF)>1e-6*forceScale||Math.abs(eqM)>1e-6*forceScale*L||Math.abs(eqX)>1e-6*forceScale||projected.some(v=>Math.abs(v)>1e-6*forceScale))fail('求解平衡校验未通过，请调整过近的节点或极端参数。');
 for(const e of elements){
  const v=e.ids.map((id,i)=>u[id]*scales[i]),f=e.k.map((row,i)=>row.reduce((s,n,j)=>s+n*v[j],-e.f[i]));
  Object.assign(e,{u0:u[e.u1],N:EA*(u[e.u2]-u[e.u1])/e.l,v0:v[0],theta0:v[1],V0:f[0],M0:-f[1]});
  const end=valueAt(e,e.l);
  if(Math.abs(end.w-v[2])>1e-7*Math.max(1,Math.abs(v[2]),Math.abs(v[0]))||Math.abs(end.slope-v[3])>1e-7*Math.max(1,Math.abs(v[3]),Math.abs(v[1]))||Math.abs(end.u-u[e.u2])>1e-7*Math.max(1,Math.abs(u[e.u2])))fail('位移或转角连续性校验未通过。');
 }
 return beamResponse({L,EI,EA,reactions,elements,eqX,eqF,eqM,axialFree});
}

export function beamResponse({L,EI,EA,reactions,elements,eqX,eqF,eqM,axialFree}){
 const eps=epsilon(L);
 const samples=elements.flatMap(e=>{
  const steps=Math.max(16,Math.ceil(120*e.l/L)),ts=[...Array.from({length:steps+1},(_,i)=>e.l*i/steps),...exactCritical(e)].sort((a,b)=>a-b);
  return ts.map(t=>valueAt(e,t));
 });
 const maxAbs=key=>samples.reduce((a,b)=>Math.abs(b[key])>Math.abs(a[key])?b:a,samples[0]);
 const extrema={N:maxAbs('N'),V:maxAbs('V'),M:maxAbs('M'),w:EI==null?null:maxAbs('w'),slope:EI==null?null:maxAbs('slope')};
 const probe=x=>{
  x=Math.min(L,Math.max(0,x));
  let left=elements.find(e=>x>e.a+eps&&x<=e.b+eps),right=elements.find(e=>x>=e.a-eps&&x<e.b-eps);
  left??=right;right??=left;
  return {left:valueAt(left,x-left.a),right:valueAt(right,x-right.a)};
 };
 return {L,EI,EA,reactions,elements,samples,extrema,probe,eqX,eqF,eqM,axialFree,analysis:EI==null?'statics':'elastic',smallDeflection:EI==null?null:Math.abs(extrema.w.w)<=L/40&&Math.abs(extrema.slope.slope)<=.1&&elements.every(e=>Math.abs(e.N/EA)<=.02)};
}
