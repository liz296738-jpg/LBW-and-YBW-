// Software fallback for devices without WebGL2.
// True view-space 3D triangle rasterization, smooth vertex lighting and per-pixel depth testing.
// The same Three.js meshes and camera are used by both rendering paths.
import * as T from './vendor/three.module.min.js';
const key=new T.Vector3(-.48,.64,1).normalize(),shine=new T.Vector3(-.20,.23,1).normalize(),fill=new T.Vector3(.75,-.25,.8).normalize();
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export class SoftwareRenderer{
 constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d');this.ratio=1;this.width=1;this.height=1;this.isSoftware=true;}
 setPixelRatio(r){this.ratio=Math.min(r,1.55)}
 setSize(w,h){this.width=w;this.height=h;this.domElement.width=Math.round(w*this.ratio);this.domElement.height=Math.round(h*this.ratio);this.frame=null;this.depth=null;}
 render(scene,camera){
  if(!this.ctx)return;
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const W=this.domElement.width,H=this.domElement.height,ctx=this.ctx,w=this.width,h=this.height;
  if(W<1||H<1)return;
  if(!this.frame||this.frame.width!==W||this.frame.height!==H){this.frame=ctx.createImageData(W,H);this.depth=new Float32Array(W*H);}
  const pixels=this.frame.data,depth=this.depth;pixels.fill(0);depth.fill(Infinity);
  const mv=new T.Matrix4(),nm=new T.Matrix3(),q=new T.Vector3(),n=new T.Vector3(),e1=new T.Vector3(),e2=new T.Vector3(),face=new T.Vector3(),eye=new T.Vector3(),scratch=new T.Color();
  let labels=[],lines=[];
  const srgb=c=>{scratch.copy(c).convertLinearToSRGB();return [scratch.r*255,scratch.g*255,scratch.b*255]};
  const screen=v=>{q.copy(v).applyMatrix4(camera.projectionMatrix);return [(q.x+1)*W/2,(1-q.y)*H/2,q.z]};
  function shade(base,normal,view,gloss,polished,fragment){
   const dif=Math.max(0,normal.dot(key)),fi=Math.max(0,normal.dot(fill)),s=Math.pow(Math.max(0,normal.dot(shine)),Math.min(gloss,polished?21:34))*(fragment?.12:polished?.75:.56);
   const intensity=(fragment?.45:polished?.61:.53)+(fragment?.47:.55)*dif+.10*fi;
   const rim=.045*Math.pow(1-clamp(normal.dot(view),0,1),2);
   return base.map(c=>clamp(c*intensity+(s+rim)*(255-c),0,255));
  }
  const blend=(index,r,g,b,alpha)=>{let k=index*4;if(alpha>=.999){pixels[k]=r;pixels[k+1]=g;pixels[k+2]=b;pixels[k+3]=255;return;}const old=pixels[k+3]/255,out=alpha+old*(1-alpha);if(out<=0)return;pixels[k]=(r*alpha+pixels[k]*old*(1-alpha))/out;pixels[k+1]=(g*alpha+pixels[k+1]*old*(1-alpha))/out;pixels[k+2]=(b*alpha+pixels[k+2]*old*(1-alpha))/out;pixels[k+3]=out*255};
  function triangle(a,b,c,ca,cb,cc,alpha){
   const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
   if(!Number.isFinite(den)||Math.abs(den)<1e-8)return;
   const minX=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),maxX=Math.min(W-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
   const minY=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),maxY=Math.min(H-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
   const uDx=(b[1]-c[1])/den,uDy=(c[0]-b[0])/den,vDx=(c[1]-a[1])/den,vDy=(a[0]-c[0])/den;
   for(let y=minY;y<=maxY;y++){
    let u=uDx*(minX+.5-c[0])+uDy*(y+.5-c[1]),v=vDx*(minX+.5-c[0])+vDy*(y+.5-c[1]);
    for(let x=minX;x<=maxX;x++,u+=uDx,v+=vDx){let t=1-u-v;if(u<-.000001||v<-.000001||t<-.000001)continue;const z=u*a[2]+v*b[2]+t*c[2],index=y*W+x;if(z< -1||z>1||z>=depth[index])continue;blend(index,u*ca[0]+v*cb[0]+t*cc[0],u*ca[1]+v*cb[1]+t*cc[1],u*ca[2]+v*cb[2]+t*cc[2],alpha);if(alpha>.995)depth[index]=z;}
   }
  }
  // Match the WebGL pass order. Opaque pin geometry establishes depth before
  // the translucent x-ray plates blend over it, regardless of insertion order.
  const opaque=[],translucent=[];
  scene.traverseVisible(o=>{
   if(o.isMesh&&o.material?.transparent){
    const z=q.setFromMatrixPosition(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    translucent.push({o,z});
   }else opaque.push(o);
  });
  translucent.sort((a,b)=>a.z-b.z);
  const drawObject=o=>{
   if(!o.visible)return;
   if(o.isSprite){q.setFromMatrixPosition(o.matrixWorld).project(camera);if(q.z>=-1&&q.z<=1)labels.push([q.x*w/2+w/2,(1-q.y)*h/2,o.material.map?.image,o.scale.y*h/11]);return;}
   const g=o.geometry,mat=Array.isArray(o.material)?o.material[0]:o.material;
   if(!g||!mat||!g.attributes.position)return;
   mv.multiplyMatrices(camera.matrixWorldInverse,o.matrixWorld);nm.getNormalMatrix(mv);
   const pa=g.attributes.position,na=g.attributes.normal,vc=g.attributes.color,ix=g.index,base=srgb(mat.color||new T.Color(0x91d0c3)),polished=!!g.userData.polished,fragment=!!mat.flatShading,alpha=mat.opacity??1;
   let verts=[],xy=[];
   for(let i=0;i<pa.count;i++){let v=new T.Vector3().fromBufferAttribute(pa,i).applyMatrix4(mv);verts.push(v);xy.push(screen(v));}
   if(o.isLine){const stride=o.isLineSegments?2:1;for(let i=0;i<xy.length-1;i+=stride)lines.push([xy[i],xy[i+1],base,alpha]);return;}
   if(!o.isMesh)return;
   const gloss=mat.shininess??32,smooth=!!na&&!fragment,colors=[],norms=[];
   if(smooth){for(let i=0;i<pa.count;i++){n.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();norms.push(n.clone());camera.isOrthographicCamera?eye.set(0,0,1):eye.copy(verts[i]).negate().normalize();const rgb=vc?srgb(new T.Color().fromBufferAttribute(vc,i)):base;colors.push(shade(rgb,n,eye,gloss,polished,false));}}
   const count=ix?ix.count:pa.count;
   for(let i=0;i<count;i+=3){
    const ia=ix?ix.getX(i):i,ib=ix?ix.getX(i+1):i+1,ic=ix?ix.getX(i+2):i+2;
    const va=verts[ia],vb=verts[ib],vc3=verts[ic];e1.subVectors(vb,va);e2.subVectors(vc3,va);face.crossVectors(e1,e2);if(face.lengthSq()<1e-13)continue;face.normalize();
    camera.isOrthographicCamera?eye.set(0,0,1):eye.copy(va).add(vb).add(vc3).negate().normalize();
    const front=face.dot(eye)>0;if(!front&&mat.side!==T.DoubleSide&&mat.side!==T.BackSide)continue;if(front&&mat.side===T.BackSide)continue;
    const a=xy[ia],b=xy[ib],c=xy[ic];if([a,b,c].some(v=>!Number.isFinite(v[0]+v[1]+v[2])))continue;
    if(smooth&&front){triangle(a,b,c,colors[ia],colors[ib],colors[ic],alpha);}
    else{if(!front)face.negate();const rgb=shade(base,face,eye,gloss,polished,fragment);triangle(a,b,c,rgb,rgb,rgb,alpha);}
   }
  };
  opaque.forEach(drawObject);
  translucent.forEach(({o})=>drawObject(o));
  // Depth-tested annotation strokes remain optional and don't create mesh seams.
  for(let [a,b,color,alpha] of lines){
   const dx=b[0]-a[0],dy=b[1]-a[1],steps=Math.min(3000,Math.max(1,Math.ceil(Math.hypot(dx,dy))));
   if(!Number.isFinite(steps))continue;
   for(let i=0;i<=steps;i++){const t=i/steps,x=Math.floor(a[0]+dx*t),y=Math.floor(a[1]+dy*t),z=a[2]+(b[2]-a[2])*t;
    if(x<0||x>=W||y<0||y>=H||z< -1||z>1)continue;const k=y*W+x;if(z<=depth[k]+.000035)blend(k,color[0],color[1],color[2],alpha);}
  }
  ctx.setTransform(1,0,0,1,0,0);ctx.putImageData(this.frame,0,0);ctx.setTransform(this.ratio,0,0,this.ratio,0,0);
  for(const [x,y,img,sc] of labels){if(img)ctx.drawImage(img,x-sc*1.6,y-sc/2,sc*3.2,sc);}
 }
}
