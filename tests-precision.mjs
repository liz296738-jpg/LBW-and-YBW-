// node --test tests-precision.mjs
// Closed-form checks are kept separate from interface/format regressions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleBeam,beamExamples,solveGeneralBeam} from './dist/general-beam.mjs';
import {solveBeamStatics} from './dist/beam-statics.mjs';
import {cutFreeBody} from './dist/beam-teaching.mjs';
import {beamDisplay,formatLimits,gradeBeamAnswer,beamCSV} from './dist/beam-precision.mjs';

const pin=x=>({kind:'pin',x}),roller=x=>({kind:'roller',x}),fixed=x=>({kind:'fixed',x});
const P=(x,value,fx=0)=>({kind:'point',x,value,fx}),C=(x,value)=>({kind:'couple',x,value});
const line=(x,end,value,endValue)=>({kind:'linear',x,end,value,endValue});
const beam=(L,...parts)=>({L,E:200,A:100,I:8000,components:parts.map((p,i)=>({...p,id:i+1}))});
const simple=(...loads)=>beam(6,pin(0),roller(6),...loads);
const read=(model,solve=solveGeneralBeam)=>beamDisplay(model,solve(model));
const near=(v,ref)=>assert.ok(Math.abs(v-ref)<=5e-12*Math.abs(ref),'got '+v+', expected '+ref);
const grade=(p,k,value,side='left')=>gradeBeamAnswer(value,p,side,k);
const ok='正确';

for(const solve of [solveGeneralBeam,solveBeamStatics]){
 test(solve.name+' · midspan P, RA=RB=P/2, M=PL/4, V jumps by -P',()=>{
  for(const P0 of [.002,2e-12,-2e-12,2e-19]){
   const view=read(simple(P(3,P0)),solve),p=view.inspect(3);
   assert.equal(view.issue,'');
   near(p.left.V,P0/2);near(p.right.V,-P0/2);near(p.left.M,1.5*P0);
   assert.deepEqual(p.jump,{N:0,V:-P0,M:0});
   assert.equal(p.left.M,p.right.M);
   assert.match(formatLimits(p,'V'),/ \/ /);
   assert.ok(p.names.includes(P0>0?'M 极大':'M 极小'));
   assert.equal(grade(p,'V','0')===ok,false);
   assert.equal(grade(p,'V',-P0/2),'符号错误');
   assert.equal(grade(p,'V',P0/2),ok);
   assert.equal(grade(p,'V',-P0/2,'right'),ok);
   assert.equal(grade(p,'M',1.5*P0),ok);
  }
 });
 test(solve.name+' · simultaneous events, N+−N−=−Fx, V+−V−=−P, M+−M−=−C',()=>{
  const m=simple(P(3,2e-12,4e-12),C(3+1e-10,6e-12)),s=solve(m),v=beamDisplay(m,s),p=v.inspect(3);
  // Moment balance about x=0 gives RB=(P*3-C)/6=0 and RA=P.
  assert.equal(v.issue,'');
  assert.equal(v.inspect(3+1e-10),p);
  assert.deepEqual(p.jump,{N:-4e-12,V:-2e-12,M:-6e-12});
  near(p.left.N,4e-12);near(p.left.V,2e-12);near(p.left.M,6e-12);
  for(const k of ['N','V','M']){
   assert.ok(p.names.includes(k+' 突变'));
   assert.equal(grade(p,k,'0','right'),ok);
   assert.equal(grade(p,k,'0','left')===ok,false);
   assert.equal(grade(p,k,-p.left[k]),'符号错误');
   for(const side of ['left','right'])near(cutFreeBody(m,s,3,side,'left').result[k],p.left[k]);
  }
 });
 test(solve.name+' · linearly increasing tiny q: V=0 at L/√3, M=q1 L²/(9√3)',()=>{
  const q=1e-12,v=read(simple(line(0,6,0,q)),solve);
  const p=v.points.find(p=>p.names.includes('零剪力'));
  near(p.x,6/Math.sqrt(3));near(p.left.M,q*36/(9*Math.sqrt(3)));
  assert.ok(p.names.includes('M 极大'));
  assert.equal(grade(p,'V',0),ok);
  assert.notEqual(grade(p,'V',q*.001),ok);
  assert.notEqual(grade(p,'M',0),ok);
  assert.equal(grade(p,'M',Number(p.left.M.toPrecision(3))),ok);
  assert.match(grade(p,'M',p.left.M*1.01),/kN·m/);
 });
 test(solve.name+' · V touches zero without a sign change, M has no extremum',()=>{
  // q=x−2, load at free end P=−2. V=−(x−2)²/2 on 0<x<4.
  const p=read(beam(4,fixed(0),line(0,4,-2,2),P(4,-2)),solve).inspect(2);
  assert.equal(p.left.V,0);
  assert.ok(p.names.includes('零剪力')&&p.names.includes('V 极大'));
  assert.ok(!p.names.some(n=>n.startsWith('M 极')));
 });
 test(solve.name+' · point load at internal hinge, no jump of M',()=>{
  const v=read(beam(6,fixed(0),{kind:'hinge',x:3},roller(6),P(3,5e-11)),solve),p=v.inspect(3);
  assert.equal(v.issue,'');
  assert.ok(p.names.includes('内铰'));
  assert.deepEqual(p.jump,{N:0,V:-5e-11,M:0});
  assert.equal(p.left.M,0);assert.equal(p.right.M,0);
  assert.equal(grade(p,'M',0),ok);
  assert.equal(grade(p,'V',0,'right'),ok);
 });
 test(solve.name+' · close opposing actions, balanced point loads and true residuals',()=>{
  for(const values of [[1,-1],[.1,.2,-.3]]){
   const v=read(simple(...values.map(p=>P(3,p))),solve),p=v.inspect(3);
   assert.equal(v.issue,'');assert.equal(p.jump.V,0);
   assert.equal(grade(p,'V',0),ok);
   assert.equal(v.samples.every(row=>row.V===0&&row.M===0),true);
  }
  const v=read(simple(P(3,1),P(3,-1+Number.EPSILON)),solve);
  assert.equal(v.inspect(3).jump.V,-Number.EPSILON);
  assert.equal(v.unloaded,false);
 });
 test(solve.name+' · tiny jump on large ordinates has explicit sign and survives CSV',()=>{
  const view=read(simple(P(3,1e6),P(2,1e-12)),solve),p=view.inspect(2);
  assert.equal(view.issue,'');
  assert.equal(p.jump.V,-1e-12);
  assert.match(formatLimits(p,'V'),/ΔV -1\.0+e-12/);
  const rows=beamCSV(view,solve===solveBeamStatics).split('\n').map(r=>r.split(','));
  const header=rows.shift(),at=rows.filter(r=>+r[0]===2);
  assert.deepEqual(at.map(r=>r[header.indexOf('limit')]),['left','right']);
  assert.equal(header.includes('w_mm'),solve===solveGeneralBeam);
  assert.equal(+at[1][header.indexOf('dV_kN')],-1e-12);
  assert.ok(rows.every(row=>row.length===header.length));
 });
 test(solve.name+' · lost resultant is detected, never silently accepted',()=>{
  const v=read(simple(P(3,1e6),P(3,1e-12),P(3,-1e6)),solve);
  const p=v.inspect(3);
  assert.equal(p.jump.V,-1e-12);
  if(v.issue){
   assert.match(v.issue,/暂停判分/);
   assert.match(grade(p,'V',0),/暂不判分/);
  }
  else {near(p.left.V,5e-13);near(p.right.V,-5e-13);}
 });
}

test('Continuous spans L=4, q=5, Rmid=5qL/4, Mmid=−qL²/8',()=>{
 const p=read(exampleBeam('continuous')).inspect(4);
 near(p.jump.V,25);near(p.left.V,-12.5);near(p.right.V,12.5);
 near(p.left.M,-10);assert.equal(p.left.M,p.right.M);
 assert.ok(p.names.includes('M 极小'));
 assert.equal(grade(p,'M',10),'符号错误');
});

test('Distributed boundaries and an interior probe stay continuous',()=>{
 const v=read(exampleBeam('mixedOverlap'));
 for(const x of [1,2.1,3]){
  const p=v.inspect(x);
  assert.deepEqual(p.jump,{N:0,V:0,M:0});
  for(const k of ['N','V','M'])assert.equal(p.left[k],p.right[k]);
 }
 assert.ok(v.inspect(1).names.includes('均布荷载起点'));
 assert.ok(v.inspect(3).names.includes('荷载终点'));
});

test('Beam end: one interior limit, positive applied end couple, no fictitious zero side',()=>{
 const v=read(exampleBeam('endMoment')),p=v.inspect(4);
 assert.equal(p.left.M,8);assert.equal(p.right.M,8);
 assert.equal(formatLimits(p,'M'),'8');assert.equal(p.jump.M,0);
 assert.equal(v.samples.at(-1).side,'left');
});

test('Three-significant-digit rounding, signed values, scientific notation and missing inputs',()=>{
 const p=read(simple(P(3,2/3))).inspect(3);
 assert.equal(grade(p,'V','3.33e-1'),ok);
 assert.notEqual(grade(p,'V','.33'),ok);
 assert.equal(grade(p,'V','-3.33e-1'),'符号错误');
 assert.equal(grade(p,'V',''),'未填写');
 assert.equal(grade(p,'V','Infinity'),'数值无效');
 assert.equal(grade(p,'N','-0'),ok);
 assert.notEqual(grade(p,'N','1e-14'),ok);
});

test('All built-in examples: no spurious warning, no mutation of calculation records',()=>{
 for(const id of Object.keys(beamExamples)){
  const m=exampleBeam(id),s=solveGeneralBeam(m),snapshot=JSON.stringify([m,s]);
  const view=beamDisplay(m,s);
  assert.equal(view.issue,'',id);
  assert.equal(JSON.stringify([m,s]),snapshot,id);
  assert.ok(view.points.every(p=>p.names.length),id);
 }
});

test('Scale regression on built-in examples, all nonzero loads reduced together',()=>{
 for(const id of Object.keys(beamExamples)){
  const m=exampleBeam(id),ref=read(m);
  for(const c of m.components)for(const k of ['value','fx','endValue'])if(c[k])c[k]*=1e-12;
  const scaled=read(m);
  assert.equal(scaled.issue,'',id);
  assert.deepEqual(scaled.points.map(p=>p.names),ref.points.map(p=>p.names),id);
 }
});
