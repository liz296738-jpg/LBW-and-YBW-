import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {cases} from '../dist/planar/library.mjs';
import {span,strip,point} from '../dist/planar/actions.mjs';
import {split} from '../dist/planar/connections.mjs';
import {section,critical} from '../dist/planar/response.mjs';
import {solve} from '../dist/planar/solver.mjs';
import {solveGeneralBeam,beamKeyPoints} from '../dist/general-beam.mjs';
const stage=process.argv[2]||'F',root='evidence/alpha3/'+stage+'/';
const rows=[];
for(const a of cases){
 writeFileSync('examples/frame/'+a.id+'.json',JSON.stringify(a.m,null,2));
 const actual=solve(a.m),e=actual.members?.[0];
 const values=e?{Rx:actual.reactions[0].fx,Ry:actual.reactions[0].fy,Rm:actual.reactions[0].mz,Bx:actual.reactions[1]?.fx,By:actual.reactions[1]?.fy,N:e.N,V:e.V,Mi:e.Mi,Mj:e.Mj,midM:section(e,e.L/2).M,midV:section(e,e.L/2).v,u:section(e,e.L).u,v:section(e,e.L).v,t:section(e,e.L).theta,t0:e.localDisplacements[2]}:{unstable:actual.status!=='Success'};
 rows.push({id:a.id,name:a.name,proof:a.proof,reference:a.reference,actual:Object.fromEntries(Object.keys(a.reference).map(k=>[k,values[k]])),status:actual.status});
}
writeFileSync(root+'standards.json',JSON.stringify(rows,null,2));
const cross=[];
function run(id,m,components){
 const old=solveGeneralBeam({L:4,A:100,E:206,I:8000,components:components.map((a,i)=>({...a,id:i+1}))});
 const r=solve(m);assert.equal(r.status,'Success',r.message);
 const errors={};
 function check(k,x,y){
  const d=Math.abs(x-y);errors[k]=Math.max(d,errors[k]||0);assert.ok(d<1e-8*Math.max(1,Math.abs(y)),id+' '+k+' '+x+' != '+y);
 }
 r.reactions.forEach((a,i)=>{const b=old.reactions[i];check('Rx',a.fx,b.Rx);check('Ry',a.fy,b.R);check('C',a.mz,b.C)});
 const keys=beamKeyPoints(old).map(a=>a.x),knots=[];
 for(const [i,e] of r.members.entries()){
  const x0=m.nodes.find(a=>a.id===m.members[i].startNode).x;
  const k=critical(e);knots.push(...k.map(t=>x0+t));
  for(const x of [...k,...Array.from({length:17},(_,i)=>e.L*i/16)]){
   for(const side of x===0?['right']:x===e.L?['left']:['left','right']){
    const a=section(e,x,side),b=old.probe(x+x0)[side];
    for(const [u,v] of [['N','N'],['V','V'],['M','M'],['u','u'],['v','w'],['theta','slope']])check(u,a[u],b[v]);
   }
  }
 }
 for(const x of keys)check('key',Math.min(...knots.map(y=>Math.abs(x-y))),0);
 cross.push({id,errors,keys,knots});console.log('PASS',id);
}
for(const index of [1,4,5,6,7,8,9,10,11,12,19,20,21,22,24,25,26,27,29,30,31]){
 const {m,id}=cases[index-1];
 const comp=m.supports.map(a=>({kind:index===12?(a.node==='A'?'pin':'roller'):a.type,x:a.node==='A'?0:4}));
 for(const q of m.loads){
  const x=q.node?4:q.x;
  if('mz' in q)comp.push({kind:'couple',x,value:q.mz});
  else if(q.end!=null)comp.push({kind:'linear',x,end:q.end,value:-q.fy,endValue:-q.endFy});
  else comp.push({kind:'point',x,fx:q.fx,value:-q.fy});
 }
 run(id,m,comp);
}
const h=span('prop');h.loads=[strip(0,4,-2),point(3,0,-4)];split(h,0,2);
run('Gerber',h,[{kind:'fixed',x:0},{kind:'roller',x:4},{kind:'hinge',x:2},{kind:'udl',x:0,end:4,value:2},{kind:'point',x:3,value:4}]);
writeFileSync(root+'cross.json',JSON.stringify(cross,null,2));console.log('cross-check',cross.length);
