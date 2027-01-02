import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {example,force,member,support,empty} from './dist/planar/model.mjs';
import {solve} from './dist/planar/solver.mjs';
import {migrate,importText} from './dist/planar/migration.mjs';
import {encodeMDL,encodeBeamJSON} from './dist/beam-model.mjs';
import {exampleBeam} from './dist/general-beam.mjs';
import schema from './dist/planar/schema.mjs';
const negative=[
 ['零长',m=>Object.assign(m.nodes[1],{x:0,y:0})],
 ['负弹模',m=>m.materials[0].E=-1],['截面为零',m=>m.sections[0].A=0],['负惯性矩',m=>m.sections[0].I=-2],
 ['缺节点',m=>m.members[0].endNode='X'],['重复 ID',m=>m.nodes[1].id='A'],['缺材料',m=>m.members[0].material='X'],
 ['缺截面',m=>m.members[0].section='X'],['孤立节点',m=>m.nodes.push({id:'X',x:3,y:4})],
 ['重复杆',m=>m.members.push(member('other','B','A'))],['约束冲突',m=>m.supports.push(support('S2','A','pin'))],
 ['无约束',m=>m.supports=[],'Unstable'],['铰支机构',m=>m.supports=[support('S','A','pin')],'Unstable'],
 ['共线法向',m=>m.supports=[support('a','A','pin'),support('b','B','roller',0)],'Unstable'],
 ['独立子结构',m=>{m.nodes.push({id:'X',x:0,y:0},{id:'Y',x:4,y:4});m.members.push(member('XY','X','Y'))}],
 ['杆端释放',m=>m.members[0].releases=['rz'],'Unsupported'],
 ['桁架',m=>m.members[0].type='truss','Unsupported'],['分布荷载',m=>m.loads[0].type='distributed','Unsupported'],
 ['位置未指定',m=>m.loads[0].node='XX'],['局部力',m=>m.loads[0].system='local','Unsupported'],
 ['支座沉降',m=>m.supports[0].settlement=0.01,'Unsupported'],['弹簧',m=>m.supports[0].type='spring','Unsupported'],
 ['非线性',m=>m.analysis.type='PDelta','Unsupported'],['单位异常',m=>m.units.force='N','Unsupported'],
 ['错误工况',m=>m.loads[0].caseId='missing'],['无穷大',m=>m.nodes[0].y=Infinity],
 ['NaN',m=>m.loads[0].fx=NaN],['非法版本',m=>m.version=3,'Unsupported'],
 ['严重抵消',m=>m.loads=[1e6,1e-12,-1e6].map((v,i)=>force('L'+i,'B',0,v)),'Warning'],
 ['荷载量级相差过大',m=>m.loads.push(force('q','B',1e-17,0)),'Warning'],
 ['异常刚度比例',m=>{m.materials.push({id:'other',E:1e-15});m.members[0].material='other'},'Warning'],
 ['近奇异',m=>m.supports=[support('a','A','pin'),support('b','C','roller',.000001)],'Warning'],
 ['小变形超限',m=>m.loads[0].fy=-1e10,'Warning']
];
for(const [label,fn,status='Invalid'] of negative)test('诊断 '+label,()=>{
 const m=example('simple');fn(m);const s=solve(m);assert.equal(s.status,status,s.message);assert.ok(!s.members);
});
test('非法 JSON',()=>assert.equal(solve('{broken').status,'Invalid'));
test('同坐标不同 ID 保持独立，几何交叉不增节点',()=>{
 const m=example();m.nodes.push({id:'E',x:0,y:0});m.members.push(member('DE','D','E'),member('AC','A','C'),member('BD','B','D'));
 const r=solve(m);assert.equal(r.status,'Success',r.message);assert.equal(r.nodes.length,5);assert.equal(r.members.length,6);
});
test('微力独立存在，精确抵消为零',()=>{
 const m=example('simple');m.loads=[force('P','B',0,-2e-12)];const r=solve(m);
 assert.equal(r.status,'Success');assert.ok(Math.abs(r.reactions[0].fy/1e-12-1)<1e-11);
 m.loads.push(force('Q','B',0,2e-12));assert.equal(solve(m).nodes[1].uy,0);
});
test('无自由度时恢复直接反力',()=>{
 const m=example('incline');m.supports.push(support('R2','B','fixed'));const s=solve(m);assert.equal(s.reactions[1].fy,20);
});
test('schema 同源和 JSON 往返',()=>{
 assert.deepEqual(JSON.parse(readFileSync('dist/planar/structure.schema.json')),schema);
 for(const id of ['simple','portal','elbow','incline'])assert.deepEqual(importText(JSON.stringify(example(id))),example(id));
});
test('禁止丢失旧梁构件',()=>{
 for(const k of ['triangular','gerber'])assert.throws(()=>migrate(exampleBeam(k)),/无损迁移/);
 const m=exampleBeam('simple');assert.deepEqual(importText(encodeMDL(m)),importText(encodeBeamJSON(m)));
});
