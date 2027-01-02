import test from 'node:test';
import assert from 'node:assert/strict';
import {base,risk,twin} from './scripts/cases-v272.mjs';
import {state,sample} from './scripts/audit-271.mjs';
import {point} from './dist/diagram-answer.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {beamDisplay} from './dist/beam-precision.mjs';
import {catalog,variant} from './dist/lesson-bank.mjs';
const fixed={kind:'fixed',id:1,x:0};
const parabola=delta=>state({...base([fixed,{id:2,kind:'linear',x:0,end:4,value:-2,endValue:2},{id:3,kind:'point',x:4,value:-2+delta}]),L:4});
test('F05 V=−(x−2)²/2 的重根同时是剪力极大值，M 无极值',()=>{
 const s=parabola(0),a=sample(s),ns=a.plots.V;
 ns[0].u=-.5;ns.splice(1,0,{...point(2,0),mark:'零点',degree:2,u:-.5,position:'manual'});
 for(const mark of ['零点','极大','极小']){
  ns[1].mark=mark;assert.equal(evaluate(s,a,'V').score===100,mark!=='极小');
 }
 assert.ok(!s.view.inspect(2).names.some(t=>t.startsWith('M 极')));
});
test('F06 零剪力根 1.998 与 2.002 同时落入三位有效数字界',()=>{
 const s=parabola(.000002),a=sample(s);
 const roots=s.view.points.filter(p=>p.names.includes('零剪力'));assert.equal(roots.length,2);
 a.plots.V.splice(1,0,{...point(2,0),position:'manual',mark:'零点'});
 assert.match(evaluate(s,a,'V').blocked,/提高坐标精度/);
});
test('F07 零弯矩点 3.0015 不得跨过 x=3 的集中力',()=>{
 const s=state(base([fixed,{kind:'point',x:3,id:2,value:1},{kind:'point',x:6,id:3,value:1},{kind:'couple',x:6,id:4,value:2.9985}]));
 const a=sample(s),ns=a.plots.M;
 assert.ok(s.view.points.some(p=>Math.abs(p.x-3.0015)<1e-10&&p.names.includes('零弯矩')));
 ns.splice(2,0,{...point(3.002,0),position:'manual',mark:'零点'});
 assert.equal(evaluate(s,a,'M').score,100);
 ns.splice(1,0,{...ns.splice(2,1)[0],x:2.999});
 assert.ok(evaluate(s,a,'M').issues.some(i=>i.type.includes('零点标注错误')));
});
test('G 真实跳量不可反转、连续点不可拆、反力及绘制方向单独核查',()=>{
 const s=state(twin()),a=sample(s);
 for(const r of s.view.reactions)for(const k of ['Rx','R'])a.rx[r.id+k]=r[k];
 assert.equal(evaluate(s,a,'全部','self').score,100);
 a.rx['1R']=-7;assert.ok(evaluate(s,a,'全部','self').score<100);
 Object.assign(a.plots.V[1],{l:-7,r:7});assert.ok(evaluate(s,a,'V').score<100);
 a.positiveDown=false;assert.ok(evaluate(s,a,'M').issues.some(i=>i.cat==='side'));
 a.positiveDown=true;Object.assign(a.plots.M[1],{split:true,l:1});assert.ok(evaluate(s,a,'M').issues.some(i=>i.cat==='join'));
 const t=state(risk(6,'N',false,[6])),b=sample(t);
 for(const n of b.plots.N)n.r=n.l=-6;
 assert.ok(evaluate(t,b,'N').score<100);
});
test('N11 整体反力和内侧边界残差可分开检出',()=>{
 const {model,solution:s}=state(risk(6,'V',false,[3]));
 const badR={...s,reactions:s.reactions.map(r=>({...r,R:0}))};
 assert.match(beamDisplay(model,badR).issue,/整体平衡/);
 for(const x of [0,6]){
  const side=x?'left':'right',badCut={...s,probe(y){const p=s.probe(y);return x===y?{...p,[side]:{...p[side],V:0}}:p}};
  assert.match(beamDisplay(model,badCut).issue,/梁端/);
 }
});
test('N12 变号荷载合力为零仍有力矩，反力舍入噪声不应误拦',()=>{
 const s=state(variant(catalog.find(d=>d.modelId==='signedCant'),104,1).modelData);
 assert.equal(s.view.issue,'');assert.ok(Math.abs(s.view.reactions[0].C+18.483192)<1e-10);
});
test('N13 非成对的抵消也要检出，保留原始列表',()=>{
 const m=risk(6,'V',true,[1e6,1e-12,-5e5,-5e5]),s=state(m);
 assert.match(s.view.issue,/暂停判分/);assert.equal(m.components.length,5);
});
