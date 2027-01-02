import {zeroMoment} from './exact.mjs';
import {decimalZero} from '../decimal-sum.mjs';
import {normal} from '../planar/assembly.mjs';
function info(raw,value,proof,uncertain,exact,residual){
 const status=proof?'zero':uncertain?'uncertain':exact?'confirmed':'approximate';
 return {raw,value:proof?0:value,status,reason:proof||(uncertain?'浮点误差带内，缺少独立依据':exact?'整数平衡核对':'平衡与残差校核'),residual};
}
export function classify(m,r,raw,certified,limit){
 const pin=m.supports.find(a=>a.type==='pin'),roller=m.supports.find(a=>a.type==='roller');
 const free=pin&&roller&&m.supports.length===2&&zeroMoment(m,pin.node);
 const err=r.diagnostics.local;
 let k=m.members.length;
 for(const a of r.reactions){
  const h=m.supports.find(b=>b.id===a.id),roll=h.type==='roller',dir=roll?normal(h.normalDeg):[1,1];
  a.quality={};
  for(const [i,key] of ['fx','fy'].entries()){
   const initial=raw[roll?k:k+i]*dir[i],v=a[key];
   let proof='';
   if(!dir[i])proof='法线正交分量';
   else if(roll&&free)proof='关于固定铰的外力矩精确抵消';
   else if(pin===h&&roller&&m.supports.length===2&&(free||!normal(roller.normalDeg)[i])&&decimalZero(m.loads.map(l=>l[key])))proof='整体分量精确平衡';
   else if(!v&&(certified||!r.diagnostics.scale))proof='精确平衡零值';
   const q=info(initial,v,proof,!certified&&Math.abs(v)<=limit,!!certified,err);
   a.quality[key]=q;a[key]=q.value;
  }
  k+=roll?1:2;
 }
 for(const e of r.members)e.quality=info(e.rawN,e.N,!e.uncertain&&!e.N?'完整平衡零值':'',e.uncertain,e.certified,err);
 return r;
}
