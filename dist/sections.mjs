// Standard beam sections for vertical plane bending about the centroidal z axis.
// mm, mm², mm⁴; outline coordinates are [z, y] measured from the area centroid.
export const beamShapes={
 rect:'矩形截面',i:'工字 / H 型截面',t:'T 型截面',channel:'槽形截面',
 circle:'实心圆截面',tube:'圆管截面',box:'矩形箱形截面'
};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const number=(v,d)=>Number.isFinite(+v)&&+v>0?+v:d;
export function normalizeSection(p){
 p.shape=beamShapes[p.shape]?p.shape:'rect';
 p.b=clamp(number(p.b,20),5,100);p.h=clamp(number(p.h,25),5,100);p.D=clamp(number(p.D,25),5,100);
 p.tw=clamp(number(p.tw,3),.5,p.b*.9);p.tf=clamp(number(p.tf,3),.5,p.h*.45);
 p.t=clamp(number(p.t,2),.5,.45*(p.shape==='tube'?p.D:Math.min(p.b,p.h)));
 return p;
}
const cache=new WeakMap();
const rect=(l,r,lo,hi)=>[[l,lo],[l,hi],[r,hi],[r,lo]]; // clockwise outer
function clockwise(loop){let s=0;for(let i=0;i<loop.length;i++){let a=loop[i],b=loop[(i+1)%loop.length];s+=a[0]*b[1]-b[0]*a[1]}return s>0?loop.slice().reverse():loop}
const round=(r,y,outer=true)=>Array.from({length:80},(_,i)=>{const t=(outer?-1:1)*i*2*Math.PI/80;return [r*Math.cos(t),y+r*Math.sin(t)]});
export function principalProperties(I,Iy,Izy){
 const mean=(I+Iy)/2,rad=Math.hypot((I-Iy)/2,Izy);
 return {principalMax:mean+rad,principalMin:rad?Math.min(I,Iy)-Math.abs(Izy)*(Math.abs(Izy)/(rad+Math.abs(I-Iy)/2)):mean,principalAngle:rad>1e-12*mean?.5*Math.atan2(-2*Izy,I-Iy)*180/Math.PI:null};
}
export function beamSection(p,workbench=false){
 const q=workbench?{...p}:normalizeSection({...p});const key=[workbench,q.shape,q.b,q.h,q.D,q.tw,q.tf,q.t].join('|');
 const prev=cache.get(p);if(prev?.key===key)return prev.value;
 let {shape,b,h,D,tw,tf,t}=q,A,I,cy,cz=0,outer,holes=[],formula,parts=[];
 const add=(l,r,lo,hi,sign=1)=>parts.push({b:r-l,h:hi-lo,y:(lo+hi)/2,z:(l+r)/2,sign});
 if(shape==='circle'||shape==='tube'){
  b=h=D;const inner=shape==='tube'?D-2*t:0;
  A=Math.PI/4*(D**2-inner**2);I=Math.PI/64*(D**4-inner**4);cy=D/2;
  outer=round(D/2,cy);if(inner)holes=[round(inner/2,cy,false)];
  formula=shape==='tube'?'I_z = π(D⁴ − dᵢ⁴)/64':'I_z = πD⁴/64';
 }else if(shape==='rect'){
  add(-b/2,b/2,0,h);outer=rect(-b/2,b/2,0,h);formula='I_z = bh³/12';
 }else if(shape==='box'){
  add(-b/2,b/2,0,h);add(-b/2+t,b/2-t,t,h-t,-1);
  outer=rect(-b/2,b/2,0,h);holes=[rect(-b/2+t,b/2-t,t,h-t).reverse()];
  formula='I_z = [bh³ − (b−2t)(h−2t)³]/12';
 }else if(shape==='i'){
  add(-b/2,b/2,0,tf);add(-tw/2,tw/2,tf,h-tf);add(-b/2,b/2,h-tf,h);
  outer=[[-b/2,0],[b/2,0],[b/2,tf],[tw/2,tf],[tw/2,h-tf],[b/2,h-tf],[b/2,h],[-b/2,h],[-b/2,h-tf],[-tw/2,h-tf],[-tw/2,tf],[-b/2,tf]];
  formula='I_z = Σ(I_zi + A_i Δy_i²)';
 }else if(shape==='t'){
  add(-tw/2,tw/2,0,h-tf);add(-b/2,b/2,h-tf,h);
  outer=[[-tw/2,0],[tw/2,0],[tw/2,h-tf],[b/2,h-tf],[b/2,h],[-b/2,h],[-b/2,h-tf],[-tw/2,h-tf]];
  formula='I_z = Σ(I_zi + A_i Δy_i²)';
 }else{
  add(-b/2,b/2,0,tf);add(-b/2,-b/2+tw,tf,h-tf);add(-b/2,b/2,h-tf,h);
  outer=[[-b/2,0],[b/2,0],[b/2,tf],[-b/2+tw,tf],[-b/2+tw,h-tf],[b/2,h-tf],[b/2,h],[-b/2,h]];
  formula='I_z = Σ(I_zi + A_i Δy_i²)';
 }
 if(parts.length){
  A=parts.reduce((s,a)=>s+a.sign*a.b*a.h,0);
  cy=shape==='t'?parts.reduce((s,a)=>s+a.sign*a.b*a.h*a.y,0)/A:h/2;
  cz=parts.reduce((s,a)=>s+a.sign*a.b*a.h*a.z,0)/A;
  I=parts.reduce((s,a)=>s+a.sign*(a.b*a.h**3/12+a.b*a.h*(a.y-cy)**2),0);
 }
 const translate=loop=>loop.map(([z,y])=>[z-cz,y-cy]);const cTop=h-cy,cBottom=cy;
 const Iy=parts.length?parts.reduce((s,a)=>s+a.sign*(a.h*a.b**3/12+a.b*a.h*(a.z-cz)**2),0):I;
 // All seven supported shapes have a centroidal mirror axis. This identity
 // must be revisited before adding an unsymmetric section.
 const Izy=0;
 const zMin=Math.min(...outer.map(a=>a[0]))-cz,zMax=Math.max(...outer.map(a=>a[0]))-cz;
 const result={Iz:I,Iy,Izy,polar:I+Iy,...principalProperties(I,Iy,Izy),Wleft:Iy/(-zMin),Wright:Iy/zMax,rz:Math.sqrt(I/A),ry:Math.sqrt(Iy/A),Qz:A*cy,Qy:A*cz,parts:parts.map(a=>({...a,A:a.sign*a.b*a.h,Iz:a.sign*(a.b*a.h**3/12+a.b*a.h*(a.y-cy)**2),Iy:a.sign*(a.h*a.b**3/12+a.b*a.h*(a.z-cz)**2)})),shape,name:beamShapes[shape],A,I,cy,cz,cTop,cBottom,Wtop:I/cTop,Wbottom:I/cBottom,b,h,formula,loops:[translate(clockwise(outer)),...holes.map(o=>translate(clockwise(o).reverse()))]};
 cache.set(p,{key,value:result});return result;
}
