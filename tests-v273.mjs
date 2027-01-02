import {test} from 'node:test';
import assert from 'node:assert/strict';
import {state,sample} from './scripts/audit-271.mjs';
import {base,risk,pin,roller} from './scripts/cases-v272.mjs';
import {beamDisplay,beamCSV,gradeBeamAnswer} from './dist/beam-precision.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {encodeBeamJSON,decodeBeamJSON,encodeMDL,parseMDL} from './dist/beam-model.mjs';
const fixed={id:1,kind:'fixed',x:0};
const C=(x,value)=>({kind:'couple',x,value}),P=(x,value,fx=0)=>({kind:'point',x,value,fx});
const cases=[
 ['单力偶',[fixed,C(2,3)],0,-3,1,0,0,3],
 ['题设双力偶',[fixed,C(2,1),C(5,2)],0,-3,4,0,0,2],
 ['反向双力偶',[fixed,C(2,-3),C(5,3)],0,0,3,0,0,3],
 ['自由端',[fixed,C(6,-4)],0,4,5,0,0,-4],
 ['固定端',[fixed,C(0,5)],0,-5,3,0,0,0],
 ['简支梁',[pin,roller,C(3,12)],2,0,4,0,2,-4],
 ['端力叠加',[fixed,C(2,2),P(6,3)],3,16,1,0,3,-13],
 ['均布力叠加',[fixed,C(6,1),{kind:'udl',x:0,end:6,value:2}],12,35,3,0,6,-8],
 ['真实微力',[pin,roller,P(3,2e-12)],1e-12,0,2,0,1e-12,2e-12],
 ['微轴力与纯弯',[fixed,C(2,1),C(5,2),P(6,0,1e-12)],0,-3,1,1e-12,0,3]
];
const near=(a,b)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*1e-10,a+' ≠ '+b);
for(const [label,parts,R,B,x,N,V,M] of cases)test('解析 '+label,()=>{
 const m=base(parts.map((c,i)=>({...c,id:i+1})));
 for(const input of [m,parseMDL(encodeMDL(m)),decodeBeamJSON(encodeBeamJSON(m)),{...m,E:null,A:null,I:null}]){
  const st=state(input),v=st.view,r=v.reactions[0],p=v.inspect(x).right;
  assert.equal(v.issue,'');near(r.R,R);near(r.C,B);near(p.N,N);near(p.V,V);near(p.M,M);
  assert.equal(evaluate(st,sample(st)).score,100);assert.ok(beamCSV(v,input.E===null));
  if(N||V)assert.notEqual(gradeBeamAnswer(0,v.inspect(x),'right',N?'N':'V'),'正确');
  if(label==='题设双力偶'){
   const a=sample(st);
   for(const n of a.plots.V)n.l=n.r=0;
   assert.equal(evaluate(st,a,'V').score,100);
   a.plots.V[0].l=a.plots.V[0].r=1e-12;assert.ok(evaluate(st,a,'V').score<100);
   for(const [x,b] of [[1,3],[4,2],[5.5,0]])near(v.inspect(x).right.M,b);
  }
 }
});
test('错误反力不能借纯力偶免检',()=>{
 const {model,solution:s}=state(risk(6,'M',false,[1]));
 assert.match(beamDisplay(model,{...s,reactions:[{...s.reactions[0],R:1e-6}]}).issue,/平衡/);
});
test('数值抵消仍拒绝结果导出',()=>{
 for(const stat of [true,false])for(const k of ['V','M']){
  const s=state(risk(6,k,stat));assert.ok(evaluate(s,sample(s)).blocked);assert.throws(()=>beamCSV(s.view,stat));
 }
});
test('双固定端纯力偶保留协调产生的非零剪力',()=>{
 const s=state(base([fixed,{...fixed,id:2,x:6},{...C(3,4),id:3}]));
 assert.equal(s.view.issue,'');near(s.view.reactions[0].R,1);
 near(s.solution.probe(6).left.w+1,1);near(s.solution.probe(6).left.slope+1,1);
 assert.ok(!s.solution.equilibriumRecovery);
});
