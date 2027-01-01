import test from 'node:test';
import assert from 'node:assert/strict';
import {properties,standard,defaults,material,schema} from './dist/section-geometry.mjs';
import {analyze} from './dist/section-stress.mjs';
import {planeStress} from './dist/stress-state.mjs';
const eq=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<=t*Math.max(1e-24,Math.abs(b)),a+' ≠ '+b);
test('S01 极薄与微小矩形主值',()=>{
 for(const [b,h] of [[8000,.01],[.01,999],[.01,.02],[100000,300]]){
  for(const rotation of [0,30,45,90]){
   const m=standard('rect',{b,h});m.parts[0].rotation=rotation;
   const q=properties(m);
   eq(q.principalMin,b*h*Math.min(b,h)**2/12);
   eq(q.principalMax,b*h*Math.max(b,h)**2/12);
  }
 }
});
test('S02 远离原点同心薄壁圆管',()=>{
 const m=standard('tube',{D:100000,t:.01});
 for(const p of m.parts)p.y=p.z=900000;
 const q=properties(m);assert.equal(q.cy,900000);assert.equal(q.cz,900000);assert.equal(q.Izy,0);
 const r=m.parts[0].radius,t=m.parts[1].radius;
 eq(q.A,Math.PI*(r-t)*(r+t));eq(q.Iz,q.A*(r*r+t*t)/4);
});
test('S03 反向内力、材料边界与中性轴',()=>{
 for(const k of ['angle','walls','asymI','offT','tube','cross']){
  const q=properties(standard(k,defaults)),p=analyze(q,{N:20,My:4,Mz:3}),r=analyze(q,{N:-20,My:-4,Mz:-3});
  eq(p.max.sigma,-r.min.sigma);eq(p.min.sigma,-r.max.sigma);
  for(const v of Object.values(p.critical))assert.ok(material(q,v.x));
  for(const [a,b] of p.neutral.segments){
   assert.ok(material(q,a.map((x,i)=>(x+b[i])/2)));
   for(const x of [a,b])assert.ok(Math.abs(p.sigma(x))<1e-8);
  }
 }
});
test('S04 负泊松比与平面应力同解，圆管边界扫描',()=>{
 const q=properties(standard('tube',defaults));
 for(const nu of [-.99,-.25,0,.45]){
  const s=analyze(q,{N:-20,My:1,Mz:2,T:-1,nu});
  for(let i=0;i<360;i++){
   const t=i*Math.PI/180,v=s.at([45*Math.cos(t),45+45*Math.sin(t)]);
   const p=planeStress(v.sigma,0,v.tau,0,nu);
   eq(p.theory2,v.theory2);assert.ok(v.theory2<=s.critical.theory2.theory2+1e-10);
   assert.equal(v.seed.nu,nu);
  }
 }
 for(const nu of [-1,.5])assert.throws(()=>analyze(q,{nu}));
});
test('S05 斜三角形原点积分',()=>{
 const m=schema([{type:'triangle',id:'t',operation:'add',z:100,y:-60,width:9,height:8,skew:3,rotation:0}]);
 const q=properties(m);eq(q.A,36);eq(q.cz,104);eq(q.cy,-60+8/3);
 eq(q.Iz,36*64/18);eq(q.Iy,36*(81-27+9)/18);eq(q.Izy,36*8*(6-9)/36);
});
