import {limits,compute,chartPoint} from './physics.mjs';

// All coordinates are evaluated by the experiment's constitutive model.
// A breakpoint is included even when no uniform sample lands on it.
export function responseCurve(type,p,count=120){
 const {elastic,max,Pcr}=limits(type,p);
 const end=compute(type,p,max),features=[];
 const add=(d,label)=>{
  if(!(d>0&&d<=max))return;
  const state=d===max?end:compute(type,p,d);
  features.push({drive:d,label,xy:chartPoint(type,p,state.beforeFailure??state)});
 };
 const shear=type==='shear'||type==='torsion',axial=type==='tension'||type==='compression';
 const ductile=p.material?p.material.kind==='ductile':p.mat==='steel';
 if((axial||shear)&&ductile&&elastic<max){
  const surface=type==='torsion'?'表层':'';
  add(elastic,surface+(p.material?'屈服点':'屈服 · 平台起点'));
  if(!p.material)add(.025,surface+'屈服平台终点 · 开始强化');
  if(type==='tension')add(p.material?.peakStrain??.16,p.material?'给定名义应力峰值':'名义应力峰值 · 颈缩起点');
 }
 if(type==='buckling'&&end.valid)add(Pcr,'Euler 临界力');
 if(axial||shear)add(max,end.failed?'断裂前极限':end.stage);
 const samples=new Set([0,max,...features.map(e=>e.drive)]);
 for(let i=1;i<count;i++)samples.add(max*i/count);
 const points=[],samplesByDrive=[];
 for(const d of [...samples].sort((a,b)=>a-b)){
  const state=d===max?end:compute(type,p,d);
  if(state.beforeFailure)points.push(chartPoint(type,p,state.beforeFailure));
  samplesByDrive.push({drive:d,xy:chartPoint(type,p,state.beforeFailure??state)});
  points.push(chartPoint(type,p,state));
 }
 if(end.failed)features.push({drive:max,label:'断裂后卸载',xy:chartPoint(type,p,end)});
 return {features,points,samplesByDrive};
}

// Connect a manual load jump through the constitutive path, without
// manufacturing measurements in the CSV. Elastic unloading is linear.
export function tracedCurve(history,curve){
 if(!history.length)return [];
 const points=[history[0].xy];
 for(let i=1;i<history.length;i++){
  const a=history[i-1],b=history[i];
  if(b.drive>a.drive){
   // Search by physical drive so negative torque and compression follow the
   // same path even when their plotted abscissa decreases.
   const samples=curve.samplesByDrive;
   let lo=0,hi=samples.length;
   while(lo<hi){const mid=(lo+hi)>>1;if(samples[mid].drive<=a.drive)lo=mid+1;else hi=mid}
   for(let j=lo;j<samples.length&&samples[j].drive<b.drive;j++)points.push(samples[j].xy);
  }
  points.push(b.xy);
 }
 return points;
}
