import {planeStress} from './stress-state.mjs';
// Solid circular shaft, pure end actions N (tension positive), M_z, T_x; linear isotropic,
// small deformation and plane stress at each material point. N and moments use N, N·mm.
export const combinedCases={
 'tension-bend':{label:'拉弯',N:3,M:10,T:0,axial:'tension'},
 'compression-bend':{label:'压弯',N:-3,M:10,T:0,axial:'compression'},
 'bend-torsion':{label:'弯扭',N:0,M:10,T:15,axial:'none'},
 'tension-torsion':{label:'拉扭',N:3,M:0,T:15,axial:'tension'},
 'compression-torsion':{label:'压扭',N:-3,M:0,T:15,axial:'compression'},
 'tension-all':{label:'拉弯扭',N:3,M:10,T:15,axial:'tension'},
 'compression-all':{label:'压弯扭',N:-3,M:10,T:15,axial:'compression'},
 custom:{label:'自定义',axial:'signed'}
};
export const customLoadFields={axial:{max:500,name:'轴力 N'},moment:{max:5000,name:'弯矩 M'},twist:{max:5000,name:'扭矩 T'}};
export function validateCustomLoads(draft){
 const loads={};
 for(const [id,info] of Object.entries(customLoadFields)){
  const part=draft[id]??{},sign=Number(part.direction);
  if(![-1,0,1].includes(sign))return {ok:false,error:info.name+'：请选择载荷方向。'};
  if(sign===0){loads[id]=0;continue;}
  const n=Number(part.magnitude);
  if(String(part.magnitude??'').trim()===''||!Number.isFinite(n)||n<=0||n>info.max)return {ok:false,error:info.name+'：请输入大于 0 且不超过 '+info.max+' 的数值。'};
  loads[id]=sign*n;
 }
 return Object.values(loads).some(x=>x!==0)?{ok:true,loads}:{ok:false,error:'请至少选择一种载荷并输入大小。'};
}
export function customLoadDraft(loads={}){
 return Object.fromEntries(Object.keys(customLoadFields).map(id=>[id,{direction:Math.sign(Number(loads[id])||0),magnitude:Math.abs(Number(loads[id])||0)||''}]));
}
export function applyCombinedCase(p,id,loads){
 const c=combinedCases[id];if(!c)return p;
 p.combinedCase=id;if(id!=='custom'){p.axial=c.N;p.moment=c.M;p.twist=c.T;}else {p.axial=loads?.axial??0;p.moment=loads?.moment??0;p.twist=loads?.twist??0;}return p;
}
export function principalStress(sigma,tau,nu){const q=planeStress(sigma,0,tau,0,nu);return {...q,theta:q.principalAngle??0,tauMax:q.tauMax3D};}
export function combinedValues(p,f=1){
 const R=p.d/2,A=Math.PI*R**2,I=Math.PI*R**4/4,Jp=2*I,G=p.E/(2*(1+p.nu));
 const N=f*p.axial*1000,M=f*p.moment*1000,T=f*p.twist*1000;
 const axial=N/A,bend=M*R/I,tau=T*R/Jp;
 const make=(where,sigma,shear)=>({where,sigma,tau:shear,...principalStress(sigma,shear,p.nu)});
 const top=make('上缘',axial-bend,tau),bottom=make('下缘',axial+bend,tau),center=make('圆心',axial,0);
 const selected=p.probe==='center'?center:p.probe==='top'?top:p.probe==='bottom'?bottom:(Math.abs(top.sigma)>=Math.abs(bottom.sigma)?top:bottom);
 return {N,M,T,A,I,Jp,G,axial,bend,tau,top,bottom,center,selected,
  delta:N*p.L/(p.E*A),deflection:M*p.L**2/(2*p.E*I),slope:M*p.L/(p.E*I),angle:T*p.L/(G*Jp)};
}
export function combinedCaps(p){
 const v=combinedValues(p),m=p.material,kind=m?.kind??(p.mat==='iron'?'brittle':'ductile');
 const edges=[v.top,v.bottom],vmax=Math.max(...edges.map(q=>q.theory4)),maxSigma=Math.max(...edges.map(q=>Math.abs(q.sigma)));
 const maxTension=Math.max(...edges.map(q=>q.s1)),maxCompression=Math.max(...edges.map(q=>-q.s3));
 const Pcr=Math.PI**2*p.E*v.I/(4*p.L**2);
 const absTau=Math.abs(v.tau),ratio=(a,b)=>b>0?a/b:Infinity;
 let caps=[],basis,ref;
 if(kind==='ductile'){
  ref=m?.fy??235;caps.push([ratio(ref,vmax),'von Mises 屈服上限']);basis='von Mises 屈服';
 }else if(kind==='brittle'){
  const ft=m?.fu??180,fc=m?.fc??650,tf=m?.tauF??180;
  ref=ft;caps.push([ratio(ft,maxTension),'最大主拉应力上限'],[ratio(fc,maxCompression),'主压应力上限'],[ratio(tf,absTau),'剪切适用上限']);basis='最大主应力（拉压强度分别比较）及剪切上限';
 }else{
  ref=p.E*m.elasticLimit;caps.push([ratio(ref,maxSigma),'轴向弹性应变上限'],[ratio(v.G*m.shearLimit,absTau),'剪切弹性应变上限']);basis='输入的弹性适用范围';
 }
 // Compression with end moment is first-order only: restrict to 10% of ideal
 // clamped-free Euler load. This is an educational validity bound, not a design factor.
 if(v.N<0)caps.push([ratio(.1*Pcr,-v.N),'压弯/压扭一阶适用上限（0.1 Pcr）']);
 // End-moment small rotation and engineering small strain; no geometric nonlinear solution.
 caps.push([ratio(.05,Math.abs(v.slope)),'小转角适用上限'],[ratio(.02,Math.abs(v.delta/p.L)),'小轴向应变适用上限'],[ratio(.04,Math.abs(v.tau/v.G)),'小剪应变适用上限'],[1,'目标载荷已达到']);
 caps.sort((a,b)=>a[0]-b[0]);const max=Math.min(1,caps[0][0]);
 return {max,elastic:max,reason:caps[0][1],kind,basis,ref,Pcr};
}
export function combinedResult(p,drive){
 const cap=combinedCaps(p),f=Math.min(cap.max,Math.max(0,drive)),v=combinedValues(p,f),s=v.selected;
 return {...v,A:v.A,drive:f,limit:cap.max,elastic:cap.max,failed:false,plastic:false,
  stage:f>=cap.max*(1-1e-10)?cap.reason:'线弹性阶段',reason:cap.reason,basis:cap.basis,kind:cap.kind,Pcr:cap.Pcr,compressionRatio:Math.max(0,-v.N)/cap.Pcr,
  F:v.N,torque:v.T,sigma:s.sigma,stress:Math.max(v.top.theory4,v.bottom.theory4),tau:s.tau};
}
