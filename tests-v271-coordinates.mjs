import test from 'node:test';
import assert from 'node:assert/strict';
import {shown,state,sample} from './scripts/audit-271.mjs';
import * as input from './dist/diagram-answer.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {catalog} from './dist/lesson-bank.mjs';
test('X01 旧种子 123 在图示坐标作答',()=>{
 const {s,a}=shown();assert.equal(s.model.components.at(-1).x,2.66801673758);
 for(const k of ['V','M','全部'])assert.equal(evaluate(s,a,k).score,100);
 assert.equal(a.plots.V[1].x,2.668);
 a.plots.V[1].free=true;assert.ok(evaluate(s,a,'V').score<100);
});
test('X02 X03 位置匹配不吞短段或歧义值',()=>{
 const {s}=shown(),m=s.model;
 assert.equal(input.snapX(m,2.668,500),input.matchPosition(m,2.668).x);
 assert.equal(input.matchPosition(m,2.6681).x,2.6681);
 for(const kind of ['point','pin','hinge','couple','linear']){
  const x=2.66801673759,near={...m,components:[...m.components,{id:55,kind,x}]};
  assert.equal(input.matchPosition(near,2.668).ambiguous,true);
  assert.equal(input.matchPosition(near,x).x,x);
  assert.equal(input.matchPosition(near,2.66802,400).ambiguous,true);
 }
});
test('X04 错跳量和左右极限颠倒',()=>{
 const {s,a}=shown(),v=a.plots.V[1];[v.l,v.r]=[v.r,v.l];
 assert.ok(evaluate(s,a,'V').issues.some(i=>i.cat==='jump'));
});
test('G04 三位位置标记正确极值但不接受错位或错值',()=>{
 const s=state(catalog.find(d=>d.modelId==='uniform').modelData),a=sample(s);
 const n=a.plots.M[0],L=s.model.L,v=s.view.inspect(L/2).right.M;
 const mid={...input.point(L/2,v),degree:2,mark:'极大',u:s.view.inspect(.75*L).right.M};
 n.u=s.view.inspect(L/4).right.M;a.plots.M.splice(1,0,mid);
 assert.equal(evaluate(s,a,'M').score,100);
 mid.l=mid.r=v*2;assert.ok(evaluate(s,a,'M').score<100);
 mid.l=mid.r=v;mid.x=L*.7;assert.ok(evaluate(s,a,'M').score<100);
});
for(const [id,k,mark] of [['triangular','M','极大'],['trapezoid','V','零点'],['twoFixed','M','零点']])test('G04–G06 舍入位置和误标 '+id,()=>{
 const s=state(catalog.find(d=>d.modelId===id).modelData),a=sample(s);
 const pos=s.view.points.find(p=>p.x>0&&p.x<s.model.L&&p.names.includes(mark==='零点'?(k==='M'?'零弯矩':'零剪力'):k+' '+mark)).x;
 const ns=a.plots[k],idx=ns.findIndex(n=>n.x>pos),left=ns[idx-1],right=ns[idx];
 const v=x=>+s.view.inspect(x).right[k].toPrecision(3);
 const mid={...input.point(pos,v(pos)),degree:left.degree,mark};
 for(const [n,r] of [[left,mid],[mid,right]]){
  if(n.degree>=2)n.u=v(n.x+(r.x-n.x)/(n.degree===2?2:3));
  if(n.degree===3)n.v=v(n.x+2*(r.x-n.x)/3);
 }
 mid.x=+pos.toPrecision(3);ns.splice(idx,0,mid);
 assert.equal(evaluate(s,a,k).score,100);
 mid.x+=.2;assert.ok(evaluate(s,a,k).score<100);
});
