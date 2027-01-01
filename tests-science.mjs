import test from 'node:test';
import assert from 'node:assert/strict';
import {compute,defaults,limits,chartPoint,shearStress,experiments} from './dist/physics.mjs';
import {renderPrinciple} from './dist/notation.mjs';
import {responseCurve,tracedCurve} from './dist/response-curve.mjs';
import {exampleMaterial,validateMaterial} from './dist/materials.mjs';
import {planeStress} from './dist/stress-state.mjs';
import {beamSection} from './dist/sections.mjs';
import {formatNumber} from './dist/numbers.mjs';
import {beamPointMoment,beamPointShear} from './dist/beam-load.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<=2e-13*Math.max(Math.abs(b),1e-12),a+' vs '+b);
const sample=(kind,extra={})=>{
 const m=validateMaterial({...exampleMaterial(kind),...extra});
 assert.ok(m.ok,JSON.stringify(m.errors));
 return {...defaults('tension'),mat:'custom',material:m.model,E:m.model.E,nu:m.model.nu};
};

test('Equal geometry and strain magnitude: signed load, elongation, Poisson effect, plot',()=>{
 const p={...defaults('tension'),d:12,L:24,E:206000,nu:.30};
 for(const sign of [1,-1]){
  const type=sign>0?'tension':'compression',r=compute(type,p,.0009);
  close(r.N,sign*185.4*36*Math.PI);close(r.sigma,sign*185.4);
  close(r.delta,sign*.0216);close(r.lateral,-sign*.00027);
  close(r.N/(36*Math.PI),r.sigma);close(r.delta/24,r.eps);
  close(chartPoint(type,p,r)[0],sign*.09);close(chartPoint(type,p,r)[1],r.sigma);
  const el={dataset:{}};
  renderPrinciple(el,type);
  assert.match(el.innerHTML,/<mfrac><mi>N<\/mi><msub><mi>A/);
  assert.doesNotMatch(el.innerHTML,/−<\/mo><mfrac>/);
  assert.match(experiments[type].formula,/σ = N\/A₀.*ε = ΔL\/L₀/);
 }
 const pNeg=sample('elastic',{nu:-.25});
 close(compute('compression',pNeg,.0009).lateral,-.000225);
});
test('Compression failure retains the signed limiting stress on the same abscissa',()=>{
 const p={...defaults('compression'),mat:'iron',E:100000,nu:.25};
 const r=compute('compression',p,.0065);
 assert.equal(r.N,0);assert.equal(r.sigma,0);
 close(r.beforeFailure.sigma,-650);close(r.beforeFailure.N,-650*36*Math.PI);
 assert.deepEqual(responseCurve('compression',p,1).points.slice(-2),[[-.65,-650],[-.65,0]]);
});
test('Tensile material knots survive a single uniform interval and a one-step load',()=>{
 const p=defaults('tension'),c=responseCurve('tension',p,1);
 assert.deepEqual(c.features.map(e=>e.drive),[235/206000,.025,.16,.26,.26]);
 assert.deepEqual(c.features.map(e=>e.xy[1]),[235,235,410,300,0]);
 assert.deepEqual(tracedCurve([{drive:0,xy:[0,0]},{drive:.26,xy:[26,300]},{drive:.26,xy:[26,0]}],c),c.points);
 assert.equal(compute('tension',p,235/206000).stage,'屈服点');
 assert.deepEqual(responseCurve('compression',p,1).features.map(e=>e.drive),[235/206000,.025,.32]);
});
test('Only user-provided knots on custom curves, no fictitious yield or necking',()=>{
 const elastic=sample('elastic'),ductile=sample('ductile'),brittle=sample('brittle');
 for(const t of ['tension','compression','torsion','shear']){
  const c=responseCurve(t,elastic,1);
  assert.equal(c.points.length,2);assert.doesNotMatch(c.features[0].label,/屈服|断裂|颈缩/);
  assert.equal(responseCurve(t,brittle,1).points.length,3);
 }
 assert.deepEqual(responseCurve('tension',ductile,1).features.map(e=>e.drive),[250/70000,.08,.15,.15]);
 for(const t of ['compression','shear','torsion'])assert.equal(responseCurve(t,ductile,1).features.length,1);
});
test('Solid shaft signed elastic solution and two cross-section shear planes',()=>{
 const p=defaults('torsion'),G=206000/2.6,R=6,J=Math.PI*R**4/2;
 for(const torqueSign of [1,-1]){
  const r=compute('torsion',{...p,torqueSign},.0005);
  const t=torqueSign*G*.0005*J/R;
  close(r.torque,t);close(r.angle,t*60/(G*J));close(r.gamma,torqueSign*.0005);
  close(r.tau,t*R/J);close(r.stress,Math.abs(r.tau));close(shearStress(p,r.gamma/2),r.tau/2);
  close(planeStress(0,0,r.tau).principalAngle,torqueSign*45);
 }
});
test('Torque at first yield and partial yield agrees with closed elastic-core integral',()=>{
 const p=defaults('torsion'),ty=235/Math.sqrt(3),gy=ty*2.6/206000,R=6;
 const Ty=ty*Math.PI*R**3/2;
 // Elastic core g*(rho/R) <= gy. Outside the core tau is constant.
 for(const ratio of [1,1+1e-9,1.1,2,6,.025/gy]){
  const ref=Ty*(4-ratio**-3)/3;
  for(const sign of [1,-1]){
   const t=compute('torsion',{...p,torqueSign:sign},ratio*gy).torque;
   close(t,sign*ref);
  }
 }
 const adjacent=compute('torsion',p,gy*(1+1e-9)).torque;
 assert.ok(adjacent>=Ty);
 console.log('Ty, T(gy*(1+1e-9)), reference N.mm',Ty,adjacent,Ty*(4-(1+1e-9)**-3)/3);
});
test('Signed torque symmetry on hardening and at failure; side-by-side with custom shear law',()=>{
 for(const p of [defaults('torsion'),sample('ductile',{shearData:true})]){
  const cap=limits('torsion',p).max;
  for(const f of [.001,.25,.9,1]){
   const pos=compute('torsion',p,cap*f),neg=compute('torsion',{...p,torqueSign:-1},cap*f);
   close(pos.torque,-neg.torque);close(pos.angle,-neg.angle);
   if(f===1){close(pos.preTorque,-neg.preTorque);assert.ok(pos.preTorque>0)}
  }
 }
});
test('Double shear halves mean stress for a prescribed shear force',()=>{
 const p=defaults('shear'),v=1000;
 for(const n of [1,2]){
  const tau=v/(36*Math.PI*n),r=compute('shear',{...p,planes:n},tau*2.6/206000);
  close(r.tau,tau);close(r.F,v);
 }
});
test('Cantilever moment, reaction couple, edge stresses and deflection use one sign convention',()=>{
 const p={...defaults('bending'),support:'cantilever',L:400,loadPos:75};
 const r=compute('bending',p,50);
 close(r.M,-15000);close(r.reactions.fixedMoment,15000);assert.ok(r.sigmaTop>0&&r.sigmaBottom<0&&r.delta<0);
 assert.equal(beamPointMoment(p,50,300),0);close(beamPointShear(p,50,300,'left'),50);close(beamPointShear(p,50,300,'right'),0);
});
test('Buckling load magnitude versus signed force and axial strain',()=>{
 const p=defaults('buckling'),r=compute('buckling',p,800);
 close(r.P,800);close(r.N,-800);close(r.sigma,-800/(25*Math.PI));
 close(r.delta,-800*800/(206000*25*Math.PI));
 close(r.Pcr,Math.PI**3*206000*10**4/(64*800**2));
});
test('Mohr: pure shear, repeated principal directions and real small components',()=>{
 for(const sign of [-1,1]){
  const q=planeStress(0,0,40*sign,sign*45);
  assert.equal(q.tauRot,0);close(q.sxRot,40);close(q.syRot,-40);
  close(q.theory1,40);close(q.theory2,52);close(q.theory3,80);close(q.theory4,40*Math.sqrt(3));
 }
 assert.equal(planeStress(12,12,0).principalAngle,null);
 assert.equal(planeStress(1e9,1e-12,1e-15,0).syRot,1e-12);
 assert.equal(planeStress(1e9,1e-12,0,0).b,1e-12);
 assert.equal(planeStress(1e9,1e-12,1e-15,0).tauRot,1e-15);
});
test('Combined end actions: signed moments and opposite local torsion directions',()=>{
 const p={...defaults('combined'),axial:-1,moment:3,twist:-2};
 const r=compute('combined',p,1);
 close(r.top.sigma,-1000/(36*Math.PI)-3000*6/(324*Math.PI));
 close(r.bottom.sigma,-1000/(36*Math.PI)+3000*6/(324*Math.PI));
 close(r.top.tau,-2000*6/(648*Math.PI));
 assert.ok(r.delta<0&&r.deflection>0&&r.angle<0);
});
test('Symmetric channel has zero product of inertia with noninteger flange dimensions',()=>{
 const s=beamSection({shape:'channel',b:19.2,h:44.2,tw:2.3,tf:3.6});
 assert.equal(s.cy,22.1);assert.equal(s.Izy,0);assert.equal(Math.abs(s.principalAngle),0);
});
test('Do not hide very small numbers or print a negative zero',()=>{
 assert.equal(formatNumber(-0),'0');assert.equal(formatNumber(.001),'0.001');
 assert.equal(formatNumber(-1e-12),'-1.00e-12');assert.equal(formatNumber(null),'—');
 for(const n of [1e-30,-.000045,.0042,999999999,1.2e16])assert.equal(Math.sign(Number(formatNumber(n))),Math.sign(n));
});
