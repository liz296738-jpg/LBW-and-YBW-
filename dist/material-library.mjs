import {materialKinds,validateMaterial,loadMaterialLibrary,saveMaterialLibrary,exampleMaterial,MATERIAL_LIBRARY_KEY,ACTIVE_MATERIAL_KEY,materialBackup,mergeMaterialBackup} from './materials.mjs';
import {formatNotation} from './notation.mjs';
const $=id=>document.getElementById(id);
export const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const label=(id,text,unit='',hint='',type='number')=>`<div class="material-field" data-field="${id}"><label for="mat-${id}">${formatNotation(text)}${unit?` <small>${unit}</small>`:''}</label><input id="mat-${id}" name="${id}" type="${type}" ${type==='number'?'step="any" inputmode="decimal"':type==='text'?'maxlength="'+(id==='name'?48:200)+'"':''} ${hint?`placeholder="${escapeHTML(hint)}"`:''}><span class="mat-field-error" id="error-${id}" aria-live="polite"></span></div>`;
const pair=(a,b)=>`<div class="material-pair">${a}${b}</div>`;
const check=(id,text)=>`<label class="material-check"><input id="mat-${id}" name="${id}" type="checkbox"> ${text}</label>`;
export class MaterialLibrary{
 constructor({onApply,onDelete,onChange,getActive}){
  this.onApply=onApply;this.onDelete=onDelete;this.onChange=onChange;this.getActive=getActive;this.editId=null;this.lastApplied=null;
  try{this.storage=window.localStorage;this.entries=loadMaterialLibrary(this.storage)}catch{this.storage=null;this.entries=[]}
  this.dialog=$('materialDialog');
  this.dialog.innerHTML=`<div class="materials-head"><div><h2 id="matDialogTitle">材料库</h2><p>定义、检查并复用实验材料</p></div><button class="mat-close" type="button" id="matClose" aria-label="关闭材料库">×</button></div>
  <div class="materials-content"><aside class="material-sidebar"><div class="mat-library-title"><strong>我的材料</strong><span id="matCount"></span></div><div id="matList"></div><button id="matNew" class="mat-new" type="button">＋ 新建材料</button><div class="mat-transfer"><button id="matExport" type="button">导出 JSON</button><button id="matImport" type="button">导入 JSON</button><input type="file" id="matFile" accept=".json,application/json" hidden></div><p id="matTransferResult" class="mat-local" role="status">保存在当前浏览器，可用于全部实验。离线版建议定期导出备份；同名材料不覆盖。</p></aside>
  <section class="material-editor"><form id="materialForm" novalidate><div class="mat-form-scroll">
  <div class="mat-editor-header"><h3 id="matEditorTitle">新建材料</h3><button type="button" id="matExample" class="mat-link">载入教学示例</button></div>
  ${label('name','材料名称','','例如：6061-T6 铝合金','text')}
  <div class="material-field"><label for="mat-kind">材料模型</label><select id="mat-kind" name="kind"><option value="elastic">线弹性（不模拟破坏）</option><option value="ductile">延性 · 分段弹塑性（Mises）</option><option value="brittle">脆性 · 线弹性破坏</option></select><span class="mat-field-error" id="error-kind"></span></div>
  <div class="material-subtitle">弹性属性</div>
  ${pair(label('E','弹性模量 E','GPa','例如 70'),label('nu','泊松比 ν','','例如 0.33'))}
  <div class="mat-derived"><div><span>剪切模量 G</span><strong id="matG">—</strong></div><div><span>体积模量 <i>K</i><sub>v</sub></span><strong id="matBulk">—</strong></div></div>
  <div id="matElastic" class="mat-model-fields"><div class="material-subtitle">已知线弹性适用范围</div>
   ${pair(label('elasticLimit','轴向应变上限','%','例如 0.2'),label('shearLimit','剪切应变上限','%','例如 0.4'))}
   <p class="mat-note">仅在你指定的弹性范围内计算。上限不是材料强度，也不会模拟断裂。</p></div>
  <div id="matDuctile" class="mat-model-fields" hidden><div class="material-subtitle">拉伸工程应力–应变数据</div>
   ${pair(label('fy','屈服强度','MPa'),label('fu','抗拉强度（峰值）','MPa'))}
   ${pair(label('peakStrain','峰值工程应变','%'),label('fractureStrain','断裂工程应变','%'))}
   ${label('fractureStress','断裂前工程应力','MPa')}
   <p class="mat-note">数据采用工程应力和总工程应变，不是 Abaqus 真应力–塑性应变表。此模型不自动添加低碳钢屈服平台。</p>
   <div class="mat-optional">${check('compressionData','补充压缩塑性试验数据（可选）')}<div id="matCompressionFields" hidden>${pair(label('compressionStress','压缩末端应力（绝对值）','MPa'),label('compressionStrain','压缩末端应变（绝对值）','%'))}</div><p>未提供时仅加载到对称屈服上限，不模拟压缩破坏。</p></div>
   <div class="mat-optional">${check('shearData','补充剪切塑性及断裂数据（可选）')}<div id="matShearFields" hidden>${pair(label('shearStress','断裂前剪应力','MPa'),label('shearStrain','断裂剪应变','%'))}</div><p>未提供时，仅按 Mises 准则计算至剪切屈服（τy = fy/√3）。</p></div></div>
  <div id="matBrittle" class="mat-model-fields" hidden><div class="material-subtitle">强度与破坏数据</div>
   ${label('brittleFu','抗拉强度','MPa')}
   ${label('fc','抗压强度（绝对值）','MPa')}
   <div class="material-field"><label for="mat-brittleShear">剪切破坏依据</label><select id="mat-brittleShear" name="brittleShear"><option value="principal">最大主应力教学假设</option><option value="measured">输入试验剪切极限</option></select><span class="mat-field-error" id="error-brittleShear"></span></div>
   <div id="matBrittleMeasured" hidden>${label('brittleTau','剪切极限','MPa')}</div>
   <p class="mat-note">采用脆性线弹性近似；拉断应变由抗拉强度/E 决定，不独立填写矛盾数值。剪切/扭转断口形状仅示意。</p></div>
  <div class="material-subtitle">数据来源（建议填写）</div>
  ${label('source','牌号、教材、报告或试验条件','','例如：厂家数据表，室温','text')}
  <div class="mat-validation" id="matValidation" aria-live="polite"><strong>等待输入</strong></div>
  <p class="mat-disclaimer">校验只确认输入满足所选本构、数值范围与基本物理约束，不能确认材料确实存在，也不能替代实测或工程校核。保存并应用会重新开始当前实验。</p>
  </div><div class="materials-actions"><button id="matDelete" type="button" class="mat-danger" hidden>删除材料</button><span class="mat-save-result" id="matSaveResult" role="status"></span><button type="button" id="matCancel">取消</button><button type="submit" class="primary" id="matSave">保存并应用</button></div>
  </form></section></div>`;
  this.form=$('materialForm');
  this.form.addEventListener('input',()=>this.refresh());
  this.form.addEventListener('change',()=>this.refresh());
  this.form.addEventListener('submit',e=>{e.preventDefault();this.save()});
  $('matClose').onclick=$('matCancel').onclick=()=>this.dialog.close();
  $('matNew').onclick=()=>this.loadEditor(null);
  $('matExample').onclick=()=>{this.setFields(exampleMaterial($('mat-kind').value));this.refresh()};
  $('matDelete').onclick=()=>this.remove();
  $('matExport').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(materialBackup(this.entries),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='mechanics-materials-v1.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);$('matTransferResult').textContent='已导出 '+this.entries.length+' 项材料。';};
  $('matImport').onclick=()=>$('matFile').click();
  $('matFile').onchange=async()=>{const file=$('matFile').files?.[0];if(!file)return;try{
   if(file.size>1024*1024)throw new Error('文件过大（上限 1 MB）。');
   if(!this.storage)throw new Error('当前浏览器不允许保存材料。');
   const data=JSON.parse(await file.text()),uid=()=> 'custom-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
   const result=mergeMaterialBackup(this.entries,data,uid);saveMaterialLibrary(this.storage,result.entries);this.entries=result.entries;this.renderList();this.refresh();this.onChange();
   $('matTransferResult').textContent='已导入 '+result.added+' 项，跳过同名 '+result.skipped+' 项（未覆盖）。';
  }catch(e){$('matTransferResult').textContent='导入失败：'+e.message;}finally{$('matFile').value='';}};

  this.dialog.addEventListener('close',()=>{this.lastApplied=null});
 }
 get(id){return this.entries.find(e=>e.id===id)}
 getModel(id){const entry=this.get(id);if(!entry)return null;const validation=validateMaterial(entry.data);return validation.ok?Object.freeze(validation.model):null}
 activeId(){try{const id=this.storage?.getItem(ACTIVE_MATERIAL_KEY);return this.get(id)?id:null}catch{return null}}
 remember(id){try{if(this.storage){if(this.get(id))this.storage.setItem(ACTIVE_MATERIAL_KEY,id);else this.storage.removeItem(ACTIVE_MATERIAL_KEY)}}catch{}}
 open(id){this.loadEditor(this.get(id)?id:null);if(!this.dialog.open)this.dialog.showModal()}
 renderList(){
  $('matCount').textContent=this.entries.length+'/100';
  const list=$('matList');list.replaceChildren();
  if(!this.entries.length){const p=document.createElement('p');p.className='mat-empty';p.textContent='还没有自定义材料';list.append(p)}
  for(const entry of this.entries){
   const btn=document.createElement('button');btn.type='button';btn.className='mat-list-item'+(entry.id===this.editId?' selected':'');btn.setAttribute('aria-pressed',String(entry.id===this.editId));
   const title=document.createElement('strong');title.textContent=entry.data.name;const desc=document.createElement('small');desc.textContent=materialKinds[entry.data.kind]+' · E '+entry.data.E+' GPa';btn.append(title,desc);btn.onclick=()=>this.loadEditor(entry.id);list.append(btn);
  }
 }
 loadEditor(id){
  this.editId=id;$('matEditorTitle').textContent=id?'编辑材料':'新建材料';$('matDelete').hidden=!id;
  this.form.reset();this.setFields(id?this.get(id).data:{kind:'elastic',elasticLimit:.2,shearLimit:.4,brittleShear:'principal'});this.renderList();this.refresh();this.form.querySelector('.mat-form-scroll').scrollTop=0;
 }
 setFields(data){
  for(const el of this.form.elements){
   if(!el.name)continue;
   const key=el.name==='brittleFu'?'fu':el.name;
   if(el.type==='checkbox')el.checked=data[key]===true;
   else if(el.tagName==='SELECT')el.value=data[key]??(el.name==='kind'?'elastic':'principal');
   else el.value=data[key]??'';
  }
 }
 read(){
  const raw={};for(const el of this.form.elements)if(el.name){raw[el.name]=el.type==='checkbox'?el.checked:el.value}
  if(raw.kind==='brittle')raw.fu=raw.brittleFu;delete raw.brittleFu;
  return raw;
 }
 refresh(){
  const data=this.read(),kind=data.kind;
  for(const [id,v] of [['matElastic','elastic'],['matDuctile','ductile'],['matBrittle','brittle']])$(id).hidden=kind!==v;
  $('matCompressionFields').hidden=!data.compressionData;$('matShearFields').hidden=!data.shearData;$('matBrittleMeasured').hidden=data.brittleShear!=='measured';
  const v=validateMaterial(data);
  if(this.entries.some(e=>e.id!==this.editId&&e.data.name.trim().toLowerCase()===String(data.name).trim().toLowerCase())){v.errors.name='材料名称已存在，请改名或编辑原材料。';v.ok=false}
  const f=n=>Number.isFinite(n)&&n>0?Number((n/1000).toPrecision(6)).toLocaleString('en-US',{maximumFractionDigits:9})+' GPa':'—';
  $('matG').textContent=v.errors.E||v.errors.nu?'—':f(v.G);$('matBulk').textContent=v.errors.E||v.errors.nu?'—':f(v.bulk);
  this.form.querySelectorAll('.mat-field-error').forEach(e=>e.textContent='');
  this.form.querySelectorAll('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid'));
  for(let [key,msg] of Object.entries(v.errors)){if(key==='fu'&&kind==='brittle')key='brittleFu';const e=$('error-'+key),input=$('mat-'+key);if(e)e.textContent=msg;if(input){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','error-'+key)}}
  const box=$('matValidation');box.className='mat-validation '+(v.ok?'valid':'invalid');
  box.innerHTML='<strong>'+(v.ok?'✓ 通过模型一致性校验':'请修正 '+Object.keys(v.errors).length+' 项参数')+'</strong>'+
   (v.warnings.length?'<ul>'+v.warnings.map(w=>'<li>'+escapeHTML(w)+'</li>').join('')+'</ul>':'');
  $('matSave').disabled=!v.ok;$('matSaveResult').textContent=v.ok?'一致性校验通过':'仍有 '+Object.keys(v.errors).length+' 项参数待修正';$('matSaveResult').classList.toggle('valid',v.ok);return v;
 }
 save(){
  const v=this.refresh();if(!v.ok)return;
  if(!this.storage){$('matSaveResult').classList.remove('valid');$('matSaveResult').textContent='浏览器无法保存本地材料，请检查存储权限。';return}
  const id=this.editId||'custom-'+(crypto.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
  const next=this.editId?this.entries.map(e=>e.id===id?{id,data:v.raw}:e):[...this.entries,{id,data:v.raw}];
  try{saveMaterialLibrary(this.storage,next)}catch{ $('matSaveResult').classList.remove('valid');$('matSaveResult').textContent='保存失败：存储空间或权限不足，或材料数量已达上限。';return}
  this.entries=next;this.remember(id);this.onApply(id);this.dialog.close();
 }
 remove(){
  if(!this.editId)return;const id=this.editId,entry=this.get(id);
  if(!confirm('删除材料「'+entry.data.name+'」？此操作仅删除当前浏览器中的这项自定义材料。'))return;
  const next=this.entries.filter(e=>e.id!==id);
  try{saveMaterialLibrary(this.storage,next)}catch{$('matSaveResult').classList.remove('valid');$('matSaveResult').textContent='删除失败，请检查本地存储权限。';return}
  this.entries=next;if(this.getActive()===id){this.remember('steel');this.onDelete(id)}else this.onChange();
  this.loadEditor(null);
 }
}
