import test from 'node:test';
import assert from 'node:assert/strict';
import {risk} from './scripts/cases-v272.mjs';
import {state,sample} from './scripts/audit-271.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {beamCSV,gradeBeamAnswer} from './dist/beam-precision.mjs';
import {encodeBeamJSON,decodeBeamJSON,encodeMDL,parseMDL} from './dist/beam-model.mjs';
const big=1e6,small=1e-12;
const orders=[[big,small,-big],[-big,small,big],[big,-big,small],[-big,big,small],[small,big,-big],[small,-big,big]];
for(const unknown of [false,true]){
 const tag=unknown?'静定':'弹性';
 for(const k of ['N','V','M'])for(const [x,fixed] of [[6,0],[0,6],[3,0],[0,0],[6,6]]){
  test('N01–N06 '+tag+' '+k+' x='+x+' 固定端 '+fixed,()=>{
   for(const values of orders){
    const m=risk(x,k,unknown,values,fixed),copy=structuredClone(m),s=state(m);
    assert.match(s.view.issue,/精度.*暂停判分/);
    assert.ok(evaluate(s,sample(s)).blocked);
    assert.match(gradeBeamAnswer(0,s.view.inspect(2),'left',k),/暂不判分/);
    assert.throws(()=>beamCSV(s.view,unknown),/精度/);
    assert.deepEqual(m,copy);
    if(!unknown)for(const read of [decodeBeamJSON(encodeBeamJSON(m)),parseMDL(encodeMDL(m))])
     assert.deepEqual(read.components.slice(1).map(c=>k==='N'?c.fx:c.value),values);
   }
  });
 }
 for(const k of ['N','V','M'])for(const [name,values,target] of [['N07',[big,-big],0],['N07十进制',[.1,.2,-.3],0],['N08',[18,-12],6],['N09',[small],small]]){
  test(name+' N10 '+tag+' '+k,()=>{
   const s=state(risk(6,k,unknown,values)),v=s.view,r=v.reactions[0];
   const eq=(a,b)=>assert.ok(Math.abs(a-b)<=1e-10*Math.abs(b),a+' ≠ '+b);
   assert.equal(v.issue,'');eq(r.R,k==='V'?target:0);eq(r.Rx,k==='N'?-target:0);
   eq(r.C,k==='V'?6*target:k==='M'?-target:0);
   const p=v.inspect(2).right;
   eq(p.N,k==='N'?target:0);eq(p.V,k==='V'?target:0);eq(p.M,k==='V'?-4*target:k==='M'?target:0);
   assert.ok(beamCSV(v,unknown).length);
  });
 }
}
