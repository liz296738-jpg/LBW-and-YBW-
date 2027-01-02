import {test} from 'node:test';
import assert from 'node:assert/strict';
import {grade,gradeZeros} from './dist/truss/practice.mjs';
for(const [name,answer,unit,state,n,issue] of [
 ['三位有效数字','-7.21','kN','受压',-2*Math.sqrt(13),''],
 ['牛顿','-7210','N','受压',-2*Math.sqrt(13),''],
 ['单位错','4','N','受拉',4,'数值'],
 ['符号错','-4','kN','受拉',4,'符号'],
 ['拉压错','4','kN','受压',4,'拉压'],
 ['未知单位','4','kg','受拉',4,'单位'],
 ['零不吞小力','0','kN','受拉',1e-21,'数值'],
 ['真实微力','1e-21','kN','受拉',1e-21,''],
 ['理论零','0','kN','零力',0,''],
 ['漏填','','kN','受拉',4,'未填写'],
 ['无效','Infinity','kN','受拉',4,'无效']
])test(name,()=>assert.ok(issue?grade(answer,unit,state,n).includes(issue):grade(answer,unit,state,n)===''));
test('零力杆错选及遗漏',()=>{
 const errors=gradeZeros(new Set(['AB']),new Map([['CD',{}]]));
 assert.ok(errors.some(a=>a.id==='AB'&&a.reason.includes('误选')));
 assert.ok(errors.some(a=>a.id==='CD'&&a.reason.includes('遗漏')));
 assert.deepEqual(gradeZeros(new Set(['CD']),new Map([['CD',{}]])),[]);
});
