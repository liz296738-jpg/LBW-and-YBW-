// Run with node tests-visual.mjs. No browser, network or generated files needed.
import assert from 'node:assert/strict';
import * as T from './dist/vendor/three.module.min.js';
import {Viewer} from './dist/render.mjs';
import {SoftwareRenderer} from './dist/software.mjs';
import {roundDisplay,displayScaleLabel,helicalCut,shearJoint} from './dist/visual-physics.mjs';
import {defaults,compute,limits,materials} from './dist/physics.mjs';
import {exampleMaterial,validateMaterial} from './dist/materials.mjs';

let count=0;
function test(title,run){run();console.log('PASS',++count,title);}
function near(a,b,eps=1e-11){assert.ok(Math.abs(a-b)<=eps,a+' vs '+b);}
function preset(type,mat='steel',options={}){
 const {E,nu}=materials[mat];
 return {...defaults(type),mat,E,nu,...options};
}
function custom(type,kind,options={}){
 const result=validateMaterial({...exampleMaterial(kind),...options});
 assert.ok(result.ok,JSON.stringify(result.errors));
 const {E,nu}=result.model;
 return {...defaults(type),mat:'custom-test',material:result.model,E,nu};
}
// Exercise the actual meshes and arrow directions. Only the text canvas and
// event handlers are replaced. Vertex buffers use Float32 throughout Three.js.
function scene(type,p,r,opt={}){
 const v=Object.create(Viewer.prototype);
 v.collection=new T.Group();v.scene=new T.Scene();v.scene.add(v.collection);
 v.camera=v.perspective=new T.PerspectiveCamera(39,1,.05,100);
 v.ortho=new T.OrthographicCamera(-7,7,5,-5,.05,100);
 v.controls={target:new T.Vector3(),update(){v.camera.lookAt(this.target);}};
 v.arcball={setEnabled(){}};v.render=()=>{};v.arrows=[];
 v.label=(name,pos)=>{const label=new T.Object3D();label.position.copy(pos);return label;};
 v.arrow=(from,dir,len,label)=>{
  v.arrows.push({from,dir,label});Viewer.prototype.arrow.call(v,from,dir,len,label);
 };
 v.update(type,p,r,{scale:100,stressMax:250,...opt});
 v.scene.updateMatrixWorld(true);v.camera.updateMatrixWorld(true);
 return v;
}
const position=o=>o.geometry.attributes.position;
const cuts=v=>v.collection.children.filter(o=>o.isMesh&&o.material.flatShading);
const axial=(type,p,drive,scale=1)=>roundDisplay(type,p,compute(type,p,drive),scale);

test('轴向弹性泊松方向、标距伸缩与 N 箭头',()=>{
 for(const type of ['tension','compression'])for(const nu of [.30,-.25]){
  const p=custom(type,'elastic',{nu}),r=compute(type,p,.0005);
  const sign=type==='tension'?1:-1,d=roundDisplay(type,p,r,10);
  near(d.strain,sign*.005);near(d.radial,1-nu*sign*.005);
  const v=scene(type,p,r,{scale:10}),a=position(v.collection.children[0]);
  const L=type==='tension'?4.5:3.6;
  near(a.getY(20*73),L*p.d/(2*p.L)*(1-nu*sign*.005),1e-7);
  near(a.getX(a.count-1)-a.getX(0),L*((type==='tension'?1.64:1)+sign*.005),6e-7);
  assert.deepEqual(v.arrows.map(a=>[a.label,a.dir[0]]),[['N',-sign],['N',sign]]);
 }
});
for(const type of ['tension','compression','torsion','shear'])test(type+' 屈服左右极限与全程单调性',()=>{
 const models=[preset(type),preset(type,'iron'),custom(type,'elastic'),
  custom(type,'ductile',{compressionData:true,shearData:true}),custom(type,'brittle')];
 if(type==='torsion')models.push(preset(type,'steel',{torqueSign:-1,L:250,d:5}));
 for(const p of models)for(const scale of [1,10,50,100]){
  const {elastic,max}=limits(type,p);
  const sample=x=>{
   const r=Object.freeze(compute(type,p,x));
   if(type==='shear')return shearJoint(p,r,scale).slip;
   const d=roundDisplay(type,p,r,scale);
   return Math.abs(type==='torsion'?d.twist:d.strain);
  };
  if(elastic<max){
   const step=elastic*1e-8;
   const left=sample(elastic-step),mid=sample(elastic),right=sample(elastic+step);
   assert.ok(left<=mid&&mid<=right&&right-left<1e-7);
   if(type==='tension'||type==='compression'){
    const d=x=>axial(type,p,x,scale);
    near(d(elastic-step).radial,d(elastic+step).radial,1e-7);
    near(d(elastic+step).barrel,0,1e-7);
   }
  }
  let prev=-1;
  for(let i=0;i<=256;i++){
   const x=sample(max*i/256);
   assert.ok(Number.isFinite(x)&&x>=prev);
   assert.ok(x<=({torsion:1.5*Math.PI,shear:.9,tension:.43,compression:.43})[type]);
   prev=x;
  }
 }
});
test('颈缩起点、压缩鼓形、脆断前后不清零、标签与倍率',()=>{
 const t=preset('tension'),c=preset('compression');
 near(axial('tension',t,.16).neck,0);near(axial('tension',t,.26).neck,.42);
 near(axial('compression',c,.32).barrel,.18);
 const post=compute('tension',t,.2);
 near(roundDisplay('tension',t,post,1).strain,.2);
 assert.match(displayScaleLabel('tension',t,post,100),/塑性示意/);
 for(const type of ['compression','tension','torsion']){
  const p=preset(type,'iron'),r=compute(type,p,1);
  assert.ok(r.failed);
  assert.deepEqual(roundDisplay(type,p,r,100),roundDisplay(type,p,r.beforeFailure,100));
  assert.match(displayScaleLabel(type,p,r,100),/分离示意/);
 }
});
test('扭矩右手定则、端部反力矩、扭角和反向应力色标',()=>{
 const colors=[];
 for(const sign of [-1,1]){
  const p=preset('torsion','steel',{torqueSign:sign}),r=compute('torsion',p,.001);
  const v=scene('torsion',p,r,{scale:10,stress:true});
  for(const {from:[x,y,z],dir:[,dy,dz],label} of v.arrows){
   assert.equal(label,'T');assert.equal(Math.sign(y*dz-z*dy),sign*Math.sign(x));
  }
  const line=position(v.collection.children.find(o=>o.isLine)),j=line.count-1;
  near(Math.atan2(-line.getY(j),line.getZ(j)),sign*.1,1e-7);
  colors.push(v.collection.children[0].geometry.attributes.color.array);
 }
 assert.deepEqual(colors[0],colors[1]);
});
test('灰铁螺旋断面主迹线、主拉方向正交与钢横截面剪断',()=>{
 for(const sign of [-1,1])for(const mat of ['steel','iron']){
  const p=preset('torsion',mat,{torqueSign:sign});
  const v=scene('torsion',p,compute('torsion',p,1));
  assert.equal(cuts(v).length,2);
  const cap=position(cuts(v)[0]),R=5.2*p.d/(2*p.L),j=cap.count-73;
  const slope=(cap.getX(j+12)-cap.getX(j))/(R*Math.PI/3);
  if(mat==='iron'){
   near(slope+sign,0,2e-7);
   near(helicalCut(1,1,R,5.2,sign),-sign*R);
   near(helicalCut(Math.PI,1,R,5.2,sign),helicalCut(-Math.PI,1,R,5.2,sign));
  }else{
   for(let i=j;i<cap.count;i++)assert.ok(Math.abs(cap.getX(i)+.62)<.04*R);
  }
 }
});
test('灰铁正负扭断后，默认立体与正视投影的两个断口可分辨',()=>{
 for(const torqueSign of [-1,1])for(const d of [12,19,40]){
  const p=preset('torsion','iron',{torqueSign,d});
  const v=scene('torsion',p,compute('torsion',p,1));
  for(const view of ['iso','front']){
   v.view(view);v.scene.updateMatrixWorld(true);v.camera.updateMatrixWorld(true);
   const project=q=>{
    q.applyMatrix4(v.collection.matrixWorld).project(v.camera);
    return new T.Vector2(q.x,q.y);
   };
   const axis=project(new T.Vector3(1,0,0)).sub(project(new T.Vector3())).normalize();
   // Intersect projected triangle edges with parallel scan lines along the shaft.
   const edges=cuts(v).map(o=>{
    const a=position(o),index=o.geometry.index.array;
    const points=Array.from({length:a.count},(_,j)=>{
     const point=project(new T.Vector3().fromBufferAttribute(a,j));
     return [axis.dot(point),axis.cross(point)];
    });
    return Array.from(index,(id,i)=>[points[id],points[index[i%3===2?i-2:i+1]]]);
   });
   let count=0;
   for(let i=-70;i<=70;i++){
    const t=i*.005;
    const extrema=edges.map((segments,k)=>{
     let x=k?Infinity:-Infinity;
     for(const [[x0,t0],[x1,t1]] of segments){
      if(t0===t1||t<Math.min(t0,t1)||t>Math.max(t0,t1))continue;
      const q=x0+(x1-x0)*(t-t0)/(t1-t0);
      x=k?Math.min(x,q):Math.max(x,q);
     }
     return x;
    });
    if(!extrema.every(Number.isFinite))continue;
    count++;
    assert.ok(extrema[1]-extrema[0]>.015,[view,d,torqueSign,t,extrema].join(' '));
   }
   assert.ok(count>30);
  }
 }
});
test('极端尺寸断面无轴向反折，裂面边界与外表面共顶点',()=>{
 for(const type of ['tension','compression','torsion'])for(const mat of ['steel','iron']){
  const p=preset(type,mat,{L:20,d:40,E:30000,nu:.49}),r=compute(type,p,1);
  if(!r.failed)continue;
  const v=scene(type,p,r),pieces=v.collection.children.filter(o=>o.isMesh&&position(o).count===41*73);
  assert.equal(pieces.length,2);
  for(const [index,o] of pieces.entries()){
   const a=position(o),cap=position(cuts(v)[index]);
   for(let i=73;i<a.count;i++)assert.ok(a.getX(i)>a.getX(i-73));
   for(let j=0;j<73;j++)for(const get of ['getX','getY','getZ']){
    near(a[get]((index?0:40*73)+j),cap[get](24*73+j),1e-7);
   }
  }
 }
});
for(const planes of [1,2])test(planes+' 个实际剪切面、板孔接触、力平衡及断片',()=>{
 const p=preset('shear','steel',{planes}),r=compute('shear',p,.22);
 const joint=shearJoint(p,r,100),v=scene('shear',p,r,{inspect:true});
 const {R,thick,bevel,plates,rings}=joint;
 assert.deepEqual(joint.cuts,planes===1?[0]:[-.37,.37]);
 assert.equal(v.arrows.length,planes+1);
 near(plates.reduce((s,q)=>s+q.force,0),0);
 const holes=v.collection.children.filter(o=>o.geometry?.type==='ExtrudeGeometry');
 const pin=position(v.collection.children.find(o=>o.geometry?.userData.polished));
 assert.equal(holes.length,planes+1);
 for(const [i,{x,y,force}] of plates.entries()){
  assert.equal(Math.sign(force),v.arrows[i].dir[1]);
  near(Math.abs(force),i===1?r.F:r.F/planes);
  const bore=position(holes[i]);let min=Infinity;
  for(let j=0;j<bore.count;j++)min=Math.min(min,Math.hypot(bore.getX(j),bore.getY(j)));
  near(min,R,3e-8);
  // Each interval intersecting solid plate thickness has constant pin centre.
  const half=thick/2+bevel;
  for(let j=1;j<rings.length;j++)if(rings[j-1][0]<x+half&&rings[j][0]>x-half){
   for(const k of [j-1,j])for(let h=0;h<73;h++){
    const idx=k*73+h;
    near(Math.hypot(pin.getY(idx)-y,pin.getZ(idx)),R,5e-8);
   }
  }
 }
 const broken=scene('shear',p,compute('shear',p,1));
 assert.equal(broken.arrows.length,0);
 assert.equal(cuts(broken).length,2*planes);
 for(const x of joint.cuts)assert.equal(cuts(broken).filter(o=>Math.abs(position(o).getX(0)-x)<1e-7).length,2);
});
test('加载接近上限与断裂时，默认立体和正投影视野容纳试件及载荷',()=>{
 const cases=['tension','compression','shear','torsion','buckling'].map(type=>[type,preset(type,'steel',{planes:2})]);
 for(const d of [12,19,40])cases.push(['torsion',preset('torsion','iron',{d})]);
 for(const [type,p] of cases){
  const max=limits(type,p).max;
  for(const ratio of [.999,1]){
   const v=scene(type,p,compute(type,p,max*ratio));
   for(const aspect of [.65,1.4])for(const view of ['iso','front']){
    v.perspective.aspect=aspect;v.view(view);v.scene.updateMatrixWorld(true);v.camera.updateMatrixWorld(true);
    const q=new T.Vector3();
    for(const o of v.collection.children){
     const a=o.geometry?.attributes.position;
     for(let i=0;i<(a?.count??1);i++){
      if(a)q.fromBufferAttribute(a,i);else q.set(0,0,0);
      q.applyMatrix4(o.matrixWorld).project(v.camera);
      assert.ok(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<=1,[type,view,aspect,q.toArray()].join(' '));
     }
    }
   }
  }
 }
});
test('软件回退使用同一网格，透视板后绘制且与场景加入顺序无关',()=>{
 const p=preset('shear','steel',{planes:2});
 const v=scene('shear',p,compute('shear',p,.15),{inspect:true});
 const sw=Object.create(SoftwareRenderer.prototype);
 sw.domElement={};
 sw.ctx={createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),setTransform(){},putImageData(){}};
 sw.setPixelRatio(1);sw.setSize(144,144);
 const draw=()=>{sw.render(v.scene,v.camera);return sw.frame.data.slice();};
 const image=draw();
 assert.ok(image.some((val,i)=>i%4===3&&val>0&&val<255));
 assert.ok(image.some((val,i)=>i%4===3&&val===255));
 v.collection.children.sort((a,b)=>Number(!!a.material?.transparent)-Number(!!b.material?.transparent));
 assert.deepEqual(draw(),image);
});
console.log('三维几何与显示专项通过',count,'项');
