import {material,edges} from './section-geometry.mjs';
import {planeStress} from './stress-state.mjs';

export function resolveLoads(p){
 const {mode='direct',N=0,T=0,My=0,Mz=0,ey=0,ez=0,M=0,angle=0}=p;
 const f={N,T,My,Mz};
 if(mode==='eccentric')Object.assign(f,{My:N*ez/1000,Mz:-N*ey/1000});
 else if(mode==='resultant'){
  if(M<0||Math.abs(angle)>36000)throw Error('合弯矩须非负，角度绝对值不得大于 36000°');
  const t=angle*Math.PI/180;
  Object.assign(f,{My:angle%180===0?Math.sign(Math.cos(t))*M:(angle-90)%180===0?0:M*Math.cos(t),Mz:angle%180===0?0:M*Math.sin(t)});
 }else if(mode!=='direct')throw Error('加载方式无效');
 if(Object.values(f).some(v=>!Number.isFinite(v)||Math.abs(v)>1e9))throw Error('请填写有限内力，绝对值不超过 10⁹ kN 或 kN·m');
 return f;
}
export function field(q,p){
 if(!q.connected)throw Error('构件未以公共边连通，仅可计算几何性质');
 if(!(q.Iz>0&&q.Iy>0&&q.D>0&&q.principalMin>q.principalMax*1e-12))throw Error('惯性矩矩阵病态或非正定');
 const f=resolveLoads(p),{N,My,Mz,T}=f;
 if(T&&!q.torsion)throw Error('仅实心圆或同心圆管支持扭转，请将 T 设为 0');
 const c=N*1000/q.A,a=-(q.Iy*Mz+q.Izy*My)*1e6/q.D,b=(q.Iz*My+q.Izy*Mz)*1e6/q.D;
 const g=Math.hypot(a,b),sigma=([z,y])=>c+a*(y-q.cy)+b*(z-q.cz);
 return {f,a,b,c,g,sigma};
}

// Clip a line parameterized by true arc length against all material boundaries.
export function neutralAxis(q,{a,b,c,g}){
 if(!g)return {segments:[],label:c?'均匀正应力，无中性轴':'全截面正应力为零，中性轴不唯一'};
 const n=[b/g,a/g],u=[-n[1],n[0]],h=c/g;
 const point=t=>[q.cz-h*n[0]+t*u[0],q.cy-h*n[1]+t*u[1]];
 const project=([z,y],v)=>(z-q.cz)*v[0]+(y-q.cy)*v[1];
 const cuts=[],segments=[],tol=q.tol;
 for(const p of q.parts){
  if(p.r){
   const d=Math.abs(project(p.c,n)+h),m=project(p.c,u);
   if(d<=p.r+tol){const w=Math.sqrt(Math.max(0,(p.r-d)*(p.r+d)));cuts.push(m-w,m+w)}
  }else for(const [x,y] of edges(p)){
   const dx=project(x,n)+h,dy=project(y,n)+h,tx=project(x,u),ty=project(y,u);
   if(Math.abs(dx)<=tol)cuts.push(tx);
   if(dx*dy<0)cuts.push(tx+(ty-tx)*dx/(dx-dy));
  }
 }
 cuts.sort((x,y)=>x-y);
 for(let i=1;i<cuts.length;i++){
  const x=cuts[i-1],y=cuts[i];
  if(y-x>tol&&material(q,point((x+y)/2)))segments.push([point(x),point(y)]);
 }
 return {segments,label:segments.length?(c?'偏离形心':'通过形心'):(cuts.length?'仅与边界相切或接触':'在截面外')};
}
export function analyze(q,p){
 const data=field(q,p),{a,b,g,f,sigma}=data,{nu=.3,ft=235,fc=235,kind='ductile'}=p;
 // theory2 = (1+nu) * sigma1 - nu * trace. Convex also for -1 < nu < 0.
 if(!(nu>-1&&nu<.5&&ft>0&&fc>0&&[nu,ft,fc].every(Number.isFinite)&&['ductile','brittle','elastic'].includes(kind)))throw Error('材料参数要求 −1 < ν < 0.5，限值为正');
 function at(x){
  if(!material(q,x))throw Error('观察点须在材料内或边界上，不能落入孔洞');
  const [z,y]=x,s=sigma(x),t=f.T?f.T*1e6/q.torsion.J:0;
  const tau=t*Math.hypot(z-q.cz,y-q.cy);
  if(!(Math.max(Math.abs(s),Math.abs(tau))<=1e9))throw Error('超出应力工作台 ±10⁹ MPa 数值范围');
  const state=planeStress(s,0,tau,0,nu);
  return {x,sigma:s,tau,tauXY:-t*(z-q.cz),tauXZ:t*(y-q.cy),...state,
   seed:{sx:s,sy:0,tau,nu,theta:0,kind,ft,fc:kind==='ductile'?ft:fc}};
 }
 const n=g?[b/g,a/g]:[1,0];
 const candidates=q.parts.filter(v=>v.sign>0).flatMap(v=>v.r?[1,-1].map(s=>[v.z+s*n[0]*v.r,v.y+s*n[1]*v.r]):v.vertices).map(at);
 const best=score=>candidates.reduce((x,y)=>score(x)>=score(y)?x:y);
 const max=best(v=>v.sigma),min=best(v=>-v.sigma),compress=best(v=>-v.s3);
 const critical={max,min,compress};
 for(const k of ['theory1','theory2','theory3','theory4'])critical[k]=best(v=>v[k]);
 const ratio=kind==='ductile'?critical.theory4.theory4/ft:kind==='brittle'?Math.max(critical.theory1.s1/ft,-compress.s3/fc):null;
 return {...data,at,max,min,critical,ratio,neutral:neutralAxis(q,data)};
}
