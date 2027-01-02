import test from 'node:test';
import assert from 'node:assert/strict';
import {matrix} from './scripts/nodes-v272.mjs';
import {state,sample} from './scripts/audit-271.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {locations,matchPosition} from './dist/diagram-answer.mjs';
import {encodeMDL,parseMDL,encodeBeamJSON,decodeBeamJSON} from './dist/beam-model.mjs';
import {beamNodeLocator,beamSpanTooShort} from './dist/general-beam.mjs';
import {cutFreeBody} from './dist/beam-teaching.mjs';
for(const [id,input,invalid] of matrix)for(const [path,read] of Object.entries({manual:structuredClone,JSON:m=>decodeBeamJSON(encodeBeamJSON(m)),MDL:m=>parseMDL(encodeMDL(m))})){
 test(id+' '+path,()=>{
  const m=read(input),saved=structuredClone(m);
  assert.deepEqual(m.components.map(c=>[c.x,c.end]),input.components.map(c=>[c.x,c.end]));
  if(invalid){assert.throws(()=>state(m),/过近|间距|至少/);return}
  const st=state(m),{solution:s,view:v}=st,a=sample(st),xs=[0,...s.elements.map(e=>e.b)],loc=beamNodeLocator(s);
  assert.equal(evaluate(st,a).score,100);
  assert.deepEqual(locations(m,v.mapping),xs);
  assert.ok(v.mapping);assert.deepEqual(v.mapping.nodes.map(n=>n.x),xs);
  for(const c of m.components)for(const field of ['x','end'])if(field in c){
   const x=c[field],t=loc(x),node=v.mapping.nodes.find(n=>n.x===t);
   assert.ok(node.sources.some(o=>o.id===c.id&&o.field===field&&o.input===x));
   assert.equal(matchPosition(m,x,0,v.mapping).x,t);
   assert.equal(v.inspect(x).x,t);
   assert.deepEqual(cutFreeBody(m,s,x,'left','right'),cutFreeBody(m,s,t,'left','right'));
   if(t!==x){
    const raw=structuredClone(a);
    for(const ns of Object.values(raw.plots))ns.find(n=>n.x===t).x=x;
    assert.equal(evaluate(st,raw).score,100);assert.ok(node.merged);
   }
  }
  if(id==='X01'||id==='X02')assert.equal(v.inspect(3).jump.V,-14);
  if(id==='X04')assert.ok(xs.includes(3.001)&&xs.includes(3));
  if(id==='X07')assert.equal(v.inspect(4).right.M,0);
  if(id==='X08')assert.equal(v.inspect(3).jump.M,-4);
  if(id==='X10')assert.ok(matchPosition(m,1.002,0,v.mapping).ambiguous);
  assert.deepEqual(m,saved);
 });
}
test('跨度门槛取实际约束的较大值',()=>{
 assert.equal(beamSpanTooShort(3,3.001,6),false);assert.equal(beamSpanTooShort(3,3.001,200),true);
});
