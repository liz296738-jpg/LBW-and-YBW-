import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,variant} from './dist/lesson-bank.mjs';
import {locations} from './dist/diagram-answer.mjs';
import {state} from './scripts/audit-271.mjs';
test('版本 1 兼容历史种子，拒绝未知版本',()=>{
 const m=variant(catalog[0],123,1).modelData;
 assert.equal(m.L,5.46);assert.equal(m.components[2].x,2.66801673758);
 assert.throws(()=>variant(catalog[0],123,3));
});
for(const def of catalog)test('教学参数与几何拓扑 '+def.modelId,()=>{
 const base=def.modelData,x0=locations(base);
 for(let i=0;i<30;i++){
  const d=variant(def,i,2),m=d.modelData,x=locations(m);
  assert.equal(d.generatorVersion,2);assert.deepEqual(m,variant(def,i,2).modelData);
  assert.deepEqual(d.knowledgeTags,def.knowledgeTags);
  assert.equal(x.length,x0.length);assert.ok(!state(m).view.issue);
  for(const [j,z] of x.entries()){
   assert.equal(+z.toFixed(2),z);if(j)assert.ok(z-x[j-1]>.79);
   assert.ok(Math.abs(z/m.L-x0[j]/base.L)<1e-12);
  }
  m.components.forEach((c,j)=>{
   const old=base.components[j];assert.equal(c.kind,old.kind);
   for(const f of ['x','end'])assert.equal(x.indexOf(c[f]),x0.indexOf(old[f]));
   for(const f of ['value','fx','endValue'])if(f in c){
    assert.equal(Math.sign(c[f]),Math.sign(old[f]));
    if(Math.abs(c[f])>1e-8)assert.equal(+c[f].toFixed(2),c[f]);
   }
  });
 }
});
