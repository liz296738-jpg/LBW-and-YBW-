export const zeros=(n,m=n)=>Array.from({length:n},()=>Array(m).fill(0));
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const mv=(a,v)=>a.map(row=>dot(row,v));
export const transpose=a=>a[0].map((_,j)=>a.map(r=>r[j]));
export function mul(a,b){const bt=transpose(b);return a.map(row=>bt.map(col=>dot(row,col)))}
export function localK(L,EA,EI){
 const a=EA/L,b=12*EI/L**3,c=6*EI/L**2,d=4*EI/L,e=d/2;
 return [[a,0,0,-a,0,0],[0,b,c,0,-b,c],[0,c,d,0,-c,e],
 [-a,0,0,a,0,0],[0,-b,-c,0,b,-c],[0,c,e,0,-c,d]];
}
export function transform(c,s){
 return [[c,s,0,0,0,0],[-s,c,0,0,0,0],[0,0,1,0,0,0],
 [0,0,0,c,s,0],[0,0,0,-s,c,0],[0,0,0,0,0,1]];
}
export function frame(a,b,{EA,EI}){
 const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),c=dx/L,s=dy/L;
 const T=transform(c,s),k=localK(L,EA,EI);
 return {L,c,s,EA,EI,T,k,K:mul(transpose(T),mul(k,T))};
}
// Cubic Hermite displacement in local coordinates, t in [0,1].
export function displaced(e,t){
 const [u,v,r,U,V,R]=e.localDisplacements;
 const x=(1-t)*u+t*U,y=(1-t)**2*((1+2*t)*v+t*e.L*r)+t*t*((3-2*t)*V+(t-1)*e.L*R);
 return [e.c*x-e.s*y,e.s*x+e.c*y];
}
