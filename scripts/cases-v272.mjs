import {state,sample} from './audit-271.mjs';
import {catalog} from '../dist/lesson-bank.mjs';
import {evaluate} from '../dist/diagram-grade.mjs';
import {point,blank,locations} from '../dist/diagram-answer.mjs';
const features=[
 {id:'F01',lesson:'triangular',k:'M',x:Math.sqrt(12),typed:3.46,mark:'极大',degree:3,L:6,fn:x=>6*x-x**3/6},
 {id:'F02',lesson:'trapezoid',k:'V',x:Math.sqrt(52/3)-2,typed:2.16,mark:'零点',degree:2,L:4,fn:x=>20/3-2*x-x*x/2}
];
const sig=x=>+x.toPrecision(3);
function controls(f,ideal){
 const z=ideal?f.x:f.typed;
 return [[0,z],[z,f.L]].map(([l,r])=>Array.from({length:f.degree-1},(_,j)=>sig(f.fn(l+(j+1)*(r-l)/f.degree))));
}
export {features,controls};
export function problem(f,{ideal=true,free=true,x=f.typed}={}){
 const st=state(catalog.find(d=>d.modelId===f.lesson).modelData),a=blank(st.model);
 const mid={...point(x,f.mark==='零点'?0:sig(f.fn(f.x))),mark:f.mark,free};
 const ns=[point(0,sig(f.fn(0))),mid,point(f.L,sig(f.fn(f.L)))];
 controls(f,ideal).forEach(([u,v],i)=>Object.assign(ns[i],{degree:f.degree,u,v:v??null}));
 a.plots[f.k]=ns;return {st,a,ns};
}
export const pin={id:1,kind:'pin',x:0},roller={id:2,kind:'roller',x:6};
export const base=(components,statics=false)=>({L:6,E:statics?null:206,A:statics?null:100,I:statics?null:8000,components});
export const twin=(x=3.0000000001)=>base([pin,roller,{id:3,kind:'point',x:3,value:12},{id:4,kind:'point',x,value:2}]);
export function risk(x=6,kind='V',statics=false,values=[1e6,1e-12,-1e6],fixed=0){
 return base([{id:1,kind:'fixed',x:fixed},...values.map((v,i)=>({id:i+2,kind:kind==='M'?'couple':'point',x,value:kind==='N'?0:v,...(kind==='N'?{fx:v}:{})}))],statics);
}
export function results(){
 const rows=[];
 for(const f of features)for(const free of [false,true]){
  const {st,a}=problem(f,{free});
  const g=evaluate(st,a,f.k);rows.push([f.id,free,g.score,g.issues.map(i=>i.type)]);
 }
 const st=state(twin()),a=sample(st);
 for(const x of [3,3.0000000001]){
  for(const ns of Object.values(a.plots))ns[1].x=x;
  rows.push(['X01',x,evaluate(st,a,'V').score,evaluate(st,a).score]);
 }
 for(const statics of [false,true]){
  const s=state(risk(6,'V',statics)),b=blank(s.model);
  for(const ns of Object.values(b.plots))for(const n of ns)Object.assign(n,{l:0,r:0,degree:0});
  rows.push(['N01',statics,s.solution.reactions[0].R,s.solution.reactions[0].C,s.view.issue,evaluate(s,b).score]);
 }
 return rows;
}
