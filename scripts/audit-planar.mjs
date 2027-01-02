import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {solve} from '../dist/planar/solver.mjs';
import {migrate} from '../dist/planar/migration.mjs';
import {force,example} from '../dist/planar/model.mjs';
import {solveGeneralBeam} from '../dist/general-beam.mjs';
import {encodeBeamJSON,encodeMDL} from '../dist/beam-model.mjs';
const EA=2060000,EI=16480;
const rows=[],maxima={},analytic={},rotation={};
const fixed={kind:'fixed',x:0},pin={kind:'pin',x:0},roller={kind:'roller',x:6};
const point=(x,value,fx=0)=>({kind:'point',x,value,fx}),couple=(x,value)=>({kind:'couple',x,value});
function compare(out,k,v,w,tol=1e-8){
 const err=Math.abs(v-w);out[k]=Math.max(out[k]||0,err);
 assert.ok(Number.isFinite(err)&&err<=tol*Math.max(1,Math.abs(w)),k+' '+v+' vs '+w);
}
function ok(m){
 const s=solve(m);assert.equal(s.status,'Success',s.message);return s;
}
const beams=[
 ['端部拉伸',fixed,point(6,0,20)],['端部剪力',fixed,point(6,12)],
 ['端部力偶',fixed,couple(6,5)],['双力偶',fixed,couple(2,1),couple(5,2)],
 ['剪弯及轴向',fixed,couple(2,-3),point(4,8,9),point(6,-4)],
 ['简支跨中力',pin,roller,point(3,12)],['简支跨中偶',pin,roller,couple(3,6)],
 ['多个集中力',pin,roller,point(1,5),point(4,-3),point(6,1)],
 ['斜向法线',pin,{...roller,angle:45},point(3,12)],
 ['重合节点',pin,roller,point(3,12),point(3.0000000001,2)],
 ['双固定跨中力',fixed,{kind:'fixed',x:6},point(3,12)],
 ['悬臂反向力偶',fixed,couple(1,-1),couple(4,1)]
];
for(const [name,...parts] of beams){
 const model={L:6,E:206,I:8000,A:100,components:parts.map((p,i)=>({...p,id:i+1}))},orig=structuredClone(model);
 const old=solveGeneralBeam(model),m=migrate(encodeBeamJSON(model));assert.deepEqual(m,migrate(encodeMDL(model)));assert.deepEqual(orig,model);
 const s=ok(m),delta={};
 for(const [i,r] of s.reactions.entries()){
  const q=old.reactions[i];
  for(const [u,v] of [['fx','Rx'],['fy','R'],['mz','C']])compare(delta,u,r[u],q[v]);
 }
 for(const [i,n] of s.nodes.entries()){
  const q=old.probe(m.nodes[i].x).right;
  for(const [u,v] of [['ux','u'],['uy','w'],['theta','slope']])compare(delta,u,n[u],q[v]);
 }
 for(const [i,e] of s.members.entries()){
  const x=m.nodes[i].x,end=m.nodes[i+1].x,q=old.probe(x).right;
  compare(delta,'N',e.N,q.N);compare(delta,'V',e.V,q.V);compare(delta,'Mi',e.Mi,q.M);compare(delta,'Mj',e.Mj,old.probe(end).left.M);
 }
 for(const [u,v] of [['forceX','eqX'],['forceY','eqF'],['moment','eqM']])compare(delta,u,s.diagnostics[u],old[v]);
 for(const [k,v] of Object.entries(delta))maxima[k]=Math.max(maxima[k]||0,v);
 rows.push({name,delta,oldBalance:[old.eqX,old.eqF,old.eqM],newBalance:[s.diagnostics.forceX,s.diagnostics.forceY,s.diagnostics.moment]});
}
let seed=303001;const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
for(let i=0;i<240;i++){
 const a=rnd()*2*Math.PI,c=Math.cos(a),s=Math.sin(a),L=2+5*rnd(),N=rnd()*12-6,Q=rnd()*9-4.5;
 const m=example('incline');m.nodes[1]={id:'B',x:c*L,y:s*L};m.loads=[force('P','B',N*c-Q*s,N*s+Q*c)];
 const r=ok(m),u=N*L/EA,v=Q*L**3/(3*EI);
 for(const [k,value] of Object.entries({ux:c*u-s*v,uy:s*u+c*v,theta:Q*L**2/(2*EI)}))compare(analytic,k,r.nodes[1][k],value,1e-10);
 for(const [k,v] of Object.entries({N,V:-Q,Mi:L*Q,Mj:0}))compare(analytic,k,r.members[0][k],v);
 compare(analytic,'C',r.reactions[0].mz,-L*Q);compare(analytic,'Rx',r.reactions[0].fx,-m.loads[0].fx);compare(analytic,'Ry',r.reactions[0].fy,-m.loads[0].fy);
 [m.members[0].startNode,m.members[0].endNode]=['B','A'];const rev=ok(m);
 for(const k of ['ux','uy','theta'])compare(rotation,'reverse-'+k,r.nodes[1][k],rev.nodes[1][k]);
 compare(rotation,'reverse-N',r.members[0].N,rev.members[0].N);compare(rotation,'reverse-V',r.members[0].V,rev.members[0].V);
 compare(rotation,'reverse-M',r.members[0].Mi,-rev.members[0].Mj);
}
for(let i=0;i<72;i++){
 const m=example(i%2?'portal':'simple'),r=ok(m),deg=i*5,a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 for(const {id,x,y} of m.nodes)Object.assign(m.nodes.find(n=>n.id===id),{x:c*x-s*y,y:s*x+c*y});
 for(const l of m.loads)Object.assign(l,{fx:c*l.fx-s*l.fy,fy:s*l.fx+c*l.fy});
 for(const t of m.supports)if(t.type==='roller')t.normalDeg+=deg;
 const g=ok(m);
 for(const [j,n] of r.nodes.entries()){
  compare(rotation,'ux',g.nodes[j].ux,c*n.ux-s*n.uy);compare(rotation,'uy',g.nodes[j].uy,s*n.ux+c*n.uy);compare(rotation,'theta',g.nodes[j].theta,n.theta);
 }
 for(const [j,e] of r.members.entries())for(const k of ['N','V','Mi','Mj'])compare(rotation,k,e[k],g.members[j][k]);
 for(const [j,f] of r.reactions.entries()){
  compare(rotation,'fx',g.reactions[j].fx,c*f.fx-s*f.fy);compare(rotation,'fy',g.reactions[j].fy,s*f.fx+c*f.fy);compare(rotation,'mz',g.reactions[j].mz,f.mz);
 }
}
const report={rows,maxima,analytic,rotation,randomSeed:303001,cantilevers:240,rotations:72};
writeFileSync('evidence/planar-cross.json',JSON.stringify(report,null,2));
console.log('PASS',rows.length,'V1 models via MDL and JSON, 240 random and reversed, 72 rotations',JSON.stringify({maxima,analytic,rotation}));
