import test from 'node:test';
import assert from 'node:assert/strict';
import {properties,standard,defaults} from './dist/section-geometry.mjs';
import {editor} from './dist/section-editor.mjs';
test('编辑、撤销、重做、对齐与文件恢复',()=>{
 const e=editor();e.detach();e.remove();e.change({width:100,height:40});
 e.add('circle','subtract');e.change({radius:6});const q=properties(e.model());assert.equal(q.A,4000-36*Math.PI);
 e.undo();e.redo();assert.deepEqual(properties(e.model()),q);
 e.add('rectangle','add');e.align(0,'001');e.align(0,'122');assert.ok(properties(e.model()).connected);
 e.load(JSON.parse(JSON.stringify(q.model)));assert.equal(properties(e.model()).A,q.A);
 assert.throws(()=>e.load({}));assert.equal(properties(e.model()).A,q.A);
 e.add('triangle','add');e.change({rotation:24,z:300});assert.equal(properties(e.model()).connected,false);
});
for(const k of ['angle','walls','offT','asymI'])test('组合截面整体平移旋转 '+k,()=>{
 const m=standard(k,defaults),q=properties(m),t=37*Math.PI/180,a=Math.cos(t),b=Math.sin(t);
 m.parts=m.parts.map(p=>({...p,z:322+a*p.z-b*p.y,y:87+b*p.z+a*p.y,rotation:37}));
 const r=properties(m);assert.ok(r.connected);
 for(const x of ['principalMax','principalMin','A'])assert.ok(Math.abs(r[x]/q[x]-1)<1e-11);
 assert.ok(Math.abs(r.cz-(322+a*q.cz-b*q.cy))<1e-10);
 assert.ok(Math.abs(Math.sin((r.principalAngle-q.principalAngle)*Math.PI/180-t))<1e-10);
});
