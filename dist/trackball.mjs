// Camera-local virtual sphere: no fixed up vector or polar clamp.
import * as T from './vendor/three.module.min.js';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function spherePoint(x,y,w,h){
 const r=Math.max(1,Math.min(w,h)*.48),a=(x-w/2)/r,b=(h/2-y)/r,l=a*a+b*b;
 return new T.Vector3(a,b,l<=.5?Math.sqrt(1-l):.5/Math.sqrt(l)).normalize();
}
export function rotateCamera(camera,target,from,to){
 const local=new T.Quaternion().setFromUnitVectors(from,to).invert();
 const world=camera.quaternion.clone().multiply(local).multiply(camera.quaternion.clone().invert());
 camera.position.sub(target).applyQuaternion(world).add(target);
 camera.quaternion.premultiply(world).normalize();
 camera.up.set(0,1,0).applyQuaternion(camera.quaternion);
 camera.updateMatrixWorld(true);
}
export class FreeTrackball{
 constructor(viewer){
  this.v=viewer;this.el=viewer.renderer.domElement;this.enabled=false;this.points=new Map();
  const stop=e=>{this.points.delete(e.pointerId);};
  this.el.addEventListener('pointerdown',e=>{
   if(!this.enabled||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();this.points.set(e.pointerId,[e.clientX,e.clientY]);this.el.setPointerCapture(e.pointerId);
  });
  this.el.addEventListener('pointermove',e=>{
   if(!this.enabled||!this.points.has(e.pointerId))return;
   e.preventDefault();const last=this.points.get(e.pointerId),next=[e.clientX,e.clientY];if(last[0]===next[0]&&last[1]===next[1])return;
   const others=[...this.points].filter(([id])=>id!==e.pointerId);this.points.set(e.pointerId,next);
   if(others.length){
    const other=others[0][1],u=[last[0]-other[0],last[1]-other[1]],w=[next[0]-other[0],next[1]-other[1]];
    const oldD=Math.hypot(...u),newD=Math.hypot(...w);
    if(oldD>5&&newD>5){
     this.zoom(oldD/newD);
     const angle=Math.atan2(w[1],w[0])-Math.atan2(u[1],u[0]);
     const c=this.v.camera,target=this.v.controls.target,q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1).applyQuaternion(c.quaternion),angle);
     c.position.sub(target).applyQuaternion(q).add(target);c.quaternion.premultiply(q);c.up.set(0,1,0).applyQuaternion(c.quaternion);
    }
   }else{
    const rect=this.el.getBoundingClientRect(),point=a=>spherePoint(a[0]-rect.left,a[1]-rect.top,rect.width,rect.height);
    rotateCamera(this.v.camera,this.v.controls.target,point(last),point(next));
   }
   this.v.onFreeRotate?.();this.v.render();
  },{passive:false});
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])this.el.addEventListener(evt,stop);
  this.el.addEventListener('wheel',e=>{if(this.enabled){e.preventDefault();this.zoom(Math.exp(clamp(e.deltaY,-400,400)*.0015));this.v.render();}},{passive:false});
 }
 setEnabled(enabled){this.enabled=enabled;this.points.clear();}
 zoom(factor){
  const c=this.v.camera,target=this.v.controls.target;
  if(c.isOrthographicCamera){c.zoom=clamp(c.zoom/factor,.35,4);c.updateProjectionMatrix();}
  else{const offset=c.position.clone().sub(target);offset.setLength(clamp(offset.length()*factor,4,28));c.position.copy(target).add(offset);}
 }
}
