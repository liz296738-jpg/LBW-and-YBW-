import test from 'node:test';
import assert from 'node:assert/strict';
import {example,force,moment} from './dist/planar/model.mjs';
import {solve} from './dist/planar/solver.mjs';
import {state,sample} from './scripts/audit-271.mjs';
import {evaluate} from './dist/diagram-grade.mjs';
import {beamCSV} from './dist/beam-precision.mjs';
for(const kind of ['udl','linear'])test('P0 零强度 '+kind+' 保留原始建模信息',()=>{
 const model={L:3,A:100,E:206,I:8000,components:[{id:1,kind:'fixed',x:0},{id:2,kind:'couple',x:1,value:1},{id:3,kind,x:3/7,end:2.5,value:0,...(kind==='linear'?{endValue:0}:{})}]};
 const original=structuredClone(model),s=state(model);
 assert.equal(s.view.issue,'');assert.equal(s.view.reactions[0].R,0);assert.equal(s.view.reactions[0].C,-1);
 assert.equal(s.view.inspect(.5).right.M,1);assert.equal(s.view.inspect(1.5).right.M,0);
 assert.ok(beamCSV(s.view,false));assert.equal(evaluate(s,sample(s)).score,100);
 assert.deepEqual(model,original);
});
for(const k of ['x','y','moment'])test('P0 十进制抵消只在对应分量生效 '+k,()=>{
 const m=example('simple');
 m.loads=[force('P','B',0,-10),...[.1,.2,-.3].map((v,i)=>k==='moment'?moment('M'+i,'B',v):force('F'+i,'B',k==='x'?v:0,k==='y'?v:0))];
 const s=solve(m);assert.equal(s.status,'Success');for(const r of s.reactions)assert.ok(Math.abs(r.fy-5)<1e-10);
});
test('P0 尾差真实非零时不得借十进制抵消放行',()=>{
 const m=example('simple');m.loads=[.1,.2,-.30000000000000004].map((v,i)=>force('F'+i,'B',v,0));
 assert.equal(solve(m).status,'Warning');
});
test('P0 非同点反向力保留力矩',()=>{
 const m=example('incline');m.loads=[force('F1','A',10,0),force('F2','B',-10,0)];
 const s=solve(m);assert.equal(s.status,'Success');assert.ok(Math.abs(s.reactions[0].mz+40)<1e-9);
});
