import test from 'node:test';
import assert from 'node:assert/strict';
import {lesson,build,catalog} from './dist/truss/library.mjs';
import {solve} from './dist/planar/solver.mjs';
import {study,cut,joint} from './dist/truss/teaching.mjs';
import {force} from './dist/planar/model.mjs';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const data=id=>{const m=lesson(id);return study(m,solve(m))};
test('三杆共线规则',()=>{const t=data('zero');assert.equal(t.zeros.get('CD').kind,'local');assert.equal(t.r.members.length,5)});
test('二杆规则',()=>{
 const m=lesson('triangle');m.loads=[];const t=study(m,solve(m));
 for(const id of ['AC','BC'])assert.equal(t.zeros.get(id).kind,'local');
 assert.equal(t.zeros.get('AB').kind,'global');
});
test('整体零力保留证据',()=>{
 const t=data('bridge');
 for(const id of ['BF','FC']){assert.equal(t.zeros.get(id).kind,'global');assert.equal(t.r.members.find(e=>e.id===id).N,0)}
});
test('混合尺度下的极小真力',()=>{
 const m=lesson('zero');m.loads.push(force('T','D',0,-1e-16));
 const t=study(m,solve(m));assert.ok(!t.zeros.has('CD'));near(t.r.members[4].N/1e-16,1);
});
test('未知刚度仍能节点法',()=>{
 const m=lesson('triangle');delete m.materials[0].E;
 const t=study(m,solve(m));assert.equal(t.steps.length,2);assert.equal(t.steps[0].unknown.length,2);assert.ok(t.steps[1].known.size);
 near(t.steps[0].answer.get('AB'),4);near(t.steps[0].answer.get('AC'),-2*Math.sqrt(13));
 assert.equal(joint(t,'C').terms.filter(a=>a.type==='member').length,2);
});
for(const v of catalog.filter(e=>e.reference.forces&&e.id!=='redundant'))test('逐步手算 '+v.id,()=>{
 const t=data(v.id);assert.equal(t.stalled.length,0);assert.equal(t.reactions.source,'整体平衡');
 t.reactions.items.flatMap(a=>[a.fx,a.fy]).forEach((x,i)=>near(x,v.reference.reactions[i]));
 for(const s of t.steps)for(const [id,n] of s.answer)near(n,v.reference.forces[t.m.members.findIndex(e=>e.id===id)]);
});
test('超静定不伪造顺序',()=>{const t=data('redundant');assert.equal(t.steps.length,0);assert.equal(t.stalled.length,6)});
test('三杆截面取矩',()=>{
 const t=data('warren');for(const o of ['B','C','E']){
  const q=cut(t,['A','D'],o);assert.ok(q.ok,q.reason);assert.equal(q.rank,3);
  near(q.answer.get('DE'),-8);near(q.answer.get('AB'),4);near(q.answer.get('DB'),2*Math.sqrt(13));
  assert.deepEqual(q.inside.map(e=>e.id),['AD']);
  if(o==='B')near(q.unknown.find(a=>a.id==='DE').arm,-3);
 }
});
test('截面两杆与外载',()=>{const q=cut(data('triangle'),['C'],'A');assert.ok(q.ok);near(q.answer.get('AC'),-2*Math.sqrt(13))});
test('共点降秩',()=>{const q=cut(data('warren'),['D'],'B');assert.ok(!q.ok);assert.match(q.reason,/共点/)});
test('平行降秩',()=>{
 const m=build([[0,0],[4,0],[4,3],[0,3],[1,1],[3,1]],'AB DC EF AE ED DA BF FC CB',[['C',0,-5]]);
 m.supports.push({id:'R3',type:'roller',node:'F',normalDeg:90});
 const t=study(m,solve(m));assert.equal(t.r.status,'Success');
 const q=cut(t,['A','E','D'],'A');
 assert.equal(q.rank,2);assert.match(q.reason,/平行/);
});
test('稳定静定但无单点起步的三正则桁架',()=>{
 const m=build([[0,0],[6,0],[3,4],[1,2],[4,1],[5,3]],'AD AE AF BD BE BF CD CE CF',[['C',0,-12]]);
 const t=study(m,solve(m));assert.equal(t.r.structure.D,0);
 assert.equal(t.steps.length,0);assert.equal(t.stalled.length,9);assert.equal(joint(t,'A').ok,false);
});
test('一般角度下近零量不得自动判零',()=>{
 const m=lesson('bridge');m.supports[1].normalDeg=71;
 const t=study(m,solve(m));assert.ok(t.near.has('BF'));assert.ok(!t.zeros.has('BF'));
});
test('任选顶点能从两个未知量直接列式',()=>{
 const q=joint(data('triangle'),'C');assert.equal(q.unknown.length,2);near(q.answer.get('AC'),-2*Math.sqrt(13));
});
test('拒绝重复、空集、全部、分离、过多截口',()=>{
 const t=data('warren');
 for(const set of [[],['A','A'],['A','C'],['A','B','C','D','E'],['B']])assert.ok(!cut(t,set,'C').ok);
});
