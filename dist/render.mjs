import * as T from './vendor/three.module.min.js';
import {SoftwareRenderer} from './software.mjs';
import {OrbitControls} from './vendor/OrbitControls.js';
import {FreeTrackball} from './trackball.mjs';
import {beamSection} from './sections.mjs';
import {roundDisplay,helicalCut,shearJoint} from './visual-physics.mjs';
import {materials, G, area, shearStress, beamDeflection, beamSlope, beamMoment, bucklingShape} from './physics.mjs';
const C={body:0x78bdb0,steel:0x82bfb7,frame:0x647e87,polished:0x91d0c3,hardware:0xb2c2c7,metal:0x829da5,edge:0x087e73,load:0xbf5d1c,raw:0x81959d,cut:0x536d71};
const N=72, M=40;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));const buckRadius=type=>type==='buckling'?.075:.045;
export class Viewer{
 constructor(el){
  this.el=el;this.scene=new T.Scene();this.scene.background=null;
  this.camera=new T.PerspectiveCamera(39,1,.05,100);this.perspective=this.camera;this.ortho=new T.OrthographicCamera(-7,7,5,-5,.05,100);this.camera.position.set(9,6.3,10.8);try{this.renderer=new T.WebGLRenderer({antialias:true,alpha:true})}catch(e){this.renderer=new SoftwareRenderer();el.dataset.renderer="software";}this.renderer.domElement.style.cursor="grab";this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));this.renderer.outputColorSpace=T.SRGBColorSpace;el.appendChild(this.renderer.domElement);
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.target.set(0,0,0);this.controls.minDistance=4;this.controls.maxDistance=28;this.controls.addEventListener('change',()=>this.render());
  this.scene.add(new T.HemisphereLight(0xffffff,0xc3d5d3,1.05));
  this.key=new T.DirectionalLight(0xffffff,1.9);this.scene.add(this.key);this.fill=new T.DirectionalLight(0xe2f0f0,.55);this.scene.add(this.fill);this.rim=new T.DirectionalLight(0xffffff,.6);this.scene.add(this.rim);
  this.mode='tension';this.viewMode='iso';this.arcball=new FreeTrackball(this);
  this.collection=new T.Group();this.scene.add(this.collection);
  this.axes=document.createElement('canvas');this.axes.className='axis-widget';this.axes.width=192;this.axes.height=192;this.axes.setAttribute('aria-hidden','true');el.appendChild(this.axes);
  this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(el);this.resize();
 }
 label(str,pos,color=0x314b58,scale=.48){let cn=document.createElement('canvas');cn.width=256;cn.height=80;let ctx=cn.getContext('2d');ctx.font='600 '+(str.length>7?29:43)+'px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#'+color.toString(16).padStart(6,'0');ctx.fillText(str,128,40);let tex=new T.CanvasTexture(cn);let m=new T.SpriteMaterial({map:tex,depthTest:false,transparent:true});let s=new T.Sprite(m);s.position.copy(pos);s.scale.set(scale*3.2,scale,1);return s;}
 // Reserve space for the whole loading path. Loading never changes the camera.
 frame(aspect){
  const horizontal=['bending','combined'].includes(this.mode);
  const h={shear:3.1,tension:6.3}[this.mode]??(horizontal?3.25:5.35);
  const w=horizontal?4.85:this.mode==='shear'?2.5:2.8;
  const wh=Math.max(h,w/aspect);
  this.ortho.left=-wh*aspect;this.ortho.right=wh*aspect;this.ortho.top=wh;this.ortho.bottom=-wh;
  this.ortho.updateProjectionMatrix();
  const [height,width]={
   tension:[1.2,.63],compression:[.74,.5],torsion:[.87,.55],buckling:[.92,.50],
   combined:[1.13,1.43],bending:[.87,1.18],shear:[1.15,.79]
  }[this.mode];
  return Math.max(height,width/aspect);
 }
 resize(){
  const w=this.el.clientWidth,h=this.el.clientHeight;if(!w||!h)return;
  this.perspective.aspect=w/h;this.perspective.updateProjectionMatrix();
  const factor=this.frame(w/h);
  if(this.frameFactor&&this.viewMode==='iso'){
   const target=this.controls.target;
   this.camera.position.sub(target).multiplyScalar(factor/this.frameFactor).add(target);
  }
  this.frameFactor=factor;this.renderer.setSize(w,h,false);this.render();
 }
 render(){
  this.camera.updateMatrixWorld(true);
  this.key.position.set(-.60,.85,1.2).applyQuaternion(this.camera.quaternion).multiplyScalar(10);
  this.fill.position.set(.9,-.3,.7).applyQuaternion(this.camera.quaternion).multiplyScalar(10);
  this.rim.position.set(.55,.5,-1).applyQuaternion(this.camera.quaternion).multiplyScalar(10);
  this.renderer.render(this.scene,this.camera);this.drawAxes();
 }
 drawAxes(){const c=this.axes,ctx=c.getContext('2d');ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,96,96);const inv=this.camera.quaternion.clone().invert(),origin=[44,46];const dirs=[['X',0xbc652b,new T.Vector3(1,0,0)],['Y',0x087e73,new T.Vector3(0,1,0)],['Z',0x547b9c,new T.Vector3(0,0,1)]];ctx.lineWidth=1.5;ctx.font='11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  for(let [label,color,v] of dirs){v.applyQuaternion(this.collection.quaternion).applyQuaternion(inv);let x=origin[0]+30*v.x,y=origin[1]-30*v.y;ctx.strokeStyle=ctx.fillStyle='#'+color.toString(16).padStart(6,'0');ctx.beginPath();ctx.moveTo(...origin);ctx.lineTo(x,y);ctx.stroke();ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();if(Math.hypot(v.x,v.y)>.15)ctx.fillText(label,x+8*v.x,y-8*v.y);}
 }
 view(which){
  const vertical=['tension','compression','torsion','buckling'].includes(this.mode);
  this.viewMode=which;this.orient();const pos=vertical?{iso:[3.8,3.1,14.6],front:[0,0,16],side:[16,0,0],top:[0,16,.001]}:{iso:this.mode==='shear'?[4.3,3.1,6.5]:[4.6,3.4,8.7],front:[0,0,15],side:[15,0,0],top:[0,15,.001]};
  this.camera=which==='iso'?this.perspective:this.ortho;
  this.camera.zoom=1;this.camera.updateProjectionMatrix();this.controls.object=this.camera;
  this.camera.up.set(0,1,0);this.camera.position.set(...pos[which]);
  this.frameFactor=this.frame(this.perspective.aspect);
  if(which==='iso')this.camera.position.multiplyScalar(this.frameFactor);
  this.controls.target.set(0,0,0);this.controls.enabled=!vertical;this.controls.update();this.arcball.setEnabled(vertical);this.render();
 }
 clear(){for(let o of [...this.collection.children]){o.traverse(a=>{a.geometry?.dispose();if(a.material){for(let mat of Array.isArray(a.material)?a.material:[a.material]){mat.map?.dispose();mat.dispose();}}});this.collection.remove(o)}}
 line(points,color=C.edge,opacity=1){let g=new T.BufferGeometry().setFromPoints(points.map(p=>p.isVector3?p:new T.Vector3(...p)));let l=new T.Line(g,new T.LineBasicMaterial({color,transparent:opacity<1,opacity}));this.collection.add(l);return l}
 arrow(from,dir,len,label){
  let p=new T.Vector3(...from),v=new T.Vector3(...dir).normalize(),head=Math.min(.30,len*.37),shaft=Math.max(.04,len-head);
  const mat=()=>new T.MeshPhongMaterial({color:C.load,shininess:30,specular:0x765337});
  const rod=new T.Mesh(new T.CylinderGeometry(.047,.047,shaft,24),mat());rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v);rod.position.copy(p).addScaledVector(v,shaft/2);this.collection.add(rod);
  const tip=new T.Mesh(new T.ConeGeometry(.14,head,32),mat());tip.quaternion.copy(rod.quaternion);tip.position.copy(p).addScaledVector(v,shaft+head/2);this.collection.add(tip);
  if(label)this.collection.add(this.label(label,p.clone().addScaledVector(v,len+.19),C.load,.35));
 }
 metal(color=C.hardware,shininess=45){return new T.MeshPhongMaterial({color,shininess,specular:0xd3e2e4})}
 hardwareMesh(g,color,x=0,y=0,z=0,axis='z'){const m=new T.Mesh(g,this.metal(color));if(axis==='x')m.rotation.z=-Math.PI/2;else if(axis==='z')m.rotation.x=Math.PI/2;m.position.set(x,y,z);g.userData.polished=true;this.collection.add(m);return m}
 pin(x,y,z,r,len,color=C.hardware,axis='z',segments=48){return this.hardwareMesh(new T.CylinderGeometry(r,r,len,segments),color,x,y,z,axis)}
 plateShape(shape,color,x,y,z,thickness=.14,rot=0){const g=new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:2,curveSegments:24});const m=new T.Mesh(g,this.metal(color));m.position.set(x,y,z);m.rotation.z=rot;this.collection.add(m);return m}
 box(x,y,z,sx,sy,sz,color=C.frame,opacity=1){let m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),new T.MeshPhongMaterial({color,shininess:34,specular:0xb3c9cd,transparent:opacity<1,opacity}));m.position.set(x,y,z);this.collection.add(m);return m}
 cylinder(x,r,len,col=C.frame){return this.pin(x,0,0,r,len,col,'x',72);}
 stressColor(value,max,signed=false){let t=clamp(value/(max||1),signed?-1:0,1);let neutral=new T.Color(0xe0e8df),low=new T.Color(0x326cb1),high=new T.Color(0xc7582c);return signed?(t<0?neutral.lerp(low,-t):neutral.lerp(high,t)):low.lerp(high,t);}
 surface(fn,colorFn,ns=M,nt=N,materialColor=C.body,reverse=false,flat=false,fragment=false){
  let pos=[],cols=[],idx=[];for(let i=0;i<=ns;i++)for(let j=0;j<=nt;j++){let v=fn(i/ns,2*Math.PI*j/nt);pos.push(...v);if(colorFn){let c=colorFn(i/ns,2*Math.PI*j/nt);cols.push(c.r,c.g,c.b);}}
  for(let i=0;i<ns;i++)for(let j=0;j<nt;j++){let a=i*(nt+1)+j,b=a+nt+1;if(reverse)idx.push(a,b,a+1,a+1,b,b+1);else idx.push(a,a+1,b,a+1,b+1,b);}
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));if(colorFn)geo.setAttribute('color',new T.Float32BufferAttribute(cols,3));geo.setIndex(idx);geo.computeVertexNormals();
  const normal=geo.attributes.normal;
  if(!flat){for(let i=0;i<=ns;i++){let a=i*(nt+1),b=a+nt;let v=new T.Vector3().fromBufferAttribute(normal,a).add(new T.Vector3().fromBufferAttribute(normal,b)).normalize();normal.setXYZ(a,v.x,v.y,v.z);normal.setXYZ(b,v.x,v.y,v.z);}}normal.needsUpdate=true;
  geo.userData.quads=!flat&&!fragment;geo.userData.reverse=reverse;const mat=new T.MeshPhongMaterial({color:colorFn?0xffffff:materialColor,vertexColors:!!colorFn,shininess:fragment?8:38,specular:fragment?0x283a39:0xb3cfca,side:T.FrontSide,flatShading:flat});
  let mesh=new T.Mesh(geo,mat);this.collection.add(mesh);return mesh;
 }
 cap(fn,color=C.cut,right=false,rough=false){let mesh=this.surface(fn,null,rough?24:12,N,color,right,rough,rough);mesh.geometry.userData.quads=false;return mesh}
 round(p,r,opt,type){
  let L=type==='compression'?3.6:type==='tension'?4.5:5.2;let R=clamp((p.d/p.L)*L/2,buckRadius(type),1.24);let rawR=R;
  const {strain:displayStrain,twist:displayTw,radial,neck,barrel,sign}=roundDisplay(type,p,r,opt.scale);
  let isAx=type==='tension'||type==='compression',dog=type==='tension',tors=type==='torsion',buck=type==='buckling';
  const left=dog?-.82:-.5,right=dog?.82:.5;
  const gauge=s=>clamp(s,-.5,.5);
  const shoulder=s=>clamp((Math.abs(s)-.5)/.17,0,1);const profile=s=>dog?1+.60*shoulder(s)**2*(3-2*shoulder(s)):1;
  const baseRadius=s=>R*profile(s);
  function radius(s){
   if(!isAx)return baseRadius(s);
   if(dog&&Math.abs(s)>.5){const q=shoulder(s);return R*(radial+(1.60-radial)*q*q*(3-2*q));}
   return R*radial*(1-neck*Math.exp(-((s/.10)**2)))*(1+barrel*(1-4*s*s));
  }
  const broken=r.failed;
  // Complementary fracture surface: reproducible granular relief superposed on the teaching fracture geometry.
  const grain=(t,f)=>R*.07*f*(.50*Math.sin(7*t+2.2*f)+.26*Math.cos(13*t-5*f)+.16*Math.sin(23*t+10*f)+.20*Math.sin(19*f+5*t));
  const brittle=p.material?p.material.kind==='brittle':p.mat==='iron';
  const helical=tors&&brittle&&(!p.material||p.material.brittleShear==='principal'&&p.material.fc>=p.material.fu);
  // The shaft has no preferred azimuth. Face the primary trace toward +z in
  // both default views and leave the closure at the back. Fixed in model space.
  const cutAzimuth=5*Math.PI/9;
  const gap=broken?(helical?clamp(2.6*R,1.24,2.08):1.24):0;
  const cut=(theta,f)=>{
    if(!broken)return 0;let q=0;
    if(helical)q=helicalCut(theta-cutAzimuth,f,R,L,sign);
    else if(type==='compression'&&p.mat==='iron')q=.95*radius(0)*f*Math.cos(theta);
    else if(type==='tension'&&p.mat==='steel')q=.5*radius(0)*(1-Math.min(1,f*1.3))+.19*radius(0)*Math.max(0,(f-.78)/.22);
    // Keep the outer helical trace exact. Reflect the relief with the torque.
    const textureAngle=helical?sign*(theta-cutAzimuth):tors?sign*theta:theta;
    return q+grain(textureAngle,f)*(brittle?1:.42)*(helical?(1-f)**2:1);
  };
  function center(s){let x=s*L+gauge(s)*L*displayStrain,y=0;if(buck&&r.buckled)y=1.05*bucklingShape(p,s+.5);if(buck)x=s*(L+clamp(r.delta/p.L*opt.scale*L,-.14,0));return [x,y];}
  // Keep surface rings in spatial coordinates. Material tracers rotate through
  // them, so the cut is independent of the user-selected angle magnification.
  function point(s,theta,f=1,part=0,raw=false){
   const rad=raw?baseRadius(s):radius(s);
   let [x,y]=raw?[s*L,0]:center(s);
   if(part&&!raw){
    const weight=clamp(1-2*Math.abs(s),0,1);
    x+=part*gap/2+weight*cut(theta,Math.min(1,f));
    if(type==='compression')y+=part*.10;
   }
   return [x,y+rad*f*Math.cos(theta),rad*f*Math.sin(theta)];
  }
  let pieces=broken?[[left,0,-1],[0,right,1]]:[[left,right,0]];
  let stressable=opt.stress&&!r.failed&&!r.plastic&&!buck;
  let colorFn=stressable?()=>this.stressColor(r.stress,opt.stressMax):null;
  for(let [a,b,part] of pieces){
    const metal=type==='tension'?(p.mat==='steel'?C.steel:C.body):C.polished;
    const body=this.surface((u,t)=>point(a+(b-a)*u,t,1,part),colorFn,M,N,metal);if(type!=='tension')body.geometry.userData.polished=true;
    for(let s of [a,b]){const fracture=broken&&s===0;this.cap((f,t)=>point(s,t,f,part),fracture?(brittle?0x50696d:0x7f9c98):metal,s===b,fracture);}
    const tracer=(s,t)=>point(s,t+(s+.5)*displayTw,1.003,part);
    if(tors&&!opt.mesh)this.line(Array.from({length:72},(_,i)=>tracer(a+(b-a)*i/71,Math.PI/2)),C.edge,.78);
    if(opt.mesh){
      const count=tors?6:4;for(let j=0;j<count;j++){let t=(j+.5)*2*Math.PI/count;let lo=dog?Math.max(a,-.5):a,hi=dog?Math.min(b,.5):b;
       if(lo<hi)this.line(Array.from({length:72},(_,i)=>tracer(lo+(hi-lo)*i/71,t)),C.edge,tors?.77:.34);}
      const marks=dog?[-.5,.5]:tors?[-.39,0,.39]:[-.4,.4];
      for(let s of marks)if(s>=a&&s<=b)this.line(Array.from({length:65},(_,j)=>point(s,2*Math.PI*j/64,1.006,part)),C.edge,.83);
    }
  }
  if(opt.ghost&&(Math.abs(displayStrain)>1e-5||Math.abs(displayTw)>1e-5||r.buckled||broken)){
   for(let j=0;j<4;j++)this.line(Array.from({length:49},(_,i)=>point(left+(right-left)*i/48,j*Math.PI/2,1.015,0,true)),C.raw,.60);
   for(let s of [left,0,right])this.line(Array.from({length:49},(_,j)=>point(s,2*Math.PI*j/48,1.01,0,true)),C.raw,.65);
  }
  if(buck){let [leftX,leftY]=center(-.5),[rightX,rightY]=center(.5);this.endFixture(leftX,leftY,R,-1,p.support!=='pinned');if(p.support!=='free')this.endFixture(rightX,rightY,R,1,p.support==='fixed');if(r.F>0&&!r.failed)this.arrow([rightX+(p.support==='free'?1.12:1.85),rightY,0],[-1,0,0],.83,'P');return}
  if(dog){let xl=center(left)[0]-(broken?gap/2:0),xr=center(right)[0]+(broken?gap/2:0);if(r.F!==0){const len=.62+.48*Math.min(1,r.stress/(p.material?(p.material.fu??(p.E*p.material.elasticLimit)):(p.mat==='iron'?180:410)));this.arrow([xl-.09,0,0],[-1,0,0],len,'N');this.arrow([xr+.09,0,0],[1,0,0],len,'N')}}
  if(type==='compression'){let xl=center(left)[0]-(broken?gap/2:0),xr=center(right)[0]+(broken?gap/2:0);this.cylinder(xl-.13,R*1.29,.26,0x647f86);this.cylinder(xr+.13,R*1.29,.26,0x647f86);if(r.F!==0){this.arrow([xl-1.1,0,0],[1,0,0],.8,'N');this.arrow([xr+1.1,0,0],[-1,0,0],.8,'N')}}
  if(tors){let xL=left*L-(broken?gap/2:0),xR=right*L+(broken?gap/2:0);this.cylinder(xL-.15,R*1.28,.30,0x648b8f);this.cylinder(xR+.15,R*1.28,.30,0x648b8f);if(r.torque!==0){this.torqueArrow(xR+.42,R+.35,sign);this.torqueArrow(xL-.42,R+.35,-sign)}}
 }
 torqueArrow(x,rad,sign){let pts=[];for(let i=0;i<=42;i++){let a=sign*(-.5+i*4.5/42);pts.push([x,rad*Math.cos(a),rad*Math.sin(a)])}this.line(pts,C.load);let a=sign*4,b=new T.Vector3(x,rad*Math.cos(a),rad*Math.sin(a));let dir=[0,-sign*Math.sin(a),sign*Math.cos(a)];this.arrow(b.toArray(),dir,.35,'T')}
 // Machined clevis with two rounded ears, a through-pin and retaining collars.
 clevis(x,y,rotation=0,width=.76){
  const local=(u,v,z=0)=>[x+u*Math.cos(rotation)-v*Math.sin(rotation),y+u*Math.sin(rotation)+v*Math.cos(rotation),z];
  let ear=new T.Shape();ear.moveTo(-.75,-.31);ear.lineTo(0,-.31);ear.bezierCurveTo(.43,-.31,.43,.31,0,.31);ear.lineTo(-.75,.31);ear.closePath();
  let bore=new T.Path();bore.absarc(0,0,.145,0,2*Math.PI,true);ear.holes.push(bore);
  for(let z of [-width/2-.14,width/2])this.plateShape(ear,0x79949d,x,y,z,.14,rotation);
  const [px,py]=local(0,0);this.pin(px,py,0,.142,width+.42,0xc6d3d8);
  for(let sign of [-1,1]){this.pin(px,py,sign*(width/2+.17),.215,.075,0x596f7b);this.pin(px,py,sign*(width/2+.22),.166,.055,0xc4d3d6);}
  const [bx,by]=local(-.82,0);let base=this.box(bx,by,0,.18,.99,width+.45,0x718a95);base.rotation.z=rotation;
  for(let side of [-1,1])for(let z of [-1,1]){let [u,v]=local(-.71,side*.34);const bolt=this.pin(u,v,z*(width/2+.10),.085,.095,0xced9db,'x',6);bolt.rotation.set(0,0,rotation-Math.PI/2);}
 }
 endFixture(x,y,R,outward,fixed){
  const width=Math.max(.50,2*R+.18);
  if(!fixed){
   // Hinge axis passes through the rod's ideal end: central lug, outer clevis and pin.
   let adapter=this.box(x-outward*.16,y,0,.42,Math.max(.18,2*R),Math.max(.19,2*R),C.polished);
   this.pin(x,y,0,.24,Math.max(.24,width-.16),C.polished);
   this.clevis(x,y,outward<0?0:Math.PI,width);
  }else{
   const collar=Math.max(.24,R*1.85);this.pin(x+outward*.04,y,0,collar,.46,0x8ea7ae,'x',64);
   this.box(x+outward*.48,y,0,.25,Math.max(1.0,collar*3.2),Math.max(1.0,collar*3.2),0x6a8590);
   const boltSpan=Math.max(.34,collar*1.17);
   for(let v of [-1,1])for(let z of [-1,1])this.pin(x+outward*.32,y+v*boltSpan,z*boltSpan,.095,.12,0xc3d1d5,'x',6);
  }
 }
 // Radiused machined plates: extrusion footprints have true curved corners, not stacked cuboids.
 roundedProfile(w,h,r){
  const x=w/2,y=h/2,rr=Math.min(r,x-.005,y-.005),q=new T.Shape();
  q.moveTo(-x+rr,-y);q.lineTo(x-rr,-y);q.quadraticCurveTo(x,-y,x,-y+rr);q.lineTo(x,y-rr);q.quadraticCurveTo(x,y,x-rr,y);q.lineTo(-x+rr,y);q.quadraticCurveTo(-x,y,-x,y-rr);q.lineTo(-x,-y+rr);q.quadraticCurveTo(-x,-y,-x+rr,-y);q.closePath();return q;
 }
 solePlate(x,y,z,w,d,thick,color,r=.13){
  const g=new T.ExtrudeGeometry(this.roundedProfile(w,d,r),{depth:thick,bevelEnabled:true,bevelSize:.026,bevelThickness:.026,bevelSegments:3,curveSegments:24});
  const m=new T.Mesh(g,this.metal(color,48));m.rotation.x=-Math.PI/2;m.position.set(x,y,z);this.collection.add(m);return m;
 }
 beamSupport(x,y,b,kind,h,angle=0,profile=null){
  // Pivot coordinates coincide with the analytical end section; mounting details are illustrative.
  const open=Math.max(.30,b+2*Math.max(.055,b*.045)),earT=.15,casingW=open+2*earT,baseD=Math.max(.96,casingW+.48),bolt=.075;
  const groundY=y-1.17,baseTop=groundY+.14;
  const baseW=kind==='roller'?1.45:1.32;
  this.solePlate(x+(kind==='fixed'?-.22:0),groundY,0,baseW,baseD,.14,0x6e8993,.16);
  for(const i of [-1,1])for(const j of [-1,1]){
   const bx=x+(kind==='fixed'?-.22:0)+i*(baseW/2-.18),bz=j*(baseD/2-.17);
   this.pin(bx,baseTop+.026,bz,bolt+.036,.046,0x627c87,'y',40);
   this.pin(bx,baseTop+.082,bz,bolt,.086,0xd1dee1,'y',6);
  }
  if(kind==='fixed'){
   // A radiused single-piece split clamp, with an actual rectangular opening for the beam.
   const shell=this.roundedProfile(b+.77,h+.68,.18);
   const bore=this.roundedProfile(b+.025,h+.025,.025);
   const hole=new T.Path();hole.setFromPoints(profile?profile.map(([z,y])=>new T.Vector2(-z*1.04,y*1.04)).reverse():bore.getPoints(14).reverse());shell.holes.push(hole);
   const g=new T.ExtrudeGeometry(shell,{depth:.74,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:3,curveSegments:24});
   const m=new T.Mesh(g,this.metal(0x7895a0,52));m.rotation.y=Math.PI/2;m.position.set(x-.76,y,0);this.collection.add(m);
   // Rounded cheek ribs merge into the clamp's mounting base.
   const rib=new T.Shape();rib.moveTo(-.61,baseTop-y);rib.quadraticCurveTo(-.68,baseTop-y+.13,-.56,baseTop-y+.24);rib.lineTo(-.52,-h/2);rib.quadraticCurveTo(-.48,-h/2+.08,-.35,-h/2+.08);rib.lineTo(-.10,-h/2+.08);rib.quadraticCurveTo(.03,-h/2+.08,.06,-h/2-.09);rib.lineTo(.14,baseTop-y);rib.closePath();
   for(const z of [-b/2-.19,b/2+.06])this.plateShape(rib,0x657f89,x,y,z,.12);
   for(const xx of [x-.55,x-.20])for(const z of [-1,1]){
    const zz=z*(b/2+.17),yy=y+h/2+.34;
    this.pin(xx,yy+.02,zz,.105,.05,0x506a75,'y',40);this.pin(xx,yy+.08,zz,.084,.09,0xd8e2e6,'y',6);
   }
   return;
  }
  let floor=baseTop;
  if(kind==='roller'){
   // Sliding hinge: a rolling carriage (no ground connection to the axles) under the same pivot.
   const rad=.158,rollerD=baseD-.22,ry=baseTop+rad+.026;
   for(const dx of [-.31,.31]){
    this.pin(x+dx,ry,0,rad,rollerD,0xbacbd0,'z',64);
    for(const sign of [-1,1]){
     this.pin(x+dx,ry,sign*(rollerD/2+.012),rad-.025,.024,0x78949e,'z',64);
     this.pin(x+dx,ry,sign*(rollerD/2+.029),rad*.40,.029,0xcbdade,'z',48);
    }
   }
   const carriageY=ry+rad;this.solePlate(x,carriageY,0,1.14,baseD-.10,.12,0x829ca5,.14);
   floor=carriageY+.12;
  }
  // Cast bearing cheeks. The flared foot and rounded shoulder are one continuous curved profile.
  const bossR=.295+Math.max(0,h-.38)*.16,pivotR=.128,foot=floor-y;
  const cheek=new T.Shape();
  cheek.moveTo(-.51,foot);cheek.lineTo(.51,foot);
  cheek.quadraticCurveTo(.54,foot+.075,.44,foot+.17);
  cheek.bezierCurveTo(.34,foot+.22,bossR+.03,-.29,bossR,0);
  cheek.bezierCurveTo(bossR,.41,-bossR,.41,-bossR,0);
  cheek.bezierCurveTo(-bossR-.03,-.29,-.34,foot+.22,-.44,foot+.17);
  cheek.quadraticCurveTo(-.54,foot+.075,-.51,foot);cheek.closePath();
  let bore=new T.Path();bore.absarc(0,0,pivotR+.022,0,Math.PI*2,true);cheek.holes.push(bore);
  for(const z of [-open/2-earT,open/2]){
   const m=this.plateShape(cheek,0x718f99,x,y,z,earT);m.material.shininess=54;
  }
  // Eye with an actual bored hole; it rotates with the beam end slope around the fixed pin.
  const r=Math.max(.215,h*.39),neck=Math.max(.085,h/2-.008),reach=.43;
  const eye=new T.Shape();eye.moveTo(reach,-neck);eye.lineTo(.25,-neck);
  eye.quadraticCurveTo(.18,-r,0,-r);eye.bezierCurveTo(-r*1.34,-r,-r*1.34,r,0,r);
  eye.quadraticCurveTo(.18,r,.25,neck);eye.lineTo(reach,neck);eye.closePath();
  const hole=new T.Path();hole.absarc(0,0,pivotR+.012,0,Math.PI*2,true);eye.holes.push(hole);
  const rot=(kind==='roller'?Math.PI:0)+angle,tongue=Math.min(open-.038,b+.052);
  const lug=this.plateShape(eye,C.polished,x,y,-tongue/2,tongue,rot);lug.material.shininess=58;
  // Turned bushings, bright through-pin and retaining collars, rather than a painted circle.
  this.pin(x,y,0,pivotR,casingW+.23,0xc0d2d7,'z',64);
  for(const sign of [-1,1]){
   const z=sign*(casingW/2+.030);
   this.pin(x,y,z,.191,.061,0xa2b7be,'z',64);
   this.pin(x,y,sign*(casingW/2+.076),.151,.055,0x506e7b,'z',64);
   this.pin(x,y,sign*(casingW/2+.11),.118,.034,0xd8e6e8,'z',64);
  }
 }
 bend(p,r,opt){
  const sc=beamSection(p),L=6.5,scale=L/p.L,dim=Math.max(sc.b,sc.h),secScale=clamp(dim*scale,.50,1.10)/dim;
  const actual=Math.abs(r.delta*scale),mult=Math.min(opt.scale,actual>0?1.45/actual:opt.scale);
  const loops=sc.loops,b=2*Math.max(...loops[0].map(([z])=>Math.abs(z)))*secScale,h=2*Math.max(sc.cTop,sc.cBottom)*secScale;
  const def=x=>beamDeflection(p,r.F,x,sc.I);
  function slope(u){return Math.atan(beamSlope(p,r.F,u*p.L,sc.I)*mult);}
  function pt(u,q,raw=false){let [z,y]=q,yy=y*secScale,a=raw?0:slope(u);return [(u-.5)*L-yy*Math.sin(a),(raw?0:def(u*p.L)*scale*mult)+yy*Math.cos(a),z*secScale];}
  const color=(u,q)=>this.stressColor(-beamMoment(p,r.F,u*p.L)*q[1]/sc.I,opt.stressMax,true);
  const material=()=>{const m=this.metal(opt.stress?0xffffff:C.polished);m.vertexColors=!!opt.stress;return m;};
  function buildGeo(pos,cols,idx){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));if(opt.stress)g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(idx);g.computeVertexNormals();g.userData.polished=true;return g;}
  const addVertex=(pos,cols,u,q)=>{pos.push(...pt(u,q));if(opt.stress){const c=color(u,q);cols.push(c.r,c.g,c.b);}};
  const rows=40,round=sc.shape==='circle'||sc.shape==='tube';
  for(const loop of loops){
   if(round){
    const pos=[],cols=[],idx=[],n=loop.length;for(let i=0;i<=rows;i++)for(const q of loop)addVertex(pos,cols,i/rows,q);
    for(let i=0;i<rows;i++)for(let j=0;j<n;j++){const a=i*n+j,a1=i*n+(j+1)%n,b=a+n,b1=a1+n;idx.push(a,a1,b,a1,b1,b);}
    const g=buildGeo(pos,cols,idx);g.userData.quads=true;this.collection.add(new T.Mesh(g,material()));
   }else{
    const pos=[],cols=[],idx=[];
    for(let j=0;j<loop.length;j++){let offset=pos.length/3;const a=loop[j],b=loop[(j+1)%loop.length];
     for(let i=0;i<=rows;i++){addVertex(pos,cols,i/rows,a);addVertex(pos,cols,i/rows,b);}
     for(let i=0;i<rows;i++){const u=offset+i*2;idx.push(u,u+1,u+2,u+1,u+3,u+2);}
    }
    const g=buildGeo(pos,cols,idx);g.userData.quads=true;this.collection.add(new T.Mesh(g,material()));
   }
   const edges=round?[0,20,40,60]:loop.map((_,i)=>i);
   for(const j of edges){const q=loop[j];if(opt.mesh)this.line(Array.from({length:41},(_,i)=>pt(i/40,q)),C.edge,.45);if(opt.ghost&&r.F)this.line(Array.from({length:41},(_,i)=>pt(i/40,q,true)),C.raw,.65);}
   if(opt.mesh)for(let i=0;i<=10;i++)this.line([...loop,loop[0]].map(q=>pt(i/10,q)),C.edge,.6);
  }
  const verts=loops.flat(),tri=T.ShapeUtils.triangulateShape(loops[0].map(q=>new T.Vector2(...q)),loops.slice(1).map(loop=>loop.map(q=>new T.Vector2(...q))));
  for(const end of [0,1]){const pos=[],cols=[],idx=[];for(const q of verts)addVertex(pos,cols,end,q);
   for(const [a,b,c] of tri){const A=verts[a],B=verts[b],C=verts[c],cross=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);idx.push(...((end===0?cross>0:cross<0)?[a,b,c]:[a,c,b]));}
   this.collection.add(new T.Mesh(buildGeo(pos,cols,idx),material()));
  }
  if(opt.mesh)this.line(Array.from({length:41},(_,i)=>pt(i/40,[b/2/secScale+.01,0])),0xe5f5ec,.9);
  if(opt.beamProbe!==null&&opt.beamProbe!==undefined){for(const loop of loops){const outline=loop.map(([z,y])=>[z*1.025,y*1.025]);this.line([...outline,outline[0]].map(q=>pt(opt.beamProbe,q)),C.load,1);}}
  this.beamSupport(-L/2,0,b,p.support==='cantilever'?'fixed':'hinge',h,slope(0),loops[0].map(q=>q.map(v=>v*secScale)));
  if(p.support==='simple')this.beamSupport(L/2,0,b,'roller',h,slope(1));
  const u=r.loadX/p.L,point=pt(u,[0,sc.cTop]),mark=pt(u,[0,sc.cTop+dim*.045]);
  // At zero load the location remains visible as a small marker, not a fictitious force arrow.
  const loadMark=new T.Mesh(new T.SphereGeometry(.065,16,12),this.metal(C.load,28));loadMark.position.set(...mark);this.collection.add(loadMark);
  if(r.F>0)this.arrow([point[0],point[1]+1.10,point[2]],[0,-1,0],1.02,'F');
 }
 combined(p,r,opt){
  const L=5.9,R=clamp(p.d/p.L*L/2,.24,.80),stretch=clamp(r.delta/p.L*L*opt.scale,-.47,.47);
  const def=clamp(r.deflection/p.L*L*opt.scale,-1.08,1.08),twist=clamp(r.angle*opt.scale,-Math.PI*1.35,Math.PI*1.35);
  const radial=clamp(1-p.nu*stretch/L,.82,1.16);
  const point=(u,t,f=1,raw=false)=>{const a=raw?0:Math.atan(2*def*u/(L+stretch)),th=t+(raw?0:twist*u),rr=R*f*(raw?1:radial),yy=rr*Math.cos(th);return [-L/2+(L+(raw?0:stretch))*u-yy*Math.sin(a),(raw?0:def*u*u)+yy*Math.cos(a),rr*Math.sin(th)]};
  const color=(u,t)=>{let sigma=r.axial-r.bend*Math.cos(t);return this.stressColor(Math.hypot(sigma,Math.sqrt(3)*r.T*(p.d/2)/r.Jp),opt.stressMax)};
  const shaft=this.surface((u,t)=>point(u,t),opt.stress?color:null,48,72,C.polished);shaft.geometry.userData.polished=true;
  this.cap((f,t)=>point(0,t,f),C.polished,false);this.cap((f,t)=>point(1,t,f),C.polished,true);
  this.endFixture(-L/2,0,R,-1,true);
  if(opt.mesh)for(let j=0;j<6;j++)this.line(Array.from({length:61},(_,i)=>point(i/60,j*Math.PI/3,1.005)),C.edge,.7);
  if(opt.ghost&&(r.N||r.M||r.T)){for(let j=0;j<4;j++)this.line(Array.from({length:61},(_,i)=>point(i/60,j*Math.PI/2,1.015,true)),C.raw,.6);}
  const x=L/2+stretch,y=def;
  if(r.N>0)this.arrow([x+.15,y,0],[1,0,0],.85,'N');else if(r.N<0)this.arrow([x+1.0,y,0],[-1,0,0],.85,'N');
  if(r.T!==0){
   const rad=R+.27,sign=Math.sign(r.T),pts=Array.from({length:43},(_,i)=>{let a=sign*(-.6+i*4.3/42);return [x+.18,y+rad*Math.cos(a),rad*Math.sin(a)]});
   this.line(pts,C.load);let a=sign*3.7;this.arrow(pts.at(-1),[0,-sign*Math.sin(a),sign*Math.cos(a)],.3,'T');
  }
  if(r.M!==0){
   let sign=Math.sign(r.M),cx=x-.05,cy=y+1.0,rad=.56,pts=Array.from({length:43},(_,i)=>{let a=sign*(-.5+i*4/42);return [cx+rad*Math.cos(a),cy+rad*Math.sin(a),0]});
   this.line(pts,C.load);let a=sign*3.5;this.arrow(pts.at(-1),[-sign*Math.sin(a),sign*Math.cos(a),0],.32,'M');
  }
 }
 shear(p,r,opt){ // Lap joint with one or two shear planes; solid rounded lugs and a through-pin.
  const {R,bore,thick,bevel,segments,slip,plates,cuts,start,end,rings}=shearJoint(p,r,opt.scale);
  for(const [i,{x,y,sign,force}] of plates.entries()){
   const shape=new T.Shape();shape.moveTo(-.84,sign*1.58);shape.lineTo(-.84,0);shape.bezierCurveTo(-.84,-sign*1.01,.84,-sign*1.01,.84,0);shape.lineTo(.84,sign*1.58);shape.closePath();
   // Extrusion normalizes the outer winding clockwise. The bore must remain
   // counterclockwise on both mirrored plates, or one bevel expands the hole.
   const hole=new T.Path();hole.absarc(0,0,bore,0,Math.PI*2,false);shape.holes.push(hole);
   const g=new T.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:segments/2});
   const mat=this.metal(i%2?0x9db6bc:0x748f9b);
   if(opt.inspect){mat.transparent=true;mat.opacity=.13;mat.depthWrite=false;}
   const plate=new T.Mesh(g,mat);plate.rotation.y=Math.PI/2;plate.position.set(x-thick/2,y,0);this.collection.add(plate);
   if(opt.inspect){
    // Faint outline of the original plate and its bore makes the x-ray view spatially readable.
    for(const xx of [x-thick/2-bevel,x+thick/2+bevel]){
     const outline=shape.getPoints(28);this.line(outline.map(v=>[xx,y+v.y,-v.x]),0x6f8d98,.47);
     this.line(Array.from({length:segments+1},(_,j)=>{let t=j*2*Math.PI/segments;return [xx,y+bore*Math.sin(t),-bore*Math.cos(t)]}),0x6f8d98,.38);
    }
   }
   if(r.failed){
    // Adjacent fragments end at the same shear plane. Relief vanishes at the rim.
    const a=cuts[i-1]??start,b=cuts[i]??end;
    this.surface((u,t)=>[a+(b-a)*u,y+R*Math.cos(t),R*Math.sin(t)],null,1,segments,C.polished).geometry.userData.polished=true;
    for(const xx of [a,b])if(xx!==start&&xx!==end){
     this.cap((f,t)=>{
      const u=R*f*Math.cos(t),v=R*f*Math.sin(t);
      const grain=.004*(1-f)*Math.sin(39*u+21*v)*Math.sin(33*v-17*u);
      return [xx+grain,y+u,v];
     },0x648985,xx===b,true).material.shininess=9;
    }
   }
   if(opt.mesh)this.line([[x-thick/2,y,R],[x+thick/2,y,R]],C.edge,.6);
   if(force)this.arrow([x,y+sign*1.65,0],[0,Math.sign(force),0],.8,p.planes===2&&i!==1?'V/2':'V');
  }
  if(!r.failed){
   const mesh=this.surface((u,t)=>{
    const [x,y]=rings[Math.round(u*(rings.length-1))];
    return [x,y+R*Math.cos(t),R*Math.sin(t)];
   },opt.stress?()=>this.stressColor(Math.abs(r.tau),opt.stressMax):null,rings.length-1,segments,C.polished);
   mesh.geometry.userData.polished=true;
   if(opt.inspect)for(const x of cuts)this.line(Array.from({length:segments+1},(_,i)=>{
    const t=i*2*Math.PI/segments;return [x,R*1.008*Math.cos(t),R*1.008*Math.sin(t)];
   }),C.load,.93);
  }
  for(let i of [0,p.planes]){const sign=i===0?-1:1,x=plates[i].x+sign*(thick/2+.095),y=plates[i].y;this.pin(x,y,0,R+.14,.10,0xc8d7d9,'x',64);this.pin(x+sign*.10,y,0,R+.055,.12,C.polished,'x',64);}
  if(opt.ghost&&slip>0)this.line([[start,0,R],[end,0,R]],C.raw,.8);
 }
 orient(){this.collection.rotation.set(0,0,['tension','compression','torsion','buckling'].includes(this.mode)?Math.PI/2+(this.viewMode==='iso'?.20:0):0);}
 update(type,p,r,opt){const changed=this.mode!==type;this.mode=type;this.clear();this.orient();if(type==='combined')this.combined(p,r,opt);else if(type==='bending')this.bend(p,r,opt);else if(type==='shear')this.shear(p,r,opt);else this.round(p,r,opt,type);if(changed)this.view('iso');else this.render()}
}
