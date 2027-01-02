// Local positive N = tension. dN/dx=-qx, dV/dx=qy, M'=V,
// EA u'=N, EI v''=M. Coefficients ascending in t=x−a.
const cache=new WeakMap();
export const value=(c,t)=>c.reduceRight((s,n)=>s*t+n,0);
const integral=(a,c,k=1)=>[c,...a.map((v,i)=>v*k/(i+1))];
const derivative=c=>c.slice(1).map((v,i)=>v*(i+1));
export function segments(e){
 if(cache.has(e))return cache.get(e);
 const knots=new Set([0,e.L]);
 for(const q of e.loads){
  knots.add(q.x);
  if(q.type==='lineLoad'){
   knots.add(q.end);
   for(const [x,y] of [[q.fx,q.endFx],[q.fy,q.endFy]])if(x*y<0)knots.add(q.x+(q.end-q.x)*x/(x-y));
  }
 }
 const xs=[...knots].sort((a,b)=>a-b),parts=[];
 let {N,V,Mi:M}=e,[u,v,theta]=e.localDisplacements;
 for(let i=1;i<xs.length;i++){
  const a=xs[i-1],b=xs[i],l=b-a;
  let qx=0,qy=0,dx=0,dy=0;
  for(const q of e.loads){
   if(q.type==='lineLoad'&&a>=q.x&&a<q.end){
    const sx=(q.endFx-q.fx)/(q.end-q.x),sy=(q.endFy-q.fy)/(q.end-q.x);
    qx+=q.fx+sx*(a-q.x);qy+=q.fy+sy*(a-q.x);dx+=sx;dy+=sy;
   }else if(q.x===a&&q.type==='memberForce'){N-=q.fx;V+=q.fy}
   else if(q.x===a&&q.type==='memberMoment')M-=q.mz;
  }
  const c={N:[N,-qx,-dx/2],V:[V,qy,dy/2]};
  c.M=integral(c.V,M);c.u=integral(c.N,u,1/e.EA);
  c.theta=integral(c.M,theta,1/e.EI);c.v=integral(c.theta,v);
  parts.push({a,b,c});
  [N,V,M,u,theta,v]=['N','V','M','u','theta','v'].map(k=>value(c[k],l));
 }
 cache.set(e,parts);return parts;
}
export function section(e,x,side='right'){
 if(!(x>=0&&x<=e.L))throw RangeError('截面超出杆长');
 const p=segments(e).find(p=>side==='left'?x<=p.b:x<p.b)??segments(e).at(-1);
 const result=Object.fromEntries(Object.entries(p.c).map(([k,c])=>[k,value(c,x-p.a)]));
 if(x===e.L&&e.released.includes(5)||x===0&&e.released.includes(2))result.M=0;
 return result;
}
// Isolate roots by splitting at all stationary points, including tangent roots.
function roots(c,L){
 if(c.length<=1)return [];
 if(c.at(-1)===0)return roots(c.slice(0,-1),L);
 const points=[0,...roots(derivative(c),L),L],ans=[];
 const tol=64*Number.EPSILON*c.reduce((a,v,i)=>a+Math.abs(v)*L**i,0);
 for(let i=1;i<points.length;i++){
  let a=points[i-1],b=points[i],f=value(c,a),g=value(c,b);
  if(a>0&&Math.abs(f)<=tol)ans.push(a);
  if(Math.sign(f)===Math.sign(g)||Math.abs(f)<=tol||Math.abs(g)<=tol)continue;
  for(let k=0;k<70;k++){
   const m=(a+b)/2,d=value(c,m);
   if(!d){a=b=m;break}
   if(Math.sign(d)===Math.sign(f))a=m;else b=m;
  }
  ans.push((a+b)/2);
 }
 return ans;
}
export function critical(e,key){
 const points=new Set();
 for(const {a,b,c} of segments(e)){
  points.add(a);points.add(b);
  for(const k of key?[key]:['N','V','M','v']){
   for(const poly of [c[k],derivative(c[k])])for(const t of roots(poly,b-a))points.add(a+t);
  }
 }
 return [...points].sort((a,b)=>a-b);
}
export function motion(e,t){
 const {u,v}=section(e,t*e.L);
 return [e.c*u-e.s*v,e.s*u+e.c*v];
}
export function samples(e,key){
 const pts=[];
 for(const {a,b} of segments(e)){
  const x=new Set([a,b,...critical(e,key).filter(x=>x>a&&x<b)]);
  for(let i=1;i<24;i++)x.add(a+(b-a)*i/24);
  for(const s of [...x].sort((u,v)=>u-v))pts.push([s,section(e,s,s===b?'left':'right')[key]]);
 }
 return pts;
}
