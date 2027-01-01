// Coordinates and ordinates are supplied by the lab.
import {formatNumber as fmt} from './numbers.mjs';
import {formatLimits} from './beam-precision.mjs';

const ns='http://www.w3.org/2000/svg', byId=id=>document.getElementById(id);
const ink='#25445a',note='#4e6877',probe='#d56524',load='#d05c26';
const colors={N:'#89539b',V:'#087f77',M:'#3769bc',w:'#674db0'};
const teaching=()=>document.body.dataset.scene==='teach';
const practice=()=>byId('gbLearningMode')?.value==='practice'||byId('generalBeam')?.dataset.learning==='practice';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const r=n=>Number(n.toFixed(2));
const font='Segoe UI, Microsoft YaHei, sans-serif';
const halo='paint-order="stroke" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"';
const line=(x,y,X,Y,c,w=1,more='')=>`<line x1="${r(x)}" y1="${r(y)}" x2="${r(X)}" y2="${r(Y)}" stroke="${c}" stroke-width="${w}" ${more}/>`;
const dot=(x,y,radius,fill,stroke='none',w=0)=>`<circle cx="${r(x)}" cy="${r(y)}" r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const text=(x,y,s,color=note,size=12,weight=500,align='middle',extra='')=>`<text x="${r(x)}" y="${r(y)}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${align}" ${extra}>${s}</text>`;
const probeLine=(x,a,b)=>line(x,a,x,b,probe,1.6,'stroke-dasharray="5 4"');
const handle=(x,y)=>'<g opacity=".13">'+dot(x,y,8,probe)+'</g>'+dot(x,y,4.55,'white',probe,2.25);
const attrs=(node,data)=>{if(node)for(const [k,v] of Object.entries(data))node.setAttribute(k,v);};
const put=(parent,html,before=null)=>{
 const el=document.createElementNS(ns,'g');el.setAttribute('pointer-events','none');
 el.innerHTML=html;parent.insertBefore(el,before);return el;
};

function divisions(L,span){
 const n=span<310?4:span<590?6:span<940?8:12;
 for(let i=n;i>=4;i--)if(Number.isInteger(L/i))return i;
 return span<590?4:8;
}
function margins(svg,W,L){
 const rect=svg.getBoundingClientRect(),sketch=byId('gbSketch')?.getBoundingClientRect();
 if(sketch?.width&&rect.width&&Math.abs(sketch.width-rect.width)<60){
  const m=sketch.width<450?50:60;
  const a=sketch.left+m-rect.left,b=sketch.right-m-rect.left;
  if(a>=36&&b<W-28)return [a,b,divisions(L,sketch.width-2*m)];
 }
 const m=W<450?50:60;
 return [m,W-m,null];
}

function horizontalTicks(lo,hi,count){
 const rough=(hi-lo)/count;
 if(!rough)return [0];
 const q=10**Math.floor(Math.log10(rough))||Number.MIN_VALUE;
 const step=q*([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>q*n>=rough)??10);
 const out=[];
 for(let i=Math.ceil(lo/step);i<=Math.floor(hi/step);i++)out.push(i*step);
 return out;
}

// Capture belongs to the persistent SVG element. Repainting the chart during
// a drag only replaces its children. Vertical swipes still scroll the page.
function bindProbe(svg,move,L,x,setProbe){
 attrs(svg,{tabindex:'0',role:'slider','aria-valuemin':0,'aria-valuemax':L,'aria-valuenow':x,'aria-valuetext':fmt(x,6)+' m'});
 svg.style.touchAction='pan-y';
 svg.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  if(e.pointerType==='mouse')e.preventDefault();
  svg.setPointerCapture(e.pointerId);move(e);
 };
 svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))move(e);};
 svg.onpointerup=svg.onpointercancel=e=>{if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);};
 svg.onkeydown=e=>{
  const d=L/(e.shiftKey?20:200);
  const to={ArrowLeft:x-d,ArrowDown:x-d,ArrowRight:x+d,ArrowUp:x+d,Home:0,End:L}[e.key];
  if(Number.isFinite(to)){e.preventDefault();setProbe(clamp(to,0,L));}
 };
}

export function plot({key,id,unit,down=false,multiplier=1,model,solution,view,probeX,setProbe}){
 const svg=byId(id);if(!svg)return;
 const rect=svg.getBoundingClientRect(),W=Math.max(280,Math.round(rect.width||700)),H=Math.max(102,Math.round(rect.height||124));
 attrs(svg,{viewBox:`0 0 ${W} ${H}`,preserveAspectRatio:'none'});
 if(practice()||!solution||!view||key==='w'&&solution.analysis==='statics'){
  svg.innerHTML=practice()?'':text(W/2,H/2,'暂无计算结果');
  svg.onpointerdown=svg.onpointermove=svg.onkeydown=null;
  svg.removeAttribute('tabindex');return;
 }
 const [A,B,ticks]=margins(svg,W,model.L),n=ticks||divisions(model.L,B-A);
 const big=teaching()&&W>=530,f=big?16:W>1150?14:W<420?11:12;
 const top=f+6,bottom=H-f-13;
 const X=x=>A+(B-A)*x/model.L,col=colors[key],sign=down?1:-1;
 const values=view.samples.map(v=>v[key]*multiplier);
 let lo=Math.min(0,...values),hi=Math.max(0,...values);
 const flat=hi===lo;
 if(flat){lo=-1;hi=1;}
 const Y=v=>top+(bottom-top)*(down?(v-lo)/(hi-lo):(hi-v)/(hi-lo));
 const base=Y(0),ratio=clamp((base-top)/(bottom-top),0,1);
 const gid=id+'Tint';
 let out=`<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${bottom}">
 <stop offset="0" stop-color="${col}" stop-opacity="${ratio===0?.04:.22}"/>
 <stop offset="${ratio}" stop-color="${col}" stop-opacity=".038"/>
 <stop offset="1" stop-color="${col}" stop-opacity="${ratio===1?.04:.22}"/></linearGradient></defs>`;
 const tickY=H-5;
 for(let i=0;i<=2*n;i++){
  const u=i/(2*n),x=X(model.L*u);
  out+=line(x,top-4,x,bottom+4,i%2?'#edf3f4':'#dce7ea',1,i%2?'stroke-dasharray="2 3"':'');
  if(!(i%2))out+=text(x,tickY,fmt(model.L*u,3)+(i===2*n?' m':''),note,f);
 }
 const ticksY=flat?[0]:horizontalTicks(lo,hi,clamp(Math.floor((bottom-top)/(f+5)),2,5));
 for(const v of ticksY){
  const y=Y(v),s=fmt(v,3).replace(/\.0+(?=e)/,'');
  if(v)out+=line(A,y,B,y,'#dfe9eb',1,'stroke-dasharray="3 4"');
  out+=text(A-10,y+f*.34,s,note,Math.min(f,(A-12)/(.56*s.length)),500,'end');
 }
 out+=line(A,base,B,base,'#829aa5',1.25,'stroke-dasharray="5 3"');
 const curve=view.samples.map((v,i)=>r(X(v.x))+','+r(Y(values[i]))).join(' ');
 out+=`<polygon points="${r(A)},${r(base)} ${curve} ${r(B)},${r(base)}" fill="url(#${gid})"/>
 <polyline points="${curve}" fill="none" stroke="${col}" stroke-width="${big?2.7:2.15}" stroke-linejoin="round" stroke-linecap="round"/>`;
 const xp=X(probeX),pp=view.inspect(probeX);
 out+=probeLine(xp,3,bottom+5);
 const show=byId('gbShowKeys')?.checked!==false;
 if(show&&!flat){
  const labels=[];
  for(const p of view.points){
   const xx=X(p.x),end=p.x===0||p.x===model.L;
   const peak=p.names.some(t=>t.startsWith(key+' 极'));
   const corner=p.names.some(t=>t.includes('荷载')||t.includes('支座')||t.includes('集中')||t.includes('内铰'));
   if(!end&&!peak&&!corner&&!p.jump[key]&&p.left[key]!==0)continue;
   const tip=fmt(p.x,6)+' m · '+formatLimits(p,key,multiplier)+' '+unit+(p.jump[key]?' · Δ'+key+' = '+fmt(p.jump[key],6)+' '+unit:'');
   for(const side of p.jump[key]?['left','right']:['left']){
    const v=p[side][key]*multiplier,y=Y(v);
    out+='<g><title>'+tip+'</title>'+dot(xx,y,peak?3.6:3.1,col,'white',1.1)+'</g>';
    if(!end&&!peak&&!p.jump[key]&&v!==0||end&&v===0)continue;
    const value=fmt(v,3),half=f*(.32*value.length+.2);
    const edge=xx<A+half+7||xx>B-half-7;
    let x=edge?(xx<A+half+7?xx+half+8:xx-half-8):xx;
    if(Math.abs(x-xp)<half+7){
     const d=x===xp?(x>W/2?-1:1):Math.sign(x-xp);
     x=clamp(xp+d*(half+9),A+half-6,W-half-5);
    }
    const dy=peak?(sign*v<0?f+8:-10):y<top+f*.4?-6:y>bottom-f*.4?-10:(y<base?-8:f+6);
    const ty=clamp(y+dy,f,H-f-9);
    labels.push({x,y:ty,value,half,priority:peak?3:p.jump[key]?2:v!==0?1:0});
   }
  }
  const used=[];
  for(const p of labels.sort((a,b)=>b.priority-a.priority)){
   if(used.some(q=>Math.abs(q.x-p.x)<p.half+q.half+6&&Math.abs(q.y-p.y)<f+4))continue;
   used.push(p);
   out+=text(p.x,p.y,p.value,col,f+1,650,'middle',halo);
  }
 }
 const yp=Y(pp.left[key]*multiplier),yr=Y(pp.right[key]*multiplier);
 out+=handle(xp,yp);
 if(pp.jump[key]&&Math.abs(yr-yp)>8)out+=handle(xp,yr);
 svg.innerHTML=out;
 bindProbe(svg,event=>{
  const box=svg.getBoundingClientRect();if(!box.width)return;
  const px=(event.clientX-box.left)*W/box.width;
  const nearest=view.points.reduce((a,p)=>Math.abs(X(p.x)-px)<Math.abs(X(a.x)-px)?p:a,view.points[0]);
  const x=show&&nearest&&Math.abs(X(nearest.x)-px)<5?nearest.x:clamp((px-A)/(B-A)*model.L,0,model.L);
  if(x!==probeX)setProbe(x);
 },model.L,probeX,setProbe);
}

// Style the original groups in place. Keep their data-id, transparent hit
// rectangles, keyboard focus and pointer listeners owned by the editor.
export function sketchStyle({svg,model,solution,view,probeX,A,B,W,H,baseline,showProbe=true}){
 // Grow the loading envelope on taller screens, without stretching support
 // symbols or changing the computed deflection scale or horizontal hit test.
 const extra=Math.max(0,Math.round(svg.getBoundingClientRect().height)-H);
 const rise=Math.round(extra*.69);
 H+=extra;
 attrs(svg,{viewBox:`0 0 ${W} ${H}`});
 const X=x=>A+(B-A)*x/model.L,px=X(probeX);
 const big=teaching()&&W>530,f=big?16:W>1150?14:W<420?11:12;
 const root=[...svg.children],n=divisions(model.L,B-A);
 const main=root.find(el=>el.tagName==='line'&&+el.getAttribute('stroke-width')===4);
 const oldProbe=root.find(el=>el.getAttribute('stroke')==='#be7440');
 const scale=root.find(el=>el.tagName==='line'&&+el.getAttribute('y1')===217);
 const deflected=root.find(el=>el.tagName==='polyline');
 const selected=root.find(el=>el.getAttribute('fill')==='#e6f3ef');
 const label=selected?.nextElementSibling;
 const chip=label?.textContent;
 if(oldProbe)oldProbe.remove();
 if(scale)for(const el of root.slice(root.indexOf(scale)))el.remove();
 attrs(svg.querySelector('pattern circle'),{fill:'#91b4ba',r:'.72'});
 attrs(root[0],{fill:'#f9fcfc',height:H});
 attrs(root[2],{height:H});
 const beamY=baseline+rise,dy=H-31;
 for(const el of root)if(el.tagName==='line'&&el.isConnected){
  if(+el.getAttribute('y1')===baseline)attrs(el,{y1:beamY,y2:beamY});
  else if(+el.getAttribute('y2')===baseline+8)attrs(el,{y2:beamY+8});
 }
 const gid='gbRail';
 const defs=`<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${beamY-3.5}" y2="${beamY+3.5}">
  <stop offset="0" stop-color="#263f55"/><stop offset=".25" stop-color="#516d80"/>
  <stop offset=".85" stop-color="#27445a"/><stop offset="1" stop-color="#18394e"/></linearGradient>
  <linearGradient id="gbLoadTint" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="45" y2="${beamY}">
  <stop stop-color="${load}" stop-opacity=".16"/><stop offset="1" stop-color="${load}" stop-opacity=".035"/></linearGradient></defs>`;
 let grid='';
 for(let i=0;i<=n;i++){
  const x=X(model.L*i/n);
  grid+=line(x,37,x,dy,'#d6e4e6',.95,'stroke-dasharray="2 5"');
 }
 put(svg,defs+grid,root.find(el=>el.tagName==='line')||null);
 attrs(main,{stroke:'url(#gbRail)','stroke-width':7,opacity:1});
 if(practice())deflected?.remove();
 else if(deflected&&solution&&view){
  const shift=`translate(0 ${rise})`;
  attrs(deflected,{stroke:'#078579','stroke-width':big?3.2:2.6,'stroke-linecap':'round',transform:shift});
  put(svg,`<polygon transform="${shift}" points="${A},${baseline} ${deflected.getAttribute('points')} ${B},${baseline}" fill="#087f77" opacity=".065"/>`,deflected);
 }
 const parts=new Map(model.components.map(c=>[c.id,c]));
 const loadGroups=svg.querySelectorAll('g.gb-sketch-part');
 for(const g of loadGroups){
  const c=parts.get(Number(g.dataset.id));
  if(!c)continue;
  const isLoad=['point','couple','udl','linear'].includes(c.kind);
  const selected=Boolean(g.querySelector('[stroke="#087e73"]'));
  const color=isLoad?load:selected?'#087f77':ink;
  for(const s of g.querySelectorAll('[stroke]')){
   if(s.getAttribute('stroke'))s.setAttribute('stroke',color);
   attrs(s,{'stroke-linejoin':'round','stroke-linecap':'round'});
  }
  const caption=g.querySelector('text');
  attrs(caption,{fill:isLoad?'#b54b20':color,'font-size':isLoad?f+1:f,'font-family':font,'font-weight':650,'paint-order':'stroke',stroke:'#f9fcfc','stroke-width':4});
  if(!isLoad){
   attrs(g,{transform:`translate(0 ${rise})`});
   attrs(g.querySelector('path'),{fill:selected?'#d6f2ec':'#dfebef','stroke-width':2});
   for(const circle of g.querySelectorAll('circle')){
    if(circle.getAttribute('fill')===color||circle.getAttribute('r')==='2.5')attrs(circle,{r:3.8,fill:'#fff',stroke:color,'stroke-width':2});
   }
   if(caption&&c.kind!=='hinge'){
    const half=caption.textContent.length*f*.35;
    attrs(caption,{x:clamp(X(c.x),half+4,W-half-4),y:dy-17-rise-extra*.14});
   }
   continue;
  }
  const x0=X(c.x),x1=X(c.end??c.x);
  if(c.kind==='linear'||c.kind==='udl'){
   // Preserve allocated label lanes and drag handles, including mixed signs.
   const first=g.querySelector('line');
   if(!first)continue;
   const q0=c.value,q1=c.kind==='linear'?c.endValue:q0;
   const reversed=Math.max(q0,q1)<=0,mixed=Math.min(q0,q1)<0&&!reversed;
   const end=mixed?beamY:beamY-7,maxQ=Math.max(Math.abs(q0),Math.abs(q1))||1;
   const hit=g.querySelector('rect');
   if(hit)attrs(hit,{height:Number(hit.getAttribute('height'))+rise});
   const level=Number(caption.getAttribute('y'))+extra*.12;
   const length=Math.max(15,end-level+2);
   // A sign-changing envelope must stay a straight line and cross at q=0.
   const amp=mixed?Math.min(length,49+extra*.14):q0===q1?Math.max(14,length-15):length;
   const upper=q=>end-(reversed?-q:q)/maxQ*amp;
   let arrows='';
   const count=clamp(Math.round((x1-x0)/26),1,46);
   for(let i=0;i<=count;i++){
    const t=i/count,x=x0+(x1-x0)*t,y=upper(q0*(1-t)+q1*t);
    const start=reversed?end:y;
    const tip=reversed?y:mixed?end-Math.sign(end-y)*6:end;
    if(Math.abs(end-y)<(mixed?7:.8))continue;
    const d=tip-start,h=Math.min(Math.abs(d)*.72,big?10:8),w=h*.39;
    arrows+=line(x,start,x,tip-Math.sign(d)*h*.72,load,big?1.75:1.4);
    arrows+=`<path d="M${r(x)} ${r(tip)}l${r(-w)} ${r(-Math.sign(d)*h)}h${r(w*2)}Z" fill="${load}"/>`;
   }
   for(const child of g.querySelectorAll('line,path'))child.remove();
   const yA=upper(q0),yB=upper(q1);
   const tint=`<polygon points="${x0},${end} ${x0},${yA} ${x1},${yB} ${x1},${end}" fill="url(#gbLoadTint)"/>`;
   const envelope=put(g,tint+arrows+line(x0,yA,x1,yB,load,big?2.6:2.1),caption);
   envelope.setAttribute('pointer-events','visiblePainted');
   caption.textContent=(c.kind==='linear'?'q = '+fmt(q0)+' → '+fmt(q1):'q = '+fmt(q0))+' kN/m';
   const half=caption.textContent.length*(f+1)*.31;
   let x=(x0+x1)/2;
   if(x1-x0>half*3&&Math.abs(x-px)<half+8){
    const dir=x===px?(Math.abs(q1)>=Math.abs(q0)?-1:1):Math.sign(x-px);
    x=px+dir*(half+16);
   }
   attrs(caption,{x:clamp(x,half+6,W-half-6),y:Math.max(38,level+(q0===q1?0:9))});
  }else{
   attrs(g,{transform:`translate(0 ${rise})`});
   attrs(g.querySelector('line'),{'stroke-width':big?3.4:2.85});
   attrs(g.querySelector('polyline'),{'stroke-width':big?3.4:2.5});
   attrs(g.querySelector('path'),{fill:load,'stroke-width':1.8});
   if(caption){
    const half=caption.textContent.length*(f+1)*.33;
    const shift=Math.abs(x0-px)<half+7?(x0>W/2?-1:1)*(half+12):0;
    attrs(caption,{x:clamp(x0+shift,half+5,W-half-5)});
    if(c.kind==='point'&&c.value>0&&!c.fx){
     const shaft=g.querySelector('line');
     const y=Number(caption.getAttribute('y'))+9-rise*.72;
     if(shaft&&y<baseline-25){
      attrs(shaft,{y1:y});attrs(caption,{y:y-9});
     }
    }
   }
  }
 }
 let axis=line(A,dy,B,dy,'#8ca7af',1.15);
 for(let i=0;i<=n;i++){
  const x=X(model.L*i/n);
  axis+=line(x,dy-5,x,dy+5,'#8ca7af',1.2)+text(x,H-10,fmt(model.L*i/n,3)+(i===n?' m':''),note,f);
 }
 if(!showProbe){put(svg,axis);return}
 let badge='';
 const title='x = '+fmt(probeX,3)+' m',pw=title.length*(Math.min(14,f)*.55)+18;
 const cx=clamp(px,pw/2+7,W-7-pw/2);
 if(chip){
  const short=chip.replace('已选：',''),size=Math.min(12,f);
  const width=t=>Math.ceil([...t].reduce((len,c)=>len+(c.charCodeAt(0)>255?1:.57),0)*size+16);
  const available=Math.max(cx,W-cx)-pw/2-15;
  const caption=width(chip)<available?chip:short;
  const maxChip=width(caption),x=cx-pw/2>maxChip+15?8:W-maxChip-8;
  if(available>=maxChip)badge=`<rect x="${x}" y="8" width="${maxChip}" height="23" rx="5" fill="#e4f3ef" stroke="#c8e8e2"/>`+
   text(x+maxChip/2,24,caption,'#0a736a',size,600);
 }
 const marker=`<rect x="${cx-pw/2}" y="8" width="${pw}" height="23" rx="5" fill="#fff4e9" stroke="#f6ceb0"/>`+
  text(cx,24,title,'#b74b1e',Math.min(14,f),650);
 put(svg,axis+badge+probeLine(px,32,dy)+handle(px,beamY)+marker);
}

