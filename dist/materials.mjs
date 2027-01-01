// Custom material definitions, stored in display units at the UI boundary.
// This solver is limited to homogeneous isotropic, rate-independent teaching models.
export const materialKinds={elastic:'线弹性',ductile:'延性弹塑性',brittle:'脆性破坏'};
export const MATERIAL_LIBRARY_KEY='mechanics-lab-material-library-v1';
export const ACTIVE_MATERIAL_KEY='mechanics-lab-active-material-v1';
export const exampleMaterial=kind=>({
 name:kind==='ductile'?'示例 · 延性金属':kind==='brittle'?'示例 · 脆性固体':'示例 · 弹性材料',
 kind,E:kind==='ductile'?70:kind==='brittle'?80:3,nu:kind==='ductile'?.33:kind==='brittle'?.22:.35,
 source:'教学示例参数（非具体牌号实测数据）',elasticLimit:.2,shearLimit:.4,
 fy:250,fu:310,peakStrain:8,fractureStrain:15,fractureStress:260,
 fc:400,brittleShear:'principal',brittleTau:100,
 compressionData:false,compressionStress:350,compressionStrain:12,
 shearData:false,shearStress:180,shearStrain:18
});
const num=x=>typeof x==='number'?x:typeof x==='string'&&x.trim()!==''?Number(x):NaN;
const positive=x=>Number.isFinite(x)&&x>0;
const finite=x=>Number.isFinite(x);
const inRange=(x,lo,hi)=>finite(x)&&x>=lo&&x<=hi;
export function validateMaterial(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))input={};
 const errors={},warnings=[];
 const name=typeof input.name==='string'?input.name.trim():'',source=typeof input.source==='string'?input.source.trim():'';
 const kind=input.kind,Eg=num(input.E),nu=num(input.nu),E=Eg*1000;
 const fail=(id,msg)=>{errors[id]=msg};
 if(!name||name.length>48)fail('name','请输入 1–48 个字符的材料名称。');
 if(!Object.hasOwn(materialKinds,kind))fail('kind','请选择支持的材料模型。');
 if(source.length>200)fail('source','数据来源最多 200 字。');
 if(!inRange(Eg,.00001,10000))fail('E','E 必须大于 0。本教学工具支持 0.00001–10000 GPa；检查单位。');
 if(!finite(nu)||nu<=-1||nu>=.5)fail('nu','稳定的各向同性线弹性模型要求 −1 < ν < 0.5。');
 const G=E/(2*(1+nu)),bulk=E/(3*(1-2*nu));
 if(!errors.E&&!errors.nu&&(!positive(G)||!positive(bulk)||G>1e12||bulk>1e12))fail('nu','G 或体积模量超出本工具的数值范围，请远离极限泊松比。');
 if(!errors.nu&&nu<0)warnings.push('负泊松比可以存在（拉胀材料）；请确认资料确为各向同性的有效弹性参数。');
 if(!errors.E&&(Eg<.01||Eg>1000))warnings.push('弹性模量远离常见工程固体范围，请核对 GPa/MPa 单位、材料类型及实测来源。');
 if(!errors.nu&&(nu<-.5||nu>.49))warnings.push('泊松比接近非常规或不可压缩范围，请确认均匀各向同性线弹性假设仍适用。');
 if(!source)warnings.push('未注明数据来源：一致性校验不等于材料真实性认证。');
 const model={name,kind,E,nu,source},raw={name,kind,E:Eg,nu,source};
 const strain=(id,label,max)=>{const v=num(input[id]);if(!inRange(v,.00001,max))fail(id,label+'须在 0.00001%–'+max+'% 之间（本教学模型范围）。');raw[id]=v;return v/100};
 const stress=(id,label)=>{const v=num(input[id]);if(!positive(v)||v>1e9)fail(id,label+'须为正值（MPa），请检查单位。');raw[id]=v;return v};
 const validElastic=!errors.E&&!errors.nu;
 if(kind==='elastic'){
  model.elasticLimit=strain('elasticLimit','轴向弹性应变上限',2);
  model.shearLimit=strain('shearLimit','剪切弹性应变上限',4);
  warnings.push('上限只是用户定义的线弹性适用区间，不代表屈服强度或断裂强度。');
 }
 if(kind==='brittle'){
  model.fu=stress('fu','抗拉强度');model.fc=stress('fc','抗压强度');
  const mode=input.brittleShear==='measured'?'measured':'principal';raw.brittleShear=mode;model.brittleShear=mode;
  if(mode==='measured')model.tauF=stress('brittleTau','实测剪切极限');
  else model.tauF=Math.min(model.fu,model.fc);
  if(validElastic){
   if(positive(model.fu)&&!inRange(model.fu/E,1e-7,.02))fail('fu','fu/E 必须落在线弹性小应变范围（0.00001%–2%）。');
   if(positive(model.fc)&&!inRange(model.fc/E,1e-7,.02))fail('fc','fc/E 必须落在线弹性小应变范围（0.00001%–2%）。');
   if(positive(model.tauF)&&!inRange(model.tauF/G,1e-7,.04))fail(mode==='measured'?'brittleTau':'brittleShear','剪切断裂应变 τ/G 超出线弹性小应变范围（0.00001%–4%）。');
  }
  if(mode==='principal')warnings.push('剪切/扭转采用最大主应力教学假设：纯剪切主应力为 ±τ，极限取 min(抗拉强度, 抗压强度)。并非实测剪切强度。');
  else warnings.push('剪切极限由输入的实测值确定，扭转断面只显示概略示意。');
  warnings.push('脆性模式假设破坏前线弹性，真实裂纹扩展、压碎模式不由本工具预测。');
 }
 if(kind==='ductile'){
  model.fy=stress('fy','屈服强度');model.fu=stress('fu','抗拉强度');
  model.peakStrain=strain('peakStrain','峰值工程应变',100);
  model.fractureStrain=strain('fractureStrain','断裂工程应变',100);
  model.fractureStress=stress('fractureStress','断裂前工程应力');
  if(positive(model.fy)&&positive(model.fu)&&model.fu<model.fy)fail('fu','抗拉强度不能小于屈服强度。');
  if(positive(model.fractureStress)&&positive(model.fu)&&model.fractureStress>model.fu)fail('fractureStress','断裂前工程应力不能超过最大工程应力。');
  if(validElastic&&positive(model.fy)){
   const ey=model.fy/E;if(!inRange(ey,1e-7,.02))fail('fy','屈服应变 fy/E 超出本模型的弹性范围（0.00001%–2%）。');
   if(!(model.peakStrain>ey))fail('peakStrain','峰值工程应变须大于屈服应变 fy/E。');
   if(positive(model.fu)&&model.fu/E>model.peakStrain)fail('peakStrain','峰值应变不能小于峰值应力对应的弹性应变 fu/E。');
  }
  if(!(model.fractureStrain>model.peakStrain))fail('fractureStrain','断裂应变须大于峰值工程应变（此分段模型需区分强化与颈缩）。');
  if(validElastic&&positive(model.fractureStress)&&model.fractureStress/E>model.fractureStrain)fail('fractureStrain','总应变不能小于断裂前应力对应的弹性应变。');
  raw.compressionData=model.compressionData=input.compressionData===true;
  if(model.compressionData){
   model.compressionStress=stress('compressionStress','压缩末端应力');model.compressionStrain=strain('compressionStrain','压缩末端应变',32);
   if(positive(model.fy)&&positive(model.compressionStress)&&model.compressionStress<model.fy)fail('compressionStress','该单调硬化模型的末端压缩应力不能低于屈服强度。');
   if(validElastic&&(!(model.compressionStrain>model.fy/E)||model.compressionStress/E>model.compressionStrain))fail('compressionStrain','应变须超过屈服应变，且不能低于末端应力对应的弹性应变。');
  }else warnings.push('未提供压缩塑性数据：轴压只加载到对称屈服上限，不虚构压碎或强化曲线。');
  raw.shearData=model.shearData=input.shearData===true;
  if(model.shearData){
   model.shearStress=stress('shearStress','剪切断裂前应力');model.shearStrain=strain('shearStrain','剪切断裂应变',100);
   const ty=model.fy/Math.sqrt(3);
   if(positive(model.shearStress)&&model.shearStress<ty)fail('shearStress','该单调硬化模型的断裂前剪应力不能低于 Mises 剪切屈服应力。');
   if(validElastic&&(!(model.shearStrain>ty/G)||model.shearStress/G>model.shearStrain))fail('shearStrain','剪应变须超过剪切屈服应变，且不能小于末端应力对应的弹性剪应变。');
  }else warnings.push('未提供剪切塑性与断裂数据：剪切/扭转只加载到 von Mises 表面屈服上限 τy=fy/√3，不虚构断裂。');
  if(validElastic&&!inRange(model.fy/Math.sqrt(3)/G,1e-7,.04))fail('fy','由 Mises 准则换算的剪切屈服应变超出本模型的弹性范围。');
  warnings.push('延性模式仅适用于近似拉压对称的各向同性 Mises 型延性材料；工程应力–应变分段插值，断面及颈缩只作示意。');
 }
 return {ok:Object.keys(errors).length===0,errors,warnings,model,raw,G,bulk};
}
export function loadMaterialLibrary(storage){
 try{
  const stored=JSON.parse(storage.getItem(MATERIAL_LIBRARY_KEY)||'[]');if(!Array.isArray(stored))return [];
  const seen=new Set();
  return stored.slice(0,100).filter(entry=>{
   if(!entry||typeof entry.id!=='string'||!/^custom-[a-z0-9-]{1,80}$/i.test(entry.id)||seen.has(entry.id))return false;
   if(!validateMaterial(entry.data).ok)return false;seen.add(entry.id);return true;
  }).map(entry=>({id:entry.id,data:validateMaterial(entry.data).raw}));
 }catch{return []}
}
export function saveMaterialLibrary(storage,entries){
 // Never persist invalid material data, including edited/corrupt records.
 if(!Array.isArray(entries)||entries.length>100||new Set(entries.map(e=>e?.id)).size!==entries.length||entries.some(e=>!e||typeof e.id!=='string'||!/^custom-[a-z0-9-]{1,80}$/i.test(e.id)||!validateMaterial(e.data).ok))throw new Error('材料库包含无效数据或超过 100 项。');
 storage.setItem(MATERIAL_LIBRARY_KEY,JSON.stringify(entries));
}
export function materialLabel(p){return p.material?.name??(p.mat==='iron'?'灰铸铁':'低碳钢')}
export function customMaterialKind(p){return p.material?.kind??(p.mat==='iron'?'brittle':'ductile')}
const linear=(x,points)=>{for(let i=1;i<points.length;i++){let a=points[i-1],b=points[i];if(x===b[0])return b[1];if(x<b[0])return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);}return points.at(-1)[1]}
// The custom material is a validated immutable snapshot in MPa and decimal strain.
export function customAxialStress(type,p,e){
 const m=p.material;
 if(m.kind!=='ductile')return p.E*e;
 const ey=m.fy/p.E,elastic=[[0,0],[ey,m.fy]];
 if(type==='compression')return linear(e,m.compressionData?[...elastic,[m.compressionStrain,m.compressionStress]]:elastic);
 return linear(e,[...elastic,[m.peakStrain,m.fu],[m.fractureStrain,m.fractureStress]]);
}
export function customShearStress(p,g,G){
 const m=p.material;
 if(m.kind!=='ductile')return G*g;
 const ty=m.fy/Math.sqrt(3),gy=ty/G;
 return linear(g,m.shearData?[[0,0],[gy,ty],[m.shearStrain,m.shearStress]]:[[0,0],[gy,ty]]);
}
export function customCaps(p,G){
 const m=p.material;
 if(m.kind==='elastic')return {tension:m.elasticLimit,compression:m.elasticLimit,shear:m.shearLimit,et:m.elasticLimit,ec:m.elasticLimit,eg:m.shearLimit,ft:p.E*m.elasticLimit,fc:p.E*m.elasticLimit};
 if(m.kind==='brittle')return {tension:m.fu/p.E,compression:m.fc/p.E,shear:m.tauF/G,et:m.fu/p.E,ec:m.fc/p.E,eg:m.tauF/G,ft:m.fu,fc:m.fc};
 const ey=m.fy/p.E,gy=m.fy/Math.sqrt(3)/G;
 return {tension:m.fractureStrain,compression:m.compressionData?m.compressionStrain:ey,shear:m.shearData?m.shearStrain:gy,et:ey,ec:ey,eg:gy,ft:m.fy,fc:m.fy};
}

// Versioned material JSON interchange. Validate the whole file before any persisted changes.
export function materialBackup(entries){
 return {format:'mechanics-lab-materials',version:1,materials:entries.map(e=>({data:validateMaterial(e.data).raw}))};
}
export function mergeMaterialBackup(entries,input,makeId){
 if(!input||input.format!=='mechanics-lab-materials'||input.version!==1||!Array.isArray(input.materials)||input.materials.length>100)throw new Error('不支持的材料库格式或版本（最多 100 项）。');
 const pending=input.materials.map((e,i)=>{const v=validateMaterial(e?.data);if(!v.ok)throw new Error('第 '+(i+1)+' 项参数未通过校验：'+Object.values(v.errors).join('；'));return v.raw});
 const names=new Set(entries.map(e=>e.data.name.trim().toLowerCase())),next=entries.slice();let skipped=0,added=0;
 for(const data of pending){
  const name=data.name.trim().toLowerCase();if(names.has(name)){skipped++;continue;}
  if(next.length>=100)throw new Error('导入后将超过 100 项上限；未保存任何更新。');
  let id=makeId();if(next.some(e=>e.id===id)||!/^custom-[a-z0-9-]{1,80}$/i.test(id))throw new Error('无法分配新材料编号，未保存任何更新。');
  next.push({id,data});names.add(name);added++;
 }
 return {entries:next,added,skipped};
}
