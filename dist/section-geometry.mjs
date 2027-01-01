import {beamSection,beamShapes,principalProperties} from './sections.mjs';
export const shapes={...beamShapes,angle:'L 形角钢',cross:'十字形',asymI:'不对称工字形',offT:'偏心 T 形',walls:'不等厚矩形箱'};
export const dims={rect:['b','h'],i:['b','h','tw','tf'],t:['b','h','tw','tf'],channel:['b','h','tw','tf'],circle:['D'],tube:['D','t'],box:['b','h','t'],angle:['b','h','tw','tf'],cross:['b','h','tw','tf'],asymI:['b','h','tw','tf','top','cap','offset'],offT:['b','h','tw','tf','offset'],walls:['b','h','left','right','bottom','cap']};
export const defaults={b:100,h:150,tw:10,tf:14,D:90,t:6,top:80,cap:10,offset:18,left:9,right:6,bottom:12};
const fail=t=>{throw Error(t)},valid=(x,min,max,t)=>Number.isFinite(x)&&x>=min&&x<=max?x:fail(t+' 超出范围 '+min+' 至 '+max);
const dim=(x,k)=>valid(x,.01,100000,k);
const fields=(o,allow)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!allow.includes(k)))fail('存在无效或多余的几何字段')};
const idOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(s);
export function schema(parts,id='section',revision=1){return {schema:'mechanics.section',version:1,units:'mm',id,revision,parts}}
export function standard(shape,p){
 if(!Object.hasOwn(shapes,shape))fail('未知截面类型');
 for(const k of dims[shape])if(k==='offset')valid(p[k],-1e5,1e5,k);else dim(p[k],k);
 const {b,h,D,t,tf,tw,top,cap,offset,left,right,bottom}=p;
 if(['i','channel','t','angle','cross','asymI','offT'].includes(shape)&&(!(tw<b)||!(tf<h)))fail('腹板和翼缘尺寸须小于外轮廓');
 if(['i','channel'].includes(shape)&&2*tf>=h||shape==='tube'&&2*t>=D||shape==='box'&&2*t>=Math.min(b,h))fail('壁厚或翼缘过大');
 const parts=[];
 function rect(width,height,z,y,operation='add'){parts.push({id:'p'+(parts.length+1),type:'rectangle',width,height,z,y,operation,rotation:0})}
 function circle(radius,operation){parts.push({id:'p'+(parts.length+1),type:'circle',radius,z:0,y:D/2,operation,rotation:0})}
 if(Object.hasOwn(beamShapes,shape)){
  // Reuse the seven original decompositions after independent dimension checks.
  const q=beamSection({shape,...Object.fromEntries(dims[shape].map(k=>[k,p[k]]))},true);
  if(shape==='circle'||shape==='tube'){circle(D/2,'add');if(shape==='tube')circle(D/2-t,'subtract')}
  else for(const a of q.parts)rect(a.b,a.h,a.z,a.y,a.sign>0?'add':'subtract');
 }else if(shape==='angle'){
  rect(b,tf,0,tf/2);rect(tw,h-tf,(tw-b)/2,(h+tf)/2);
 }else if(shape==='cross'){
  rect(b,tf,0,h/2);for(const y of [(h-tf)/4,h-(h-tf)/4])rect(tw,(h-tf)/2,0,y);
 }else if(shape==='offT'){
  if(2*Math.abs(offset)+tw>b)fail('腹板超出翼缘');
  rect(b,tf,0,h-tf/2);rect(tw,h-tf,offset,(h-tf)/2);
 }else if(shape==='asymI'){
  if(cap+tf>=h||2*Math.abs(offset)+tw>Math.min(top,b))fail('腹板或翼缘尺寸不相容');
  rect(b,tf,0,tf/2);rect(top,cap,0,h-cap/2);rect(tw,h-tf-cap,offset,(h+tf-cap)/2);
 }else{
  if(left+right>=b||bottom+cap>=h)fail('内孔无有效尺寸');
  rect(b,h,0,h/2);rect(b-left-right,h-bottom-cap,(left-right)/2,(h+bottom-cap)/2,'subtract');
 }
 return schema(parts,shape);
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],len=v=>Math.hypot(...v);
export const edges=p=>p.vertices.map((a,i)=>[a,p.vertices[(i+1)%p.vertices.length]]);
const normal=([a,b])=>{const [x,y]=sub(b,a),l=Math.hypot(x,y);return [-y/l,x/l]};
const unit=v=>v.map(u=>u/len(v));
export function part(p){
 const circ=p.type==='circle',tri=p.type==='triangle';
 if(!circ&&!tri&&p.type!=='rectangle')fail('仅支持矩形、圆、三角形，拒绝任意多边形');
 fields(p,['type','id','operation','z','y','rotation',...(circ?['radius']:['width','height']),...(tri?['skew']:[])]);
 if(!idOK(p.id)||!['add','subtract'].includes(p.operation))fail('构件编号或加减属性无效');
 const z=valid(p.z,-1e6,1e6,'z'),y=valid(p.y,-1e6,1e6,'y'),sign=p.operation==='add'?1:-1;
 const deg=valid(p.rotation??0,-36000,36000,'转角')%360,angle=deg*Math.PI/180;
 if(circ){
  const r=dim(p.radius,'半径'),I=sign*Math.PI*r**4/4;
  return {...p,sign,c:[z,y],r,A:sign*Math.PI*r*r,iz:I,iy:I,izY:0,vertices:[]};
 }
 const w=dim(p.width,'宽度'),h=dim(p.height,'高度'),skew=tri?valid(p.skew??0,-1e5,1e5,'顶点偏移'):0;
 const a=Math.abs(deg)%180===90?0:Math.cos(angle),b=deg%180===0?0:Math.sin(angle),rotate=([u,v])=>[z+a*u-b*v,y+b*u+a*v];
 const v=tri?[[0,0],[w,0],[skew,h]]:[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
 const c=tri?[(w+skew)/3,h/3]:[0,0],A=sign*w*h/(tri?2:1);
 // Centroid covariance of a triangle = sum of vertex deviations / 12.
 const moments=(i,j)=>A*v.reduce((s,t)=>s+(t[i]-c[i])*(t[j]-c[j]),0)/12;
 const iz=moments(1,1),iy=moments(0,0),ip=moments(0,1);
 return {...p,sign,A,c:rotate(c),vertices:v.map(rotate),iz:a*a*iz+b*b*iy+2*a*b*ip,iy:b*b*iz+a*a*iy-2*a*b*ip,izY:a*b*(iy-iz)+(a*a-b*b)*ip};
}
const proj=(p,n)=>p.r?[dot(n,p.c)-p.r,dot(n,p.c)+p.r]:[Math.min(...p.vertices.map(x=>dot(x,n))),Math.max(...p.vertices.map(x=>dot(x,n)))];
function gap(p,q){
 if(p.r&&q.r)return len(sub(p.c,q.c))-p.r-q.r;
 const axes=[...edges(p),...edges(q)].map(normal);
 if(p.r||q.r){
  const [circle,poly]=p.r?[p,q]:[q,p];
  for(const x of poly.vertices){const v=sub(x,circle.c);if(len(v))axes.push(unit(v))}
 }
 return Math.max(...axes.map(n=>{const [a,b]=proj(p,n),[c,d]=proj(q,n);return Math.max(a-d,c-b)}));
}
function contains(p,h,tol){
 if(p.r)return h.r?len(sub(h.c,p.c))+h.r<p.r-tol:h.vertices.every(x=>len(sub(x,p.c))<p.r-tol);
 return edges(p).every(e=>{const n=normal(e);return proj(h,n)[0]>dot(n,e[0])+tol});
}
export function inside(p,x,tol=0){
 if(p.r)return len(sub(x,p.c))<=p.r+tol;
 return edges(p).every(e=>dot(normal(e),sub(x,e[0]))>=-tol);
}
export function material(q,x){
 return q.parts.some(p=>p.sign>0&&inside(p,x,q.tol))&&!q.parts.some(p=>p.sign<0&&inside(p,x,-q.tol));
}
function seam(a,b,t){
 if(a.r||b.r)return false;
 return edges(a).some(e=>edges(b).some(([c,d])=>{
  const n=normal(e),u=[n[1],-n[0]],l=len(sub(...e));
  const w=[c,d].map(x=>dot(u,sub(x,e[0])));
  return [c,d].every(x=>Math.abs(dot(n,sub(x,e[0])))<=t)&&Math.min(l,Math.max(...w))-Math.max(0,Math.min(...w))>t;
 }));
}
export function properties(model){
 fields(model,['schema','version','units','id','revision','parts']);
 if(model.schema!=='mechanics.section'||model.version!==1||model.units!=='mm'||!Array.isArray(model.parts)||!model.parts.length||model.parts.length>60||!idOK(model.id??'section')||!Number.isSafeInteger(model.revision??1)||(model.revision??1)<1)fail('请使用 mechanics.section 第 1 版，单位 mm，1–60 个构件');
 const parts=model.parts.map(part),plus=parts.filter(p=>p.sign>0),holes=parts.filter(p=>p.sign<0);
 if(!plus.length||new Set(parts.map(p=>p.id)).size!==parts.length)fail('缺少实体或 ID 重复');
 const span=n=>[Math.min(...plus.map(p=>proj(p,n)[0])),Math.max(...plus.map(p=>proj(p,n)[1]))];
 const [z0,z1]=span([1,0]),[y0,y1]=span([0,1]),tol=128*Number.EPSILON*Math.max(1,Math.abs(z0),Math.abs(z1),Math.abs(y0),Math.abs(y1));
 for(const group of [plus,holes])group.forEach((p,i)=>{for(const q of group.slice(0,i)){
  const d=gap(p,q);if(p.sign>0?d< -tol:d<=tol)fail(p.id+' 与 '+q.id+' 重叠、重复或孔洞相切');
 }});
 for(const h of holes)if(!plus.some(p=>contains(p,h,tol)))fail('孔洞 '+h.id+' 必须完整位于同一实体内部，不可跨接缝或相切');
 const linked=new Set([plus[0]]);
 for(const p of linked)for(const q of plus)if(!linked.has(q)&&seam(p,q,tol))linked.add(q);
 const round=plus.length===1&&!!plus[0].r&&holes.length<=1&&holes.every(h=>h.r&&h.z===plus[0].z&&h.y===plus[0].y);
 const R=plus[0].r,r=holes[0]?.r??0;
 const sum=fn=>parts.reduce((s,p)=>s+fn(p),0);
 const A=round?Math.PI*(R-r)*(R+r):sum(p=>p.A);
 if(!(A>1e-12*sum(p=>Math.abs(p.A))))fail('净面积非正或数值不可靠');
 // Translate before summation so a large global offset never multiplies a near-cancelling area.
 const [zRef,yRef]=plus[0].c;
 const cz=zRef+sum(p=>(p.c[0]-zRef)*p.A)/A,cy=yRef+sum(p=>(p.c[1]-yRef)*p.A)/A;
 for(const p of parts){
  const z=p.c[0]-cz,y=p.c[1]-cy;
  p.Iz=p.iz+p.A*y*y;p.Iy=p.iy+p.A*z*z;p.Izy=p.izY+p.A*y*z;
 }
 const Iz=round?A*(R*R+r*r)/4:sum(p=>p.Iz),Iy=round?Iz:sum(p=>p.Iy),raw=sum(p=>p.Izy);
 const Izy=Math.abs(raw)<=16*Number.EPSILON*sum(p=>Math.abs(p.Izy))?0:raw;
 const principal=principalProperties(Iz,Iy,Izy);
 let D=Iy*Iz-Izy**2;
 // A thin rotated rectangle has known invariant eigenvalues. Avoid a second cancellation in det(I).
 if(parts.length===1&&plus[0].type==='rectangle'){
  const {width,height}=plus[0];
  principal.principalMax=A*Math.max(width,height)**2/12;
  principal.principalMin=A*Math.min(width,height)**2/12;
  D=principal.principalMin*principal.principalMax;
 }
 if(!(Iz>0&&Iy>0&&D>0&&principal.principalMin>principal.principalMax*1e-12))fail('惯性矩矩阵退化或条件过差');
 return {id:model.id??'section',revision:model.revision??1,units:'mm',model:structuredClone(model),parts,connected:linked.size===plus.length,tol,A,cz,cy,Qy:A*cz,Qz:A*cy,Iz,Iy,Izy,D,...principal,polar:Iz+Iy,rz:Math.sqrt(Iz/A),ry:Math.sqrt(Iy/A),Wtop:Iz/(y1-cy),Wbottom:Iz/(cy-y0),Wleft:Iy/(cz-z0),Wright:Iy/(z1-cz),z0,z1,y0,y1,torsion:round?{J:Iz+Iy,source:'实心圆 / 同心圆管 Saint-Venant 圆轴解'}:null};
}
