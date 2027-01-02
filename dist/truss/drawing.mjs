import {normal} from '../planar/assembly.mjs';
export const teal='#007c70',ink='#28475e',orange='#bf5317',purple='#6546a5';
export const fmt=v=>v==null?'—':String(+v.toPrecision(6));
export const title=N=>N===0?'零力':N>0?'受拉':'受压';
export const label=(x,y,t,color=ink,anchor='middle')=>`<text x="${x}" y="${y}" fill="${color}" text-anchor="${anchor}">${t}</text>`;
export const line=(x,y,X,Y,color,w=2,attr='')=>`<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" ${attr}/>`;
export function arrow(x,y,dx,dy,len,color,t,inward=false,offset=0){
 const mag=Math.hypot(dx,dy);
 if(mag){x+=offset*dy/mag;y+=offset*dx/mag}
 if(!dx&&!dy)return label(x,y-22,t,color);
 const L=Math.hypot(dx,dy),c=dx/L,s=-dy/L;
 const a=inward?-len:10,b=inward?-10:len,X=x+b*c,Y=y+b*s;
 return line(x+a*c,y+a*s,X,Y,color,2.5)+`<path fill="${color}" d="M${X} ${Y} l${-10*c-4*s} ${-10*s+4*c} l${8*s} ${-8*c}Z"/>`+
 label(x+(inward?-1:1)*c*(len+7),y+(inward?-1:1)*s*(len+7)+(s*(inward?-1:1)>0?11:-3),t,color);
}
export function view(pts,w,h,pad=75,minSpan=0){
 const X=pts.map(p=>p.x),Y=pts.map(p=>p.y);
 const lo=Math.min(...X),hi=Math.max(...X),bot=Math.min(...Y),top=Math.max(...Y);
 const k=Math.min((w-2*pad)/Math.max(hi-lo,minSpan,1e-9),(h-2*pad)/Math.max(top-bot,minSpan,1e-9));
 const cx=(hi+lo)/2,cy=(top+bot)/2;
 return {k,xy:({x,y})=>[w/2+(x-cx)*k,h/2-(y-cy)*k],world:(x,y)=>[cx+(x-w/2)/k,cy-(y-h/2)/k]};
}
function symbol(r,x,y){
 const roller=r.type==='roller',angle=roller?90-r.normalDeg:0;
 return `<g transform="translate(${x} ${y}) rotate(${angle})" stroke="${ink}" stroke-width="1.8" fill="#e3eff4"><path d="M0 0L-13 19H13Z"/>`+
 (roller?'<circle cx="-7" cy="23" r="3"/><circle cx="7" cy="23" r="3"/><path d="M-17 27H17"/>':'<path d="M-17 20H17M-9 20l-5 6M0 20l-5 6M9 20l-5 6M17 20l-5 6"/>')+'</g>';
}
export function draw(svg,m,r,key,highlight,lock,overlay){
 const w=svg.clientWidth,h=svg.clientHeight;
 const v=lock||view(m.nodes.length?m.nodes:[{x:3,y:2}],w,h,Math.min(84,w/4),m.nodes.length<2?5:0);
 const def=overlay?.enabled&&r?.analysis==='elastic';
 const peak=def?Math.max(...r.nodes.map(n=>Math.hypot(n.ux,n.uy))):0;
 const auto=peak?Math.max(1,.14*Math.min(w,h)/(peak*v.k)):1;
 const amp=def?(overlay.factor||auto):0;
 if(def){
  overlay.legend.textContent='位移 ×'+fmt(amp);
  overlay.points=m.nodes.map((a,i)=>({id:a.id,x:a.x+amp*r.nodes[i].ux,y:a.y+amp*r.nodes[i].uy}));
 }
 const pos=new Map(m.nodes.map(p=>[p.id,v.xy(p)]));
 let s=line(24,h-24,54,h-24,ink,1.4)+line(24,h-24,24,h-54,ink,1.4)+label(63,h-20,'x')+label(24,h-60,'y');
 m.members.forEach((e,i)=>{
  const [x,y]=pos.get(e.startNode),[X,Y]=pos.get(e.endNode),a='members:'+i;
  const result=r?.members?.[i],N=result?.N,color=result?.uncertain?'#8b7a51':N>0?teal:N<0?orange:ink;
  if(def){
   if(overlay.original)s+=line(x,y,X,Y,'#96acb6',3,'stroke-dasharray="6 5"');
   const ends=[e.startNode,e.endNode].map(id=>v.xy(overlay.points.find(b=>b.id===id)));
   s+='<g data-key="'+a+'" class="moved">'+line(...ends[0],...ends[1],teal,4)+'</g>';
   return;
  }
  const selected=key===a||highlight?.has(e.id);
  s+='<g data-key="'+a+'">'+(selected?line(x,y,X,Y,'#95d9f2',13):'')+line(x,y,X,Y,color,5)+line(x,y,X,Y,'transparent',19);
  const L=Math.hypot(X-x,Y-y)||1;
  s+=label((x+X)/2+14*(Y-y)/L,(y+Y)/2-14*(X-x)/L+4,e.id,color)+'</g>';
 });
 m.supports.forEach((a,i)=>s+='<g data-key="supports:'+i+'">'+symbol(a,...pos.get(a.node))+'</g>');
 m.loads.forEach((l,i)=>{
  const [x,y]=pos.get(l.node),same=m.loads.filter(a=>a.node===l.node);
  const [c,t]=normal(Math.atan2(l.fy,l.fx)*180/Math.PI),u=16*(same.indexOf(l)-(same.length-1)/2);
  const txt=l.fx&&l.fy?l.id:fmt(Math.hypot(l.fx,l.fy))+' kN';
  s+='<g data-key="loads:'+i+'">'+arrow(x+t*u,y+c*u,l.fx,l.fy,49,purple,txt,true)+'</g>';
 });
 m.nodes.forEach((p,i)=>{
  const [x,y]=pos.get(p.id),a='nodes:'+i;
  const on=key===a;
  if(def){
   const [u,vv]=[r.nodes[i].ux,r.nodes[i].uy],[X,Y]=v.xy(overlay.points[i]);
   s+='<g data-key="'+a+'"><circle cx="'+X+'" cy="'+Y+'" r="5" stroke="'+teal+'" fill="white" stroke-width="2"/>'+label(X+11,Y-10,p.id,teal)+'</g>';
   if(Math.hypot(X-x,Y-y)>15)s+=arrow(x,y,u,vv,Math.hypot(X-x,Y-y),orange,'');
   if(!overlay.original)return;
  }
  s+=`<g data-key="${a}"><circle cx="${x}" cy="${y}" r="13" fill="${on?'#79d7e665':'transparent'}" stroke="${on?'#16869d':'transparent'}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="6" fill="white" stroke="${ink}" stroke-width="2.5"/>`+label(x+(x<w/2?-17:17),y-10,p.id)+'</g>';
 });
 if(!m.nodes.length)s+=label(w/2,h/2,'点击画布或输入坐标建立节点',teal);
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.innerHTML=s;
 return v;
}
