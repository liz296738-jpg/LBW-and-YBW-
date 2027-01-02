// Display and practice only. No solver tolerance or model data is changed.
import {beamNodeMap,beamKeyPoints,beamSegmentAt,componentTypes,isDistributed} from './general-beam.mjs';
import {cutFreeBody} from './beam-teaching.mjs';
import {formatNumber as fmt} from './numbers.mjs';

export const actions=['N','V','M'];
export const unitOf=k=>k==='M'?'kN·m':'kN';
const eps=Number.EPSILON;
const nearRoundoff=(v,scale)=>Math.abs(v)<=16*eps*scale ? 0 : v;

// Remove exactly opposite actions before estimating cancellation error. This
// preserves an independent tiny load between two large cancelling forces.
function net(values){
 const terms=[];
 for(const v of values){
  if(!v)continue;
  const i=terms.indexOf(-v);
  if(i<0)terms.push(v);else terms.splice(i,1);
 }
 let s=0,c=0,scale=0;
 for(const v of terms){
  const t=s+v;
  c+=Math.abs(s)>=Math.abs(v)?(s-t)+v:(v-t)+s;
  s=t;scale+=Math.abs(v);
 }
 // Two distinct, opposite, close binary64 values subtract exactly. A real
 // one-ulp remainder must not be discarded as a multi-term cancellation.
 return terms.length>2&&Math.abs(s+c)<=eps*scale?0:s+c;
}

import {decimalZero} from './decimal-sum.mjs';

function balanceIssue(s,parts,unloaded){
 const warning='结果精度不足，暂停判分与结果导出。请检查并合并同一位置的大幅反向作用。';
 const groups=new Map(),global={N:[],V:[],M:[]};
 function add(x,fx,fy,c){
  global.N.push(fx);global.V.push(fy);global.M.push(x*fy,c);
 }
 for(const c of parts){
  if(isDistributed(c)){
   const l=c.end-c.x,q=c.kind==='linear'?c.endValue:c.value;
   // Keep the two triangular resultants separate. A sign-changing
   // load may have zero net force and still have a nonzero scale.
   add(c.x+l/3,0,-l*c.value/2,0);
   add(c.x+2*l/3,0,-l*q/2,0);
  }else if(c.kind==='point'||c.kind==='couple'){
   if(!groups.has(c.x))groups.set(c.x,{N:[],V:[],M:[]});
   const g=groups.get(c.x);
   if(c.kind==='couple')g.M.push(c.value);
   else {g.N.push(c.fx??0);g.V.push(-c.value)}
  }
 }
 const scale=arr=>arr.reduce((a,v)=>a+Math.abs(v),0);
 for(const [x,g] of groups){
  for(const k of actions){
   const a=g[k].filter(Boolean);
   g[k]=net(a);
   if(a.length>=3&&Math.abs(g[k])<=8*eps*a.length*scale(a)){
    if(!decimalZero(a))return 'x = '+fmt(x,6)+' m 处 '+k+' 方向的载荷严重抵消。'+warning;
    g[k]=0;
   }
  }
  add(x,g.N,g.V,g.M);
 }
 if(unloaded)return '';
 for(const r of s.reactions)add(r.x,r.Rx,r.R,r.C);
 const size={N:scale(global.N),V:scale(global.V),M:scale(global.M)+s.L*scale(global.V)};
 const mismatch=(k,v)=>!Number.isFinite(v)||Math.abs(v)>.0005*size[k];
 for(const k of actions)if(mismatch(k,net(global[k])))return k+' 整体平衡残差过大。'+warning;
 // At 0 only 0+ exists, and at L only L−. Check the interior cut against
 // the applied end actions and reactions, independently of jump detection.
 for(const x of [0,s.L]){
  const g=groups.get(x)??{N:0,V:0,M:0},r=s.reactions.filter(t=>t.x===x);
  const p=x===0?s.probe(x).right:s.probe(x).left,d=x===0?1:-1;
  const residual={
   N:net([d*p.N,g.N,...r.map(t=>t.Rx)]),
   V:net([-d*p.V,g.V,...r.map(t=>t.R)]),
   M:net([d*p.M,g.M,...r.map(t=>t.C)])
  };
  for(const k of actions)if(mismatch(k,residual[k]))return '梁端 '+k+' 边界平衡残差过大。'+warning;
 }
 return '';
}

function eventAt(x,L,parts,reactions){
 const names=[],N=[],V=[],M=[],end=x===0||x===L;
 if(end)names.push('梁端');
 for(const c of parts){
  if(isDistributed(c)&&c.end===x)names.push('荷载终点');
  if(c.x!==x)continue;
  names.push(componentTypes[c.kind].name+(isDistributed(c)?'起点':''));
  if(c.kind==='point'){N.push(-(c.fx??0));V.push(-c.value);}
  if(c.kind==='couple')M.push(-c.value);
 }
 for(const r of reactions)if(r.x===x){N.push(-r.Rx);V.push(r.R);M.push(-r.C);}
 // Only the interior limit exists at a beam end.
 const jump=end?{N:0,V:0,M:0}:{N:net(N),V:net(V),M:net(M)};
 for(const k of actions)if(jump[k])names.push(k+' 突变');
 return {names:[...new Set(names)],jump};
}

// A group of co-located point actions can cancel exactly in decimal input
// (0.1+0.2-0.3). Only use this zero case if *all* applied loads cancel.
function noAppliedLoad(parts){
 if(parts.some(c=>isDistributed(c)&&(c.value||c.endValue)))return false;
 const loads=parts.filter(c=>c.kind==='point'||c.kind==='couple');
 return loads.every(c=>{
  const group=loads.filter(t=>t.x===c.x&&t.kind===c.kind);
  return !net(group.map(t=>t.value))&&!net(group.map(t=>t.fx));
 });
}

// If a tiny resultant is lost entirely in the solver (e.g. 1e6 + 1e-12 -
// 1e6 at one node), a zero answer would be misleading. A tiny jump on two
// *large* limits, however, can still be reported directly from the node.
function jumpIssue(points){
 for(const p of points)for(const k of actions){
  const a=p.raw.left[k],b=p.raw.right[k],d=p.jump[k];
  // 0.05% corresponds to the finest relative rounding of three significant
  // digits. This gate can only withhold grading, never relax a solver check.
  if(d&&Math.abs((b-a)-d)>.0005*Math.max(Math.abs(a),Math.abs(b),Math.abs(d))){
   return 'x = '+fmt(p.x,6)+' m 处的 '+k+' 跳量与节点平衡不符。结果精度不足，暂停判分与结果导出。请检查并合并同一位置的大幅反向载荷。';
  }
 }
 return '';
}

// Use each component's own units and the less cancellation-prone free body.
// A load-free side (e.g. an unloaded free end) gives an exact physical zero.
function cutScales(model,s,x,limit){
 const out={};
 for(const side of ['left','right']){
  const fb=cutFreeBody(model,s,x,side,limit);
  for(const [k,field] of [['N','fx'],['V','fy'],['M','moment']]){
   const scale=fb.terms.reduce((a,t)=>{
    if(t.kind==='distributed'){
     const force=(Math.abs(t.q0)+Math.abs(t.q1))*(t.end-t.start)/2;
     if(k==='V')return a+force;
     if(k==='M')return a+force*Math.max(Math.abs(x-t.start),Math.abs(x-t.end));
    }
    if(k==='M')return a+Math.abs(t.fy*(t.x-x))+Math.abs(t.couple);
    return a+Math.abs(t[field]);
   },0);
   const a=out[k];
   out[k]=a===undefined?scale:Math.min(a,scale)||Math.max(a,scale);
  }
 }
 return out;
}
function local(e,x,p){
 const t=x-e.a,Q=e.qSlope*t,q=nearRoundoff(e.q+Q,Math.abs(e.q)+Math.abs(Q));
 if(e.EI==null)return {q,slope:null,w:null};
 const m=Math.abs(e.M0),v=Math.abs(e.V0*t),u=Math.abs(e.q*t*t),z=Math.abs(Q*t*t);
 const slope=nearRoundoff(p.slope,Math.abs(e.theta0)+(t*(m+v/2+u/6+z/24)+Math.abs(p.M*x))/e.EI);
 const w=nearRoundoff(p.w,Math.abs(e.v0)+t*Math.abs(e.theta0)+t*t*(m/2+v/6+u/24+z/120)/e.EI);
 return {q,slope,w};
}

// At a root use the first nonzero Taylor coefficient on each side. This also
// handles a cusp at a point load and a double V root without inventing an M peak.
function extrema(p,left,right){
 const sign=(v,d,e)=>({
  V:Math.sign(-v.q||-d*e.qSlope),
  M:Math.sign(v.V||-d*v.q||-e.qSlope),
  w:Math.sign(v.slope||d*v.M||v.V||-d*v.q||-e.qSlope)
 });
 const a=sign(p.left,-1,left),b=sign(p.right,1,right);
 const names=[];
 if(!p.jump.V&&!p.left.V&&(a.V||b.V))names.push('零剪力');
 if(p.jump.V&&(!p.left.V||!p.right.V))names.push((!p.left.V?'左':'右')+'侧 V=0');
 if(!p.jump.M&&!p.left.M&&(a.M||b.M))names.push('零弯矩');
 for(const k of ['V','M','w']){
  if(!p.jump[k]&&p.left[k]!==null&&a[k]*b[k]<0)names.push(k+(a[k]>0?' 极大':' 极小'));
 }
 return names;
}

export function beamDisplay(model,s){
 const mapping=beamNodeMap(model,s),{locate:nodeX,components:parts}=mapping;
 const unloaded=noAppliedLoad(parts);
 let issue=balanceIssue(s,parts,unloaded)||s.equilibriumRecovery?.issue||'';
 const reactions=unloaded?s.reactions.map(r=>({...r,R:0,Rx:0,C:0,S:0})):s.reactions;
 const display=v=>unloaded?{...v,N:0,V:0,M:0,w:v.w===null?null:0,slope:v.slope===null?null:0}:v;
 const map=new Map();
 let last;
 function inspect(position){
  const x=nodeX(position);
  if(map.has(x))return map.get(x);
  if(last?.x===x)return last;
  const raw=s.probe(x),{names,jump}=eventAt(x,s.L,parts,reactions);
  const a=beamSegmentAt(s,x,'left'),b=beamSegmentAt(s,x,'right');
  const left=display({...raw.left,...local(a,x,raw.left)}),right=display({...raw.right,...local(b,x,raw.right)});
  const scales={left:cutScales(model,s,x,'left'),right:cutScales(model,s,x,'right')};
  for(const k of actions){
   left[k]=nearRoundoff(left[k],scales.left[k]);
   right[k]=nearRoundoff(right[k],scales.right[k]);
   if(!jump[k]){
    // Use one value for a continuous section. Prefer the beginning of the
    // next segment over the difference of large terms at the previous end.
    left[k]=right[k]=left[k]===0?0:right[k];
   }else if(!left[k]&&!right[k]){
    // A real concentrated load is independent evidence of a discontinuity.
    left[k]=raw.left[k];right[k]=raw.right[k];
   }
  }
  left.w=right.w=left.w===0?0:right.w;
  const p={x,raw,left,right,jump,scales,names,issue};
  if(x!==0&&x!==s.L)names.push(...extrema(p,a,b));
  last=p;
  return p;
 }
 for(const {x} of beamKeyPoints(s)){
  const p=inspect(x);map.set(p.x,p);
 }
 const points=[...map.values()];
 // Retain exact limits rather than guessing a sample's side from its value.
 const unique=new Map();
 for(const v of s.samples)if(!map.has(nodeX(v.x)))unique.set(v.x,display({...v,side:'inside'}));
 const samples=[...unique.values()];
 for(const p of points){
  const two=actions.some(k=>p.jump[k]!==0);
  if(two)samples.push({...p.left,x:p.x,side:'left'});
  samples.push({...p.right,x:p.x,side:two||p.x===0?'right':p.x===s.L?'left':'both',jump:two?p.jump:null});
 }
 samples.sort((a,b)=>a.x-b.x);
 issue ||= jumpIssue(points);
 for(const p of points)p.issue=issue;
 return {mapping,inspect,points,samples,reactions,unloaded,issue};
}

export function formatLimits(p,k,multiplier=1){
 if(p.left[k]===null)return '未计算';
 const a=p.left[k]*multiplier,b=p.right[k]*multiplier;
 if(!p.jump[k])return fmt(a,6);
 const delta=p.jump[k]*multiplier;
 for(let d=6;d<=9;d++){
  const l=fmt(a,d),r=fmt(b,d);
  if(l!==r)return l+' / '+r;
 }
 // The load may even be smaller than one ulp of the total internal force.
 return '左约 '+fmt(a,6)+'，Δ'+k+' '+fmt(delta,4);
}

export function beamCSV(view,statics){
 if(view.issue)throw new Error(view.issue);
 const fields=['x_m','N_kN','V_kN','M_kNm',...(statics?[]:['w_mm']),'limit','dN_kN','dV_kN','dM_kNm'];
 return [fields.join(','),...view.samples.map(v=>[v.x,v.N,v.V,v.M,...(statics?[]:[v.w*1000]),v.side,
  ...actions.map(k=>v.jump?.[k]??'')].join(','))].join('\n');
}

// Answer tolerance is independent of rendering and solver conditioning.
export function answerRadius(expected,scale=Math.abs(expected)){
 const a=Math.abs(expected);
 return a?Math.min(.005*a,.5*10**(Math.floor(Math.log10(a))-2))+8*eps*a:16*eps*scale;
}
export function gradeBeamAnswer(input,p,side,k){
 if(p.issue||jumpIssue([p]))return '精度不足，暂不判分';
 const text=String(input).trim();
 if(!text)return '未填写';
 const value=Number(text),expected=p[side][k];
 if(!Number.isFinite(value))return '数值无效';
 const error=Math.abs(value-expected),a=Math.abs(expected);
 if(a===0)return error<=answerRadius(0,p.scales[side][k])?'正确':'请检查数值（'+unitOf(k)+'）';
 if(value===0)return '请检查数值（'+unitOf(k)+'）';
 if(Math.sign(value)!==Math.sign(expected))return '符号错误';
 // Half a unit of the third significant digit, capped at 0.5%. No fixed
 // tolerance in kN or kN·m that could overwhelm a nonzero reference answer.
 return error<=answerRadius(expected)?'正确':'请检查数值或精度（'+unitOf(k)+'）';
}
