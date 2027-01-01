import test from 'node:test';
import assert from 'node:assert/strict';
import {properties as calc,standard,defaults,shapes,schema,material} from './dist/section-geometry.mjs';
import {beamSection} from './dist/sections.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<2e-8+1e-10*Math.abs(b),a+' ≠ '+b);
const q=k=>calc(standard(k,defaults));
// Raw integrals in the original frame by endpoint antiderivatives
const R=(l,r,b,t,s=1)=>[[0,0],[1,0],[0,1],[0,2],[2,0],[1,1]].map(([i,j])=>s*(r**(i+1)-l**(i+1))*(t**(j+1)-b**(j+1))/((i+1)*(j+1)));
const outer=R(-50,50,0,150),bottom=R(-50,50,0,14),top=R(-50,50,136,150);
const refs={
 rect:[outer],i:[bottom,top,R(-5,5,14,136)],t:[top,R(-5,5,0,136)],
 channel:[outer,R(-40,50,14,136,-1)],box:[outer,R(-44,44,6,144,-1)],
 angle:[outer,R(-40,50,14,150,-1)],cross:[R(-5,5,0,150),R(-50,-5,68,82),R(5,50,68,82)],
 offT:[top,R(13,23,0,136)],asymI:[bottom,R(-40,40,140,150),R(13,23,14,140)],
 walls:[outer,R(-41,44,12,140,-1)]};
for(const [k,terms] of Object.entries(refs))test('原点定积分 '+k,()=>{
 const [A,Z,Y,U,V,W]=terms.reduce((a,b)=>a.map((x,i)=>x+b[i])),m=q(k);
 assert.ok(m.connected);[A,Z/A,Y/A,U-Y*Y/A,V-Z*Z/A,W-Z*Y/A].forEach((v,i)=>close(m[['A','cz','cy','Iz','Iy','Izy'][i]],v));
 close(m.Qz,Y);close(m.Qy,Z);close(m.Wtop,m.Iz/(150-Y/A));close(m.ry,Math.sqrt(m.Iy/A));
});
for(const k of ['tube','circle'])test('圆环积分 '+k,()=>{
 const m=q(k),r=k==='tube'?39:0;close(m.A,Math.PI*(45**2-r**2));close(m.Iz,Math.PI*(45**4-r**4)/4);
 close(m.torsion.J,2*m.Iz);assert.equal(m.principalAngle,null);close(m.cy,45);
});
const base={id:'a',type:'rectangle',width:60,height:20,z:75,y:-25,operation:'add',rotation:0};
for(const rotation of [-45,0,30,45,90,135,180,317])test('解析旋转 '+rotation,()=>{
 const m=calc(schema([{...base,rotation}])),t=rotation*Math.PI/90;
 close(m.Iz,2e5-16e4*Math.cos(t));close(m.Iy,2e5+16e4*Math.cos(t));close(m.Izy,16e4*Math.sin(t));
 close(m.principalMax,36e4);close(m.principalMin,4e4);close(Math.abs(Math.sin((m.principalAngle-rotation)*Math.PI/180)),1);
 close(m.cz,75);close(m.cy,-25);
});
test('正方形无唯一主轴',()=>assert.equal(calc(schema([{...base,height:60,rotation:33}])).principalAngle,null));
for(const rotation of [0,90])test('三角形 '+rotation,()=>{
 const m=calc(schema([{...base,type:'triangle',rotation}]));
 close(m.A,600);close(m.Izy,(rotation?1:-1)*60**2*20**2/72);close(m.Iz,600*(rotation?60:20)**2/18);
});
const hole={id:'h',operation:'subtract',type:'circle',radius:5,z:80,y:-22};
test('偏心孔扣除全部积分',()=>{
 const m=calc(schema([base,hole])),B=Math.PI*25;close(m.A,1200-B);
 close(m.Izy,-15*1200*B/m.A);close(m.Iz,4e4-B*25/4-9*1200*B/m.A);
 assert.ok(!material(m,[80,-22]));assert.equal(m.torsion,null);
});
for(const k of Object.keys(shapes))test('缩放与旧截面对照 '+k,()=>{
 const p=Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,v/2])),m=calc(standard(k,p));
 for(const key of ['A','Iz','Iy','Izy','principalMax','principalMin','Wbottom','rz'])close(m[key]*2**(key==='A'?2:key==='rz'?1:key==='Wbottom'?3:4),q(k)[key]);
 if(['i','channel','rect','t','box','circle','tube'].includes(k)){
 const old=beamSection({...p,shape:k});for(const key of ['A','Iz','Iy','Izy','cy','cz'])close(m[key],old[key]);
 }
});
test('仅边缝连续，点接触和间隔均不接受共同受力',()=>{
 for(const [z,y,ok] of [[135,-25,true],[135,-5,false],[136,-25,false]])assert.equal(calc(schema([base,{...base,id:'b',z,y}])).connected,ok);
});
for(const [i,v] of [[base,base],[base,{...base,id:'b'}],[base,{...hole,y:-18}],[base,hole,{...hole,id:'k',z:81}],[{...base,height:0}],[hole],[{...base,width:-1}],[{...base,width:.01,height:1e5}],[{...base,type:'polygon',vertices:[[0,0],[1,1],[0,1],[1,0]]}],[base,{...base,id:'b',rotation:60,z:110}],[{...base,z:Infinity}]].entries())test('非法几何 '+i,()=>assert.throws(()=>calc(schema(v))));
test('独立协议及尺寸校验',()=>{
 for(const key of ['version','units','schema','id','revision'])assert.throws(()=>calc({...schema([base]),[key]:'?'}));
 for(const k of Object.keys(shapes))assert.throws(()=>standard(k,{...defaults,b:0,D:0}));
 for(const k of ['asymI','offT'])assert.throws(()=>standard(k,{...defaults,offset:65}));
});
