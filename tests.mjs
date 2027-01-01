import assert from 'node:assert/strict';
import {defaults,compute,limits,materials,area,J,G,beamDeflection,K,toDrive,toProgress} from './dist/physics.mjs';
const approx=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=Math.max(1e-8,Math.abs(b)*tol),`${a} != ${b}`);
let p={...defaults('tension'),mat:'iron',E:100000,d:12,L:60};
let r=compute('tension',p,.054/60);
approx(r.sigma,90);approx(r.F,10178.7601976);approx(r.delta,.054);
r=compute('compression',p,.0009);approx(r.sigma,-90);approx(r.delta,-.054);
p=defaults('torsion');r=compute('torsion',p,.0005);approx(r.angle,.0005*p.L/(p.d/2));approx(r.torque,G(p)*J(p)*r.angle/p.L);
p=defaults('shear');let one=compute('shear',p,.0005);let two=compute('shear',{...p,planes:2},.0005);approx(two.F,2*one.F);
p=defaults('bending');r=compute('bending',p,50);approx(r.delta,-50*p.L**3/(48*p.E*(p.b*p.h**3/12)));p.support='cantilever';r=compute('bending',p,50);approx(r.delta,-50*p.L**3/(3*p.E*(p.b*p.h**3/12)));
p=defaults('buckling');let pin=limits('buckling',p).Pcr;approx(limits('buckling',{...p,support:'free'}).Pcr,pin/4);approx(limits('buckling',{...p,support:'fixed'}).Pcr,pin*4);
for(let type of ['tension','compression','torsion','shear','bending','buckling'])for(let mat of ['steel','iron']){let p={...defaults(type),mat,E:materials[mat].E,nu:materials[mat].nu};
for(let i=0;i<=100;i++){let d=toDrive(type,p,i/100);approx(toProgress(type,p,d),i/100);let r=compute(type,p,d);for(let [k,v] of Object.entries(r))if(typeof v==='number')assert.ok(Number.isFinite(v),type+' '+mat+' '+k)}
let end=compute(type,p,limits(type,p).max);if(['tension','torsion','shear'].includes(type)||mat==='iron'&&type==='compression'){assert.ok(end.failed);assert.equal(end.F,0);assert.equal(end.torque,0)}
let zero=compute(type,p,0);assert.equal(zero.F===0,true);assert.equal(zero.stress,0);
}
console.log('PASS: 6 experiments × 2 materials × 101 loading points; axial reference 90 MPa / 10.179 kN; compression sign; torsion identities; double shear; beam solutions; Euler K; rupture and zero-load.');

import {beamSection,beamShapes} from './dist/sections.mjs';
import * as T from './dist/vendor/three.module.min.js';
import {spherePoint,rotateCamera} from './dist/trackball.mjs';
const base={...defaults('bending'),b:20,h:30,D:30,tw:4,tf:4,t:2};
for(const [shape,expected] of [
 ['rect',20*30**3/12],['i',(20*30**3-16*22**3)/12],['channel',(20*30**3-16*22**3)/12],
 ['circle',Math.PI*30**4/64],['tube',Math.PI*(30**4-26**4)/64],['box',(20*30**3-16*26**3)/12]
])approx(beamSection({...base,shape}).I,expected);
const ts=beamSection({...base,shape:'t'}),cy=(104*13+80*28)/184;
approx(ts.cy,cy);approx(ts.I,4*26**3/12+104*(13-cy)**2+20*4**3/12+80*(28-cy)**2);assert.notEqual(ts.Wtop,ts.Wbottom);
const areaOfLoop=loop=>loop.reduce((sum,a,i)=>{const b=loop[(i+1)%loop.length];return sum+(a[0]*b[1]-b[0]*a[1])/2},0);
for(const shape of Object.keys(beamShapes)){
 for(const mat of Object.keys(materials))for(const support of ['simple','cantilever']){
  let p={...base,shape,mat,E:materials[mat].E,support};
  const sc=beamSection(p);assert.ok(sc.I>0&&sc.A>0);approx(-sc.loops.reduce((a,l)=>a+areaOfLoop(l),0),sc.A,.0011);
  const cap=limits('bending',p).max;
  for(let i=0;i<=100;i++){const r=compute('bending',p,cap*i/100);approx(r.stress,Math.max(Math.abs(r.sigmaTop),Math.abs(r.sigmaBottom)));approx(r.sigmaTop,-r.M*sc.cTop/sc.I);approx(r.sigmaBottom,r.M*sc.cBottom/sc.I);assert.ok(Math.abs(r.delta)<=.025*p.L+1e-8);}
  assert.ok(compute('bending',p,cap).stress<=(mat==='iron'?materials.iron.fu:materials.steel.fy)+1e-8);
 }
}
assert.ok(Math.abs(compute('bending',{...base,h:40},25).delta)<Math.abs(compute('bending',base,25).delta));
let cam=new T.PerspectiveCamera(39,1,.05,100);const target=new T.Vector3();cam.position.set(0,0,10);cam.lookAt(target);
for(let i=0;i<24;i++)rotateCamera(cam,target,spherePoint(150,150,300,300),spherePoint(150,215,300,300));
approx(cam.position.length(),10);const forward=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion);approx(forward.dot(cam.position.clone().normalize()),-1);
assert.ok(Math.abs(cam.up.dot(new T.Vector3(0,1,0)))<.99);
console.log('PASS: seven section properties, centroid, signed edge stress and deflection limits (2 materials × 2 supports × 101 points); continuous free-camera rotation without polar limits.');

// V1.7: custom material validation and physics; presets remain covered above.
import {validateMaterial,exampleMaterial,loadMaterialLibrary,saveMaterialLibrary,MATERIAL_LIBRARY_KEY} from './dist/materials.mjs';
const elastic=exampleMaterial('elastic'),ductile=exampleMaterial('ductile'),brittle=exampleMaterial('brittle');
for(const [patch,key] of [[{E:0},'E'],[{E:-70},'E'],[{E:'NaN'},'E'],[{nu:.5},'nu'],[{nu:-1},'nu'],[{nu:''},'nu'],[{elasticLimit:5},'elasticLimit'],[{name:''},'name']]){
 const v=validateMaterial({...elastic,...patch});assert.ok(!v.ok&&v.errors[key],key);
}
assert.ok(validateMaterial({...elastic,nu:-.25}).ok);
for(const [patch,key] of [[{fu:200},'fu'],[{peakStrain:.1},'peakStrain'],[{fractureStrain:3},'fractureStrain'],[{fractureStress:350},'fractureStress'],[{compressionData:true,compressionStress:400,compressionStrain:.2},'compressionStrain'],[{shearData:true,shearStress:10},'shearStress']]){
 const v=validateMaterial({...ductile,...patch});assert.ok(!v.ok&&v.errors[key],key);
}
assert.ok(!validateMaterial({...brittle,fu:8000}).ok);
assert.ok(!validateMaterial({...brittle,brittleShear:'measured',brittleTau:-10}).ok);
const samples=[elastic,{...elastic,nu:-.25},ductile,{...ductile,compressionData:true,shearData:true},brittle,{...brittle,brittleShear:'measured',brittleTau:110}];
function cp(type,data,extra={}){
 const v=validateMaterial(data);assert.ok(v.ok,JSON.stringify(v.errors));
 return {...defaults(type),mat:'custom-test',material:v.model,E:v.model.E,nu:v.model.nu,...extra};
}
for(const data of samples)for(const type of ['tension','compression','shear','torsion','bending','buckling']){
 const p=cp(type,data);const lim=limits(type,p);
 assert.ok(lim.max>0&&lim.elastic>0&&lim.max>=lim.elastic);
 for(let i=0;i<=100;i++){
  const drive=toDrive(type,p,i/100);approx(toProgress(type,p,drive),i/100);
  const r=compute(type,p,drive);
  for(const [key,val] of Object.entries(r))if(typeof val==='number')assert.ok(Number.isFinite(val),type+' '+data.kind+' '+key);
  if(i===0)assert.ok(!r.failed&&!r.plastic&&r.stress===0);
 }
 const end=compute(type,p,lim.max);
 const shouldBreak=data.kind==='brittle'&&['tension','compression','shear','torsion'].includes(type)||data.kind==='ductile'&&(type==='tension'||data.shearData&&['shear','torsion'].includes(type));
 assert.equal(end.failed,!!shouldBreak,data.kind+' '+type);
 if(!shouldBreak){assert.ok(end.stress>0);assert.ok(!end.failed)}
 else {assert.equal(end.stress,0);assert.ok(end.preStress>0)}
 if(data.kind==='elastic')assert.equal(end.plastic,false);
}
let custom=cp('tension',ductile);
approx(compute('tension',custom,ductile.fy/custom.E).sigma,ductile.fy);
approx(compute('tension',custom,ductile.peakStrain/100).sigma,ductile.fu);
approx(compute('tension',custom,ductile.fractureStrain/100).preStress,ductile.fractureStress);
custom=cp('torsion',ductile);approx(compute('torsion',custom,limits('torsion',custom).max).tau,ductile.fy/Math.sqrt(3));
custom=cp('torsion',brittle);approx(compute('torsion',custom,limits('torsion',custom).max).preStress,Math.min(brittle.fu,brittle.fc));
custom=cp('torsion',{...brittle,brittleShear:'measured',brittleTau:110});approx(compute('torsion',custom,limits('torsion',custom).max).preStress,110);
for(const shape of Object.keys(beamShapes))for(const support of ['simple','cantilever'])for(const data of [{...brittle,fu:90,fc:450},{...brittle,fu:450,fc:90},ductile,elastic]){
 const p=cp('bending',data,{shape,support});const r=compute('bending',p,limits('bending',p).max);
 const ft=data.kind==='brittle'?data.fu:data.kind==='ductile'?data.fy:p.E*p.material.elasticLimit;
 const fc=data.kind==='brittle'?data.fc:ft;
 for(const sigma of [r.sigmaTop,r.sigmaBottom])assert.ok(sigma<=ft+1e-6&&sigma>=-fc-1e-6);
 assert.ok(Math.abs(r.delta)<=.025*p.L+1e-8);
}
const stored=new Map();const storage={getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)};
saveMaterialLibrary(storage,[{id:'custom-good',data:ductile}]);assert.equal(loadMaterialLibrary(storage)[0].id,'custom-good');
assert.throws(()=>saveMaterialLibrary(storage,[{id:'custom-bad',data:{...ductile,nu:1}}]));
storage.setItem(MATERIAL_LIBRARY_KEY,JSON.stringify([{id:'custom-bad',data:{...ductile,nu:1}},{id:'custom-good',data:elastic}]));
assert.equal(loadMaterialLibrary(storage).length,1);assert.equal(loadMaterialLibrary(storage)[0].data.kind,'elastic');
console.log('PASS: V1.7 validation, 6 custom definitions × 6 experiments × 101 loading points, failure/elastic limits, asymmetric bending caps, persistence and corrupt-data rejection.');

// V1.8: independently check principal stress, equivalent stresses and material / geometry caps.
import {combinedValues,principalStress} from './dist/combined.mjs';
import {stressScale,niceAxis,beamShear,beamMoment} from './dist/physics.mjs';
import {materialBackup,mergeMaterialBackup} from './dist/materials.mjs';
const stress=principalStress(80,60,.3);
approx(stress.s1,40+Math.hypot(40,60));approx(stress.s3,40-Math.hypot(40,60));approx(stress.s2,0);
approx(stress.theory3,2*Math.hypot(40,60));approx(stress.theory4,Math.sqrt(80**2+3*60**2));approx(stress.theory2,stress.s1-.3*stress.s3);
for(const [axial,moment,twist] of [[3,0,15],[0,15,10],[5,-10,-20],[0,0,15],[0,10,0],[3,0,0],[0,0,0],[100,500,500]]) {
 for(const mat of ['steel','iron'])for(const probe of ['critical','top','bottom','center']){
  const p={...defaults('combined'),mat,E:materials[mat].E,nu:materials[mat].nu,axial,moment,twist,probe};
  const lim=limits('combined',p);assert.ok(lim.max>0&&lim.max<=1);
  for(let i=0;i<=100;i++){
   const f=i/100*lim.max,r=compute('combined',p,f),v=combinedValues(p,f);
   approx(r.N,f*axial*1000);approx(r.M,f*moment*1000);approx(r.T,f*twist*1000);
   approx(r.top.sigma,r.N/r.A-r.M*(p.d/2)/r.I);approx(r.bottom.sigma,r.N/r.A+r.M*(p.d/2)/r.I);
   approx(r.angle,r.T*p.L/(G(p)*J(p)));approx(r.deflection,r.M*p.L**2/(2*p.E*r.I));
   approx(r.selected.theory4,Math.sqrt(r.selected.sigma**2+3*r.selected.tau**2));
   assert.ok(!r.failed&&!r.plastic);assert.ok(Math.abs(v.slope)<=.05+1e-9);
   if(mat==='steel')assert.ok(r.stress<=235+1e-8);
   else for(const q of [r.top,r.bottom]){assert.ok(q.s1<=180+1e-8);assert.ok(-q.s3<=650+1e-8);}
  }
 }
}
for(const data of samples){const p=cp('combined',data,{axial:100,moment:500,twist:-500}),lim=limits('combined',p),r=compute('combined',p,1);assert.ok(lim.max>0&&lim.max<=1);assert.equal(r.failed,false);approx(r.drive,lim.max);assert.ok(Number.isFinite(r.selected.theory4));}
for(const val of [.000001,.00037,.042,2.2,347.16,1e8]){const a=niceAxis(val);assert.ok(a.max>=val*(1-1e-9));assert.ok(a.ticks.length>=2&&a.ticks.length<=6);}
const stp=defaults('torsion');approx(stressScale('torsion',stp,compute('torsion',stp,0.0001)),235/Math.sqrt(3));approx(stressScale('torsion',stp,compute('torsion',stp,0.0002)),235/Math.sqrt(3));
const bp=defaults('bending');approx(beamShear(bp,1000,bp.L/2-.1),500);approx(beamShear(bp,1000,bp.L/2+.1),-500);approx(beamMoment(bp,1000,bp.L/2),1000*bp.L/4);
const bkp=materialBackup([{id:'custom-1',data:elastic}]);const result=mergeMaterialBackup([],bkp,()=> 'custom-2');assert.equal(result.added,1);assert.equal(mergeMaterialBackup(result.entries,bkp,()=> 'custom-3').skipped,1);
assert.throws(()=>mergeMaterialBackup(result.entries,{...bkp,materials:[{data:{...elastic,nu:.5}}]},()=> 'custom-3'));
console.log('PASS: combined 8 load cases × 2 presets × 4 probes × 101 points; 6 custom models; strength theory, displacement, sign, fixed scale, nice ticks, beam jumps, JSON atomic validation.');

// V1.9: movable point force — equilibrium, continuity, boundaries, extrema, all beam sections.
import {beamLoadX,beamReactions,beamMaxLocations,beamPointSlope,beamSpatialPoints} from './dist/beam-load.mjs';
import {combinedCases,applyCombinedCase} from './dist/combined.mjs';
const off={...defaults('bending'),L:500,loadPos:25,support:'simple'};
const offR=compute('bending',off,100);
approx(offR.loadX,125);approx(offR.reactions.left,75);approx(offR.reactions.right,25);approx(offR.M,9375);
let beamCases=0;
for(const support of ['simple','cantilever'])for(const pos of [1,10,25,50,75,90,99,...(support==='cantilever'?[100]:[])])for(const shape of Object.keys(beamShapes))for(const mat of ['steel','iron']){
 const p={...base,L:500,support,shape,loadPos:pos,mat,E:materials[mat].E,nu:materials[mat].nu};
 const sc=beamSection(p),F=limits('bending',p).max,a=beamLoadX(p),b=p.L-a;
 const R=beamReactions(p,F),m=beamMaxLocations(p),r=compute('bending',p,F);
 approx(R.left+R.right,F);approx(R.right*p.L+R.fixedMoment,F*a);
 approx(beamShear(p,F,a,'left')-beamShear(p,F,a,'right'),F);
 approx(beamDeflection(p,F,0,sc.I),0);
 approx(r.M,beamMoment(p,F,m.momentX));approx(r.delta,beamDeflection(p,F,m.deflectionX,sc.I));
 if(support==='simple'){
  approx(beamDeflection(p,F,p.L,sc.I),0);
  approx(beamPointSlope(p,F,m.deflectionX,sc.I),0);approx(r.M,F*a*b/p.L);
 }else{
  approx(beamPointSlope(p,F,0,sc.I),0);
  approx(r.M,-F*a);approx(r.delta,-F*a*a*(3*p.L-a)/(6*p.E*sc.I));
 }
 for(let i=0;i<=100;i++){let x=p.L*i/100;assert.ok(Math.abs(beamDeflection(p,F,x,sc.I))<=Math.abs(r.delta)+1e-8);assert.ok(Math.abs(beamMoment(p,F,x))<=Math.abs(r.M)+1e-7);}
 assert.ok(Math.abs(r.delta)<=.025*p.L+1e-8);
 const d=1e-5;approx(beamDeflection(p,F,a-d,sc.I),beamDeflection(p,F,Math.min(p.L,a+d),sc.I),1e-5);
 approx(beamPointSlope(p,F,a-d,sc.I),beamPointSlope(p,F,Math.min(p.L,a+d),sc.I),1e-4);
 const pts=beamSpatialPoints(p,F,'shear');assert.equal(pts[1][0],pts[2][0]);approx(pts[1][1]-pts[2][1],F);
 beamCases++;
}
for(const mat of ['steel','iron'])for(const id of Object.keys(combinedCases)){
 const p=applyCombinedCase({...defaults('combined'),mat,E:materials[mat].E,nu:materials[mat].nu},id);
 if(id==='custom')Object.assign(p,{axial:-30,moment:-20,twist:-25});
 const cap=limits('combined',p),r=compute('combined',p,1);
 approx(r.drive,cap.max);assert.equal(Math.sign(r.N),Math.sign(p.axial));assert.equal(Math.sign(r.delta),Math.sign(p.axial));
 approx(r.N,p.axial*1000*r.drive);approx(r.M,p.moment*1000*r.drive);approx(r.T,p.twist*1000*r.drive);
 assert.ok(r.compressionRatio<=.1+1e-10);
 assert.ok(!r.failed&&!r.plastic);
}
const slender=applyCombinedCase({...defaults('combined'),d:5,L:400},'compression-bend');
Object.assign(slender,{axial:-100,moment:0});
const slenderR=compute('combined',slender,1);approx(slenderR.compressionRatio,.1);assert.ok(slenderR.delta<0);
console.log('PASS: V1.9 '+beamCases+' beam cases, static equilibrium, load jumps, boundary conditions, displacement and moment extrema; 8 combination presets × 2 materials, signed loading, compression applicability limit.');

// V2.0 explicit custom loading: an unchecked component is exactly zero, not a preset value.
import {validateCustomLoads,customLoadDraft} from './dist/combined.mjs';
const customZero=applyCombinedCase({...defaults('combined')},'custom');assert.deepEqual([customZero.axial,customZero.moment,customZero.twist],[0,0,0]);
assert.equal(validateCustomLoads(customLoadDraft()).ok,false);
const customInput=validateCustomLoads({axial:{direction:-1,magnitude:'2.5'},moment:{direction:0,magnitude:999},twist:{direction:1,magnitude:12}});
assert.deepEqual(customInput,{ok:true,loads:{axial:-2.5,moment:0,twist:12}});
assert.equal(validateCustomLoads({axial:{direction:1,magnitude:''}}).ok,false);
assert.equal(validateCustomLoads({moment:{direction:1,magnitude:-2}}).ok,false);
assert.equal(validateCustomLoads({twist:{direction:-1,magnitude:5001}}).ok,false);
const customLoaded=applyCombinedCase({...defaults('combined')},'custom',customInput.loads);
const loaded=compute('combined',customLoaded,.3);
approx(loaded.N,-750);approx(loaded.M,0);approx(loaded.T,3600);assert.ok(loaded.delta<0);
console.log('PASS: explicit custom load definition, zero inactive components, direction, magnitude bounds, signed calculation.');

// General beam stiffness method: independent closed-form cases, jumps and releases.
import {exampleBeam,beamExamples,solveGeneralBeam} from './dist/general-beam.mjs';
const general=(components,L=6)=>({L,E:206,I:8000,components:components.map((c,i)=>({...c,id:i+1}))});
const supp=[{kind:'pin',x:0},{kind:'roller',x:6}];
let g=solveGeneralBeam(general([...supp,{kind:'point',x:2,value:12}]));
approx(g.reactions[0].R,8);approx(g.reactions[1].R,4);approx(g.extrema.M.M,16);
approx(g.probe(2).left.V,8);approx(g.probe(2).right.V,-4);approx(g.probe(2).left.M,g.probe(2).right.M);
approx(g.probe(0).right.w,0);approx(g.probe(6).left.w,0);
g=solveGeneralBeam(exampleBeam('uniform'));
approx(g.extrema.M.M,4*6**2/8);approx(g.extrema.w.w,-5*4*6**4/(384*g.EI));
g=solveGeneralBeam(general([{kind:'fixed',x:0},{kind:'udl',x:0,end:6,value:4}]));
approx(g.reactions[0].R,24);approx(g.reactions[0].C,72);approx(g.probe(6).left.w,-4*6**4/(8*g.EI));approx(g.probe(6).left.M,0);
g=solveGeneralBeam(general([{kind:'fixed',x:0},{kind:'couple',x:6,value:20}]));
approx(g.reactions[0].C,-20);approx(g.probe(3).right.M,20);approx(g.probe(6).left.w,20*6**2/(2*g.EI));approx(g.maxM??g.extrema.M.M,20);
g=solveGeneralBeam(general([...supp,{kind:'couple',x:3,value:12}]));
approx(g.reactions[0].R,2);approx(g.reactions[1].R,-2);approx(g.probe(3).right.M-g.probe(3).left.M,-12);
g=solveGeneralBeam(exampleBeam('continuous'));approx(g.reactions[0].R,7.5);approx(g.reactions[1].R,25);approx(g.reactions[2].R,7.5);approx(g.probe(4).left.M,-10);approx(g.probe(4).right.M,-10);
g=solveGeneralBeam(exampleBeam('gerber'));approx(g.probe(4).left.M,0,1e-8);approx(g.probe(4).right.M,0,1e-8);approx(g.probe(4).left.w,g.probe(4).right.w);assert.ok(Math.abs(g.probe(4).left.slope-g.probe(4).right.slope)>.00001);
assert.throws(()=>solveGeneralBeam(general([{kind:'point',x:3,value:12}])),/支座/);
assert.throws(()=>solveGeneralBeam(general([{kind:'pin',x:0},{kind:'point',x:3,value:12}])),/不稳定|约束|机构/);
assert.throws(()=>solveGeneralBeam(general([...supp,{kind:'hinge',x:3},{kind:'point',x:1,value:5}])),/不稳定|约束|机构/);
assert.throws(()=>solveGeneralBeam(general([{kind:'fixed',x:0},{kind:'pin',x:0}])),/同一位置/);
assert.throws(()=>solveGeneralBeam(general([{kind:'fixed',x:0},{kind:'hinge',x:3},{kind:'roller',x:6},{kind:'couple',x:3,value:4}])),/内铰/);
assert.throws(()=>solveGeneralBeam(general([...supp,{kind:'udl',x:4,end:3,value:6}])),/终点/);
// Superpose distributed + point + couple, verify exact internal equilibrium and displacement continuity.
for(const name of Object.keys(beamExamples))for(let n=1;n<=10;n++){
 const mod=exampleBeam(name);
 const x=n*.07*mod.L;if(!mod.components.some(c=>c.kind==='hinge'&&Math.abs(c.x-x)<1e-6))mod.components.push({id:90,kind:'couple',x,value:-7.5+n});
 mod.components.push({id:91,kind:'point',x:mod.L*.13,value:n-5});
 mod.components.push({id:92,kind:'udl',x:mod.L*.22,end:mod.L*.48,value:3-n});
 const r=solveGeneralBeam(mod);assert.ok(Math.abs(r.eqF)<1e-6);assert.ok(Math.abs(r.eqM)<1e-6);
 for(const el of r.elements)for(const frac of [.1,.3,.7,.9]){
  const pos=el.a+frac*el.l,h=el.l*1e-4,Lval=r.probe(pos-h).right,Rval=r.probe(pos+h).right,Cval=r.probe(pos).right;
  approx((Rval.M-Lval.M)/(2*h),Cval.V,1e-4);
  approx((Rval.V-Lval.V)/(2*h),-el.q-el.qSlope*(pos-el.a),1e-4);
 }
 for(const hinge of mod.components.filter(c=>c.kind==='hinge')){const at=r.probe(hinge.x);approx(at.left.M,0,1e-7);approx(at.right.M,0,1e-7);approx(at.left.w,at.right.w)}
}
console.log('PASS: general beam analytic point/UDL/couple, cantilever, continuous and internal hinge; '+Object.keys(beamExamples).length*10+' mixed load cases, equilibrium, V/M derivatives, hinge release, mechanism and invalid input rejection.');

// V2.0.1: a newly placed/edited support supersedes another at the same coordinate.
import {placeBeamComponent} from './dist/general-beam.mjs';
for(const oldKind of ['pin','roller','fixed'])for(const newKind of ['pin','roller','fixed']){
 const initial=[{id:1,kind:oldKind,x:0},{id:2,kind:'roller',x:6},{id:3,kind:'point',x:0,value:5},{id:4,kind:'udl',x:0,end:6,value:2}];
 const newPart={id:5,kind:newKind,x:0};
 const replaced=placeBeamComponent(initial,newPart,6);
 assert.equal(replaced.replaced.length,1);assert.equal(replaced.replaced[0].id,1);
 assert.deepEqual(replaced.components.map(c=>c.id),[5,2,3,4]);assert.equal(replaced.components[0].kind,newKind);
 assert.equal(initial.length,4);assert.equal(initial[0].kind,oldKind);
 const res=solveGeneralBeam({L:6,E:206,I:8000,components:replaced.components});
 assert.ok(Math.abs(res.eqF)<1e-6);assert.ok(Math.abs(res.eqM)<1e-6);
}
const sourceBeam=exampleBeam();
const converted=placeBeamComponent(sourceBeam.components,{id:4,kind:'fixed',x:0},6);
const propped=solveGeneralBeam({...sourceBeam,components:converted.components});
approx(propped.reactions.find(r=>r.id===4).R,8.25);approx(propped.reactions.find(r=>r.id===4).C,13.5);
approx(propped.reactions.find(r=>r.id===2).R,3.75);assert.equal(converted.components.length,3);
const moveStart=[{id:1,kind:'pin',x:0},{id:2,kind:'roller',x:3},{id:3,kind:'fixed',x:6},{id:4,kind:'point',x:3,value:12}];
const intermediate=placeBeamComponent(moveStart,{id:1,kind:'pin',x:3},6);
assert.deepEqual(intermediate.components.map(c=>c.id),[1,3,4]);
const released=placeBeamComponent(moveStart,{id:1,kind:'pin',x:4},6);
assert.deepEqual(released.components.map(c=>c.id),[1,2,3,4]); // crossing a support does not delete it
const addLoad=placeBeamComponent(moveStart,{id:5,kind:'point',x:0,value:10},6);
assert.equal(addLoad.replaced.length,0);assert.equal(addLoad.components.length,5);
const hingeSupport=placeBeamComponent([{id:1,kind:'hinge',x:3},{id:2,kind:'roller',x:3}],{id:3,kind:'pin',x:3},6);
assert.deepEqual(hingeSupport.components.map(c=>c.kind),['hinge','pin']);
console.log('PASS: support replacement across 9 pairings, same-position loads preserved, fixed/roller reaction check, movement preview immutability, inner hinge preservation.');

// V2.1 directional constraints, axial response, intermediate support vs internal hinge.
for(const kind of ['link','roller'])for(const angle of [15,30,45,60,90,120,135,150,165]){
 const r=solveGeneralBeam(general([{kind:'pin',x:0},{kind,x:6,angle},{kind:'point',x:3,value:12}]));
 const rad=angle*Math.PI/180,H=6*Math.cos(rad)/Math.sin(rad);
 approx(r.reactions[0].R,6);approx(r.reactions[1].R,6);approx(r.reactions[1].Rx,H);
 approx(r.reactions[1].S,6/Math.sin(rad));approx(r.reactions[0].Rx,-H);
 approx(r.probe(3).left.N,H);approx(r.probe(6).left.u,H*6/r.EA);
 const p=r.probe(6).left;approx(p.u*Math.cos(rad)+p.w*Math.sin(rad),0,1e-7);
 approx(r.eqX,0);approx(r.eqF,0);approx(r.eqM,0);
}
let guided=solveGeneralBeam(general([{kind:'pin',x:0},{kind:'guide',x:6},{kind:'point',x:3,value:12}]));
approx(guided.reactions[0].R,3.75);approx(guided.reactions[1].R,8.25);approx(guided.reactions[1].C,-13.5);approx(guided.probe(6).left.slope,0);
let horizontal=solveGeneralBeam(general([{kind:'link',x:0,angle:0},{kind:'roller',x:2},{kind:'roller',x:6},{kind:'point',x:3,value:12}]));
approx(horizontal.reactions[0].R,0);approx(horizontal.reactions[0].Rx,0);approx(horizontal.reactions[1].R,9);approx(horizontal.reactions[2].R,3);
assert.throws(()=>solveGeneralBeam(general([{kind:'pin',x:0},{kind:'link',x:6,angle:0},{kind:'point',x:3,value:12}])),/不稳定|机构|约束/);
assert.throws(()=>solveGeneralBeam(general([{kind:'pin',x:0},{kind:'link',x:6,angle:181}])),/方向/);
assert.throws(()=>solveGeneralBeam(general([{kind:'pin',x:0},{kind:'guide',x:3},{kind:'hinge',x:3}])),/内铰/);
const straight=solveGeneralBeam(exampleBeam('continuous'));
const atSupport=straight.probe(4);approx(atSupport.left.M,-10);approx(atSupport.right.M,-10);approx(atSupport.left.slope,atSupport.right.slope);
const releasedMid=exampleBeam('continuous');releasedMid.components.push({kind:'hinge',x:4,id:99});const hingedMid=solveGeneralBeam(releasedMid);
approx(hingedMid.probe(4).left.M,0);approx(hingedMid.probe(4).right.M,0);
for(const oldKind of ['pin','roller','fixed','link','guide'])for(const newKind of ['pin','roller','fixed','link','guide']){
 const old=[{kind:oldKind,id:1,x:2},{kind:'point',id:2,x:2,value:5}];
 assert.deepEqual(placeBeamComponent(old,{kind:newKind,id:3,x:2},6).components.map(c=>c.id),[3,2]);
}
console.log('PASS: 18 inclined link/roller cases, horizontal-only constraint, guide, axial force, equilibrium, continuity vs hinge, 25 support replacement combinations.');
