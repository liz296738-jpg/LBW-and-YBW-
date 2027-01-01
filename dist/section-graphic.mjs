import {part} from './section-geometry.mjs';
export const fmt=n=>Number.isFinite(n)?String(+n.toPrecision(7)):'—';
export function sectionGraphic(svg,{model,q,split,axes,selected,stress,probe,focus,frame}){
 const parts=q?.parts??(model?.parts??[]).flatMap(p=>{try{return [part(p)]}catch{return []}});
 if(!parts.length){svg.innerHTML='';return}
 const span=i=>{const xs=parts.flatMap(p=>p.r?[p.c[i]-p.r,p.c[i]+p.r]:p.vertices.map(v=>v[i]));return [Math.min(...xs),Math.max(...xs)]};
 const [l,r]=span(0),[d,u]=span(1);
 const f=frame??{z:(l+r)/2,y:(d+u)/2,k:Math.min(436/(r-l),324/(u-d))};
 const X=z=>280+(z-f.z)*f.k,Y=y=>207-(y-f.y)*f.k,P=([z,y])=>[X(z),Y(y)];
 const line=([x,y],[a,b],color,dash='',w=1.4)=>`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="${color}" stroke-dasharray="${dash}" stroke-width="${w}"/>`;
 const text=(x,y,s,color='#234759')=>`<text x="${x}" y="${y}" fill="${color}" stroke="#fff" stroke-width="4" paint-order="stroke" text-anchor="middle" font-size="15" font-weight="600">${s}</text>`;
 const dot=([x,y],color,s)=>`<circle cx="${x}" cy="${y}" r="5" stroke="white" stroke-width="2" fill="${color}"/>`+text(x+(x>425?-1:1)*(10+s.length*4),y-9,s,color);
 let out='',layers='',fill='#b4e5df';
 if(stress){
  const {max,min,g,a,b}=stress;
  fill=max.sigma>0?'#ec8b57':min.sigma<0?'#60b2cf':'#e0e9eb';
  if(g&&max.sigma>min.sigma){
   const A=P(min.x),h=(max.sigma-min.sigma)/g*f.k;
   const stop=(n,c)=>`<stop offset="${n}" stop-color="${c}"/>`;
   const color=t=>t>0?'#ed8452':t<0?'#489bbb':'#f9fbfc';
   const mid=-min.sigma/(max.sigma-min.sigma);
   const light=t=>Math.round(100*Math.abs(t)/Math.max(Math.abs(max.sigma),Math.abs(min.sigma)));
   const tone=t=>`rgb(${[249,251,252].map((v,i)=>Math.round(v+((t>=0?[237,132,82]:[72,155,187])[i]-v)*light(t)/100)).join(',')})`;
   out+=`<defs><linearGradient id="slField" gradientUnits="userSpaceOnUse" x1="${A[0]}" y1="${A[1]}" x2="${A[0]+h*b/g}" y2="${A[1]-h*a/g}">${stop(0,tone(min.sigma))}${mid>0&&mid<1?stop(mid,color(0)):''}${stop(1,tone(max.sigma))}</linearGradient></defs>`;
   fill='url(#slField)';
  }
 }
 for(const p of [...parts].sort((a,b)=>b.sign-a.sign)){
  const i=parts.indexOf(p),active=selected===i&&!stress,paint=p.sign<0?'white':!stress&&split?['#a9e5d9','#bcd8f4','#ffe1ad','#d4caef'][i%4]:fill;
  const attrs=`data-part="${i}" fill="${paint}" stroke="${active?'#c15b16':'#276577'}" stroke-width="${active?3:1.5}"`;
  out+=p.r?`<circle cx="${X(p.z)}" cy="${Y(p.y)}" r="${p.r*f.k}" ${attrs}/>`:`<polygon points="${p.vertices.map(P).join(' ')}" ${attrs}/>`;
  if(split&&!stress)layers+=text(X(p.c[0]),Y(p.c[1])+5,(p.sign<0?'−':'')+(i+1));
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const ox=clamp(X(0),25,532),oy=clamp(Y(0),26,392);
 if(axes){
  if(oy===Y(0))layers+=line([15,oy],[545,oy],'#63818d','5 4')+text(532,oy-8,'z →');
  if(ox===X(0))layers+=line([ox,400],[ox,16],'#63818d','5 4')+text(ox+17,26,'y ↑');
 }
 if(q){
  const C=P([q.cz,q.cy]),[x,y]=C;
  if(axes&&!stress){
   layers+=line([13,y],[543,y],'#a65d21','7 4')+line([x,12],[x,402],'#a65d21','7 4');
   if(q.principalAngle!==null)for(const j of [0,1]){
    const t=q.principalAngle*Math.PI/180+j*Math.PI/2,v=Math.cos(t),w=-Math.sin(t);
    const len=Math.min(228,Math.abs(((v>0?537:23)-x)/v),Math.abs(((w>0?392:24)-y)/w));
    const end=[x+v*len,y+w*len];
    layers+=line([x-360*v,y-360*w],end,'#6556a2','9 3 2 3',2)+text(...end,j?'Ⅱ':'Ⅰ','#554092');
   }
  }
  const marks=[];
  const mark=(pos,color,label)=>{
   const hit=marks.find(m=>Math.hypot(m.pos[0]-pos[0],m.pos[1]-pos[1])<.001);
   if(hit)hit.label+='·'+label;else marks.push({pos,color,label});
  };
  mark(C,'#835028','C');
  if(stress){
   for(const [a,b] of stress.neutral.segments)layers+=line(P(a),P(b),'#193844','',3);
   if(stress.g){mark(P(stress.max.x),'#9c310e','高');mark(P(stress.min.x),'#15447c','低')}
   if(focus)mark(P(focus.x),'#6d32aa','★');
   if(probe)mark(P(probe),'#00605a','P');
  }
  for(const m of marks)layers+=dot(m.pos,m.color,m.label);
 }
 if(!stress)layers+=text(280,411,'宽 '+fmt(r-l)+'  ×  高 '+fmt(u-d)+' mm');
 svg.innerHTML=out+'<g pointer-events="none">'+layers+'</g>';
 return f;
}
export function coords(svg,e,f){
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 return [f.z+(p.x-280)/f.k,f.y-(p.y-207)/f.k];
}
