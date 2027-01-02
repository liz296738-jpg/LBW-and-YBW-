import {state,sample} from './audit-271.mjs';
import {features,problem} from './cases-v272.mjs';
import {evaluate} from '../dist/diagram-grade.mjs';
import {beamCSV} from '../dist/beam-precision.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const pre=process.argv.includes('--before'),dir='evidence/'+(pre?'before273/':'');
let seed=27032027;
const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
const counts={},maxima={},errors=[];
function run(group,id,fn){
 const row=counts[group]??={total:0,pass:0};row.total++;
 try{fn();row.pass++}catch(e){errors.push({group,id,error:e.message.slice(0,190)})}
}
function check(k,a,b,scale){
 const err=Math.abs(a-b);maxima[k]=Math.max(maxima[k]||0,err);
 assert.ok(Number.isFinite(err)&&err<=2e-9*scale,k+' '+a+' expected '+b);
}
function verify(m,pure){
 // Free-body reference about the left end. P positive down, C counterclockwise.
 const L=m.L,parts=m.components,supports=parts.filter(c=>['fixed','pin','roller'].includes(c.kind));
 const simple=supports.length===2,F=parts.filter(c=>c.kind==='point'),C=parts.filter(c=>c.kind==='couple');
 const sum=(xs,f)=>xs.reduce((a,c)=>a+f(c),0),P=sum(F,c=>c.value),H=sum(F,c=>c.fx||0),T=sum(C,c=>c.value)-sum(F,c=>c.x*c.value);
 const right=simple?-T/L:0,refs=simple?[[0,P-right,0],[L,right,0]]:[[supports[0].x,P,-T-P*supports[0].x]];
 const scale=sum(F,c=>Math.abs(c.value)+Math.abs(c.fx||0))+sum(C,c=>Math.abs(c.value)/L);
 for(const statics of [false,true]){
  const st=state(statics?{...m,E:null,A:null,I:null}:m),{solution:s,view:v}=st;
  assert.equal(v.issue,'');
  for(const [i,[x,R,B]] of refs.entries()){
   const r=v.reactions[i];check('R',r.R,R,scale);check('Rx',r.Rx,i?0:-H,scale);check('C',r.C,B,scale*L);
   if(pure&&!simple)assert.equal(Math.abs(r.R),0);
  }
  for(const e of s.elements){
   const x=(e.a+e.b)/2,p=v.inspect(x).right,active=refs.filter(r=>r[0]<x),forces=F.filter(c=>c.x<x);
   const N=(refs[0][0]<x?H:0)-sum(forces,c=>c.fx||0),V=sum(active,r=>r[1])-sum(forces,c=>c.value);
   const M=sum(active,r=>r[1]*(x-r[0])-r[2])-sum(forces,c=>c.value*(x-c.x))-sum(C.filter(c=>c.x<x),c=>c.value);
   check('N',p.N,N,scale);check('V',p.V,V,scale);check('M',p.M,M,scale*L);
   if(pure&&!simple)assert.equal(Math.abs(p.V),0);
  }
  if(pure){
   const a=sample(st);assert.equal(evaluate(st,a).score,100);
   assert.ok(beamCSV(v,statics).length);
  }
 }
}
for(const L of [3,6,9,12])for(const mode of ['left','right','pin','soft'])for(let j=0;j<29;j++){
 const components=mode==='pin'?[{id:1,kind:'pin',x:0},{id:2,kind:'roller',x:L}]:[{id:1,kind:'fixed',x:mode==='right'?L:0}];
 const loads=j===0?[[L/3,1],[5*L/6,2]]:j===1?[[0,1]]:j===2?[[L,-2]]:j===3?[[L/3,2],[L/2,-2]]:
 Array.from({length:1+j%4},(_,i)=>[L*((j*7+11*i)%25)/24,((j+2*i)%2?-1:1)*(j+i+1)/8]);
 loads.forEach(([x,value],i)=>components.push({id:i+3,kind:'couple',x,value}));
 run('pure',L+' '+mode+' '+j,()=>verify({L,E:mode==='soft'?20:206,A:100,I:mode==='soft'?120:8000,components},true));
}
for(let i=0;i<1400;i++){
 const L=2+12*rand(),components=i%2?[{id:1,kind:'pin',x:0},{id:2,kind:'roller',x:L}]:[{id:1,kind:'fixed',x:i%4?L:0}];
 for(let j=0;j<1+i%4;j++){
  const x=L*(j+.2+.6*rand())/4,value=rand()*60-30;
  components.push({id:j+3,x,value,...(i%7===0||j%2?{kind:'couple'}:{kind:'point',fx:rand()*32-16})});
 }
 run('random',i,()=>verify({L,E:40+175*rand(),I:2000+12000*rand(),A:60,components},false));
}
for(const f of features)for(let i=0;i<52;i++)run('features',f.id+i,()=>{
 const {st,a,ns}=problem(f,{ideal:i%2===0}),factor=1+i/16;
 const m=structuredClone(st.model),load=m.components.find(c=>c.kind==='linear');
 load.value*=factor;load.endValue*=factor;
 const t=state(m),ans=sample(t);
 for(const [j,n] of ns.entries()){
  const x=j===1?f.x:n.x;
  n.l=n.r=j===1&&f.mark==='零点'?0:+(factor*f.fn(x)).toPrecision(3);
  if(j===2)continue;
  const z=i%2?f.typed:f.x,l=j?z:0,r=j?f.L:z;
  for(let k=1;k<f.degree;k++)n[k===1?'u':'v']=+(factor*f.fn(l+(r-l)*k/f.degree)).toPrecision(3);
 }
 ans.plots[f.k]=a.plots[f.k];assert.equal(evaluate(t,ans,f.k).score,100);
});
const target=state({L:6,E:206,A:100,I:8000,components:[{id:1,kind:'fixed',x:0},{id:2,kind:'couple',x:2,value:1},{id:3,kind:'couple',x:5,value:2}]});
const sampleCase={r:target.solution.reactions[0],issue:target.view.issue,raw:target.solution.equilibriumRecovery,spans:target.solution.elements.map(e=>[e.V0,e.M0])};
console.log({counts,maxima,sampleCase,errors:errors.slice(0,2)});
writeFileSync(dir+'audit273.json',JSON.stringify({seed:27032027,counts,maxima,sampleCase,errors},null,2));
if(!pre)assert.equal(errors.length,0);
