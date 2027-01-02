import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {solve} from '../dist/planar/solver.mjs';
import {span,point,couple,strip,reverse} from '../dist/planar/actions.mjs';
import {hinged} from '../dist/planar/connections.mjs';
let seed=303819;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const maxima={},cases=[];
function check(k,a,b){
 const err=Math.abs(a-b);maxima[k]=Math.max(maxima[k]||0,err);
 assert.ok(err<1e-8*Math.max(1,Math.abs(b)),k+' '+a+' vs '+b);
}
for(let i=0;i<320;i++){
 const L=.5+rand()*6,phi=rand()*6.28,c=Math.cos(phi),s=Math.sin(phi),z=i%2?-1:1;
 const E=120+rand()*150,I=5000+rand()*12000,A=60+rand()*140,fac=10**(i%5-3);
 const q=fac*(4*rand()-2),p=fac*(3*rand()-1),H=fac*rand(),M=fac*rand(),P=fac*rand();
 const m=span('cantilever');
 m.nodes[1]={id:'V'+i,x:L*c,y:L*s};m.members[0].endNode=m.nodes[1].id;
 m.materials[0].E=E;m.sections[0].I=I;m.sections[0].A=A;
 m.loads=[{...strip(0,L,z*q,z*p),system:'local'},point(L/2,H*c-z*P*s,H*s+z*P*c),couple(.7*L,z*M)];
 if(i%3)m.nodes.reverse();
 const R=z*(P+L*(q+p)/2),T=z*(M+P*L/2+L*L*(q+2*p)/6);
 const EI=E*1e9*I*1e-8/1000,EA=E*1e9*A*1e-4/1000;
 // Unit virtual force and moment at the tip. Integral of f(x)x²(3L−x)/6.
 const v=z*(L**4*(4*q+11*p)/120+P*(L/2)**2*(3*L-L/2)/6+M*.7*L*(L-.35*L))/EI;
 const theta=z*((q+3*p)*L**3/24+P*(L/2)**2/2+M*.7*L)/EI,u=H*L/2/EA;
 for(const rev of [false,true]){
  if(rev)reverse(m,0);
  const r=solve(m);assert.equal(r.status,'Success',r.message);
  const a=r.reactions[0],b=r.nodes.find(e=>e.id!=='A');
  check('fx',a.fx,-H*c+R*s);check('fy',a.fy,-H*s-R*c);check('mz',a.mz,-T);
  check('ux',b.ux,u*c-v*s);check('uy',b.uy,u*s+v*c);check('theta',b.theta,theta);
 }
 cases.push({L,phi,z,E,I,A,p,q,P,H,M,u,v,theta,R,T});
}
for(let i=0;i<40;i++){
 const m=hinged(),P=2+rand()*9;m.loads[0].fy=-P;
 m.members.reverse();m.nodes.reverse();m.supports.reverse();m.members.forEach((e,j)=>{if((i+j)%2)reverse(m,j)});
 const r=solve(m);assert.equal(r.status,'Success');check('hingeX',r.reactions[0].fx,-P/3);check('hingeY',r.reactions[0].fy,P/2);
}
const result={seed:303819,random:320,reversed:320,hinges:40,maxima};
console.log(result);
writeFileSync('evidence/alpha3/'+(process.argv[2]||'F')+'/random-frame.json',JSON.stringify({...result,cases},null,2));
