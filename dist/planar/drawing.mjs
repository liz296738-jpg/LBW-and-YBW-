import {arrow} from '../truss/drawing.mjs';
import {motion as displaced} from './response.mjs';
import {plot} from './plots.mjs';
export const fmt=x=>!Number.isFinite(x)?'—':x===0?'0':String(+x.toPrecision(6));
export function draw(svg,m,r,choice,deform,dims,opts){
 const chart=r?.status==='Success'&&opts?.kind!=='base'&&!!opts;
 const W=Math.max(264,svg.clientWidth),H=Math.max(240,svg.clientHeight),mobile=W<480;
 svg.setAttribute('viewBox',[0,0,W,H].join(' '));
 const xs=m.nodes.map(n=>n.x),ys=m.nodes.map(n=>n.y),x0=Math.min(...xs),y0=Math.min(...ys),dx=Math.max(...xs)-x0,dy=Math.max(...ys)-y0;
 if(!m.nodes.length||!Number.isFinite(dx+dy)){svg.replaceChildren();return '请添加有效节点'}
 const margin=mobile?65:100,S=Math.min((W-2*margin)/(dx||1e-10),(H-164)/(dy||1e-10),1e100);
 const X=x=>(W-dx*S)/2+(x-x0)*S,Y=y=>(H+dy*S)/2-(y-y0)*S+3;
 const nodes=new Map(m.nodes.map(n=>[n.id,[X(n.x),Y(n.y)]]));
 const teal='#00877b',ink='#234b64',load='#bc501e',muted='#628299';
 const line=(x,y,a,b,c=ink,w=1,d='')=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${c}" stroke-width="${w}" ${d}/>`;
 const label=(x,y,v,c=ink,anchor='middle')=>`<text x="${x}" y="${y}" fill="${c}" text-anchor="${anchor}">${v}</text>`;
 const selected=(key,i)=>choice.key===key&&choice.i===i;
 let s='<defs><marker id="arrow" viewBox="0 0 10 10" markerWidth="6" markerHeight="6" refX="9" refY="5" orient="auto"><path d="M0 0L10 5 0 10 2 5Z" fill="'+load+'"/></marker></defs>';
 if(dims&&!chart){
  const dim=(l,r,y,v)=>line(l,y,r,y,muted)+[l,r].map(x=>line(x,y-7,x,y+7,muted)+line(x-4,y+4,x+4,y-4,muted)).join('')+label((l+r)/2,y-6,fmt(v)+' m',muted);
  if(dx>0&&S*dx>65)s+=dim(X(x0),X(x0+dx),Y(y0)+46,dx);
  if(dy>0&&S*dy>65)s+='<g transform="translate('+(X(x0)-(mobile?47:78))+' '+Y(y0)+') rotate(-90)">'+dim(0,S*dy,0,dy)+'</g>';
 }
 if(!mobile&&(!dims||!dy||X(x0)>155))s+=line(35,H-56,69,H-56,muted,1.5)+line(35,H-56,35,H-91,muted,1.5)+label(77,H-52,'X',muted)+label(35,H-98,'Y',muted)+'<path d="M70 '+(H-56)+'l-7 -4v8z M35 '+(H-92)+'l-4 7h8z" fill="'+muted+'"/>';
 if(chart)s+=plot(m,r,nodes,opts);
 if(opts?.original!==false||(!chart&&!deform)||r?.status!=='Success')for(const [i,e] of m.members.entries()){
  if(!nodes.has(e.startNode)||!nodes.has(e.endNode))continue;
  const [x,y]=nodes.get(e.startNode),[a,b]=nodes.get(e.endNode),active=selected('members',i);
  s+=`<g data-select="members:${i}">`+line(x,y,a,b,'transparent',20)+line(x,y,a,b,active?teal:ink,active?11:8)+line(x,y,a,b,active?'#8de2d4':'#acc6d5',4);
  if(!chart&&Math.hypot(a-x,b-y)>70)s+=label((x+a)/2+(Math.abs(a-x)<Math.abs(b-y)?(x<W/2?-20:35):0),(b+y)/2+(Math.abs(a-x)<Math.abs(b-y)?4:-12),e.id,active?teal:ink);
  for(const side of e.releases){
   const t=side==='i'?0:1,sign=t?-1:1,len=Math.hypot(a-x,b-y)||1;
   s+='<circle cx="'+((t?a:x)+sign*(a-x)*13/len)+'" cy="'+((t?b:y)+sign*(b-y)*13/len)+'" r="5.5" fill="white" stroke="'+ink+'" stroke-width="2"/>';
  }
  s+='</g>';
 }
 let peak=0,paths=[];
 if(r?.status==='Success'&&deform&&!chart){
  paths=r.members.map((e,i)=>Array.from({length:33},(_,j)=>{
   const t=j/32,f=m.members[i],[x,y]=nodes.get(f.startNode),[a,b]=nodes.get(f.endNode),[u,v]=displaced(e,t);
   peak=Math.max(peak,Math.hypot(u,v));return [x+t*(a-x),y+t*(b-y),u,v];
  }));
 }
 const amp=peak>0?opts?.amp||Math.min(1e50,Math.max(1,Math.floor(Math.min(34,Math.min(W,H)*.085)/(S*peak)))):0;
 if(amp&&Number.isFinite(amp))for(const pts of paths)s+='<polyline fill="none" stroke="'+teal+'" stroke-width="2.4" stroke-dasharray="7 4" points="'+pts.map(([x,y,u,v])=>[x+S*amp*u,y-S*amp*v].join(',')).join(' ')+'"/>';
 for(const [i,a] of m.supports.entries()){
  if(!nodes.has(a.node))continue;
  const connected=m.members.find(e=>[e.startNode,e.endNode].includes(a.node));
  const [x,y]=nodes.get(a.node),roller=a.type==='roller',h=roller?24:17;
  const adj=connected&&nodes.get(connected.startNode===a.node?connected.endNode:connected.startNode);
  const angle=a.type==='fixed'&&adj?Math.atan2(adj[1]-y,adj[0]-x)*180/Math.PI+90:roller?90-a.normalDeg%360:0;
  s+=`<g data-select="supports:${i}" transform="translate(${x} ${y}) rotate(${angle})" stroke="${selected('supports',i)?teal:ink}" stroke-width="1.6" fill="#fff">`;
  if(a.type!=='fixed')s+='<path d="M0 0L-12 16H12Z"/>';
  if(roller)s+='<circle cx="-6" cy="20" r="3"/><circle cx="6" cy="20" r="3"/>';
  const level=a.type==='fixed'?5:h;
  s+='<path d="M-17 '+level+'h34'+[-12,-6,0,6,12,17].map(x=>' M'+x+' '+level+'l-5 6').join('')+'"/></g>';
 }
 for(const [i,n] of m.nodes.entries()){
  const [x,y]=nodes.get(n.id),on=selected('nodes',i);
  const horizontal=m.loads.some(f=>f.node===n.id&&f.type==='force'&&Math.abs(f.fx)>2*Math.abs(f.fy));
  s+=`<g data-select="nodes:${i}"><circle cx="${x}" cy="${y}" r="12" fill="${on?'#83dace80':'transparent'}"/><circle cx="${x}" cy="${y}" r="${n.connection==='hinge'?7:4}" fill="${n.connection==='hinge'?'white':ink}" stroke="${ink}" stroke-width="2.6"/>`+label(horizontal?x:x+(x<W/2?-13:14),y-(horizontal?22:9),n.id,on?teal:ink,horizontal?'middle':x<W/2?'end':'start')+'</g>';
 }
 if(!chart)for(const [i,l] of m.loads.entries()){
  if(l.member){
   const e=m.members.find(v=>v.id===l.member);if(!e)continue;
   const [x,y]=nodes.get(e.startNode),[X,Y]=nodes.get(e.endNode),d=Math.hypot(X-x,Y-y);
   if(!d)continue;
   const c=(X-x)/d,t=(y-Y)/d;
   const at=z=>[x+c*S*z,y-t*S*z],color=selected('loads',i)?'#78399c':load;
   s+='<g data-select="loads:'+i+'">';
   if(l.type==='memberMoment'){
    const [a,b]=at(l.x);if(l.mz)s+='<path d="M'+(a+17)+' '+b+' a17 17 0 1 '+(l.mz>0?0:1)+' -17 '+(l.mz>0?17:-17)+'" fill="none" stroke="'+color+'" stroke-width="2" marker-end="url(#arrow)"/>'+label(a,b-23,fmt(l.mz)+' kN·m',color);
   }else{
    const dist=l.type==='lineLoad',n=dist?Math.max(3,Math.min(14,Math.floor((l.end-l.x)*S/30))):0;
    const max=Math.max(Math.hypot(l.fx,l.fy),Math.hypot(l.endFx||0,l.endFy||0))||1;
    let prev=null;
    for(let j=0;j<=n;j++){
     const z=n?j/n:0,[a,b]=at(dist?l.x+(l.end-l.x)*z:l.x);
     const u=l.fx*(1-z)+(l.endFx||0)*z,v=l.fy*(1-z)+(l.endFy||0)*z;
     const [fx,fy]=l.system==='local'?[c*u-t*v,t*u+c*v]:[u,v];
     const len=43*Math.hypot(fx,fy)/max,tail=[a-43*fx/max,b+43*fy/max];
     if(prev)s+=line(...prev,...tail,color,1.5);
     if(len>5)s+=arrow(a,b,fx,fy,Math.max(16,len),color,'',true);
     if(j===0||j===n)s+=label(tail[0],tail[1]+(fy>0?16:-6),(u?fmt(u)+', ':'')+fmt(v)+(dist?' kN/m':' kN'),color);
     prev=tail;
    }
   }
   s+='</g>';continue;
  }
  if(!nodes.has(l.node))continue;
  const [x,y]=nodes.get(l.node);
  s+=`<g data-select="loads:${i}">`;
  if(l.type==='moment'){
   s+=`<path d="M${x+20} ${y} a20 20 0 1 ${l.mz>0?0:1} -20 ${l.mz>0?20:-20}" fill="none" stroke="${load}" stroke-width="2.2" marker-end="url(#arrow)"/>`+label(x,y-27,fmt(l.mz)+' kN·m',load);
  }else{
   const p=Math.hypot(l.fx,l.fy);
   if(p>0){
    const u=l.fx/p,v=-l.fy/p,d=mobile?38:51,a=x-d*u,b=y-d*v;
    s+=line(a,b,x-9*u,y-9*v,load,selected('loads',i)?3.4:2.5,'marker-end="url(#arrow)"')+label(Math.max(32,Math.min(W-32,a)),b+(v<-.5?17:-8),fmt(p)+' kN',load);
   }
  }
  s+='</g>';
 }
 svg.innerHTML=s;
 if(chart)return opts.kind==='M'?'M / kN·m　绘于受拉侧，正值沿局部 −y':opts.kind+' / kN　正值沿局部 +y';
 return (opts?.original===false&&deform?'':'实线　原结构')+(amp?'<b>虚线　变形 ×'+fmt(amp)+'</b>':'');
}
