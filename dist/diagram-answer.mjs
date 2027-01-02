import {formatNumber} from './numbers.mjs';
// One node owns both limits and the interpolation conditions of its outgoing span.
export const types=['N','V','M'],orders=['常数','直线','二次','三次'];
export const at=(c,t)=>c.reduceRight((s,v)=>s*t+v,0);
export const fingerprint=m=>JSON.stringify([m.L,m.E,m.A,m.I,m.components.map(c=>Object.entries(c).sort())]);
export const point=(x,y=null)=>({x,l:y,r:y,split:false,degree:1,u:null,v:null,mark:''});
export const empty=L=>[point(0),point(L)];
export const blank=m=>({key:fingerprint(m),plots:Object.fromEntries(types.map(k=>[k,empty(m.L)])),rx:{},positiveDown:true});
export function session(m){
 let data=blank(m),past=[],future=[],grade=null;
 function replace(next){data=next;grade=null}
 return {
  get data(){return data},get grade(){return grade},set grade(g){grade=g},
  get back(){return past.length>0},get forward(){return future.length>0},
  edit(fn){
   const next=structuredClone(data);fn(next);
   past.push(data);if(past.length>80)past.shift();future=[];replace(next);
  },
  undo(){if(past.length){future.push(data);replace(past.pop())}},
  redo(){if(future.length){past.push(data);replace(future.pop())}},
  reset(model){past=[];future=[];replace(blank(model))}
 };
}
export function insert(nodes,x,y){
 if(!Number.isFinite(x)||x<0||x>nodes.at(-1).x||nodes.length>=150)throw Error('坐标必须在梁上，最多 150 个点');
 const i=nodes.findIndex(p=>p.x>=x);
 if(nodes[i].x!==x)nodes.splice(i,0,point(x,y));
 else if(y!==null){const n=nodes[i];n.r=y;if(!n.split)n.l=y}
 return i;
}
// Polynomial in t=(x-x0)/(x1-x0). Lagrange interpolation with internal samples.
export function curve(a,b){
 const y=a.r,z=b.l;
 if(!Number.isFinite(y)||!Number.isFinite(z)||!(b.x>a.x))return null;
 if(a.degree===0)return y===z?[y]:null;
 if(a.degree===1)return [y,z-y];
 if(!Number.isFinite(a.u))return null;
 if(a.degree===2)return [y,4*a.u-3*y-z,2*(y+z-2*a.u)];
 if(a.degree!==3||!Number.isFinite(a.v))return null;
 const {u,v}=a;
 return [y,(-11*y+18*u-9*v+2*z)/2,9*(2*y-5*u+4*v-z)/2,4.5*(-y+3*u-3*v+z)];
}
export function critical(c){
 const a=3*(c[3]||0),b=2*(c[2]||0),d=c[1]||0;
 if(!a)return b?[-d/b].filter(t=>t>0&&t<1):[];
 const D=b*b-4*a*d;if(D<0)return [];
 const q=-.5*(b+(b<0?-1:1)*Math.sqrt(D));
 return [...new Set([q/a,d/q])].filter(t=>t>0&&t<1).sort((a,b)=>a-b);
}
export function locations(m,mapping){
 if(mapping)return mapping.coords; // without an analysis only raw draft positions are available
 return [...new Set([0,m.L,...m.components.flatMap(c=>[c.x,c.end]).filter(Number.isFinite)])].sort((a,b)=>a-b);
}
// Only aliases actually printed by the UI count as typed coordinates.
// Pointer radius is measured in CSS pixels, never added to numeric tolerance.
export function matchPosition(m,x,width=0,mapping){
 const xs=locations(m,mapping);
 if(!Number.isFinite(x))return {x};
 const resolved=mapping?mapping.locate(x):x;
 if(xs.includes(resolved))return {x:resolved,node:true,id:xs.indexOf(resolved)};
 const aliases=xs.filter(t=>[3,4,5].some(d=>Number(formatNumber(t,d))===x));
 const hits=width>0?xs.filter(t=>Math.abs(t-x)*width/m.L<9):aliases;
 if(hits.length>1)return {x,ambiguous:true};
 if(hits.length===1)return {x:hits[0],node:true,id:xs.indexOf(hits[0])};
 if(width>0){
  const grid=[m.L/2,m.L/4,m.L*.75].filter(t=>Math.abs(t-x)*width/m.L<9);
  if(grid.length===1)return {x:grid[0],grid:true};
 }
 return {x};
}
export function snapX(m,x,width,mapping){return matchPosition(m,x,width,mapping).x}
export function conditions(k,e){
 if(k==='N')return [e.N];
 const c=k==='V'?[e.V0,-e.q,-e.qSlope/2]:[e.M0,e.V0,-e.q/2,-e.qSlope/6];
 while(c.length>1&&c.at(-1)===0)c.pop();
 return c;
}
