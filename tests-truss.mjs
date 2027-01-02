import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,lesson,build,bar} from './dist/truss/library.mjs';
import {force,moment,support} from './dist/planar/model.mjs';
import {solve} from './dist/planar/solver.mjs';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),a+' != '+b);
const ok=m=>{const s=solve(m);assert.equal(s.status,'Success',s.message);return s};
const tr=()=>lesson('triangle'),sq=()=>lesson('mechanism');
for(const t of catalog)test(t.id+' '+t.title,()=>{
 const m=structuredClone(t.model),s=solve(m);assert.equal(s.status,t.reference.status,s.message);
 if(s.status==='Unstable'){assert.equal(s.structure.mechanisms,1);return}
 s.reactions.flatMap(r=>[r.fx,r.fy]).forEach((v,i)=>near(v,t.reference.reactions[i]));
 s.members.forEach((e,i)=>{near(e.N,t.reference.forces[i]);near(e.elasticN,t.reference.forces[i]);assert.equal(e.V,0);assert.equal(e.M,0)});
 assert.ok(!s.reactions.some(r=>'mz' in r));assert.ok(!s.nodes.some(r=>'theta' in r));
 assert.equal(s.structure.D,t.id==='redundant'?1:0);
 if(!s.structure.D){
  m.materials[0].E=null;m.sections[0].A=null;
  const q=ok(m);assert.equal(q.analysis,'equilibrium');assert.ok(q.nodes.every(n=>n.ux===null&&n.uy===null));
  q.members.forEach((e,i)=>near(e.N,t.reference.forces[i]));
 }
});
test('水平力',()=>{let m=tr();m.loads=[force('L','C',8,0)];const s=ok(m);near(s.reactions[1].fy,6);near(s.members[1].N,2*Math.sqrt(13))});
test('同点多力',()=>{let m=tr();m.loads.push(force('H','C',4,0));near(ok(m).members[0].N,6)});
test('不同点多力',()=>{let m=tr();m.loads.push(force('H','B',4,0));near(ok(m).members[0].N,8)});
test('异截面异材料能量',()=>{let m=tr();m.materials.push({id:'Al',E:70});m.sections.push({id:'S2',A:50});Object.assign(m.members[0],{section:'S2',material:'Al'});const s=ok(m);near(s.nodes[2].uy,-(16*4/350000+104*Math.sqrt(13)/2060000)/12)});
test('水平单杆轴拉',()=>{const s=ok(build([[0,0],[2,0]],'AB',[['B',12,0]]));near(s.nodes[1].ux,24/2060000);near(s.members[0].N,12)});
test('竖直轴压',()=>{const s=ok(build([[0,0],[0,3]],'AB',[['B',0,-4]],'B',0));near(s.nodes[1].uy,-12/2060000);near(s.members[0].N,-4)});
test('受力端直接加载',()=>{const m=tr();m.loads=[force('L','A',3,-5)];const s=ok(m);near(s.reactions[0].fx,-3);near(s.reactions[0].fy,5);assert.ok(s.members.every(e=>e.N===0))});
test('微力保留',()=>{let m=tr();m.loads[0].fy=-12e-18;near(ok(m).members[0].N/1e-18,4)});
test('反向精确抵消',()=>{const m=tr();m.loads.push(force('L','C',0,12));assert.ok(ok(m).members.every(e=>e.N===0))});
test('十进制抵消',()=>{const m=tr();m.loads.push(...[.1,.2,-.3].map((v,i)=>force('L'+i,'C',v,0)));near(ok(m).members[0].N,4)});
test('节点数满足计数但局部共线机构',()=>{
 const m=tr();m.nodes.push({id:'D',x:2,y:0});m.members.push(bar('AD','A','D'),bar('DB','D','B'));
 const s=solve(m);assert.equal(s.structure.D,0);assert.equal(s.status,'Unstable');assert.equal(s.structure.rigidModes,0);
});
test('交叉且不连接',()=>{const s=ok(lesson('redundant'));assert.equal(s.nodes.length,4);assert.equal(s.members.length,6)});
test('无刚度超静定拒绝',()=>{const m=lesson('redundant');m.sections[0].A=null;const s=solve(m);assert.equal(s.status,'Unsupported');assert.equal(s.structure.D,1)});
const invalid=[
 ['零长度',m=>Object.assign(m.nodes[2],{x:0,y:0})],
 ['重复杆',m=>m.members.push(bar('BA','B','A'))],['孤立节点',m=>m.nodes.push({id:'D',x:4,y:4})],
 ['错向滚动',m=>m.supports[1].normalDeg=0,'Unstable'],['支座不足',m=>m.supports.pop(),'Unstable'],
 ['零面积',m=>m.sections[0].A=0],['负模量',m=>m.materials[0].E=-1],
 ['节点力偶',m=>m.loads.push(moment('Q','C',1)),'Unsupported'],
 ['杆中作用',m=>m.loads[0].position=.5,'Unsupported'],
 ['混合模型',m=>m.members[0].type='frame2d','Unsupported'],
 ['近奇异几何',m=>m.nodes[2].y=1e-10,'Warning'],
 ['极端抵消',m=>m.loads=[1e6,1e-12,-1e6].map((v,i)=>force('L'+i,'C',v,0)),'Warning']
];
for(const [name,mutate,status='Invalid'] of invalid)test('诊断 '+name,()=>{
 const m=tr();mutate(m);const s=solve(m);assert.equal(s.status,status,s.message);assert.ok(!s.members);
});
