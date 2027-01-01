import assert from 'node:assert/strict';
import fs from 'node:fs';
import {solveGeneralBeam,exampleBeam,beamExamples,beamKeyPoints,beamSegmentAt} from './dist/general-beam.mjs';
import {normalizeBeamModel,encodeMDL,parseMDL,encodeBeamJSON,decodeBeamJSON,decodeModel} from './dist/beam-model.mjs';
const model=(L,c)=>({L,E:206,A:100,I:8000,components:c.map((p,i)=>({...p,id:i+1}))});
const pin=x=>({kind:'pin',x}),roller=x=>({kind:'roller',x}),fixed=x=>({kind:'fixed',x}),point=(x,value,fx=0)=>({kind:'point',x,value,fx});
const UDL=(x,end,value)=>({kind:'udl',x,end,value}),LIN=(x,end,value,endValue)=>({kind:'linear',x,end,value,endValue});
const cases=[];
function check(name,m,reason,expected,read){
 const r=solveGeneralBeam(m),actual=read(r);let pass=true;
 for(const k of Object.keys(expected)){const v=actual[k],e=expected[k],tol=1e-7*Math.max(1,Math.abs(e));assert.ok(Number.isFinite(v)&&Math.abs(v-e)<=tol,name+' '+k+': '+v+' != '+e);}
 for(const e of [r.eqX,r.eqF,r.eqM])assert.ok(Math.abs(e)<1e-6);
 cases.push({name,model:m,theory:reason,expected,actual,tolerance:'1e-7 × max(1, |expected|); balance < 1e-6',status:'PASS'});
}
const reaction=r=>({RA:r.reactions[0].R,RB:r.reactions[1]?.R,M:Math.abs(r.extrema.M.M)});
for(const L of [4,6,8])for(const a of [L/4,L/2,L*3/4]){
 const P=20,b=L-a;check('简支集中力 L='+L+', a='+a,model(L,[pin(0),roller(L),point(a,P)]),'ΣF=0, ΣM_A=0; M(a)=Pab/L',{RA:P*b/L,RB:P*a/L,M:P*a*b/L},reaction);
}
for(const L of [4,6,8]){
 const P=12,q=4;
 check('简支均布 L='+L,model(L,[pin(0),roller(L),UDL(0,L,q)]),'RA=RB=qL/2; Mmax=qL²/8; wmax=5qL⁴/(384EI)',{RA:q*L/2,RB:q*L/2,M:q*L**2/8,w:5*q*L**4/(384*206*8000*.01)},r=>({...reaction(r),w:Math.abs(r.extrema.w.w)}));
 check('悬臂端部集中 L='+L,model(L,[fixed(0),point(L,P)]),'R=P; C=PL; w(L)=−PL³/(3EI)',{R:P,C:P*L,w:-P*L**3/(3*206*8000*.01)},r=>({R:r.reactions[0].R,C:r.reactions[0].C,w:r.probe(L).left.w}));
 check('悬臂全长均布 L='+L,model(L,[fixed(0),UDL(0,L,q)]),'R=qL; C=qL²/2; w(L)=−qL⁴/(8EI)',{R:q*L,C:q*L**2/2,w:-q*L**4/(8*206*8000*.01)},r=>({R:r.reactions[0].R,C:r.reactions[0].C,w:r.probe(L).left.w}));
 check('悬臂端力偶 L='+L,model(L,[fixed(0),{kind:'couple',x:L,value:P}]),'C=−M; M(x)=M; w(L)=ML²/(2EI)',{C:-P,M:P,w:P*L**2/(2*206*8000*.01)},r=>({C:r.reactions[0].C,M:r.probe(L/2).left.M,w:r.probe(L).left.w}));
 for(const q0 of [0,2,6]){
  const q1=6-q0/2,F=L*(q0+q1)/2,MB=L*L*(q0+2*q1)/6;
  check('简支线性 q0='+q0+' q1='+q1+' L='+L,model(L,[pin(0),roller(L),LIN(0,L,q0,q1)]),'分布力积分 W=L(q0+q1)/2；关于左端矩 L²(q0+2q1)/6',{RA:F-MB/L,RB:MB/L,Mend:0},r=>({RA:r.reactions[0].R,RB:r.reactions[1].R,Mend:r.probe(L).left.M}));
  check('悬臂线性 q0='+q0+' q1='+q1+' L='+L,model(L,[fixed(0),LIN(0,L,q0,q1)]),'由单位载荷法，端挠度 −L⁴(4q0+11q1)/(120EI)',{R:F,C:MB,w:-(L**4)*(4*q0+11*q1)/(120*206*8000*.01)},r=>({R:r.reactions[0].R,C:r.reactions[0].C,w:r.probe(L).left.w}));
 }
 check('简支斜向集中 L='+L,model(L,[pin(0),roller(L),point(L/2,12,8)]),'ΣFx=0; RA=RB=6; N=8 (左),0 (右)',{RA:6,RB:6,Rx:-8,Nleft:8,Nright:0},r=>({RA:r.reactions[0].R,RB:r.reactions[1].R,Rx:r.reactions[0].Rx,Nleft:r.probe(L/2).left.N,Nright:r.probe(L/2).right.N}));
}
check('中间支座连续梁',exampleBeam('continuous'),'等跨等均布载荷的三弯矩方程；中间M=−ql²/8',{Rmid:25,Mmid:-10},r=>({Rmid:r.reactions[1].R,Mmid:r.probe(4).left.M}));
const H=exampleBeam('continuous');H.components.push({id:99,kind:'hinge',x:4});
check('中间内铰与滚动支座',H,'内铰 M=0，分别按简支梁求反力',{Rmid:20,Mleft:0,Mright:0},r=>({Rmid:r.reactions[1].R,Mleft:r.probe(4).left.M,Mright:r.probe(4).right.M}));
check('45度链杆',exampleBeam('linkDemo'),'链杆沿轴反力；Rx=Ry=6',{Rx:6,Ry:6,S:6*Math.sqrt(2)},r=>({Rx:r.reactions[1].Rx,Ry:r.reactions[1].R,S:r.reactions[1].S}));
for(const key of Object.keys(beamExamples)){
 const m=normalizeBeamModel(exampleBeam(key));
 for(const result of [parseMDL(encodeMDL(m)),decodeBeamJSON(encodeBeamJSON(m))])assert.deepEqual(result,m);
}
const mdl='MDL 1.0\nUNITS m kN GPa cm2 cm4\nBEAM L=4 E=206 A=100 I=8000\nSUPPORT PIN X=0\nSUPPORT ROLLER X=4 ANGLE=90\nFORCE X=2 FX=0 FY=-20';
const verified=parseMDL(mdl);check('MDL教材例题',verified,'RA=RB=10，Mmax=20，ΔV=-20',{RA:10,RB:10,M:20,jump:-20},r=>({...reaction(r),jump:r.probe(2).right.V-r.probe(2).left.V}));
const bad=[mdl.replace('MDL 1.0','MDL 2.0'),mdl.replace('E=206','E=?'),mdl+'\nUNKNOWN 尺寸不清',mdl+'\nSUPPORT FIXED X=0',mdl.replace('FY=-20','FY=NaN'),mdl.replace('FX=0','FX=0 FX=2'),mdl+'\nFRAME A B',mdl.replace('FY=-20','FY=alert(1)'),mdl.replace('X=2','X=6'),mdl.replace('ANGLE=90','ANGLE=200'),mdl.replace('UNITS m','UNITS mm')];
for(const b of bad)assert.throws(()=>parseMDL(b));
const j=JSON.parse(encodeBeamJSON(verified));assert.throws(()=>decodeBeamJSON({...j,version:2}));assert.throws(()=>decodeBeamJSON({...j,units:{...j.units,length:'mm'}}));assert.throws(()=>decodeBeamJSON({...j,model:{...j.model,unknown:1}}));
for(const [kind,key] of [['roller','angle'],['point','fx']]){const invalid=structuredClone(j);invalid.model.components.find(c=>c.kind===kind)[key]=null;assert.throws(()=>decodeBeamJSON(invalid));}
assert.throws(()=>solveGeneralBeam(model(6,[roller(0),roller(6),point(3,0,12)])),/水平约束/);
assert.throws(()=>solveGeneralBeam(model(6,[pin(0),point(3,10)])),/不稳定|机构|约束/);
const r=solveGeneralBeam(exampleBeam('triangular')),kp=beamKeyPoints(r);assert.ok(kp.some(p=>Math.abs(p.x-6/Math.sqrt(3))<1e-7));assert.equal(beamSegmentAt(r,3).qSlope,1);
fs.writeFileSync('docs/standard-case-results.json',JSON.stringify({version:'2.2-beta',cases,invalidModelTests:bad.length+7,roundtrips:Object.keys(beamExamples).length*2},null,2));
console.log('PASS: '+cases.length+' independently derived beam reference cases; '+Object.keys(beamExamples).length*2+' MDL/JSON round trips; '+(bad.length+7)+' invalid tests; exact critical points.');
