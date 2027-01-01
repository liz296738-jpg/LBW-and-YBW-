import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,variant} from './dist/lesson-bank.mjs';
import {evaluate,explain} from './dist/diagram-grade.mjs';
import {blank,session,point,types,conditions,curve} from './dist/diagram-answer.mjs';
import {beamDisplay} from './dist/beam-precision.mjs';
import {solveBeamForAvailableData as solve} from './dist/beam-statics.mjs';
import {cutFreeBody} from './dist/beam-teaching.mjs';
function state(model){const solution=solve(model);return {model,solution,view:beamDisplay(model,solution)}}
function sample(st){
 const {solution:s,view,model}=st,a=blank(model);
 for(const k of types){
  const ns=s.elements.map(e=>{
   const p=view.inspect(e.a),q=point(e.a,p.left[k]);q.r=p.right[k];q.split=!!p.jump[k];q.degree=conditions(k,e).length-1;
   if(q.degree>=2)q.u=view.inspect(e.a+e.l/(q.degree===2?2:3)).right[k];
   if(q.degree===3)q.v=view.inspect(e.a+2*e.l/3).right[k];
   return q;
  });ns.push(point(s.L,view.inspect(s.L).left[k]));a.plots[k]=ns;
 }
 return a;
}
for(const def of catalog){
 const {modelId:id,modelData:m,expectedResults:ref}=def;
 test('V26 独立参照 '+id,()=>{
  const s=state(m).solution;
  const near=(a,b)=>assert.ok(Math.abs(a-b)<(id==='tiny'?1e-22:1e-7),id+' '+a+' vs '+b);
  for(const r of ref.reactions){const real=s.reactions.find(t=>t.x===r.x);for(const j of ['R','Rx','C'])near(real[j],r[j])}
  for(const p of ref.limits)for(const side of ['left','right'])if(p[side])for(const k of types)near(s.probe(p.x)[side][k],p[side][k]);
 });
 test('V26 变式复现 '+id,()=>{for(const seed of [7,123])assert.deepEqual(variant(def,seed).modelData,variant(def,seed).modelData)});
 test('V26 绘图与纠错 '+id,()=>{
  const st=state(m),a=sample(st);
  const check=(aa,ok)=>{const g=evaluate(st,aa);if(ok)assert.equal(g.score,100,id+' '+JSON.stringify(g.issues?.slice(0,2)));else assert.ok(g.score<100)};
  check(a,true);
  for(const k of types){
   const ans=structuredClone(a),ns=ans.plots[k];
   const hit=ns.find(n=>n.l!==0||n.r!==0);
   if(hit){hit.l*=-1;hit.r*=-1;check(ans,false)}
   const b=structuredClone(a);b.plots[k][0].l=b.plots[k][0].r=777;check(b,false);
   const c=structuredClone(a);c.plots[k][0].degree=(c.plots[k][0].degree+1)%4;check(c,false);
   const d=structuredClone(a);d.plots[k].splice(1,0,{...point(ns[1].x/2,100),split:true,r:200});check(d,false);
   const q=a.plots[k].find(n=>n.split);if(q){const e=structuredClone(a);e.plots[k].splice(a.plots[k].indexOf(q),1);check(e,false)}
  }
  check(a,true);
 });
}
test('V26 精度失配、模型失效与撤销隔离',()=>{
 const m=structuredClone(catalog[0].modelData),s=session(m);
 s.edit(a=>a.plots.V[0].l=4);s.grade={score:20};s.undo();assert.equal(s.grade,null);s.redo();assert.equal(s.data.plots.V[0].l,4);
 const p=m.components.pop();m.components.push(...[1e6,1e-12,-1e6].map((value,i)=>({...p,value,id:5+i})));
 const st=state(m);assert.ok(evaluate(st,s.data).blocked);assert.match(evaluate(st,blank(m)).blocked,/精度/);
});
test('V26 四级提示与方向、反力、零点、极值',()=>{
 const st=state(catalog[0].modelData),a=sample(st);
 const g=evaluate(st,a,'M','self');assert.ok(g.issues.some(i=>i.cat==='rx'));
 assert.doesNotMatch(explain(g,1,st),/反力/);assert.match(explain(g,2,st),/反力/);assert.match(explain(g,3,st),/平衡/);
 a.plots.M[1].mark='零点';assert.ok(evaluate(st,a).issues.some(i=>i.cat==='feature'));a.plots.M[1].mark='极小';assert.ok(evaluate(st,a).issues.some(i=>i.cat==='feature'));
 a.positiveDown=false;assert.ok(evaluate(st,a).issues.some(i=>i.cat==='side'));
});
test('V26 曲线完整性与净力零截取',()=>{
 const st=state(catalog.find(l=>l.modelId==='signedCant').modelData),a=sample(st);
 const t=cutFreeBody(st.model,st.solution,0,'right','right').terms.find(t=>t.kind==='distributed');
 assert.equal(Math.abs(t.force),0);assert.ok(t.moment!==0);
 const n=a.plots.M[0];n.u=null;assert.equal(curve(n,a.plots.M[1]),null);n.u=999;assert.ok(evaluate(st,a).issues.some(i=>i.cat==='curve'));
});
