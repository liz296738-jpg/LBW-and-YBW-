import test from 'node:test';
import assert from 'node:assert/strict';
import {problem,features,base,pin,roller} from './scripts/cases-v272.mjs';
import {evaluate,explain} from './dist/diagram-grade.mjs';
import {state,sample} from './scripts/audit-271.mjs';
import {catalog} from './dist/lesson-bank.mjs';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10);
for(const f of features){
 test(f.id+' 独立反力及区段函数',()=>{
  const {st}=problem(f),r=st.solution.reactions;
  near(r[0].R,f.k==='M'?6:20/3);near(r[1].R,f.k==='M'?12:28/3);
  for(const x of [.2,1,f.x,f.L-.1])near(st.view.inspect(x).right[f.k],f.fn(x));
 });
 for(const ideal of [true,false])for(const position of ['legacy','custom','manual']){
  test(f.id+' '+position+' 控制点基于'+(ideal?'理论':'填写')+'坐标',()=>{
   const {a,st,ns}=problem(f,{ideal});
   if(position!=='legacy'){delete ns[1].free;ns[1].position=position}
   const saved=structuredClone(a),g=evaluate(st,a,f.k);
   assert.equal(g.score,100);assert.deepEqual(a,saved);
  });
 }
 test(f.id+' 错位置、错值、错类型和真偏差不放行',()=>{
  for(const change of [n=>n[1].x+=.02,n=>n[1].l=n[1].r=2,n=>n[1].mark='极小',n=>n[0].degree=1,n=>n[0].u+=1]){
   const {st,a,ns}=problem(f);change(ns);const g=evaluate(st,a,f.k);assert.ok(g.score<100);
   assert.ok(!explain(g,2,st).includes(String(+f.x.toFixed(7))));
  }
 });
}
test('F03 普通点和跳量为零的单侧不能代替连续零点',()=>{
 const s=state(base([pin,roller,{kind:'point',id:3,value:5,x:3},{kind:'point',id:4,value:-3,x:5}]));
 const a=sample(s);assert.equal(s.view.inspect(3).left.V,2);
 const t=state(base([{id:1,kind:'fixed',x:0},{id:2,kind:'point',value:5,x:3}]));
 const b=sample(t);b.plots.V[1].mark='零点';assert.ok(evaluate(t,b,'V').score<100);
 const {st,a:c,ns}=problem(features[1]);ns[1].mark='';assert.ok(evaluate(st,c,'V').score<100);
});
test('F04 集中力尖点和光滑剪力极值',()=>{
 const s=state(catalog[0].modelData),a=sample(s);
 a.plots.M[1].mark='极大';assert.equal(evaluate(s,a,'M').score,100);
 a.plots.M[1].mark='极小';assert.ok(evaluate(s,a,'M').score<100);
 const t=state(catalog.find(d=>d.modelId==='signedLinear').modelData);
 const q=t.view.points.find(p=>p.names.some(n=>n.startsWith('V 极')));
 assert.ok(q);assert.equal(evaluate(t,sample(t),'V').score,100);
});
