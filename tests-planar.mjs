import test from 'node:test';
import assert from 'node:assert/strict';
import {example,empty,member,support,force,moment} from './dist/planar/model.mjs';
import {solve} from './dist/planar/solver.mjs';
import {localK,transform} from './dist/planar/frame-element.mjs';
const EA=2060000,EI=16480;
let worst=0,assertions=0;
const near=(x,y)=>{
 const error=Math.abs(x-y),scale=Math.max(1e-4,Math.abs(y));
 worst=Math.max(worst,error/scale);assertions++;
 assert.ok(error<1e-9*scale,x+' ≠ '+y);
};
test.after(()=>console.log('Planar reference comparisons',assertions,'max scaled error',worst));
function run(m){const s=solve(m);assert.equal(s.status,'Success',s.message);return s}
function cant(x=4,y=0,...loads){
 const m=example('incline');Object.assign(m.nodes[1],{x,y});m.loads=loads;return m;
}
const make=(fx,fy,c=0)=>cant(4,0,force('P','B',fx,fy),moment('C','B',c));
test('A01 轴向拉伸',()=>{const r=run(make(8,0));near(r.nodes[1].ux,32/EA);near(r.members[0].N,8);near(r.reactions[0].fx,-8)});
test('A02 悬臂端力',()=>{const r=run(make(0,-3));near(r.nodes[1].uy,-64/EI);near(r.nodes[1].theta,-24/EI);near(r.members[0].V,3);near(r.members[0].Mi,-12);near(r.reactions[0].mz,12)});
test('A03 简支跨中力',()=>{const r=run(example('simple'));near(r.nodes[1].uy,-12*216/(48*EI));near(r.reactions[1].fy,6);near(r.members[0].Mj,18);near(r.members[1].Mi,18)});
test('A04 3-4-5 杆轴向拉力',()=>{const r=run(cant(3,4,force('F','B',6,8)));near(r.nodes[1].ux,30/EA);near(r.nodes[1].uy,40/EA);near(r.members[0].N,10)});
test('A05 悬臂端偶',()=>{const r=run(make(0,0,4));near(r.nodes[1].uy,32/EI);near(r.nodes[1].theta,16/EI);near(r.reactions[0].mz,-4)});
test('A06 简支两端反向力偶纯弯',()=>{const m=example('simple');m.loads=[moment('Ma','A',-3),moment('Mc','C',3)];const r=run(m);near(r.nodes[1].uy,-3*36/(8*EI));near(r.members[1].V,0);near(r.members[1].Mi,3)});
test('A07 压弯和力偶叠加',()=>{const r=run(make(-4,6,-2));near(r.nodes[1].ux,-16/EA);near(r.nodes[1].uy,(128-16)/EI);near(r.members[0].Mi,22)});
test('A08 竖直悬臂',()=>{const r=run(cant(0,4,force('P','B',6,-4)));near(r.nodes[1].ux,128/EI);near(r.nodes[1].uy,-16/EA);near(r.reactions[0].mz,24)});
test('A09 连续分段梁端力',()=>{const m=example('simple');m.supports=[support('R','A','fixed')];m.loads=[force('F','C',0,-2)];const r=run(m);near(r.nodes[2].uy,-144/EI);near(r.nodes[1].uy,-45/EI);near(r.members[1].Mi,-6)});
test('A10 异材料变截面串联杆',()=>{const m=example('simple');m.materials.push({id:'Al',E:70});m.sections.push({id:'S2',A:50,I:2500});Object.assign(m.members[1],{material:'Al',section:'S2'});m.loads=[force('P','C',7,0)];near(run(m).nodes[2].ux,21/EA+21/350000)});
test('A11 支座法线 45 度',()=>{const m=example('simple');m.supports[1].normalDeg=45;const r=run(m);near(r.reactions[1].fx,6);near(r.reactions[1].fy,6);near(r.nodes[2].ux+r.nodes[2].uy,0)});
test('A12 斜向集中力同时有轴向和横向位移',()=>{const r=run(make(3,-4));near(r.nodes[1].ux,12/EA);near(r.nodes[1].uy,-256/(3*EI));near(r.reactions[0].mz,16)});
test('A13 刚接折杆，单位荷载法',()=>{const r=run(example('elbow'));near(r.nodes[2].uy,-30/EA-10*(4*4*3+64/3)/EI);near(r.nodes[2].ux,180/EI);near(r.members[0].N,-10);near(r.members[0].Mi,-40);near(r.members[1].Mi,-40);near(r.reactions[0].mz,40)});
test('A14 两端固支跨中力',()=>{const m=example('simple');m.supports[0].type='fixed';m.supports[1]=support('R2','C','fixed');const r=run(m);near(r.nodes[1].uy,-12*216/(192*EI));near(r.members[0].Mi,-9);near(r.members[0].Mj,9)});
test('A15 右固悬臂负局部方向',()=>{const r=run(cant(-4,0,force('F','B',0,-3)));near(r.reactions[0].mz,-12);near(r.nodes[1].theta,24/EI);near(r.members[0].V,-3)});
test('A16 刚接折杆端力偶',()=>{const m=example('elbow');m.loads=[moment('T','C',3)];const r=run(m);near(r.nodes[2].theta,21/EI);near(r.nodes[2].ux,-13.5/EI);near(r.nodes[2].uy,60/EI)});
test('A17 支座节点直接加载',()=>{const m=make(0,0);m.loads=[force('F','A',3,5),moment('M','A',8)];const r=run(m);near(r.reactions[0].mz,-8);near(r.reactions[0].fy,-5);near(r.nodes[1].uy,0)});
test('A18 异刚度悬臂纯弯',()=>{const m=example('simple');m.materials.push({id:'Al',E:70});m.members[1].material='Al';m.supports=[support('R','A','fixed')];m.loads=[moment('T','C',2)];const r=run(m);near(r.nodes[2].theta,6/EI+6/5600);near(r.nodes[2].uy,27/EI+9/5600)});
test('A19 简支跨中偶',()=>{const m=example('simple');m.loads=[moment('T','B',6)];const r=run(m);near(r.reactions[0].fy,1);near(r.members[0].Mj,3);near(r.members[1].Mi,-3);near(r.nodes[1].uy,0)});
test('A20 45 度杆法向力',()=>{const r=run(cant(2,2,force('P','B',3,-3)));near(r.members[0].Mi,-12);near(r.nodes[1].uy,-(Math.sqrt(8)**3)/EI);near(r.nodes[1].theta,-12*Math.SQRT2/EI)});
test('A21 两跨连续梁对称跨中力',()=>{
 const m=empty();m.nodes=[0,1,2,3,4].map(x=>({id:'N'+x,x,y:0}));m.members=[0,1,2,3].map(i=>member('M'+i,'N'+i,'N'+(i+1)));
 m.supports=[0,2,4].map(i=>support('S'+i,'N'+i,i?'roller':'pin'));m.loads=[force('F','N1',0,-8),force('G','N3',0,-8)];
 const r=run(m);near(r.members[1].Mj,-3);near(r.reactions[1].fy,11);near(r.reactions[0].fy,2.5);
});
test('E01 三种刚体运动无内力及单位转角端力',()=>{
 const k=localK(4,EA,EI);for(const u of [[1,0,0,1,0,0],[0,1,0,0,1,0],[0,0,1,0,4,1]])for(const row of k)near(row.reduce((s,v,i)=>s+v*u[i],0),0);
 near(k[1][2],6*EI/16);near(k[2][2],EI);near(k[5][2],EI/2);near(k[0][3],-EA/4);
 const T=transform(.6,.8);near(T[0][1],.8);near(T[1][0],-.8);
});
