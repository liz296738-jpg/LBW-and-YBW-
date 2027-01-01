// Single downward concentrated load at a=x_F, left origin, right-positive x.
// N, mm, MPa. Negative w is down; positive M is sagging; V=dM/dx.
export function beamLoadPercent(p){
 const fallback=p.support==='cantilever'?100:50;
 const n=Number(p.loadPos);
 return p.loadPos==null||!Number.isFinite(n)?fallback:Math.max(1,Math.min(p.support==='cantilever'?100:99,n));
}
export const beamLoadX=p=>p.L*beamLoadPercent(p)/100;
export function beamReactions(p,F){
 const a=beamLoadX(p),b=p.L-a;
 return p.support==='cantilever'?{left:F,right:0,fixedMoment:F*a}:{left:F*b/p.L,right:F*a/p.L,fixedMoment:0};
}
export function beamMaxLocations(p){
 const a=beamLoadX(p),b=p.L-a,L=p.L;
 if(p.support==='cantilever')return {momentX:0,deflectionX:L};
 return {momentX:a,deflectionX:a<=L/2?L-Math.sqrt((L*L-a*a)/3):Math.sqrt((L*L-b*b)/3)};
}
export function beamPointDeflection(p,F,x,I){
 const a=beamLoadX(p),b=p.L-a,L=p.L,EI=p.E*I;
 x=Math.max(0,Math.min(L,x));
 if(p.support==='cantilever')return x<=a?-F*x*x*(3*a-x)/(6*EI):-F*a*a*(3*x-a)/(6*EI);
 if(x<=a)return -F*b*x*(L*L-b*b-x*x)/(6*L*EI);
 const z=L-x;return -F*a*z*(L*L-a*a-z*z)/(6*L*EI);
}
export function beamPointSlope(p,F,x,I){
 const a=beamLoadX(p),b=p.L-a,L=p.L,EI=p.E*I;
 x=Math.max(0,Math.min(L,x));
 if(p.support==='cantilever')return x<=a?-F*x*(2*a-x)/(2*EI):-F*a*a/(2*EI);
 if(x<=a)return -F*b*(L*L-b*b-3*x*x)/(6*L*EI);
 const z=L-x;return F*a*(L*L-a*a-3*z*z)/(6*L*EI);
}
export function beamPointMoment(p,F,x){
 const a=beamLoadX(p),R=beamReactions(p,F);
 return p.support==='cantilever'?(x>=a||F===0?0:-F*(a-x)):x<=a?R.left*x:R.right*(p.L-x);
}
export function beamPointShear(p,F,x,side='right'){
 const a=beamLoadX(p),R=beamReactions(p,F);
 const atLoad=Math.abs(x-a)<=4*Number.EPSILON*p.L;
 if(atLoad?side==='left':x<a)return R.left;
 return R.right===0?0:-R.right; // 0 beyond a for cantilever; end-point at a reports right limit.
}
export function beamSpatialPoints(p,F,mode){
 const a=beamLoadX(p),L=p.L;
 if(mode==='shear'){
  const l=beamPointShear(p,F,a,'left'),r=beamPointShear(p,F,a,'right');
  return [[0,l],[a,l],[a,r],[L,r]];
 }
 const pts=[[0,beamPointMoment(p,F,0)],[a,beamPointMoment(p,F,a)],[L,beamPointMoment(p,F,L)]];
 return pts;
}
