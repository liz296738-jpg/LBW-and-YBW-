// Exact external resultants on either free body, independently of stiffness.
import {distributedPart} from './beam-statics.mjs';
import {isDistributed,componentTypes,atBeamNodes,beamNodeLocator} from './general-beam.mjs';
export function cutFreeBody(model,solution,x,side='left',limit='left'){
 if(!['left','right'].includes(side)||!['left','right'].includes(limit)||!Number.isFinite(x)||x<0||x>model.L)throw Error('无效截面');
 const nodeX=beamNodeLocator(solution);
 x=nodeX(x);
 const L=model.L,actual=x===0?'right':x===L?'left':limit;
 const onLeft=a=>a<x||actual==='right'&&a===x,inside=a=>side==='left'?onLeft(a):!onLeft(a);
 const terms=[],add=(id,kind,name,a,fx,fy,couple)=>{if(inside(a))terms.push({id,kind,name,x:a,fx,fy,couple,moment:fy*(a-x)+couple});};
 for(const r of solution.reactions)add(r.id,'reaction','支座反力',r.x,r.Rx,r.R,r.C);
 for(const raw of model.components){
  const c=atBeamNodes(raw,nodeX);
  if(c.kind==='point')add(c.id,c.kind,'集中力',c.x,c.fx??0,-c.value,0);
  else if(c.kind==='couple')add(c.id,c.kind,'集中力偶',c.x,0,0,c.value);
  else if(isDistributed(c)){const d=distributedPart(c,side==='left'?0:x,side==='left'?x:L,x);if(d)terms.push({id:c.id,kind:'distributed',name:componentTypes[c.kind].name,fx:0,fy:d.force,couple:0,...d});}
 }
 const sum=terms.reduce((a,t)=>({fx:a.fx+t.fx,fy:a.fy+t.fy,moment:a.moment+t.moment}),{fx:0,fy:0,moment:0}),sign=side==='left'?1:-1;
 return {side,limit:actual,terms,sum,result:{N:-sign*sum.fx,V:sign*sum.fy,M:-sign*sum.moment}};
}
