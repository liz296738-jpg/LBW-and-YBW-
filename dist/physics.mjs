import {beamLoadX,beamMaxLocations,beamReactions,beamPointDeflection,beamPointSlope,beamPointMoment,beamPointShear} from './beam-load.mjs';
import {combinedCaps,combinedResult} from './combined.mjs';
import {beamSection} from './sections.mjs';
import {customAxialStress,customShearStress,customCaps} from './materials.mjs';
// N, mm, MPa, rad. All preset strengths are illustrative, not measured values.
export const materials={
 steel:{name:'低碳钢',E:206000,nu:.30,fy:235,fu:410,ef:.26,fc:0,ts:.32},
 iron:{name:'灰铸铁',E:100000,nu:.25,fy:0,fu:180,ef:.0018,fc:650,ts:0}
};
export const experiments={
 tension:{name:'轴向拉伸',en:'Tensile test',desc:'比较延性材料与脆性材料的拉伸破坏',drive:'工程应变 ε',unit:'%',formula:'σ = N/A₀　　ε = ΔL/L₀　　ΔL = NL₀/(EA₀)（弹性）',note:'弹性段采用胡克定律和泊松效应；钢的屈服、强化和颈缩采用分段教学本构。颈缩后只显示名义应力，不预测局部真实应力。'},
 compression:{name:'轴向压缩',en:'Compression test',desc:'短圆柱压缩、鼓形变形与斜向破坏',drive:'压缩应变 |ε|',unit:'%',formula:'σ = N/A₀　　ε = ΔL/L₀　　ε横 = −νε（弹性）',note:'轴力、应力、应变及长度变化均取负。塑性压缩近似体积不变。端面摩擦限制横向变形可导致鼓形，灰铸铁可出现斜断。两者均为示意，未求解摩擦和三轴应力。'},
 shear:{name:'连接件剪切',en:'Direct shear test',desc:'单剪与双剪；平均剪应力和剪断',drive:'名义剪应变 γ',unit:'%',formula:'τavg = V/(nA)　　γ = τavg/G（弹性）',note:'理想均匀直接剪切，n 为剪切面数。实际销钉受剪、挤压及弯曲共同影响；板间相对错动为示意，非连接件整体位移预测。'},
 torsion:{name:'圆轴扭转',en:'Torsion test',desc:'应力沿半径分布与横断、螺旋断口',drive:'表面剪应变 |γ|',unit:'%',formula:'Jp = πd⁴/32　　τ = Tρ/Jp　　φ = TL/GJp（弹性）',note:'正扭矩按右手定则，从 +x 端看向原点为逆时针。弹性剪应力沿半径线性变化，塑性段按分段剪切本构积分。断口仅作示意。'},
 bending:{name:'梁的弯曲',en:'Beam bending',desc:'挠曲线、中性层及拉压应力分布',drive:'集中载荷 F',unit:'kN',formula:'I_z = ∫_A y² dA　　σx = −My/I_z　　EI_z w″ = M（w 向上为正）',note:'Euler–Bernoulli 小挠度梁；简支梁或悬臂梁的单个竖向集中力可沿梁长移动。按截面形心计算惯性矩及上下缘正应力。仅采用线弹性小挠度模型；槽形截面假定载荷通过剪切中心，不引起扭转。截面可适当放大显示，计算使用真实尺寸。'},
 combined:{name:'组合变形',en:'Combined loading',desc:'选择拉弯、压弯、弯扭、拉扭等工况；主应力与四大强度理论',drive:'载荷比例 λ',unit:'%',formula:'σ = N/A − My/I　　τ = Tρ/Jp',note:'固支实心圆轴承受端部轴力 N（拉正压负）、纯弯矩 M 与扭矩 T；三者按同一比例加载。仅在线弹性、小变形范围一阶叠加；受压时限制在 0.1 倍理想 Euler 临界力以内，不求解二阶效应、实际失稳、组合塑性或断裂。'},
 buckling:{name:'压杆稳定',en:'Column buckling',desc:'不同约束下的临界载荷与第一模态',drive:'轴向压力 P',unit:'kN',formula:'Pcr = π²EI/(KL)²　　λ = KL/i　　i = √(I/A)',note:'轴向压力 P ≥ 0，轴力 N = −P。Euler 理想弹性屈曲。临界点之后展示第一模态示意，不预测后屈曲幅值；短粗或强度先达到极限的杆不显示 Euler 失稳。'}
};
export function defaults(type){
 return {torqueSign:1,axial:3,moment:10,twist:0,combinedCase:'tension-bend',loadPos:null,probe:'critical',mat:'steel',L:type==='combined'?100:type==='compression'?24:type==='bending'?500:type==='buckling'?800:60,d:type==='buckling'?10:12,b:20,h:25,shape:'rect',D:25,tw:3,tf:3,t:2,E:206000,nu:.30,support:type==='buckling'?'pinned':'simple',planes:1};
}
export const G=p=>p.E/(2*(1+p.nu));
export const area=p=>Math.PI*p.d*p.d/4;
export const J=p=>Math.PI*p.d**4/32;
export const K=p=>({pinned:1,free:2,fixed:.5,mixed:.69915566})[p.support]||1;
export const sectionI=p=>Math.PI*p.d**4/64;
function interp(x,pts){for(let i=1;i<pts.length;i++){if(x===pts[i][0])return pts[i][1];if(x<pts[i][0]){const a=pts[i-1],b=pts[i];return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);}}return pts.at(-1)[1]}
export function axialStress(type,p,e){if(p.material)return customAxialStress(type,p,e);let m=materials[p.mat];if(p.mat==='iron')return p.E*e; if(type==='compression')return interp(e,[[0,0],[m.fy/p.E,m.fy],[.025,m.fy],[.32,510]]);return interp(e,[[0,0],[m.fy/p.E,m.fy],[.025,m.fy],[.16,m.fu],[m.ef,300]])}
export function shearStress(p,g){if(g<0)return -shearStress(p,-g);if(p.material)return customShearStress(p,g,G(p));let m=materials[p.mat],gy=m.fy/Math.sqrt(3)/G(p);return p.mat==='iron'?G(p)*g:interp(g,[[0,0],[gy,m.fy/Math.sqrt(3)],[.025,m.fy/Math.sqrt(3)],[m.ts,280]])}
// For each linear stress segment the torque integrand tau(g*u)*u² is
// cubic in u = rho/R. Two Gauss points per segment integrate it exactly.
function plasticTorque(p,gamma,gy){
 const g=Math.abs(gamma), cuts=[0,gy/g];
 if(!p.material&&g>.025)cuts.push(.025/g);
 cuts.push(1);
 let integral=0;
 const integrand=u=>shearStress(p,gamma*u)*u*u;
 for(let i=1;i<cuts.length;i++){
  const mid=(cuts[i-1]+cuts[i])/2,h=(cuts[i]-cuts[i-1])/2,dx=h/Math.sqrt(3);
  integral+=h*(integrand(mid-dx)+integrand(mid+dx));
 }
 return 2*Math.PI*(p.d/2)**3*integral;
}
export function limits(type,p){
 if(type==='combined')return combinedCaps(p);
 if(p.material){
  const c=customCaps(p,G(p));
  if(type==='tension')return {max:c.tension,elastic:c.et};
  if(type==='compression')return {max:c.compression,elastic:c.ec};
  if(type==='shear'||type==='torsion')return {max:c.shear,elastic:c.eg};
  if(type==='bending')return beamLimits(p,c.ft,c.fc);
  const Pcr=Math.PI**2*p.E*sectionI(p)/(K(p)*p.L)**2,Py=area(p)*c.fc;
  return {max:Math.min(Pcr*1.15,Py),elastic:Math.min(Pcr,Py),Pcr,Py};
 }
 let m=materials[p.mat],e=m.fy/p.E,gy=m.fy/Math.sqrt(3)/G(p);
 if(type==='tension')return {max:p.mat==='iron'?m.fu/p.E:m.ef,elastic:p.mat==='iron'?m.fu/p.E:e};
 if(type==='compression')return {max:p.mat==='iron'?m.fc/p.E:.32,elastic:p.mat==='iron'?m.fc/p.E:e};
 if(type==='shear'||type==='torsion')return {max:p.mat==='iron'?m.fu/G(p):m.ts,elastic:p.mat==='iron'?m.fu/G(p):gy};
 if(type==='bending'){const stressLimit=p.mat==='iron'?m.fu:m.fy;return beamLimits(p,stressLimit,stressLimit)}
 let I=sectionI(p),Pcr=Math.PI**2*p.E*I/(K(p)*p.L)**2,Py=area(p)*(p.mat==='iron'?m.fc:m.fy);return {max:Math.min(Pcr*1.15,Py),elastic:Math.min(Pcr,Py),Pcr,Py};
}
function beamLimits(p,ft,fc){
 const sc=beamSection(p),loc=beamMaxLocations(p);
 // The maximum-magnitude moment has one sign for each supported load case.
 const M1=beamPointMoment(p,1,loc.momentX),w1=beamPointDeflection(p,1,loc.deflectionX,sc.I);
 const top=M1<0?ft:fc,bottom=M1<0?fc:ft;
 const stressF=Math.min(top/sc.cTop,bottom/sc.cBottom)*sc.I/Math.abs(M1);
 const defF=.025*p.L/Math.abs(w1);
 const max=Math.min(stressF,defF);return {max,elastic:max};
}
export function beamDeflection(p,F,x,I=beamSection(p).I){return beamPointDeflection(p,F,x,I)}
export function beamSlope(p,F,x,I=beamSection(p).I){return beamPointSlope(p,F,x,I)}
export function beamMoment(p,F,x){return beamPointMoment(p,F,x)}
export function beamShear(p,F,x,side='right'){return beamPointShear(p,F,x,side)}
export function bucklingShape(p,u){if(p.support==='free')return 1-Math.cos(Math.PI*u/2);if(p.support==='fixed')return (1-Math.cos(2*Math.PI*u))/2;if(p.support==='mixed'){let k=4.493409458,b=-Math.cos(k)/Math.sin(k);return -(Math.cos(k*u)-1+b*(Math.sin(k*u)-k*u))/1.4;}return Math.sin(Math.PI*u)}
export function compute(type,p,drive){
 if(type==='combined')return combinedResult(p,drive);
 let lim=limits(type,p),a=area(p),m=materials[p.mat],v=Math.min(lim.max,Math.max(0,drive)),r={drive:v,limit:lim.max,elastic:lim.elastic,stage:'弹性阶段',failed:false,plastic:false,sigma:0,F:0,eps:0,delta:0,torque:0,angle:0,stress:0};
 const end=v>=lim.max*(1-4*Number.EPSILON);
 if(end)r.drive=v=lim.max;
 if(type==='tension'||type==='compression'){
  let s=type==='tension'?1:-1;r.eps=s*v;r.delta=r.eps*p.L;r.nominal=s*axialStress(type,p,v);r.sigma=r.nominal;r.F=r.sigma*a;r.stress=Math.abs(r.sigma);
  if(p.material){
   const c=p.material;
   r.plastic=c.kind==='ductile'&&v>lim.elastic;
   if(r.plastic)r.stage=type==='tension'&&v>c.peakStrain?'峰后颈缩示意':'塑性强化';
   r.failed=end&&(c.kind==='brittle'||c.kind==='ductile'&&type==='tension');
   if(end&&!r.failed)r.stage=c.kind==='elastic'?'设定弹性上限':c.compressionData?'压缩数据上限':'压缩屈服上限';
  }else{
  r.plastic=p.mat==='steel'&&v>lim.elastic;
  if(r.plastic)r.stage=v<.025?'屈服阶段':type==='tension'&&v===.16?'峰值 · 颈缩起点':type==='tension'&&v>.16?'颈缩阶段':'塑性强化';
  r.failed=end&&(p.mat==='iron'||type==='tension');
  if(end&&type==='compression'&&p.mat==='steel')r.stage='教学压缩上限';
  }
  r.N=r.F;
  if(!r.plastic)r.lateral=-p.nu*r.eps;
  if(!end&&(p.material?.kind==='ductile'||p.mat==='steel'&&!p.material)&&v===lim.elastic)r.stage='屈服点';
 } else if(type==='torsion'||type==='shear'){
  r.gamma=type==='torsion'&&p.torqueSign===-1?-v:v;r.tau=shearStress(p,r.gamma);r.stress=Math.abs(r.tau);
  r.plastic=(p.material?p.material.kind==='ductile':p.mat==='steel')&&v>lim.elastic;
  r.stage=r.plastic?'塑性剪切':v===lim.elastic&&lim.elastic<lim.max?'剪切屈服点':'弹性阶段';
  r.failed=end&&(!p.material||p.material.kind==='brittle'||p.material.kind==='ductile'&&p.material.shearData);
  if(end&&!r.failed)r.stage=p.material.kind==='elastic'?'设定弹性上限':'剪切屈服上限';
  if(type==='torsion'){
   r.angle=r.gamma*p.L/(p.d/2);
   r.torque=r.plastic?plasticTorque(p,r.gamma,lim.elastic):G(p)*r.angle*J(p)/p.L;
  }
  else{r.F=r.tau*a*p.planes;r.delta=v*p.d;}
 }else if(type==='bending'){r.F=v;const sc=beamSection(p),loc=beamMaxLocations(p);r.I=sc.I;r.A=sc.A;r.cy=sc.cy;r.loadX=beamLoadX(p);r.momentX=loc.momentX;r.deflectionX=loc.deflectionX;r.reactions=beamReactions(p,v);r.delta=beamDeflection(p,v,r.deflectionX,r.I);r.M=beamMoment(p,v,r.momentX);r.sigmaTop=-r.M*sc.cTop/r.I;r.sigmaBottom=r.M*sc.cBottom/r.I;r.stress=Math.max(Math.abs(r.sigmaTop),Math.abs(r.sigmaBottom));r.stage=end?'线弹性计算上限':'弹性阶段';}
 else {r.P=v;r.F=v;r.N=-v;r.sigma=-v/a;r.Pcr=lim.Pcr;r.Py=lim.Py;r.lambda=K(p)*p.L/Math.sqrt(sectionI(p)/a);r.valid=lim.Pcr<lim.Py;r.stress=v/a;r.delta=-v*p.L/(p.E*a);r.buckled=r.valid&&v>=lim.Pcr*(1-1e-10);r.stage=r.buckled?'达到临界载荷':end?(p.material?.kind==='elastic'?'设定弹性上限':'强度先达到上限'):'尚未屈曲';}
 if(r.failed){
  // Two states at the same abscissa. Do not interpolate an artificial last load.
  r.beforeFailure={...r,failed:false,stage:'断裂前'};
  if(r.N!==undefined)r.N=0;
  r.preStress=r.stress;r.preForce=r.F;r.preTorque=r.torque;r.F=0;r.sigma=0;r.tau=0;r.torque=0;r.stress=0;r.stage='试件已断裂';}
 return r;
}
export function toDrive(type,p,t){const l=limits(type,p);if(t===1)return l.max;return l.elastic<l.max*.5?t<=.32?l.elastic*t/.32:l.elastic+(l.max-l.elastic)*(t-.32)/.68:l.max*t}
export function toProgress(type,p,d){const l=limits(type,p);return l.elastic<l.max*.5?d<=l.elastic?.32*d/l.elastic:.32+.68*(d-l.elastic)/(l.max-l.elastic):d/l.max}
export function chartPoint(type,p,r){if(type==='tension'||type==='compression')return [r.eps*100,r.sigma];if(type==='torsion')return [r.angle*180/Math.PI,r.torque/1000];if(type==='shear')return [r.drive*100,r.tau];if(type==='bending')return [r.F/1000,Math.abs(r.delta)];if(type==='combined')return [r.drive*100,r.stress];return [r.F/1000,r.stress]}
export const chartLabels={combined:['载荷比例 λ (%)','最大 Mises 相当应力 (MPa)'],tension:['工程应变 ε (%)','名义应力 σ (MPa)'],compression:['工程应变 ε (%)','名义正应力 σ (MPa)'],shear:['剪应变 γ (%)','平均剪应力 τ (MPa)'],torsion:['扭转角 φ (°)','扭矩 T (N·m)'],bending:['载荷 F (kN)','挠度 |w| (mm)'],buckling:['压力 P (kN)','平均压应力 |σ| (MPa)']};

// Fixed scales refer to the elastic/yield/strength limit of the modeled quantity, not current load.
export function stressScale(type,p,r,relative=false){
 const c=p.material?customCaps(p,G(p)):null,m=materials[p.mat];
 if(relative)return Math.max(r.stress,1e-12);
 if(type==='combined')return Math.max(limits(type,p).ref,1e-12);
 if(type==='torsion'||type==='shear')return c?G(p)*c.eg:p.mat==='iron'?m.fu:m.fy/Math.sqrt(3);
 if(type==='compression')return c?c.fc:p.mat==='iron'?m.fc:m.fy;
 if(type==='bending')return c?Math.max(c.ft,c.fc):p.mat==='iron'?m.fu:m.fy;
 return c?c.ft:p.mat==='iron'?m.fu:m.fy;
}
export function niceAxis(max, target=4){
 const raw=Math.max(max,1e-15)/target,base=10**Math.floor(Math.log10(raw));
 const step=([1,2,2.5,5,10].find(x=>x*base>=raw*(1-1e-12))??10)*base;
 const count=Math.max(1,Math.ceil(max/step-1e-10));
 return {step,max:step*count,ticks:Array.from({length:count+1},(_,i)=>i*step)};
}
