import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from './dist/lesson-bank.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {point,blank,session} from './dist/diagram-answer.mjs';
import {state,sample,rounded} from './scripts/audit-271.mjs';
const model=id=>state(catalog.find(d=>d.modelId===id).modelData);
for(const d of [17,3,5,8])test('G01–G06 原型题精度 '+d,()=>{
 const errors=[];
 for(const def of catalog){
  const st=state(def.modelData),a=rounded(st,d),g=evaluate(st,a);
  if(g.score!==100)errors.push([def.modelId,g.score]);
 }
 assert.deepEqual(errors,[]);
});
for(const id of ['triangular','trapezoid','twoFixed','signedLinear'])test('G07 拒绝曲线内部错误 '+id,()=>{
 const s=model(id),a=sample(s),q=a.plots.M[0];
 if(q.degree>1)q.u+=1;else q.degree=3;
 assert.ok(evaluate(s,a,'M').score<100);
});
test('G08 G09 极小非零值与符号',()=>{
 const s=model('tiny'),a=sample(s);
 const q=a.plots.V[0];assert.notEqual(q.r,0);
 q.r=q.l=-q.r;assert.ok(evaluate(s,a,'V').issues.some(i=>i.cat==='sign'));
 q.r=q.l=0;assert.ok(evaluate(s,a,'V').issues.some(i=>i.cat==='value'));
});
test('G04 虚假极值与零点',()=>{
 const s=model('triangular'),a=rounded(s,3);
 for(const mark of ['零点','极大']){
  a.plots.M[0].mark=mark;
  if(mark==='极大')assert.ok(evaluate(s,a,'M').score<100);
 }
 a.plots.M[0].mark='';a.plots.V[0].mark='零点';assert.ok(evaluate(s,a,'V').score<100);
});

test('G10 冗余点不能加分，正确曲线可以自由细分',()=>{
 const s=model('simple');
 for(const err of [false,true]){
  const a=sample(s);if(err)a.plots.V[1].l=3;
  const score=evaluate(s,a,'V').score;
  for(let i=1;i<=40;i++)a.plots.V.splice(i,0,{...point(i/20,6),degree:0});
  assert.equal(evaluate(s,a,'V').score,score);
  if(!err)assert.equal(score,100);
 }
});
test('G11 未答、漏填、重复与额外跳量',()=>{
 const s=model('simple'),a=blank(s.model),g=evaluate(s,a,'V');
 assert.equal(g.score,0);assert.equal(g.issues.length,1);
 a.plots.V[0].r=a.plots.V[0].l=6;assert.ok(evaluate(s,a,'V').score<100);
 const b=sample(s);b.plots.V.splice(1,0,{...point(1,6),degree:0,split:true,r:7});
 assert.ok(evaluate(s,b,'V').issues.some(i=>i.cat==='join'));
 b.plots.V[1].x=3;assert.ok(evaluate(s,b,'V').blocked);
 const t=model('triangular'),c=sample(t);c.plots.M[0].v=null;
 assert.ok(evaluate(t,c,'M').issues.some(i=>i.cat==='curve'));
});
test('G12 真实力偶及内铰和连续支座',()=>{
 for(const id of ['innerMoment','gerber','continuous']){
  const s=model(id),a=sample(s),n=a.plots.M[1];
  if(id==='innerMoment'){n.split=false;n.r=n.l}
  else n.r=n.l=id==='continuous'?0:10;
  assert.ok(evaluate(s,a,'M').score<100,id);
 }
});
test('R01 R02 修改后成绩不可复用',()=>{
 const st=model('simple'),s=session(st.model);
 s.grade=evaluate(st,s.data);s.edit(a=>a.plots.M[0].l=1);
 assert.equal(s.grade,null);
 assert.ok(evaluate(model('triangular'),s.data).blocked);
});
