import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {catalog,variant} from '../dist/lesson-bank.mjs';
import {evaluate,explain} from '../dist/diagram-grade.mjs';
import {blank,session,point,types,conditions,curve} from '../dist/diagram-answer.mjs';
import {beamDisplay} from '../dist/beam-precision.mjs';
import {solveBeamForAvailableData as solve} from '../dist/beam-statics.mjs';
import {cutFreeBody} from '../dist/beam-teaching.mjs';
export function state(model){const solution=solve(model);return {model,solution,view:beamDisplay(model,solution)}}
export function sample(st){
 const {solution:s,view,model}=st,a=blank(model);
 for(const k of types){
  const ns=s.elements.map(e=>{
   const p=view.inspect(e.a),q=point(e.a,p.left[k]);q.r=p.right[k];q.split=!!p.jump[k];q.degree=conditions(k,e).length-1;
   if(q.degree>=2)q.u=view.inspect(e.a+e.l/(q.degree===2?2:3)).right[k];
   if(q.degree===3)q.v=view.inspect(e.a+2*e.l/3).right[k];
   return q;
  });ns.push(point(s.L,view.inspect(s.L).left[k]));a.plots[k]=ns;
 }
 return a;
}

export function rounded(st,d){
 const a=sample(st);
 for(const ns of Object.values(a.plots))for(const n of ns)for(const key of ['l','r','u','v'])if(n[key]!=null)n[key]=+n[key].toPrecision(d);
 return a;
}
export function shown(){
 const m=variant(catalog[0],123,1).modelData,s=state(m),a=sample(s);
 for(const ns of Object.values(a.plots))ns[1].x=2.668;
 return {s,a};
}
export function audit(before){
 const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version;
 assert.equal(before,version==='2.7.0-beta','基线只在 V2.7 目录运行');
 const log={version};
 for(const d of [17,8,5,3]){
  const failures=[];
  for(const def of catalog){
   const st=state(def.modelData),g=evaluate(st,rounded(st,d));
   if(g.score!==100)failures.push({id:def.modelId,score:g.score,issues:g.issues});
  }
  log[d]=failures;console.log(d,failures.length,failures.map(f=>f.id+'='+f.score).join(','));
 }
 const {s,a}=shown();log.seed123={model:s.model,V:evaluate(s,a,'V'),Vexact:evaluate(s,sample(s),'V'),shown:evaluate(s,a),exact:evaluate(s,sample(s))};
 console.log('123',s.model.components.at(-1),log.seed123.exact.score,log.seed123.shown.score,'V',log.seed123.V.score);
 const st=state(catalog[0].modelData),b=sample(st);
 b.plots.V[1].l=3;
 const scores=[evaluate(st,b,'V').score];
 for(let i=1;i<=40;i++)b.plots.V.splice(i,0,{...point(i/20,6),degree:0});
 scores.push(evaluate(st,b,'V').score);log.padding=scores;console.log('padding',scores);
 for(const version of before?[1]:[1,2]){
  let count=0,full=0;
  for(const def of catalog)for(let i=0;i<30;i++){
   const m=variant(def,i,version).modelData;
   const st=state(m);assert.ok(!st.view.issue);count++;
   if(evaluate(st,rounded(st,3)).score===100)full++;
  }
  log['variants'+version]=count;log['rounded3Full'+version]=full;console.log('version',version,count,'3sig',full);
  if(!before)assert.equal(full,990);
 }
 writeFileSync('evidence/'+(before?'before271/':'')+'audit271.json',JSON.stringify(log,null,2));
}
if(process.argv.includes('--audit'))audit(process.argv.includes('--baseline'));
