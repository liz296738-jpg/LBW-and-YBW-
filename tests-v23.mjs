import assert from 'node:assert/strict';
import fs from 'node:fs';
import {exampleBeam,beamExamples,solveGeneralBeam,beamKeyPoints} from './dist/general-beam.mjs';
import {solveBeamStatics,solveBeamForAvailableData,distributedPart} from './dist/beam-statics.mjs';
import {cutFreeBody} from './dist/beam-teaching.mjs';
import {decodeBeamDraft,confirmBeamDraft,encodeDraftJSON,encodeDraftMDL,encodeMDL,encodeBeamJSON,decodeModel} from './dist/beam-model.mjs';
const near=(a,b,label='')=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-6+1e-7*Math.max(Math.abs(a),Math.abs(b)),label+': '+a+' != '+b);
const model=(L,cs)=>({L,E:206,A:100,I:8000,components:cs.map((c,i)=>({...c,id:i+1}))});
const pin=x=>({kind:'pin',x}),roll=(x,angle=90)=>({kind:'roller',x,angle}),fixed=x=>({kind:'fixed',x}),pt=(x,value,fx=0)=>({kind:'point',x,value,fx}),C=(x,value)=>({kind:'couple',x,value}),Q=(x,end,value)=>({kind:'udl',x,end,value}),lin=(x,end,value,endValue)=>({kind:'linear',x,end,value,endValue}),hinge=x=>({kind:'hinge',x}),guide=x=>({kind:'guide',x});
const refs=[];
function caseOf(name,m,checks,reference){
 const elastic=solveGeneralBeam(m),stat=solveBeamStatics({...m,E:null,A:null,I:null});
 const get=(s,k)=>{const [a,b,c,d]=k.split(':');return a==='R'?s.reactions[+b][c]:a==='P'?s.probe(+b)[c][d]:s.extrema[b][b];};
 for(const [key,val] of Object.entries(checks)){near(get(stat,key),val,name+' static '+key);near(get(elastic,key),val,name+' elastic '+key);}
 for(const x of [...new Set([...beamKeyPoints(stat).map(p=>p.x),m.L*.37])])for(const limit of ['left','right'])for(const side of ['left','right']){const b=cutFreeBody(m,stat,x,side,limit),p=stat.probe(x)[limit];for(const k of ['N','V','M'])near(b.result[k],p[k],name+' FBD '+side+' '+limit+' '+k+' '+x);}
 assert.equal(stat.extrema.w,null);assert.equal(stat.probe(m.L*.5).left.w,null);
 refs.push({name,model:m,checks,reference,status:'PASS'});
}
const S=(...cs)=>model(4,[pin(0),roll(4),...cs]),F=(...cs)=>model(4,[fixed(0),...cs]);
caseOf('左支座集中力',S(pt(0,12)),{'R:0:R':12,'R:1:R':0,'P:2:left:M':0},'同坐标外力直接由支座平衡');
caseOf('右支座集中力',S(pt(4,12)),{'R:0:R':0,'R:1:R':12,'P:2:left:V':0},'同坐标外力直接由支座平衡');
caseOf('两端集中力',S(pt(0,7),pt(4,5)),{'R:0:R':7,'R:1:R':5,'P:2:left:M':0},'支座处荷载分别平衡');
caseOf('端点逆时针力偶',S(C(0,8)),{'R:0:R':2,'R:1:R':-2,'P:0:right:M':-8,'P:2:left:M':-4},'ΣM0=0; M(0+)=-C');
caseOf('右端逆时针力偶',S(C(4,8)),{'R:0:R':2,'R:1:R':-2,'P:4:left:M':8},'ΣM0=0; M(L-)=C');
caseOf('重合集中力',S(pt(1,4),pt(1,8)),{'R:0:R':9,'R:1:R':3,'P:1:left:V':9,'P:1:right:V':-3,'P:1:right:M':9},'总P=12,a=1,b=3');
caseOf('重合反向集中力',S(pt(2,8),pt(2,-3)),{'R:0:R':2.5,'P:2:right:V':-2.5,'P:2:left:M':5},'净P=5');
caseOf('重合力偶',S(C(2,6),C(2,-2)),{'R:0:R':1,'R:1:R':-1,'P:2:left:M':2,'P:2:right:M':-2},'净C=4');
caseOf('集中力与集中力偶重合',S(pt(1,8),C(1,4)),{'R:0:R':7,'R:1:R':1,'P:1:left:M':7,'P:1:right:M':3,'P:1:right:V':-1},'ΣM0=-8+4+4RB=0');
caseOf('全跨均布和点力',S(Q(0,4,2),pt(1,4)),{'R:0:R':7,'R:1:R':5,'P:1:left:V':5,'P:1:right:V':1,'P:2:left:M':6},'等效均布8@2，点力4@1');
caseOf('局部均布叠加',S(Q(0,3,2),Q(1,4,4)),{'R:0:R':8.25,'R:1:R':9.75,'P:2:left:V':.25,'P:2:left:M':10.5},'6@1.5与12@2.5');
caseOf('反向三角',S(lin(0,4,0,-6)),{'R:0:R':-4,'R:1:R':-8,'P:2:left:V':-1,'P:2:left:M':-6},'上向12@8/3');
caseOf('下降三角',S(lin(0,4,6,0)),{'R:0:R':8,'R:1:R':4,'P:2:left:V':-1,'P:2:left:M':6},'下向12@4/3');
caseOf('变号线性净力零',S(lin(0,4,3,-3)),{'R:0:R':2,'R:1:R':-2,'P:2:left:V':-1,'P:2:left:M':0},'积分总力0，外力矩+8');
caseOf('变号非对称梯形',S(lin(0,4,-2,6)),{'R:0:R':4/3,'R:1:R':20/3,'P:2:left:V':4/3,'P:2:left:M':4},'总下力8，载荷矩80/3');
caseOf('正梯形',S(lin(0,4,2,6)),{'R:0:R':20/3,'R:1:R':28/3,'P:2:left:V':2/3,'P:2:left:M':8},'均布8@2 + 三角8@8/3');
caseOf('局部梯形',S(lin(1,3,2,4)),{'R:0:R':17/6,'R:1:R':19/6,'P:1:left:M':17/6},'6@19/9? 矩=38/3; 左反力=17/6');
caseOf('悬臂自由端力',F(pt(4,5)),{'R:0:R':5,'R:0:C':20,'P:2:left:M':-10},'悬臂端载荷');
caseOf('悬臂自由端力偶',F(C(4,7)),{'R:0:C':-7,'P:2:left:M':7,'P:2:left:V':0},'常弯矩M=C');
caseOf('悬臂固定端力偶',F(C(0,7)),{'R:0:C':-7,'P:2:left:M':0},'同点外力矩抵消');
caseOf('悬臂反向力',F(pt(3,-4)),{'R:0:R':-4,'R:0:C':-12,'P:2:left:M':4},'向上集中力');
caseOf('悬臂轴向受拉',F(pt(4,0,9)),{'R:0:Rx':-9,'P:2:left:N':9},'水平平衡');
caseOf('悬臂轴向受压',F(pt(4,0,-9)),{'R:0:Rx':9,'P:2:left:N':-9},'水平平衡');
caseOf('悬臂斜力',F(pt(4,6,8)),{'R:0:Rx':-8,'R:0:R':6,'R:0:C':24,'P:2:left:N':8,'P:2:left:M':-12},'Fx=8,Fy=-6');
caseOf('自由端左侧悬臂',model(4,[fixed(4),pt(0,5)]),{'R:0:R':5,'R:0:C':-20,'P:2:left:V':-5,'P:2:left:M':-10},'右固定支座，左端受力');
caseOf('外伸段载荷',model(6,[pin(0),roll(4),pt(6,4)]),{'R:0:R':-2,'R:1:R':6,'P:4:left:M':-8,'P:4:right:V':4},'RB=4×6/4');
caseOf('左外伸段载荷',model(6,[pin(2),roll(6),pt(0,4)]),{'R:0:R':6,'R:1:R':-2,'P:2:left:M':-8},'以x=2支座取矩');
caseOf('斜向滚动约束及斜力',model(4,[pin(0),roll(4,45),pt(2,10,5)]),{'R:0:Rx':-10,'R:1:Rx':5,'R:1:R':5,'P:2:left:N':10,'P:2:right:N':5},'45°反力两分量相同');
caseOf('水平刚体自由但无水平力',model(4,[roll(0),roll(4),pt(2,10)]),{'R:0:R':5,'R:1:R':5,'P:2:left:N':0},'仅容许统一水平平移');
caseOf('内铰右跨点力',model(8,[fixed(0),hinge(4),roll(8),pt(6,8)]),{'R:0:R':4,'R:0:C':16,'R:1:R':4,'P:4:left:M':0,'P:6:left:M':8},'右跨简支，铰力4');
caseOf('内铰左跨点力',model(8,[fixed(0),hinge(4),roll(8),pt(2,8)]),{'R:0:R':8,'R:0:C':16,'R:1:R':0,'P:4:left:M':0},'右跨无载故铰竖力0');
caseOf('内铰位置集中力',model(8,[fixed(0),hinge(4),roll(8),pt(4,8)]),{'R:0:R':8,'R:0:C':32,'R:1:R':0,'P:4:right:M':0},'铰上力由固定端承担，右跨反力零');
caseOf('内铰旁集中力',model(8,[fixed(0),hinge(4),roll(8),pt(4.1,8)]),{'R:0:R':7.8,'R:0:C':31.2,'R:1:R':.2,'P:4.1:left:M':.78},'右跨长度4，a=.1');
caseOf('悬臂变号分布净力零',F(lin(0,4,3,-3)),{'R:0:R':0,'R:0:C':-8,'P:0:right:M':8,'P:4:left:M':0},'积分净力0、力矩+8');
caseOf('导向端与垂直滚动组合',model(4,[guide(0),roll(4,0),pt(4,6,3)]),{'R:0:R':6,'R:0:C':24,'R:1:Rx':-3,'P:2:left:M':-12},'导向限制竖向和转角，水平反力在右');
const draft='MDL 1.0\nUNITS m kN GPa cm2 cm4\nBEAM L=4 E=? A=? I=?\nSUPPORT PIN X=0\nSUPPORT ROLLER X=4 ANGLE=90\nFORCE X=2 FX=0 FY=-20';
const d=decodeBeamDraft('\ufeff说明如下\r\n```mdl\r\n'+draft.replaceAll('\n','\r\n')+'\r\n```\r\n识别完毕。');
assert.equal(d.model.E,null);near(solveBeamForAvailableData(confirmBeamDraft(d)).probe(2).left.M,20);assert.deepEqual(decodeBeamDraft(encodeDraftJSON(d.model)).model,d.model);assert.deepEqual(decodeBeamDraft(encodeDraftMDL(d.model)).model,d.model);
assert.equal(decodeBeamDraft(draft.replaceAll('=',' ＝ ').replaceAll('?', '？')).model.A,null);
assert.throws(()=>confirmBeamDraft(decodeBeamDraft(draft.replace('L=4','L=?'))));assert.throws(()=>confirmBeamDraft(decodeBeamDraft(draft+'\nUNKNOWN 多杆结构')));assert.throws(()=>decodeBeamDraft(draft+'\n'+draft));assert.throws(()=>decodeBeamDraft('```mdl\n'+draft+'\n```\n```mdl\n'+draft+'\n```'));assert.throws(()=>decodeBeamDraft(draft+'\nNODE A X=0'));assert.throws(()=>decodeBeamDraft(draft+'\nforce malicious()'));assert.throws(()=>confirmBeamDraft(decodeBeamDraft(draft.replace('FY=-20','FY=?'))));assert.throws(()=>solveBeamStatics({...exampleBeam('continuous'),E:null}));assert.throws(()=>solveBeamStatics(model(4,[roll(0),roll(4),pt(2,0,3)])));assert.throws(()=>solveBeamStatics(model(4,[pin(0),roll(4,0),pt(2,6)])));assert.throws(()=>solveBeamStatics(model(4,[pin(0),roll(4),pt(.0001,6)])));assert.throws(()=>solveBeamStatics({...S(pt(2,4)),A:-1}));
for(const id of Object.keys(beamExamples)){const m=exampleBeam(id);assert.deepEqual(decodeModel(encodeMDL(m)),decodeModel(encodeBeamJSON(m)));const e=solveGeneralBeam(m);for(const x of beamKeyPoints(e).map(p=>p.x))for(const side of ['left','right'])for(const lim of ['left','right']){const fb=cutFreeBody(m,e,x,side,lim);for(const k of ['N','V','M'])near(fb.result[k],e.probe(x)[lim][k],id+' '+k+' '+x);}}
fs.writeFileSync(new URL('./docs/standard-case-results-v23.json',import.meta.url),JSON.stringify({independentAdditional:refs.length,cases:refs,notes:'每个算例的静力结果由独立平衡/积分关系给出；弹性刚度法与独立静定法均验证。旧版46另见V2.2结果。'},null,2));
console.log('PASS: '+refs.length+' new distinct analytic equilibrium cases, elastic/static cross-check, left/right FBD checks; draft round trips + invalid inputs; all existing model examples.');
import {planeStress} from './dist/stress-state.mjs';
import {beamSection,beamShapes} from './dist/sections.mjs';
const pure=planeStress(0,0,40,45,.3);near(pure.sxRot,40);near(pure.syRot,-40);near(pure.tauRot,0);near(pure.theory4,40*Math.sqrt(3));near(pure.tauMax3D,40);
const biax=planeStress(100,100,0,15,.3);assert.equal(biax.principalAngle,null);near(biax.tauMaxInPlane,0);near(biax.tauMax3D,50);near(biax.theory4,100);
const comp=planeStress(-100,-40,0,90,.3);near(comp.sxRot,-40);near(comp.syRot,-100);near(comp.s1,0);near(comp.tauMax3D,50);
const rot=planeStress(80,20,30,22.5,.3);near(rot.tauRot,0);near(rot.sxRot,50+Math.sqrt(1800));near(rot.sxRot+rot.syRot,100);assert.throws(()=>planeStress(1,2,3,0,.5));
const sq=beamSection({shape:'rect',b:20,h:40});near(sq.Iz,20*40**3/12);near(sq.Iy,40*20**3/12);near(sq.Izy,0);near(sq.Qz,16000);near(sq.Wleft,sq.Iy/10);
const tube=beamSection({shape:'tube',D:40,t:5});near(tube.Iy,Math.PI*(40**4-30**4)/64);near(tube.polar,2*tube.Iz);
const channel=beamSection({shape:'channel',b:40,h:60,tw:4,tf:5});near(channel.Izy,0);near(channel.cy,30);near(channel.cz,(-18*4*50)/(40*10+4*50));
for(const shape of Object.keys(beamShapes)){const q=beamSection({shape,b:40,h:60,D:40,t:4,tw:4,tf:5});assert.ok(q.principalMin>0);near(q.principalMax+q.principalMin,q.polar);near(q.rz**2*q.A,q.I);}
console.log('PASS: independent plane stress pure shear, equibiaxial, compression and principal rotation; section rectangle, circle tube, channel and 7 section invariant tests.');
// Numerical scale and rejection tests are NOT additional independent reference cases.
for(const [L,E,A,I,P] of [[.5,1000,.01,.01,1e-5],[50,206,1000,1e8,1e5],[4,.01,100,8000,7],[4,1000,100,8000,.00001]]){
 const m={...model(L,[pin(0),roll(L),pt(L*.37,P)]),E,A,I};
 const a=solveGeneralBeam(m),b=solveBeamStatics({...m,E:null});
 near(a.reactions[0].R,.63*P,'scaled elastic RA');near(b.reactions[1].R,.37*P,'scaled statics RB');
 near(a.probe(L*.37).left.M,.63*P*.37*L,'scaled M');
}
const tiny=solveBeamStatics({...S(lin(0,4,0,1e-12)),E:null});assert.ok(beamKeyPoints(tiny).some(p=>Math.abs(p.x-4/Math.sqrt(3))<1e-7));
for(const solver of [solveGeneralBeam,solveBeamStatics])assert.throws(()=>solver(model(4,[pin(0),roll(4,1e-12),pt(2,1)])));
assert.throws(()=>decodeBeamDraft('FOO X=2\n'+draft));
console.log('PASS: 4 numerical-scale regression configurations, tiny-load critical root, near-singular rejection, extra unknown-command rejection.');
