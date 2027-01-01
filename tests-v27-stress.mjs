import test from 'node:test';
import assert from 'node:assert/strict';
import {properties as calc,standard,defaults,shapes,schema,edges} from './dist/section-geometry.mjs';
import {field,resolveLoads} from './dist/section-stress.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<2e-6+1e-10*Math.abs(b),a+' ≠ '+b);
const geom=k=>calc(standard(k,defaults));
function integrate(q,fn){
 let value=0;
 for(const p of q.parts){
  if(p.r){
   for(const s of [1,-1])for(const i of [0,1]){
    const x=[p.z,p.y];x[i]+=p.r*s/Math.SQRT2;value+=fn(x)*Math.PI*p.r**2*p.sign/4;
   }
  }else for(const [a,b] of edges(p)){
   const c=p.vertices[0],area=((a[0]-c[0])*(b[1]-c[1])-(b[0]-c[0])*(a[1]-c[1]))/2;
   for(const [v,w] of [[a,b],[a,c],[b,c]])value+=p.sign*area*fn([(v[0]+w[0])/2,(v[1]+w[1])/2])/3;
  }
 }
 return value;
}
function check(q,p){
 const {sigma,f}=field(q,p);
 close(integrate(q,sigma),f.N*1000);
 close(integrate(q,x=>(x[0]-q.cz)*sigma(x)),f.My*1e6);
 close(-integrate(q,x=>(x[1]-q.cy)*sigma(x)),f.Mz*1e6);
}
for(const k of Object.keys(shapes))test('独立求积平衡 '+k,()=>{
 for(const p of [{N:15},{N:-12},{My:-1.5},{Mz:2},{My:2.3,Mz:-4,N:10},{mode:'eccentric',N:-10,ey:12,ez:4},{mode:'resultant',N:13,M:3,angle:35}])check(geom(k),p);
});
test('旋转斜三角形反向积分',()=>check(calc(schema([{id:'tri',type:'triangle',width:40,height:30,skew:12,rotation:36,operation:'add',z:0,y:0}])),{N:20,My:3,Mz:-5}));
for(const N of [-20,30])test('偏心力符号和互斥 '+N,()=>{
 for(const [ey,ez] of [[0,0],[10,0],[0,-20],[12,8]]){
  const f=resolveLoads({N,ey,ez,mode:'eccentric',My:100,Mz:999});
  close(f.My,N*ez/1000);close(f.Mz,-N*ey/1000);
 }
});
test('合弯矩方向',()=>{const f=resolveLoads({mode:'resultant',M:2,angle:120});close(f.My,-1);close(f.Mz,Math.sqrt(3))});
test('平面正弯矩上压下拉',()=>{const q=geom('rect');close(field(q,{Mz:1}).sigma([0,150]),-1e6*6/100/150**2)});

import {analyze} from './dist/section-stress.mjs';
import {planeStress} from './dist/stress-state.mjs';
import {combinedValues} from './dist/combined.mjs';
test('均匀拉压和零场',()=>{
 for(const N of [10,-10,0]){
 const r=analyze(geom('rect'),{N});close(r.min.sigma,N/15);close(r.max.sigma,N/15);assert.equal(r.neutral.segments.length,0);
 }
});
test('中性轴跨孔裁剪与观察点',()=>{
 for(const k of ['tube','walls','box']){
 const q=geom(k),r=analyze(q,{My:3,Mz:1});
 assert.equal(r.neutral.segments.length,2);for(const x of r.neutral.segments.flat())close(r.sigma(x),0);
 assert.throws(()=>r.at([q.cz,q.cy]));
 }
});
test('偏移、外侧与反向',()=>{
 for(const [ey,inside] of [[1,false],[50,true],[-60,true]]){
 const r=analyze(geom('rect'),{mode:'eccentric',N:-10,ey});
 assert.equal(r.neutral.segments.length,+inside);
 if(inside)close(r.neutral.segments[0][0][1],75-150**2/(12*ey));
 }
});
test('双向弯曲矩形对角与应力极值',()=>{
 const q=geom('rect'),r=analyze(q,{My:2,Mz:1});
 assert.deepEqual(r.max.x,[50,0]);assert.deepEqual(r.min.x,[-50,150]);close(r.max.sigma,2e6/q.Wright+1e6/q.Wbottom);
});
test('圆轴弯扭和旧实验的上缘一致',()=>{
 const r=analyze(geom('circle'),{N:10,T:-.8,Mz:1}),s=r.at([0,90]),old=combinedValues({d:90,axial:10,twist:-800,moment:1000,nu:.3,E:206000,L:100});
 for(const k of ['sigma','tau','theory4'])close(s[k],old.top[k]);
 close(s.tauXZ,s.tau);close(s.tauXY,0);
});
test('圆管解析极值、切向应力和莫尔圆',()=>{
 const q=geom('tube'),r=analyze(q,{N:-50,T:.3,My:3,Mz:4,nu:.28}),s=r.at([27,81]);
 close(r.max.sigma,-50000/q.A+5e6*45/q.Iz);close(s.tau,.3e6*45/q.polar);
 close(Math.hypot(s.tauXY,s.tauXZ),s.tau);
 const m=planeStress(s.seed.sx,0,s.seed.tau,0,.28);
 for(const k of ['s1','s2','s3','theory2','theory3','theory4','tauMaxInPlane','tauMax3D'])close(s[k],m[k]);
 close(s.theory4,Math.hypot(s.sigma,Math.sqrt(3)*s.tau));
 assert.equal(r.critical.theory4,r.min);assert.equal(r.critical.theory1,r.max);
});
test('材料适用性',()=>{
 for(const [kind,ratio] of [['ductile',1],['brittle',.5],['elastic',null]])assert.equal(analyze(geom('rect'),{kind,N:-1500,ft:100,fc:200}).ratio,ratio);
});
test('拒绝非圆扭转、分离区域、错误材料或病态矩阵',()=>{
 const q=geom('angle');for(const p of [{T:2},{nu:.5},{ft:0},{N:NaN}])assert.throws(()=>analyze(q,p));
 for(const v of [{connected:false},{D:0}])assert.throws(()=>analyze({...q,...v},{}));
});

import {readFileSync} from 'node:fs';
test('独立参考文件 22 个几何工况与 18 个轴力偏心组合',()=>{
 const {results,stress}=JSON.parse(readFileSync(new URL('./docs/references-v27.json',import.meta.url)));
 const base={id:'a',type:'rectangle',width:60,height:20,z:75,y:-25,operation:'add',rotation:0};
 assert.equal(Object.keys(results).length,22);assert.equal(stress.length,18);
 for(const [k,ref] of Object.entries(results)){
  const q=k in shapes?geom(k):k.startsWith('60x20')?calc(schema([{...base,rotation:+k.split('@')[1]}])):
  k==='rightTriangle'?calc(schema([{...base,type:'triangle'}])):calc(schema([base,{id:'h',operation:'subtract',type:'circle',radius:5,z:80,y:-22}]));
  for(const prop of ['A','cy','cz','Iz','Iy','Izy'])close(q[prop],ref[prop]);
  close(q.principalMax,ref.I1);close(q.principalMin,ref.I2);
 }
 for(const {N,ey,ez,My,Mz,minimum,maximum} of stress){
  const r=analyze(geom('rect'),{N,ey,ez,mode:'eccentric'});
  close(r.f.My,My);close(r.f.Mz,Mz);close(r.max.sigma,maximum);close(r.min.sigma,minimum);
 }
});
