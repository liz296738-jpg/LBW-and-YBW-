// Geometry only. Inputs are solver values, never display values from the previous frame.
const clamp01=x=>Math.max(0,Math.min(1,x));
const soften=(x,knee,max)=>x<=knee?x:knee+(max-knee)*(x-knee)/(max-knee+x-knee);

// Amplify the elastic part, then add the plastic increment at unit slope. The smooth
// upper bounds retain a positive slope at every finite argument. No stage flag switch.
function mapped(value,yieldValue,scale,elasticBounds,totalBounds){
 const x=Math.abs(value),elastic=Math.min(x,yieldValue);
 const shown=soften(elastic*scale,...elasticBounds)+(x-elastic);
 return Math.sign(value)*soften(shown,...totalBounds);
}
export function roundDisplay(type,p,r,scale){
 const axial=type==='compression'||type==='tension',torsion=type==='torsion';
 const sign=Number(p.torqueSign)===-1?-1:Number(p.torqueSign)===1?1:Math.sign(r.angle)||1;
 const strain=axial?mapped(r.eps,r.elastic,scale,[.10,.14],[.32,.43]):0;
 const twist=torsion?mapped(sign*Math.abs(r.angle),r.elastic*2*p.L/p.d,scale,[3.3,4],[3.3,1.5*Math.PI]):0;
 // Match Poisson contraction continuously to approximately isochoric plastic flow.
 const ey=axial&&r.plastic?mapped(Math.sign(strain)*r.elastic,r.elastic,scale,[.10,.14],[.32,.43]):strain;
 const radial=(1-p.nu*ey)*Math.sqrt((1+ey)/(1+strain));
 const peak=p.material?.peakStrain??.16;
 const neck=type==='tension'&&r.plastic ? (p.material ? .23 : .42)*clamp01((r.drive-peak)/(r.limit-peak)) : 0;
 const barrel=type==='compression'&&r.plastic ? .18*clamp01((r.drive-r.elastic)/(.32-r.elastic)) : 0;
 return {strain,twist,radial,neck,barrel,sign};
}

// In the local right-handed basis e_x, e_theta, T>0 gives tau_x,theta > 0.
// Maximum principal tension is along e_x + sign(T) e_theta. At the perimeter the
// fracture trace is perpendicular: dx/(R dtheta) = -sign(T). The short return
// joins the edges of a closed illustrative cut; it is not a second failure law.
export function helicalCut(theta,f,R,L,sign){
 const a=Math.atan2(Math.sin(theta),Math.cos(theta));
 const limit=Math.min(.78*Math.PI,.40*L/R);
 const ramp=Math.abs(a)<=limit?a:Math.sign(a)*limit*(Math.PI-Math.abs(a))/(Math.PI-limit);
 // Zero radial derivative at the rim keeps its normal in the x–theta plane.
 return -sign*R*f*f*(3-2*f)*ramp;
}

// A plate bore is concentric with the pin through its full thickness. The offset
// changes only within the clear space between neighbouring bevels.
export function shearJoint(p,r,scale){
 const R=.42,thick=.63,spacing=.74,bevel=.035,segments=72;
 const half=thick/2+bevel;
 // ExtrudeGeometry offsets polygon edges inwards by bevel, not the vertices.
 const bore=R+bevel/Math.cos(Math.PI/segments);
 const slip=r.failed ? .90 : 2*R*mapped(r.drive,r.elastic,scale,[.12,.18],[.32,.42]);
 const plates=Array.from({length:p.planes+1},(_,i)=>{
  const x=(i-p.planes/2)*spacing,sign=i===1?1:-1;
  return {x,sign,y:sign*slip/2,force:sign*r.F/(p.planes===2&&i!==1?2:1)};
 });
 const cuts=plates.slice(1).map((q,i)=>(plates[i].x+q.x)/2);
 const start=plates[0].x-thick/2-.18,end=plates.at(-1).x+thick/2+.18;
 const rings=[[start,plates[0].y]];
 for(const [i,x] of cuts.entries()){
  rings.push([plates[i].x+half,plates[i].y],[x,0],[plates[i+1].x-half,plates[i+1].y]);
 }
 rings.push([end,plates.at(-1).y]);
 return {R,bore,thick,bevel,segments,slip,plates,cuts,start,end,rings};
}

export function displayScaleLabel(type,p,r,scale){
 if(r.failed)return type==='shear'?'剪断 · 分离示意':'断口与分离示意';
 if(r.buckled)return '屈曲模态示意';
 if(type==='shear')return '相对错动示意';
 if(['tension','compression','torsion'].includes(type)){
  const {strain,twist}=roundDisplay(type,p,r,scale);
  const torsion=type==='torsion',real=torsion?r.angle:r.eps;
  const factor=real?Math.abs((torsion?twist:strain)/real):scale;
  const formatted=Number(factor.toPrecision(3));
  const limited=Math.abs(factor-scale)>1e-9*scale;
  return (torsion?'扭角':'轴向')+' ×'+formatted+(r.plastic?' · 塑性示意':limited?' · 限幅':'');
 }
 return '变形 ×'+scale+'（必要时限幅）';
}
