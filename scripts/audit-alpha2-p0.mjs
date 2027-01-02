import assert from 'node:assert/strict';
import {state,sample} from './audit-271.mjs';
import {evaluate} from '../dist/diagram-grade.mjs';
import {beamCSV} from '../dist/beam-precision.mjs';
import {force,example} from '../dist/planar/model.mjs';
import {solve} from '../dist/planar/solver.mjs';
import {writeFileSync} from 'node:fs';
const phase=process.argv[2]||'P0',errors=[],counts={},max={},examples={};
function check(key,id,fn){
 const r=counts[key]??={tested:0,pass:0};r.tested++;
 try{fn();r.pass++}catch(e){errors.push([key,id,e.message.slice(0,120)])}
}
function eq(k,v,x,scale=1){
 const e=Math.abs(v-x);max[k]=Math.max(max[k]||0,e);
 assert.ok(e<=1e-9*scale,k+' '+v+' expected '+x);
}
// 4 lengths x 2 directions x 2 types x 9 arrangements x 2 analysis paths.
for(const L of [3,4,6,12])for(const right of [false,true])for(const kind of ['udl','linear'])for(let j=0;j<9;j++)for(const stat of [false,true]){
 const x=right?L:0,cs=j===0?[[L/3,1]]:[[L*(j+1)/12,1],[L*11/12,j%2?2:-1]];
 const load={id:2,kind,x:L/7,end:5*L/6,value:0,...(kind==='linear'?{endValue:0}:{})};
 const m={L,E:stat?null:206,A:stat?null:100,I:stat?null:8000,components:[{id:1,kind:'fixed',x},...cs.map(([x,value],i)=>({kind:'couple',id:3+i,x,value})),load]};
 const saved=structuredClone(m);
 check('zero',[L,right,kind,j,stat],()=>{
  const s=state(m),v=s.view,r=v.reactions[0];
  if(!right&&L===3&&kind==='udl'&&!j&&!stat)examples.beam={r,issue:v.issue,spans:s.solution.elements.map(e=>[e.V0,e.M0])};
  assert.equal(v.issue,'');eq('R',r.R,0,0);eq('C',r.C,-cs.reduce((a,c)=>a+c[1],0));
  for(const e of s.solution.elements){
   const z=(e.a+e.b)/2,q=v.inspect(z).right;eq('V',q.V,0,0);
   eq('M',q.M,cs.filter(([x])=>right?x<z:x>z).reduce((a,c)=>a+(right?-1:1)*c[1],0));
  }
  assert.equal(evaluate(s,sample(s)).score,100);assert.ok(beamCSV(v,stat));assert.deepEqual(m,saved);
 });
}
for(const right of [false,true])for(const L of [3,6])for(const stat of [false,true])for(const [kind,v,w] of [['udl',1e-12,1e-12],['linear',0,1e-12],['linear',3,-3]]){
 check('nonzero',[right,L,stat,kind,v],()=>{
  const m={L,E:stat?null:206,I:8000,A:100,components:[{id:1,kind:'fixed',x:right?L:0},{id:2,kind,x:0,end:L,value:v,...(kind==='linear'?{endValue:w}:{})},{id:3,kind:'couple',x:L/3,value:1}]};
  const s=state(m);assert.ok(!s.solution.equilibriumRecovery);assert.equal(s.view.issue,'');
  const P=(v+w)*L/2,q=s.view.inspect(L/2).right;
  eq('mixedR',s.view.reactions[0].R,P,Math.max(Math.abs(v),Math.abs(w))*L);
  eq('mixedV',q.V,(right?0:P)-L*(3*v+w)/8,L*Math.max(Math.abs(v),Math.abs(w)));
  assert.notEqual(q.V,0);
 });
}
for(const [i,vals] of [[.1,.2,-.3],[.3,-.2,-.1],[-.3,.1,.2],[.1,.1,.1,-.3],[1e6,1e-12,-1e6],[-1e6,1e6,1e-12],[1e-12],[1e-6,-1e-6]].entries()){
 check('decimal',i,()=>{
  const m=example('simple');m.loads=[force('P','B',0,-10),...vals.map((x,j)=>force('H'+j,'B',x,0))];
  const s=solve(m);if(!i)examples.frame={status:s.status,message:s.message,reactions:s.reactions};
  if(i===4||i===5){assert.equal(s.status,'Warning');return}
  assert.equal(s.status,'Success');eq('Rx',s.reactions[0].fx,i===6?-1e-12:0,i===6?1e-12:0);for(const r of s.reactions)eq('Ry',r.fy,5);
 });
}
check('decimal','different nodes',()=>{
 const m=example('simple');m.loads=[force('F','B',1,0),force('G','C',-1,0)];
 const s=solve(m);assert.equal(s.status,'Success');eq('N',s.members[1].N,-1);
});
let seed=30201;const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
for(let i=0;i<300;i++)check('frame',i,()=>{
 const m=example('incline'),a=rand()*Math.PI*2,c=Math.cos(a),s=Math.sin(a),L=1+rand()*5;
 m.nodes[1]={id:'B',x:c*L,y:s*L};
 const p=rand()*20-10,q=rand()*10-5;m.loads=[force('F','B',p*c-q*s,p*s+q*c)];
 const r=solve(m);assert.equal(r.status,'Success');
 eq('frameN',r.members[0].N,p);eq('frameV',r.members[0].V,-q);eq('frameM',r.members[0].Mi,L*q);
 eq('frameUx',r.nodes[1].ux,c*p*L/2060000-s*q*L**3/(3*16480));eq('frameUy',r.nodes[1].uy,s*p*L/2060000+c*q*L**3/(3*16480));
});
console.log(JSON.stringify({counts,max,examples,errors:errors.slice(0,3)}));
writeFileSync('evidence/alpha2/'+phase+'/p0.json',JSON.stringify({counts,max,examples,errors},null,2));
if(phase!=='before')assert.equal(errors.length,0);
