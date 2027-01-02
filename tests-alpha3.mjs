import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build,lesson} from './dist/truss/library.mjs';
import {solve} from './dist/planar/solver.mjs';
import {study,joint,cut} from './dist/truss/teaching.mjs';
import {diagram} from './dist/truss/fbd.mjs';
import {grade} from './dist/truss/practice.mjs';
const tri=()=>build([[0,0],[3,0],[1,3]],'AB AC BC',[['C',0,-3],['B',0,1]],'B',13);
test('13° 支座精确零与有效位',()=>{
 const m=tri(),r=solve(m),t=study(m,r);
 assert.deepEqual(r.reactions.flatMap(a=>[a.fx,a.fy]),[0,2,0,0]);
 assert.equal(t.reactions.items[1].fx,0);assert.equal(r.reactions[1].quality.fx.status,'zero');
 assert.equal(grade('0','N',null,r.reactions[1].fx),'');assert.equal(grade('2000','N',null,r.reactions[0].fy),'');
});
test('真实微力、相消、精度风险和对称',()=>{
 const m=lesson('triangle');assert.equal(solve(m).reactions[0].fy,6);
 m.loads[0].fy=-2e-20;assert.ok(grade('0','kN',null,solve(m).reactions[1].fy));
 m.loads=[.1,.2,-.3].map((fy,i)=>({...m.loads[0],id:'p'+i,fy}));
 assert.ok(solve(m).reactions.every(a=>!a.fy));
 m.loads.forEach((a,i)=>a.fy=[1e6,1e-12,-1e6][i]);assert.equal(solve(m).status,'Warning');
 const q=tri();q.loads[1].fy=1+Number.EPSILON;
 assert.equal(solve(q).reactions[1].quality.fy.status,'uncertain');
});
for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1],[3,4],[-3,4],[-3,-4],[3,-4]])test('实际 SVG 方向 '+[x,y],()=>{
 const m=lesson('triangle'),t=study(m,solve(m)),L=Math.hypot(x,y);
 for(const n of [1,-1,0,undefined])for(const section of [false,true]){
  const a={type:'member',id:'AB',node:'A',x:x/L,y:y/L,value:n};
  const q=section?{...cut(t,['A'],'A'),terms:[a]}:{...joint(t,'A'),terms:[a]};
  const svg=diagram(t,q),match=svg.match(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"[^>]+stroke-width="2.5"/);
  if(!n&&n!==undefined){assert.equal(match,null);continue}
  const [u,v,U,V]=match.slice(1).map(Number),cx=section?295:215,cy=section?175:153;
  assert.ok(((U-u)*x-(V-v)*y)*(n??1)>0);
  assert.ok((u-cx)*x-(v-cy)*y>0);
  assert.ok(Math.abs((U-u)*y+(V-v)*x)<1e-8);
 }
});
test('交换起止点，已知受压 AD 朝 D',()=>{
 const m=lesson('warren');
 for(let i=0;i<2;i++){
  const t=study(m,solve(m)),q=joint(t,'D');
  assert.ok(q.terms.find(e=>e.id==='AD').value<0);
  const e=m.members[2];[e.startNode,e.endNode]=[e.endNode,e.startNode];
 }
});
import {draw} from './dist/truss/drawing.mjs';
test('真实位移倍率及直杆投影',()=>{
 const m=lesson('triangle'),r=solve(m),svg={clientWidth:800,clientHeight:500,setAttribute(){}};
 for(const factor of [1,150]){
  const o={enabled:true,legend:{},factor,original:true};draw(svg,m,r,'',null,null,o);
  r.nodes.forEach((a,i)=>assert.equal(o.points[i].y,m.nodes[i].y+factor*a.uy));
  assert.equal(svg.innerHTML.match(/class="moved"/g).length,3);
 }
});
import {empty,example,support,member,force,moment} from './dist/planar/model.mjs';
import {hinged,split} from './dist/planar/connections.mjs';
import {condense} from './dist/planar/release.mjs';
import {localK} from './dist/planar/frame-element.mjs';
const near=(a,b,s=1)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8*Math.max(s,Math.abs(b)),a+' != '+b);
function solved(m){const r=solve(m);assert.equal(r.status,'Success',r.message);return r}
test('三铰门式刚架反力、两侧弯矩及协调',()=>{
 const r=solved(hinged());r.reactions.flatMap(a=>[a.fx,a.fy]).forEach((v,i)=>near(v,[4,6,-4,6][i]));
 const [l,h]=r.members.slice(1,3);near(l.Mj,0);near(h.Mi,0);
 near(l.localDisplacements[4],h.localDisplacements[1]);near(l.localDisplacements[3],h.localDisplacements[0]);assert.equal(r.nodes[2].theta,null);
 near(l.V,6);near(h.V,-6);near(l.Mi,-12);near(h.Mj,-12);
});
test('两端释放凝聚包含端矩和恢复',()=>{
 const c=condense(localK(4,100,200),[0,-6,-4,0,-6,4],[2,5]);
 near(c.load[2],0);near(c.load[5],0);near(c.load[1],-6);
 const u=c.recover(Array(6).fill(0));near(u[2],-.04);near(u[5],.04);
});
test('内铰无抗转刚度不能受偶',()=>{const m=hinged();m.loads.push(moment('Q','C',3));assert.equal(solve(m).status,'Unstable')});
test('双端释放及内部机构',()=>{
 let m=example('simple');m.members.forEach(e=>e.releases=['i','j']);assert.notEqual(solve(m).status,'Success');
 m=example('portal');split(m,1,2);assert.equal(m.nodes.length,5);solved(m);
});
import {span,point,couple,strip,reverse,equivalent} from './dist/planar/actions.mjs';
const EI=16480,EA=2060000;
test('满跨均布 · 双端释放与单端释放',()=>{
 for(const [ends,ay,by,ma] of [[[],6,6,-4],[['j'],7.5,4.5,-6],[['i','j'],6,6,0]]){
  const m=span('fixed');m.members[0].releases=ends;
  const r=solved(m);near(r.reactions[0].fy,ay);near(r.reactions[1].fy,by);near(r.members[0].Mi,ma);
 }
});
test('三角形悬臂自由端挠度与转角',()=>{
 const m=span('cantilever');m.loads=[strip(0,4,0,-3)];
 const r=solved(m);near(r.nodes[1].uy,-11*3*4**4/(120*EI));near(r.nodes[1].theta,-3*4**3/(8*EI));
});
test('一致载荷的虚功 · 任意三次虚位移与线性轴向位移',()=>{
 const q=strip(1,3,-1,-3);q.fx=4;q.endFx=4;
 const p=equivalent({L:4,c:1,s:0},[q,point(2,2,-4),couple(3,5)]);
 // u=2+x, v=x³, θ=3x². ∫[4(2+x)−x⁴]dx+2·4−4·8+5·27
 near(p.reduce((s,v,i)=>s+v*[2,0,0,6,64,48][i],0),32-(243-1)/5+8-32+135);
});
test('荷载拆分后关联及铰点力偶保护',()=>{
 const m=span('cantilever');m.loads.push(point(2,1,-2));split(m,0,2);
 assert.equal(m.loads.filter(a=>a.type==='lineLoad').length,2);assert.equal(m.loads.find(a=>a.type==='force').node,m.nodes[2].id);
 const n=span('fixed');n.loads.push(couple(2,1));assert.throws(()=>split(n,0,2));assert.equal(n.members.length,1);
});
test('反向定义保持作用，端释放随物理端迁移',()=>{
 const m=span('fixed');m.members[0].releases=['j'];
 const q=strip(1,3,2,-3);q.system='local';q.fx=1;
 m.loads=[q,point(2,4,-3),couple(1,3)];
 const a=solved(m);reverse(m,0);const b=solved(m);assert.deepEqual(m.members[0].releases,['i']);
 for(const [i,r] of b.reactions.entries())for(const k of ['fx','fy','mz'])near(r[k],a.reactions[i][k]);
});

import {cases} from './dist/planar/library.mjs';
import {section,segments,critical} from './dist/planar/response.mjs';
for(const {id,name,m,reference} of cases)test(id+' '+name,()=>{
 if(reference.unstable){assert.notEqual(solve(m).status,'Success');return}
 const r=solved(m),e=r.members[0],mid=section(e,e.L/2),end=section(e,e.L);
 const [a,b]=r.reactions;
 const values={Rx:a.fx,Ry:a.fy,Rm:a.mz,Bx:b?.fx,By:b?.fy,Mi:e.Mi,Mj:e.Mj,N:e.N,V:e.V,midM:mid.M,midV:mid.v,u:end.u,v:end.v,t:end.theta,t0:e.localDisplacements[2]};
 for(const [k,value] of Object.entries(reference))near(values[k],value);
 for(const f of r.members){
  const right=section(f,f.L);near(right.M,f.Mj);near(right.N,f.endForces[3]);near(right.V,-f.endForces[4]);
  near(right.u,f.localDisplacements[3]);near(right.v,f.localDisplacements[4]);near(right.theta,f.localDisplacements[5]);
 }
});
test('零点、极值和左右极限',()=>{
 const e=solved(span('fixed')).members[0],xs=critical(e);
 for(const x of [2,2-2/Math.sqrt(3),2+2/Math.sqrt(3)])assert.ok(xs.some(v=>Math.abs(x-v)<1e-8));
 const m=span();m.loads=[point(2,5,-12),couple(2,4)];const q=solved(m).members[0],l=section(q,2,'left'),r=section(q,2);
 near(r.N-l.N,-5);near(r.V-l.V,-12);near(r.M-l.M,-4);near(r.v,l.v);near(r.theta,l.theta);
});
test('内部机构应明确标识',()=>assert.equal(solve(cases[16].m).status,'Unstable'));
test('固端梁即便节点不动也须检查杆内大变形',()=>{
 const m=span('fixed');m.loads=[strip(0,4,-1e6)];assert.equal(solve(m).status,'Warning');
});
test('极短水平悬臂仍保留真实微位移',()=>{
 const m=span('cantilever');m.nodes[1].x=1e-4;m.loads=[force('P','B',0,-1)];
 const y=solved(m).nodes[1].uy;near(y*EI/1e-12,-1/3);
});
test('一般斜杆分布及点载反向后截面物理一致',()=>{
 const m=span('cantilever');m.nodes[1].x=3;m.nodes[1].y=4;
 m.loads=[{...strip(.5,4,-4,2),system:'local',fx:1,endFx:3},couple(1.5,4),point(2,2,-4)];
 const a=solved(m).members[0];reverse(m,0);const b=solved(m).members[0];
 for(const x of [0,.5,1.5,2,3,4,5])for(const side of ['left','right']){
  const p=section(a,x,side),q=section(b,5-x,side==='left'?'right':'left');
  near(p.N,q.N);near(p.V,q.V);near(p.M,-q.M);near(p.u,-q.u);near(p.v,-q.v);near(p.theta,q.theta);
 }
});
for(const [name,q] of [['负坐标',point(-1,1,0)],['点在右端',couple(4,2)],['区间倒置',strip(2,1,-1)],['超出杆长',strip(0,5,1)],['断开引用',{...point(1,1,1),member:'NONE'}],['非法坐标',{...point(2,0,-1),system:'axis'}]]){
 test('非法杆载 '+name,()=>{const m=span();m.loads=[q];assert.ok(!solve(m).members)});
}
test('重复端释放被拒',()=>{const m=span();m.members[0].releases=['j','j'];assert.equal(solve(m).status,'Invalid')});

test('铰端精确边界保留残差',()=>{
 const r=solved(hinged()),left=r.members[1],right=r.members[2];
 near(left.rawEndForces[5],0);near(right.rawEndForces[2],0);
 assert.equal(section(left,left.L).M,0);assert.equal(section(right,0).M,0);
});
