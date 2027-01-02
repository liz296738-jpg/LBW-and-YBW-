import {critical,samples,segments,section} from './response.mjs';
import {arrow,line,label,fmt,teal,ink,orange,purple} from '../truss/drawing.mjs';
const unit=k=>k==='M'?'kN·m':k==='v'?'mm':'kN';
const sign=x=>(x>0?'+':'')+fmt(x);
const pair=(a,b)=>'('+fmt(a)+', '+fmt(b)+')';
const rel=(k,f)=>k==='M'?-f:f;
function diagram(points,color,base){
 return '<polygon points="'+[base[0],...points,base[1]].map(p=>p.join(',')).join(' ')+'" fill="'+color+'" fill-opacity=".11" stroke="'+color+'" stroke-width="1.8" stroke-linejoin="round"/>';
}
export function plot(m,r,nodes,opts){
 const key=opts.kind,sets=r.members.map(e=>samples(e,key)),peak=Math.max(0,...sets.map(rows=>Math.max(...rows.map(a=>Math.abs(a[1])))));
 const scale=peak?opts.size/peak:0;
 let svg='';
 const occupied=[...nodes.values()].map(([x,y])=>({x,y:y-8,w:31}));
 for(const h of m.supports){
  const [x,y]=nodes.get(h.node);
  occupied.push({x,y:y+12,w:22},{x,y:y+26,w:22});
 }
 const shown=[];
 const momentFree=id=>m.members.filter(a=>a.startNode===id||a.endNode===id).length===1&&
  !m.supports.some(a=>a.node===id&&a.type==='fixed')&&!m.loads.some(a=>a.node===id&&a.type==='moment');
 r.members.forEach((e,i)=>{
  const a=m.members[i],[x,y]=nodes.get(a.startNode),end=nodes.get(a.endNode),len=Math.hypot(end[0]-x,end[1]-y);
  const map=([u,f])=>{
   const h=rel(key,f)*scale;
   return [x+len*u/e.L*e.c-e.s*h,y-len*u/e.L*e.s-e.c*h];
  };
  svg+='<g data-select="members:'+i+'">'+line(x,y,...end,ink,1.5)+diagram(sets[i].map(map),i===opts.index?orange:teal,[[x,y],end]);
  if(opts.labels){
   const positions=[];
   for(const s of critical(e,key))for(const side of ['left','right']){
    const free=key==='M'&&(s===0&&momentFree(a.startNode)||s===e.L&&momentFree(a.endNode));
    const v=free?0:section(e,s,side)[key],[X,Y]=map([s,v]);
    if(positions.some(p=>Math.abs(X-p[0])<45&&Math.abs(Y-p[1])<18))continue;
    const text=sign(v);
    if(shown.some(a=>a.text===text&&Math.hypot(X-a.x,Y-a.y)<12))continue;
    const w=text.length*3.8+3,dy=rel(key,v)<0?1:-1;
    const y=[dy*13,-dy*20,dy*34,-dy*40].map(h=>Y+h).find(y=>occupied.every(a=>Math.abs(a.x-X)>=w+a.w||Math.abs(a.y-y)>=18));
    if(y===undefined)continue;
    occupied.push({x:X,y,w});shown.push({x:X,y:Y,text});positions.push([X,Y]);svg+=label(X,y,text,ink);
   }
  }
  svg+='</g>';
 });
 return svg;
}
function body(e,x,side){
 const end=475,start=100,k=(end-start)/(x||1);
 let s=line(start,112,end,112,ink,5),rows='';
 const [X,Y,C]=e.endForces;
 let sx=X,sy=Y,sm=C;
 const moment=(u,v,name)=>{
  if(!v)return '';
  return '<path d="M'+(u+19)+' 112 a19 19 0 1 '+(v>0?0:1)+' -19 '+(v>0?19:-19)+'" fill="none" stroke="'+purple+'" stroke-width="2" marker-end="url(#fbdHead)"/>'+label(u+(u<270?-32:32),83,name,purple);
 };
 const push=(id,a,b,m,z)=>{
  const F=Math.hypot(a,b);
  rows+='<tr><td>'+id+'</td><td>'+(typeof z==='string'?z:fmt(z))+'</td><td>'+pair(a,b)+'</td><td>'+fmt(F?m/F:null)+'</td><td>'+fmt(m)+'</td></tr>';
 };
 s+=arrow(start,112,X,Y,62,teal,'Fᵢ')+moment(start,C,'Mᵢᵉ');
 push('i 端',X,Y,0,0);if(C)push('i 端力偶',0,0,C,0);
 for(const q of e.loads){
  if(q.x>x||q.x===x&&side==='left')continue;
  if(q.type==='memberMoment'){
   sm+=q.mz;s+=moment(start+k*q.x,q.mz,q.id);push(q.id,0,0,q.mz,q.x);continue;
  }
  const dist=q.type==='lineLoad',l=dist?Math.min(x,q.end)-q.x:0;
  if(dist&&!l)continue;
  const ratio=dist?l/(q.end-q.x):0;
  const X1=dist?q.fx+(q.endFx-q.fx)*ratio:q.fx,Y1=dist?q.fy+(q.endFy-q.fy)*ratio:q.fy;
  const ax=dist?l*(q.fx+X1)/2:q.fx,ay=dist?l*(q.fy+Y1)/2:q.fy;
  const m=q.x*ay+l*l*(q.fy+2*Y1)/6;
  sx+=ax;sy+=ay;sm+=m;
  push(q.id,ax,ay,m,dist?fmt(q.x)+'–'+fmt(q.x+l):q.x);
  if(dist){
   const norm=Math.max(Math.hypot(q.fx,q.fy),Math.hypot(X1,Y1));
   for(let j=1;j<6;j++){
    const a=q.fx+(X1-q.fx)*j/6,b=q.fy+(Y1-q.fy)*j/6;
    if(a||b)s+=arrow(start+k*(q.x+l*j/6),112,a,b,16+36*Math.hypot(a,b)/norm,orange,j===3?q.id:'',true);
   }
  }else s+=arrow(start+k*q.x,112,ax,ay,54,orange,q.id,true);
 }
 const q=section(e,x,side);
 s+=line(end,85,end,139,ink,1,'stroke-dasharray="4 3"')+arrow(end,112,q.N,0,55,teal,'N')+arrow(end,112,0,-q.V,60,teal,'−V')+moment(end,q.M,'M');
 const svg='<svg class="sketch" viewBox="0 0 560 205"><defs><marker id="fbdHead" viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="9" refY="5" orient="auto"><path d="M0 0L10 5 0 10Z" fill="'+purple+'"/></marker></defs>'+s+label(275,194,'局部 x →　 y ↑　截取长度 '+fmt(x)+' m')+'</svg>';
 return (x?svg:'<p>起点截面取杆内右极限。</p>')+
 '<p>先由刚度和平动、转角协调求端力。超静定反力依赖 EA、EI。下面只对已知端力的左段列平衡式。截面正剪力在左段右面向下，正弯矩逆时针。</p>'+
 '<table><thead><tr><th>来源</th><th>x / m</th><th>合力 / kN</th><th>有向力臂 / m</th><th>关于 i 的矩 / kN·m</th></tr></thead><tbody>'+rows+'</tbody></table>'+
 '<p>力臂按对 i 的力矩除以合力大小计算。合力为零时保留净力偶。</p>'+
 '<div class="eq">ΣFₓ = '+fmt(sx)+' + N = 0　→　N = '+fmt(q.N)+' kN<br>ΣFᵧ = '+fmt(sy)+' − V = 0　→　V = '+fmt(q.V)+' kN<br>ΣMᵢ = '+fmt(sm)+' − '+fmt(x)+' V + M = 0　→　M = '+fmt(q.M)+' kN·m</div>';
}
function equation(c){
 return c.map((a,i)=>a?(i&&a>0?' + ':'')+fmt(a)+(i?' t':'')+(i>1?'<sup>'+i+'</sup>':''):'').join('')||'0';
}
export function details(e,key,x,side,learn){
 const rows=samples(e,key),peak=Math.max(...rows.map(a=>Math.abs(a[1])))||1;
 const map=([s,f])=>[56+450*s/e.L,100-rel(key,f)*64/peak];
 const q=section(e,x,side);
 const local='<svg class="sketch" viewBox="0 0 560 204">'+line(56,100,506,100,ink,1.6)+diagram(rows.map(map),teal,[[56,100],[506,100]])+
 line(56+450*x/e.L,14,56+450*x/e.L,178,orange,1.7,'stroke-dasharray="5 3"')+label(280,193,'x = '+fmt(x)+' m · '+key+' = '+sign(q[key])+' '+unit(key),orange)+label(54,118,'i')+label(507,118,'j')+'</svg>';
 const at=z=>['left','right'].map(s=>{
  const a=section(e,z,s);
  return '<tr><td>'+fmt(z)+' '+(s==='left'?'−':'+')+'</td>'+[a.N,a.V,a.M,a.u*1000,a.v*1000,a.theta].map(n=>'<td>'+sign(n)+'</td>').join('')+'</tr>';
 }).join('');
 const table=rows=>'<table><thead><tr><th>x / m</th><th>N / kN</th><th>V / kN</th><th>M / kN·m</th><th>u / mm</th><th>v / mm</th><th>θ / rad</th></tr></thead><tbody>'+rows+'</tbody></table>';
 return '<div class="study"><h3>'+e.id+' · 局部轴 '+pair(e.c,e.s)+'　左法线 '+pair(-e.s,e.c)+'</h3>'+
 '<p>杆端作用 (Fₓ, Fᵧ, M)　i = ('+e.endForces.slice(0,3).map(fmt).join(', ')+')　j = ('+e.endForces.slice(3).map(fmt).join(', ')+')。端转角 '+pair(e.localDisplacements[2],e.localDisplacements[5])+' rad</p>'+
 (learn?body(e,x,side):local)+table(at(x))+'<h3>分段函数 · t = x − 区间起点</h3>'+
 segments(e).map(p=>'<div class="eq">'+fmt(p.a)+' ≤ x ≤ '+fmt(p.b)+' m<br>'+['N','V','M'].map(k=>k+' = '+equation(p.c[k])+' '+unit(k)).join('<br>')+'</div>').join('')+
 '<h3>关键截面 · 分界、零点与极值</h3>'+table(critical(e).map(at).join(''))+'<p>− / + 分别为左、右极限。杆端仅有杆内侧，另一列重复显示该端值。显示六位有效数字，计算使用双精度。</p></div>';
}
