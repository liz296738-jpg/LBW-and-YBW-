import {build,catalog} from '../dist/truss/library.mjs';
import {solve} from '../dist/planar/solver.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
let seed=302819;
const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const maxima={},samples=[];
function check(k,x,y=0){
 const d=Math.abs(x-y);maxima[k]=Math.max(maxima[k]||0,d);
 assert.ok(d<=1e-8*Math.max(1,Math.abs(y)),k+' '+x+' != '+y);
}
for(let i=0;i<360;i++){
 const b=2+10*rng(),a=b*(.1+.8*rng()),h=1+7*rng(),P=1+20*rng(),H=20*rng()-10;
 const angle=rng()*360-180,c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180),z=i%2?1:-1;
 const rot=(x,y)=>[z*x*c-y*s,z*x*s+y*c];
 const by=(P*a+H*h)/b,ay=P-by;
 const expected={AB:(b-a)*by/h,AC:-ay*Math.hypot(a,h)/h,BC:-by*Math.hypot(b-a,h)/h};
 const m=build([rot(0,0),rot(b,0),rot(a,h)],'AB AC BC',[['C',...rot(H,-P)]],'B',90+angle);
 const E=50+rng()*160,A=20+rng()*190;m.materials[0].E=E;m.sections[0].A=A;
 const ids={};
 for(const e of m.members){
  ids[e.id+'_'+i]=e.id;e.id+='_'+i;
  if(rng()<.5)[e.startNode,e.endNode]=[e.endNode,e.startNode];
 }
 if(i%3)m.members.reverse();if(i%5)m.nodes.push(m.nodes.shift());
 const r=solve(m);assert.equal(r.status,'Success',r.message);
 const find=(items,id)=>items.find(e=>e.id===id);
 const F=Object.fromEntries(m.nodes.map(n=>[n.id,[0,0]]));
 for(const l of [...m.loads,...r.reactions]){F[l.node][0]+=l.fx;F[l.node][1]+=l.fy}
 for(const axis of [0,1])check('force',Object.values(F).reduce((sum,v)=>sum+v[axis],0));
 check('moment',m.nodes.reduce((sum,p)=>sum+p.x*F[p.id][1]-p.y*F[p.id][0],0));
 r.reactions.flatMap(e=>[e.fx,e.fy]).forEach((v,k)=>check('support',v,[...rot(-H,ay),...rot(0,by)][k]));
 for(const e of m.members){
  const f=find(r.members,e.id),n=expected[ids[e.id]];
  check('static',f.N,n);check('elastic',f.elasticN,n);
  const p=find(m.nodes,e.startNode),q=find(m.nodes,e.endNode),u=find(r.nodes,p.id),v=find(r.nodes,q.id);
  const dx=q.x-p.x,dy=q.y-p.y,L=Math.hypot(dx,dy);
  check('extension_m',((v.ux-u.ux)*dx+(v.uy-u.uy)*dy)/L,n*1000*L/(E*1e9*A*1e-4));
  for(const [k,d] of [dx,dy].entries()){F[p.id][k]+=f.N*d/L;F[q.id][k]-=f.N*d/L}
 }
 Object.values(F).flat().forEach(x=>check('joint',x));
 samples.push({b,a,h,P,H,E,A,angle,z,expected,ay,by});
}
const stage=process.argv[2]||'P2',path='evidence/alpha2/'+stage;
mkdirSync(path,{recursive:true});
writeFileSync(path+'/random.json',JSON.stringify({seed:302819,maxima,samples},null,2));
mkdirSync('examples/truss',{recursive:true});
for(const t of catalog)writeFileSync('examples/truss/'+t.id+'.json',JSON.stringify(t.model,null,2));
writeFileSync('examples/truss/references.json',JSON.stringify(catalog.map(({model,...t})=>t),null,2));
console.log(samples.length,maxima);
