import {formatNumber as fmt} from './numbers.mjs';
import {displayScaleLabel} from './visual-physics.mjs';
import {responseCurve,tracedCurve} from './response-curve.mjs';
import {openSpecial} from './special-tools.mjs';
import {openGeneralBeam,applyGeneralBeamSection} from './general-beam-ui.mjs';
import {beamLoadPercent,beamLoadX,beamSpatialPoints} from './beam-load.mjs';
import {combinedCases,applyCombinedCase,validateCustomLoads,customLoadDraft,customLoadFields} from './combined.mjs';
import {materials,experiments,defaults,compute,limits,toDrive,toProgress,chartPoint,chartLabels,G,area,J,K,sectionI,stressScale,niceAxis,beamShear,beamMoment,beamDeflection,shearStress} from './physics.mjs';
import {Viewer} from './render.mjs';
import {beamShapes,beamSection,normalizeSection} from './sections.mjs';
import {formatNotation,renderPrinciple} from './notation.mjs';
import {MaterialLibrary,escapeHTML} from './material-library.mjs';
import {materialKinds,materialLabel} from './materials.mjs';
const $=id=>document.getElementById(id);
const names={combined:'实心圆轴 · 端部轴力 / 弯矩 / 扭矩',tension:'圆形缩颈试件 · 轴向受拉',compression:'短圆柱 · 两端压板',shear:'连接销钉 · 直接剪切',torsion:'实心圆轴 · 纯扭转',bending:'矩形截面梁 · 平面弯曲',buckling:'细长圆杆 · 轴向受压（极细杆径向显示适当放大）'};
let savedCustomLoads=null,generalMode=false,specialMode=null;
let chartMode='response',metricMode='state',probe=.5,loadPositionMessage='';
let type='tension',p=defaults(type),r=compute(type,p,0),history=[],timer=null,viewer=null,currentView='iso',locked=false,loadMode='manual';
const numerical=n=>Number(n.toPrecision(15));
const library=new MaterialLibrary({onApply:id=>{applyMaterial(id);$('stepAmount').value='';paramUI();reset()},onDelete:()=>{applyMaterial('steel');paramUI();reset()},onChange:()=>paramUI(),getActive:()=>p.mat});
function applyMaterial(id){
 const model=library.getModel(id);
 if(model){p.mat=id;p.material=model;p.E=model.E;p.nu=model.nu;if(type==='tension'&&model.kind==='brittle')$('scale').value='50';}
 else{p.mat=Object.hasOwn(materials,id)?id:'steel';delete p.material;p.E=materials[p.mat].E;p.nu=materials[p.mat].nu;if(type==='tension'&&p.mat==='iron')$('scale').value='50';}
 library.remember(p.mat);
}
function materialNote(){
 if(type==='combined'||!p.material)return experiments[type].note;
 const m=p.material,base=experiments[type].note;
 if(type==='bending'||type==='buckling')return base+' 自定义材料仅在线弹性适用范围或屈服/强度上限之前计算；非线性弯曲和后屈曲不求解。';
 if(m.kind==='elastic')return '均匀各向同性线弹性：σ = Eε，τ = Gγ。按输入的适用范围停止，保持非零应力并允许卸载；不推断屈服或断裂。';
 if(m.kind==='brittle')return '脆性线弹性教学模型：拉压极限分别由输入的抗拉、抗压强度确定。'+(type==='shear'||type==='torsion'?(m.brittleShear==='principal'?'剪切极限来自最大主应力教学假设 min(抗拉强度, 抗压强度)。':'剪切极限取输入试验值。'):'')+' 裂面位置和形态是概略示意而非实测预测。';
 if(type==='tension')return '延性材料按输入的屈服点、最大工程应力点、断裂点分段插值。峰后工程应力变化仅按输入数据；几何颈缩和裂面只作教学示意，不预测局部真实应力。';
 if(type==='compression')return 'Mises 型材料采用拉压对称屈服假设。'+(m.compressionData?'压缩塑性段按输入末端数据插值，达到数据上限停止，不虚构压缩断裂。':'缺少压缩塑性数据，加载到屈服即停止。');
 return '各向同性 Mises 准则：剪切屈服应力 = 单轴屈服强度 / √3。'+(m.shearData?'塑性剪切曲线按输入末端数据插值，扭转对截面积分。断口形态为教学示意。':'缺少剪切塑性/断裂数据，加载到剪切屈服上限即停止，不推断断裂。');
}
function materialObservation(){
 const m=p.material;
 if(r.failed){
  if(type==='torsion'&&m.kind==='brittle'&&m.brittleShear==='principal'&&m.fc>=m.fu)return '脆性扭断：最大主拉应力教学假设下裂面趋向螺旋（约45°），此形状仅作示意。';
  return '达到输入或假定的破坏极限，载荷归零；虚拟裂面为概略示意，不依据材料名称猜测具体断口。';
 }
 if(r.drive>=r.limit*(1-1e-10)){
  if(type==='bending')return '达到线弹性应力或小挠度计算上限，不外推非线性弯曲。';
  if(type==='buckling')return r.buckled?'达到 Euler 临界力，仅显示第一屈曲模态。':'材料适用范围或强度上限先于 Euler 临界力达到，不显示弹性失稳。';
  if(m.kind==='elastic')return '达到设定的弹性适用范围；试件并未断裂，可卸载恢复。';
  if(m.kind==='ductile'&&type==='compression')return m.compressionData?'达到已提供的压缩数据上限，不虚构压碎。':'达到对称屈服上限；需补充压缩塑性数据才能继续。';
  if(m.kind==='ductile'&&(type==='shear'||type==='torsion')&&!m.shearData)return '达到 Mises 剪切屈服上限；未输入剪切塑性及断裂数据，不继续外推。';
 }
 if(type==='tension'&&r.plastic)return r.drive>m.peakStrain?'峰后工程应力按输入数据变化；颈缩为几何示意。':'按输入数据插值计算塑性强化，不假定低碳钢屈服平台。';
 if(type==='compression'&&r.plastic)return '按输入的压缩塑性数据和单调硬化假设计算；端面摩擦引起的鼓形仅作示意。';
 if(m.nu<0&&(type==='tension'||type==='compression'))return '负泊松比：受拉时横向膨胀，受压时横向收缩（在设定弹性区间内）。';
 return null;
}

try{viewer=new Viewer($('viewport'));viewer.onFreeRotate=()=>{$('viewLabel').textContent='自由视角';document.querySelectorAll('#views button').forEach(b=>b.classList.remove('active'));};viewer.view('iso');if($('viewport').dataset.renderer==='software')document.querySelector('.view-instruction').textContent='拖动旋转 · 滚轮 / 双指缩放'}catch(err){console.warn(err);$('glError').classList.remove('hidden')}
// The workbench owns navigation, including transitions initiated in calculators.
export function currentExperiment(){return specialMode??(generalMode?'general':type)}
let transfer=null;
function clearSectionSource(){
 transfer=null;$('sectionSource')?.remove();
}
document.addEventListener('lab:section-revised',clearSectionSource);
document.addEventListener('lab:beam-replaced',()=>{
 if(transfer?.target==='general')clearSectionSource();
});
document.addEventListener('lab:beam-section',({detail})=>{
 if(transfer?.target!=='general')return;
 const {section:q,params}=transfer;
 if(detail.A!==q.A/100||detail.I!==q[params.axis]/10000)clearSectionSource();
});
export function sectionTransfer(){return transfer?structuredClone(transfer):null}
export function labTransfer(target,q,params){
 if(target==='mohr'){selectSpecial('mohr',params);return}
 if(target==='general'){
  selectGeneral();
  if(!applyGeneralBeamSection(q.A/100,q[params.axis]/10000))throw Error('超出通用梁 A、I 范围');
 }else{
  select(target);Object.assign(p,params);paramUI();reset();
  if(target==='bending')renderPrinciple($('formula'),type,p.shape,p.support);
 }
 transfer={target,section:structuredClone(q),params:{...params}};
 const hint=document.createElement('p');hint.className='gb-hint';hint.id='sectionSource';
 hint.textContent='截面 '+q.id+' · r'+q.revision+' · '+(params.axis??(target==='buckling'?'圆杆任意形心轴':'Iz'))+' · mm 制';
 document.querySelectorAll('#sectionSource').forEach(n=>n.remove());
 $(target==='general'?'modelNote':'params').append(hint);
}
export function shaftSeed(){
 if(currentExperiment()!=='combined')return null;
 const m=p.material??materials[p.mat],kind=m.kind??(p.mat==='iron'?'brittle':'ductile');
 const ft=kind==='ductile'?m.fy:kind==='brittle'?m.fu:p.E*m.elasticLimit;
 return {diameter:p.d,loads:{N:r.N/1000,My:0,Mz:r.M/1e6,T:r.T/1e6,nu:p.nu,kind,ft,fc:kind==='brittle'?m.fc:ft,mode:'direct'}};
}
export function openExperiment(id){
 if(currentExperiment()===id)return;
 if(id==='general')selectGeneral();
 else if(id==='mohr'||id==='section')selectSpecial(id);
 else if(Object.hasOwn(experiments,id))select(id);
}
function nav(){
 document.dispatchEvent(new Event('lab:module'));
}
function selectGeneral(){
 stop();specialMode=null;$('specialTools').classList.add('hidden');generalMode=true;document.querySelector('main').classList.add('general-mode');document.querySelector('.workspace').classList.add('hidden');
 $('generalBeam').classList.remove('hidden');$('title').textContent='通用梁分析';$('crumb').textContent='通用梁分析';$('desc').textContent='自由布置支座、内铰与载荷 · 静力计算与内力图';nav();openGeneralBeam();
}
function selectSpecial(id,seed){stop();specialMode=id;generalMode=true;document.querySelector('main').classList.add('general-mode');document.querySelector('.workspace').classList.add('hidden');$('generalBeam').classList.add('hidden');$('specialTools').classList.remove('hidden');const name=id==='mohr'?'应力状态与莫尔圆':'截面几何性质';$('title').textContent=name;$('crumb').textContent=name;$('desc').textContent=id==='mohr'?'二维平面应力变换、主方向与强度准则':'标准截面解析计算、形心、主惯性轴';nav();openSpecial(id,{seed,applySection:q=>{transfer=null;$('sectionSource')?.remove();selectGeneral();if(!applyGeneralBeamSection(q.A/100,q.I/10000))alert('截面超出通用梁支持的面积或惯性矩范围。');}});}
function field(id,label,value,min,max,step=1){return `<div class="field"><label for="${id}">${formatNotation(label)}</label><input type="number" id="${id}" data-param="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></div>`}
function choice(id,label,list){return `<div class="field"><label for="${id}">${formatNotation(label)}</label><select data-param="${id}" id="${id}">${list.map(([k,v])=>`<option value="${escapeHTML(k)}" ${String(p[id])===String(k)?'selected':''}>${escapeHTML(v)}</option>`).join('')}</select></div>`}
function row(a,b){return '<div class="field-row">'+a+b+'</div>'}
function paramUI(){
 if(transfer?.target!=='general')transfer=null;
 const list=[['steel','低碳钢（延性）'],['iron','灰铸铁（脆性）'],...library.entries.map(e=>[e.id,e.data.name+' · '+materialKinds[e.data.kind]]),['custom-new','＋ 自定义材料…']];
 let h='<div class="material-control"><div class="material-picker-row">'+choice('mat','试件材料',list)+'<button type="button" class="material-library-button" id="materialLibraryBtn">材料库'+(library.entries.length?' ('+library.entries.length+')':'')+'</button></div>';
 if(p.material){
  const m=p.material;
  h+='<div class="material-chip"><strong>✓ 自定义 · '+escapeHTML(materialKinds[m.kind])+'</strong><span>G = '+fmt(G(p)/1000)+' GPa</span><span class="muted">'+escapeHTML(m.source||'未填写来源 · 参数未经实测认证')+'</span><span class="muted">编辑材料请进入材料库</span></div>';
 }
 h+='</div>';
 if(type==='torsion')h+=choice('torqueSign','扭矩方向（从 +x 端看）',[[1,'正扭矩 · 逆时针'],[-1,'负扭矩 · 顺时针']]);
 if(type==='combined'){
  const c=combinedCases[p.combinedCase]??combinedCases.custom,custom=p.combinedCase==='custom';
  h+=row(field('L','自由长度 L (mm)',p.L,30,400),field('d','圆轴直径 d (mm)',p.d,5,60));
  const axialMin=c.axial==='tension'||c.axial==='none'?0:-500,axialMax=c.axial==='compression'||c.axial==='none'?0:500;
  if(custom){
   h+='<div class="param-caption">自定义目标载荷（同步按比例加载）</div><div class="custom-param-values">'+[['轴力 N',p.axial,'kN'],['纯弯矩 M',p.moment,'N·m'],['扭矩 T',p.twist,'N·m']].map(([name,value,unit])=>'<div><span>'+name+'</span><strong>'+fmt(value)+' '+unit+'</strong></div>').join('')+'</div><button type="button" class="custom-edit-button" id="customLoadEdit">修改自定义载荷</button>';
  }else{
     h+='<div class="param-caption">目标载荷 · '+escapeHTML(c.label)+'（三者同步按比例加载）</div>'+field('axial','轴力 N (kN) · 拉正压负',p.axial,axialMin,axialMax,.1)+row(field('moment','纯弯矩 M (N·m)',p.moment,!custom&&c.M===0?0:-5000,!custom&&c.M===0?0:5000,.1),field('twist','扭矩 T (N·m)',p.twist,!custom&&c.T===0?0:-5000,!custom&&c.T===0?0:5000,.1));
  }
  h+=choice('probe','应力观察点',[['critical','自动 · 最大等效应力边缘'],['top','上缘（y = +R）'],['bottom','下缘（y = −R）'],['center','轴心（ρ = 0）']]);}
 else if(type==='bending'){h+=choice('support','支承与加载',[['simple','简支 · 可移动集中力'],['cantilever','悬臂 · 可移动集中力']]);normalizeSection(p);h+=choice('shape','截面形式',Object.entries(beamShapes))+field('L','梁长 L (mm)',p.L,100,2000,10)+field('loadPos','载荷位置 a / L (%)',beamLoadPercent(p),1,p.support==='cantilever'?100:99,.5);
 if(['circle','tube'].includes(p.shape)){h+=field('D','外直径 D (mm)',p.D,5,100);if(p.shape==='tube')h+=field('t','壁厚 t (mm)',p.t,.5,.45*p.D,.5)}
 else{h+=row(field('b','截面宽 b (mm)',p.b,5,100),field('h','截面高 h (mm)',p.h,5,100));if(['i','t','channel'].includes(p.shape))h+=row(field('tw','腹板厚 t_w (mm)',p.tw,.5,.9*p.b,.5),field('tf','翼缘厚 t_f (mm)',p.tf,.5,.45*p.h,.5));if(p.shape==='box')h+=field('t','壁厚 t (mm)',p.t,.5,.45*Math.min(p.b,p.h),.5)}}
 else if(type==='shear'){h+=choice('planes','剪切形式',[['1','单剪切 · 一个剪切面'],['2','双剪切 · 两个剪切面']])+field('d','销钉直径 d (mm)',p.d,5,40)}
 else {if(type==='buckling')h+=choice('support','约束形式',[['pinned','两端铰支'],['free','一端固定 一端自由'],['fixed','两端固定'],['mixed','一端固定 一端铰支']]);let [minL,maxL]=type==='compression'?[10,100]:type==='buckling'?[200,2000]:[20,250];h+=row(field('L',type==='tension'||type==='compression'?'初始标距 L₀ (mm)':'长度 L (mm)',p.L,minL,maxL,type==='buckling'?10:1),field('d','直径 d (mm)',p.d,5,40))}
 if(p.material){
  h+='<div class="field-row material-readonly"><div class="field"><label for="Einput">弹性模量 E (GPa)</label><input id="Einput" value="'+fmt(p.E/1000,6)+'" readonly></div><div class="field"><label for="nu">泊松比 ν</label><input id="nu" value="'+fmt(p.nu,6)+'" readonly></div></div>';
 }else h+=row(field('Einput','弹性模量 E (GPa)',p.E/1000,30,250,1),field('nu','泊松比 ν',p.nu,.15,.49,.01));
 $('params').innerHTML=h;
 if(type==='combined'){for(const id of ['axial','moment','twist']){const el=$(id);if(el&&el.min===el.max){el.disabled=true;el.title='当前工况不包含此载荷；可切换为自定义';}}}
 if($('customLoadEdit'))$('customLoadEdit').onclick=openCustomLoad;
 $('materialLibraryBtn').onclick=()=>library.open(p.material?p.mat:null);$('materialAssumption').textContent=p.material?'自定义材料：已通过模型一致性校验。未认证为实测材料；计算仅在定义范围内有效。':'预设材料为代表性教学数据，可调整 E 和 ν；不作为材料牌号的实测值。';document.querySelectorAll('[data-param]').forEach(el=>{el.onchange=()=>{let id=el.dataset.param,val=el.value;if(el.type==='number'){if(!Number.isFinite(+val)||val===''){paramUI();return}val=Math.min(+el.max,Math.max(+el.min,+val))}if(id==='loadPos'&&type==='bending'){changeBeamLoadPosition(val);return;}if(id==='support'&&type==='bending'){p.loadPos=null;loadPositionMessage='';}if(id==='Einput')p.E=val*1000;else if(id==='mat'){if(val==='custom-new'){el.value=p.mat;library.open(null);return;}applyMaterial(val);}else p[id]=['planes','torqueSign'].includes(id)?+val:val;if(id==='probe'){r=compute(type,p,r.drive);update();return;}if(type==='compression'&&p.L/p.d>3)p.L=3*p.d;if(type==='bending')normalizeSection(p);$('stepAmount').value='';reset();paramUI()}});
}
function setupExperimentControls(){
 $('beamLoadControls').classList.toggle('hidden',type!=='bending');
 $('combinedControls').classList.toggle('hidden',type!=='combined');
 if(type==='combined'){
  const buttons=$('combinedCases');buttons.innerHTML=Object.entries(combinedCases).map(([key,c])=>'<button type="button" data-case="'+key+'" aria-pressed="'+(key===p.combinedCase)+'" class="'+(key===p.combinedCase?'active':'')+'">'+escapeHTML(c.label)+'</button>').join('');
  buttons.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{if(btn.dataset.case==='custom'){openCustomLoad();return;}if(btn.dataset.case===p.combinedCase)return;applyCombinedCase(p,btn.dataset.case);setupExperimentControls();paramUI();reset();});
  const active=p.combinedCase==='custom';$('caseHint').textContent=active?'点击自定义可再次修改':'切换工况后重新加载';$('customLoadSummary').classList.toggle('hidden',!active);
  if(active)$('customLoadSummary').textContent='目标：N = '+fmt(p.axial)+' kN · M = '+fmt(p.moment)+' N·m · T = '+fmt(p.twist)+' N·m';
 }
}
const customDirections={axial:[['0','不施加轴力'],['1','拉伸（+N）'],['-1','压缩（−N）']],moment:[['0','不施加弯矩'],['1','正弯矩（+M）'],['-1','负弯矩（−M）']],twist:[['0','不施加扭矩'],['1','正扭矩（+T）'],['-1','负扭矩（−T）']]};
function customDraftFromUI(){return Object.fromEntries(Object.keys(customLoadFields).map(id=>[id,{direction:$('customDirection-'+id).value,magnitude:$('customMagnitude-'+id).value}]));}
function refreshCustomLoad(){
 const draft=customDraftFromUI(),valid=validateCustomLoads(draft);
 for(const id of Object.keys(customLoadFields))$('customMagnitude-'+id).disabled=Number(draft[id].direction)===0;
 $('customLoadFeedback').textContent=valid.ok?'已设置：N = '+fmt(valid.loads.axial)+' kN，M = '+fmt(valid.loads.moment)+' N·m，T = '+fmt(valid.loads.twist)+' N·m':valid.error;
 $('customLoadFeedback').classList.toggle('valid',valid.ok);return valid;
}
function showCustomDraft(loads){
 const draft=customLoadDraft(loads);
 $('customLoadRows').innerHTML=Object.entries(customLoadFields).map(([id,info])=>{
  const d=draft[id],unit=id==='axial'?'kN':'N·m';
  return '<div class="custom-load-row"><label for="customDirection-'+id+'">'+info.name+'</label><select id="customDirection-'+id+'" aria-label="'+info.name+'方向">'+customDirections[id].map(([v,label])=>'<option value="'+v+'" '+(Number(v)===d.direction?'selected':'')+'>'+label+'</option>').join('')+'</select><div class="custom-magnitude"><input id="customMagnitude-'+id+'" type="number" min="0" max="'+info.max+'" step="any" placeholder="大小" aria-label="'+info.name+'大小（'+unit+'）" value="'+d.magnitude+'"><span>'+unit+'</span></div></div>';
 }).join('');
 $('customLoadRows').querySelectorAll('select,input').forEach(el=>{el.addEventListener('input',refreshCustomLoad);el.addEventListener('change',refreshCustomLoad)});
 refreshCustomLoad();
}
function openCustomLoad(){
 if(type!=='combined')return;
 if(timer){stop();update();}
 showCustomDraft(p.combinedCase==='custom'?p:savedCustomLoads??{});$('customLoadDialog').showModal();
}
$('customLoadCancelX').onclick=$('customLoadCancel').onclick=()=>$('customLoadDialog').close();
$('customLoadClear').onclick=()=>showCustomDraft({});
$('customLoadForm').onsubmit=e=>{
 e.preventDefault();const valid=refreshCustomLoad();if(!valid.ok)return;
 savedCustomLoads={...valid.loads};applyCombinedCase(p,'custom',valid.loads);$('customLoadDialog').close();setupExperimentControls();paramUI();$('stepAmount').value='';reset();
};
function changeBeamLoadPosition(value){
 if(type!=='bending')return;const old=r.drive,oldPos=beamLoadPercent(p);
 p.loadPos=Math.max(1,Math.min(p.support==='cantilever'?100:99,Number(value)));
 if(Math.abs(p.loadPos-oldPos)<1e-8){$('beamLoadSlider').value=p.loadPos;$('loadPos').value=p.loadPos;return;}
 stop();locked=false;r=compute(type,p,old);history=[];record();
 loadPositionMessage=r.drive<old-1e-8?'新位置的载荷上限降低，已减载至线弹性适用上限；历史曲线重新开始。':'保持当前载荷，按新位置重新计算；历史曲线重新开始。';
 update();
}
$('beamLoadSlider').oninput=e=>changeBeamLoadPosition(e.target.value);$('openGeneralBeam').onclick=selectGeneral;
function select(newType){
 // Returning from the beam or a calculator can resume the most recent specimen.
 if(generalMode&&newType===type){
  stop();specialMode=null;generalMode=false;
  $('specialTools').classList.add('hidden');$('generalBeam').classList.add('hidden');
  document.querySelector('main').classList.remove('general-mode');
  document.querySelector('.workspace').classList.remove('hidden');
  $('title').textContent=experiments[type].name+'实验';$('crumb').textContent=experiments[type].name;$('desc').textContent=experiments[type].desc;
  nav();requestAnimationFrame(()=>{drawChart();drawSection()});return;
 }
 stop();specialMode=null;$('specialTools').classList.add('hidden');generalMode=false;document.querySelector('main').classList.remove('general-mode');document.querySelector('.workspace').classList.remove('hidden');$('generalBeam').classList.add('hidden');$('stepAmount').value='';const keep=p.material?p.mat:library.activeId();type=newType;loadPositionMessage='';chartMode='response';metricMode='state';setupMetricTabs();probe=.5;$('beamProbe').value=500;setupTabs();p=defaults(type);if(keep)applyMaterial(keep);nav();setupExperimentControls();paramUI();$('title').textContent=experiments[type].name+'实验';$('crumb').textContent=experiments[type].name;$('desc').textContent=experiments[type].desc;$('modelLabel').textContent=names[type];renderPrinciple($('formula'),type,p.shape,p.support);$('note').innerHTML=formatNotation(materialNote());$('mesh').checked=false;$('inspect').checked=false;$('inspectControl').classList.toggle('hidden',type!=='shear');$('stress').checked=false;$('stress').disabled=type==='buckling';setView('iso');reset()}
function metric(label,val,unit,digits=3){return `<div class="metric"><span>${formatNotation(label)}</span><strong>${fmt(val,digits)} <small>${unit}</small></strong></div>`}
function obs(){if(type==='combined')return '观察点：'+r.selected.where+'。'+(r.kind==='ductile'?'延性材料按第四强度理论（von Mises）限制加载。':r.kind==='brittle'?'脆性材料按最大主应力的拉压极限与剪切上限限制加载。':'按设定的线弹性范围限制加载。')+' 四种判据用于比较，并非同时适用。'+(r.N<0?' 受压：|N| / Pcr = '+fmt(r.compressionRatio*100,2)+'%，仅一阶近似。':'')+(r.drive>=r.limit*(1-1e-10)?' 已停止：'+r.reason+'；不预测断裂。':'');if(p.material){const custom=materialObservation();if(custom)return custom;}if(r.failed){
 if(type==='tension')return p.mat==='iron'?'脆性拉断：灰铸铁几乎无明显塑性伸长，断面近似垂直于轴线；载荷瞬时降为零。':'延性拉断：出现颈缩，最终形成典型杯锥断口与外缘剪切唇。断口形态为教学示意。';
 if(type==='torsion')return p.mat==='iron'?'脆性扭断。沿正周向量角，主拉方向为 '+(p.torqueSign<0?'−45°':'＋45°')+'，断面迹线与其垂直。螺旋断口仅为示意。':'延性扭断：最大切应力作用的横截面发生剪切破坏，形成近似横断口。';
 if(type==='compression')return '灰铸铁压碎：出现典型斜向断裂面。实际形态依材料、试件尺度和端面摩擦而异。';
 return '销钉沿剪切面发生破坏。单剪为一个剪切面，双剪为两个；未计算挤压和弯曲效应。';
 }
 if(type==='tension'&&p.material)return '观察轴向弹性变形与应力–应变关系。';
 if(type==='tension'&&r.stage==='屈服点')return '名义应力达到预设屈服强度，继续加载进入屈服平台。';
 if(type==='tension'&&r.drive===.16)return '名义应力达到峰值。继续拉伸时，标距内开始出现颈缩示意。';
 if(type==='tension')return r.plastic?(r.drive>.16?'颈缩：变形集中在局部，工程应力下降。局部半径变化仅作形态示意。':r.drive<.025?'屈服：应变明显增加，名义应力近似保持不变。':'强化：塑性变形增加时，名义应力逐步上升。'):'观察标距伸长、横向收缩与应力–应变曲线的弹性直线段。';
 if(type==='compression'&&p.material)return '观察轴向压缩与横向应变；压应力、压应变取负。';
 if(type==='compression')return r.plastic?'短柱塑性压缩。端面摩擦限制横向扩张，鼓形仅作示意。':'观察轴向缩短和泊松膨胀；压缩应力、应变取负。';
 if(type==='torsion')return !r.drive?'从 +x 端观察，按右手定则判断扭矩正负。加载后可观察标线扭转。':r.plastic?'表层先进入塑性，剪应力不再沿半径线性分布。扭矩通过截面积分计算。':'纯扭转的横截面和纵向径向面上切应力最大。沿局部正周向量角，表面主拉方向与轴线成 '+(p.torqueSign<0?'−45°':'＋45°')+'。';
 if(type==='shear')return '理想平均剪切面数为 '+p.planes+'。同等总剪力下，双剪平均应力为单剪的一半。';
 if(type==='bending')return (p.support==='cantilever'?'固支端弯矩最大，上拉下压；集中力之后无弯矩、无剪力。':'载荷点的弯矩最大，上压下拉；最大挠度的位置不一定与载荷点相同。')+' 相同载荷、梁长与材料下，I_z 越大，挠度越小。相同面积时，材料布置得离中性轴越远，I_z 越大。'+(p.shape==='t'?' T 型截面中性轴偏离半高，上下缘应力不同。':'');
 return !r.valid?(p.material?.kind==='elastic'?'本工况设定的弹性适用范围先达到上限，Euler 屈曲不在此范围内。':'本工况强度先于 Euler 临界力达到上限，Euler 弹性屈曲不适用。'):r.buckled?'达到 Euler 临界载荷：显示第一屈曲模态示意，幅值非求解结果。':'比较不同支承的有效长度系数 K 与临界载荷；理想直杆临界前无横向挠度。';
}
function updateMetrics(){
 let m='';if(type==='tension'||type==='compression')m=metric('轴力 N',r.N/1000,'kN')+metric('名义正应力 σ',r.sigma,'MPa')+metric('工程应变 ε',r.eps*100,'%')+metric('标距变化 ΔL',r.delta,'mm',5);
 if(type==='torsion')m=metric('扭矩 T',r.torque/1000,'N·m')+metric('表面剪应力 τ',r.tau,'MPa')+metric('扭转角 φ',r.angle*180/Math.PI,'°')+metric('表面剪应变 γ',r.gamma*100,'%');
 if(type==='shear')m=metric('总剪力 V',r.F/1000,'kN')+metric('平均剪应力 τ',r.tau,'MPa')+metric('名义剪应变 γ',r.gamma*100,'%')+metric('剪切面数 n',p.planes,'');
 if(type==='bending')m=metric('集中载荷 F',r.F/1000,'kN')+metric('最大正应力 |σ|',r.stress,'MPa')+metric('最大挠度 |w|',Math.abs(r.delta),'mm')+metric('最大弯矩 |M|',Math.abs(r.M)/1000,'N·m')+metric('截面惯性矩 I_z',r.I,'mm⁴')+metric('抗弯刚度 EI_z',p.E*r.I/1e6,'N·m²')+metric('最大挠度位置 x',r.deflectionX,'mm')+(p.support==='simple'?metric('左支反力 R_A',r.reactions.left/1000,'kN')+metric('右支反力 R_B',r.reactions.right/1000,'kN'):metric('固支反力',r.F/1000,'kN')+metric('固支反力矩',r.reactions.fixedMoment/1000,'N·m'));
 if(type==='combined'){
  const q=r.selected;
  if(metricMode==='state')m=metric('观察点正应力 σ_x',q.sigma,'MPa')+metric('观察点剪应力 τ',q.tau,'MPa')+metric('主应力 σ_1',q.s1,'MPa')+metric('主应力 σ_2',q.s2,'MPa')+metric('主应力 σ_3',q.s3,'MPa')+metric('主方向 θ',q.radius>0?q.theta:NaN,'°')+metric('最大切应力 τ_max',q.tauMax,'MPa')+metric('最大 Mises（全截面）',r.stress,'MPa');
  else if(metricMode==='strength')m=metric('第一 · 最大拉应力',q.theory1,'MPa')+metric('第二 · 最大拉应变等效',q.theory2,'MPa')+metric('第三 · Tresca',q.theory3,'MPa')+metric('第四 · von Mises',q.theory4,'MPa')+metric('最大 Mises（全截面）',r.stress,'MPa');
  else m=metric('轴力 N',r.N/1000,'kN')+metric('弯矩 M',r.M/1000,'N·m')+metric('扭矩 T',r.T/1000,'N·m')+metric('轴向位移 ΔL',r.delta,'mm')+metric('弯曲挠度 w',r.deflection,'mm')+metric('扭转角 φ',r.angle*180/Math.PI,'°')+(r.N<0?metric('理想 Euler 临界力 Pcr',r.Pcr/1000,'kN')+metric('压力与临界力之比',r.compressionRatio*100,'%'):'')
 }
 if(type==='buckling')m=metric('压力大小 P',r.P/1000,'kN')+metric('临界载荷 Pcr',r.Pcr/1000,'kN')+metric('长细比 λ',r.lambda,'')+metric('有效长度系数 K',K(p),'');
 $('metrics').innerHTML=m;$('openMohr').classList.toggle('hidden',type!=='combined');$('openMohr').onclick=()=>{const q=r.selected;const mat=p.material??materials[p.mat],kind=mat.kind??(p.mat==='iron'?'brittle':'ductile'),ft=kind==='ductile'?mat.fy:kind==='brittle'?mat.fu:p.E*mat.elasticLimit,fc=kind==='brittle'?mat.fc:ft;selectSpecial('mohr',{sx:q.sigma,sy:0,tau:q.tau,nu:p.nu,theta:0,kind,ft,fc});};$('observation').innerHTML=formatNotation(obs());$('observation').className='observation'+(r.failed||r.plastic||r.buckled?' warn':'');
 let detail='';if(type==='tension'||type==='compression')detail='初始面积 A₀ = '+fmt(area(p))+' mm²。'+(r.failed?'断裂前名义应力 '+fmt(r.beforeFailure.sigma)+' MPa。断后保留破坏瞬间的应变。':('N / A₀ = '+fmt(r.sigma)+' MPa，ΔL / L₀ = '+fmt(r.eps*100,5)+'%。'+(r.plastic?'局部形变仅作示意。':'横向应变 ε横 = −νε = '+fmt(r.lateral*100,5)+'%。')));
 if(type==='torsion')detail='G = '+fmt(G(p)/1000)+' GPa；Jp = '+fmt(J(p))+' mm⁴。'+(r.failed?'断裂前扭矩 '+fmt(r.preTorque/1000)+' N·m。':'圆心剪应力为 0。');
 if(type==='shear')detail='总有效剪切面积 nA = '+fmt(area(p)*p.planes)+' mm²。截面平均应力并非真实局部应力。';
 if(type==='bending')detail='最大弯矩截面：上缘 σ = '+fmt(r.sigmaTop)+' MPa，下缘 σ = '+fmt(r.sigmaBottom)+' MPa（拉正压负）。最大弯矩位置 x = '+fmt(r.momentX)+' mm；最大挠度位置 x = '+fmt(r.deflectionX)+' mm。'+(p.support==='simple'?'左支反力 '+fmt(r.reactions.left/1000)+' kN，右支反力 '+fmt(r.reactions.right/1000)+' kN。':'固支反力 '+fmt(r.F/1000)+' kN，反力矩 '+fmt(r.reactions.fixedMoment/1000)+' N·m。');
 if(type==='bending'&&p.mat==='iron'&&!p.material)detail+=' 预设灰铸铁弯曲按两侧均限 180 MPa 的保守教学范围停止。';
 if(type==='combined')detail='I_z = '+fmt(r.I)+' mm⁴；Jp = '+fmt(r.Jp)+' mm⁴。上缘 σ = '+fmt(r.top.sigma)+' MPa，下缘 σ = '+fmt(r.bottom.sigma)+' MPa。最大主应力准则比较 σ_1 与抗拉极限、−σ_3 与抗压极限；第二强度理论此处展示拉伸等效值。主方向 θ 从轴向向局部正切向计，σ_1 方向（纯零应力时无唯一方向）。';
 if(type==='buckling')detail='I = '+fmt(sectionI(p))+' mm⁴；'+(p.material?.kind==='elastic'?'材料适用范围上限':'强度上限')+' '+fmt(r.Py/1000)+' kN。'+(r.valid?'临界前为理想直杆。达到临界力后，P/A 与 −PL/(EA) 仅为名义应力和均匀轴压分量，不代表实际后屈曲应力及总缩短。':'Euler 公式计算值仅供比较。');
 $('details').innerHTML=formatNotation(detail);
}
function updateSection(){
 $('sectionInfo').classList.toggle('hidden',type!=='bending');if(type!=='bending')return;
 const sc=beamSection(p);
 renderPrinciple($('formula'),type,p.shape,p.support);
 $('sectionProperties').innerHTML='<div><span>截面积 A</span><strong>'+fmt(sc.A)+' mm²</strong></div><div><span>形心距下缘 ȳ</span><strong>'+fmt(sc.cy)+' mm</strong></div><div><span>上缘抵抗矩 <span class="math-inline"><i>W</i><sub>上</sub></span></span><strong>'+fmt(sc.Wtop)+' mm³</strong></div><div><span>下缘抵抗矩 <span class="math-inline"><i>W</i><sub>下</sub></span></span><strong>'+fmt(sc.Wbottom)+' mm³</strong></div>';
 drawSection();
}
function drawSection(){
 if(type!=='bending')return;
 const c=$('sectionDiagram'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
 const d=Math.min(2,devicePixelRatio||1);c.width=w*d;c.height=h*d;
 const ctx=c.getContext('2d');ctx.scale(d,d);
 const sc=beamSection(p),zmin=Math.min(...sc.loops[0].map(q=>q[0])),zmax=Math.max(...sc.loops[0].map(q=>q[0]));
 const k=Math.min((w-54)/sc.b,(h-40)/sc.h),x0=w/2-(zmin+zmax)/2*k,y0=20+sc.cTop*k+(h-40-sc.h*k)/2;
 const X=z=>x0+z*k,Y=y=>y0-y*k;
 ctx.beginPath();for(const loop of sc.loops){loop.forEach(([z,y],i)=>i?ctx.lineTo(X(z),Y(y)):ctx.moveTo(X(z),Y(y)));ctx.closePath();}
 ctx.fillStyle='#b7dbd1';ctx.fill('evenodd');ctx.strokeStyle='#397f76';ctx.lineWidth=1.4;ctx.stroke();
 ctx.setLineDash([4,3]);ctx.strokeStyle='#b6632a';ctx.beginPath();ctx.moveTo(9,y0);ctx.lineTo(w-9,y0);ctx.stroke();ctx.setLineDash([]);
 ctx.strokeStyle='#718b95';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x0,h-7);ctx.lineTo(x0,9);ctx.lineTo(x0-3,15);ctx.moveTo(x0,9);ctx.lineTo(x0+3,15);ctx.stroke();
 ctx.fillStyle='#b6632a';ctx.beginPath();ctx.arc(x0,y0,3,0,2*Math.PI);ctx.fill();ctx.font='11px system-ui';ctx.textAlign='right';ctx.fillText('中性轴 z',w-9,y0-5);ctx.fillStyle='#546c77';ctx.textAlign='left';ctx.fillText('y',x0+6,12);
}
const tickLabel=n=>fmt(n);
function setupMetricTabs(){
 const tabs=$('metricTabs');tabs.classList.toggle('hidden',type!=='combined');tabs.innerHTML=type==='combined'?[['state','应力状态'],['strength','强度理论'],['loads','载荷与变形']].map(([key,label])=>'<button type="button" data-metric="'+key+'" aria-pressed="'+(key===metricMode)+'" class="'+(key===metricMode?'active':'')+'">'+label+'</button>').join(''):'';
 tabs.querySelectorAll('button').forEach(b=>b.onclick=()=>{metricMode=b.dataset.metric;setupMetricTabs();updateMetrics()});
}
function setupTabs(){
 const items=type==='bending'?[['response','响应曲线'],['shear','剪力图 V'],['moment','弯矩图 M'],['deflection','挠曲线 w']]:type==='combined'?[['response','响应曲线'],['mohr','莫尔圆']]:type==='torsion'?[['response','响应曲线'],['radial','截面剪应力']]:[];
 const tabs=$('chartTabs');tabs.classList.toggle('hidden',!items.length);
 tabs.innerHTML=items.map(([key,label])=>'<button type="button" data-chart="'+key+'" aria-pressed="'+(key===chartMode)+'" class="'+(key===chartMode?'active':'')+'">'+label+'</button>').join('');
 tabs.querySelectorAll('button').forEach(b=>b.onclick=()=>{chartMode=b.dataset.chart;setupTabs();update()});
 $('csv').title='导出本次响应曲线与加载记录（非空间内力图）';
 $('chartTitle').textContent=chartMode==='response'?'响应曲线':chartMode==='shear'?'剪力图':chartMode==='moment'?'弯矩图':chartMode==='deflection'?'挠曲线':chartMode==='mohr'?'平面应力莫尔圆':'截面剪应力分布';
 $('chartSub').textContent=chartMode==='response'?'教学计算结果':chartMode==='mohr'?'观察点 · 剪应力轴向上为正':chartMode==='radial'?'沿半径 ρ/R · 按本构计算':'虚线：载荷位置 · 橙线：截面探针';
 $('probeBar').classList.toggle('hidden',!['shear','moment','deflection'].includes(chartMode));
 document.querySelector('.chart-legend').classList.toggle('hidden',chartMode!=='response');
}
$('beamProbe').oninput=e=>{probe=+e.target.value/1000;update()};
function drawAnalysisChart(){
 const c=$('chart'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;const d=Math.min(2,devicePixelRatio||1);c.width=w*d;c.height=h*d;const ctx=c.getContext('2d');ctx.scale(d,d);ctx.font='11px system-ui';ctx.fillStyle='#657682';
 const line=(pts,col,width=1.6,dash=[])=>{ctx.strokeStyle=col;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([])};
 const dot=(x,y,col='#bf5d1c')=>{ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,3.8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#657682'};
 if(chartMode==='mohr'){
  const q=r.selected,scale=Math.max(q.radius,Math.abs(q.s1),Math.abs(q.s3),1e-6),cx=w*.5,cy=h*.48,k=Math.min((w-64)/(2.3*scale),(h-65)/(2.3*scale));
  const X=x=>cx+x*k,Y=y=>cy-y*k;
  line([[20,cy],[w-15,cy]],'#9cafb6');line([[cx,22],[cx,h-29]],'#9cafb6');
  ctx.fillText('σ / MPa',w-59,cy-8);ctx.fillText('τ',cx+5,20);if(q.radius===0){dot(cx,cy);ctx.textAlign='center';ctx.fillText('零应力：主方向不唯一',cx,cy+24);return;}
  ctx.strokeStyle='#087e73';ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(X(q.center),cy,Math.max(.01,q.radius*k),0,2*Math.PI);ctx.stroke();
  line([[X(q.sigma),Y(q.tau)],[X(0),Y(-q.tau)]],'#a1b7be',1,[4,3]);dot(X(q.sigma),Y(q.tau));dot(X(0),Y(-q.tau));
  dot(X(q.s1),cy,'#087e73');dot(X(q.s3),cy,'#087e73');
  ctx.textAlign='center';ctx.fillText('σ₁ '+fmt(q.s1,2),X(q.s1),cy+16);ctx.fillText('σ₃ '+fmt(q.s3,2),X(q.s3),cy-8);
  ctx.textAlign='left';ctx.fillText('观察点 '+q.where+' · R = '+fmt(q.radius,2)+' MPa',12,h-10);return;
 }
 const L=50,R=w-14,T=22,B=h-37;
 const radial=chartMode==='radial',sh=chartMode==='shear';
 let pts,unit,label,extent=radial?1:p.L;
 if(radial){pts=Array.from({length:65},(_,i)=>[i/64,r.failed?0:shearStress(p,r.gamma*i/64)]);unit='τ (MPa)';label='ρ/R';}
 else if(chartMode==='deflection'){pts=[...Array.from({length:121},(_,i)=>p.L*i/120),r.loadX,r.deflectionX].sort((a,b)=>a-b).map(x=>[x,beamDeflection(p,r.F,x,r.I)]);unit='w (mm)';label='x (mm)';}
 else {pts=beamSpatialPoints(p,r.F,chartMode).map(([x,y])=>[x,y/1000]);unit=sh?'V (kN)':'M (N·m)';label='x (mm)';}
 const peak=Math.max(...pts.map(q=>Math.abs(q[1])))||1,axis=niceAxis(peak*1.12),signed=!radial||p.torqueSign===-1;
 const lo=signed?-axis.max:0,hi=axis.max,X=x=>L+x/extent*(R-L);
 const Y=y=>B-((chartMode==='moment'?-y:y)-lo)/(hi-lo)*(B-T);
 if(chartMode==='moment')unit+=' · 正值向下（受拉侧）';
 ctx.fillText(unit,L,14);for(const value of (signed?[...axis.ticks.slice(1).map(v=>-v).reverse(),...axis.ticks]:axis.ticks)){let y=Y(value);line([[L,y],[R,y]],value===0?'#9cafb6':'#e4ebed',1);ctx.textAlign='right';ctx.fillText(tickLabel(value),L-5,y+3);}
 ctx.textAlign='center';for(let i=0;i<=4;i++){let x=L+(R-L)*i/4;ctx.fillText(tickLabel(extent*i/4),x,B+14);}
 ctx.fillText(label,(L+R)/2,h-4);line([[L,T],[L,B],[R,B]],'#9cafb6',1);
 ctx.fillStyle='#087e7320';ctx.beginPath();ctx.moveTo(X(pts[0][0]),Y(0));for(const [x,y] of pts)ctx.lineTo(X(x),Y(y));ctx.lineTo(X(pts.at(-1)[0]),Y(0));ctx.closePath();ctx.fill();line(pts.map(([x,y])=>[X(x),Y(y)]),'#087e73',2.2);
 if(radial)return;
 const x=probe*p.L,a=r.loadX,v=beamShear(p,r.F,x)/1000,m=beamMoment(p,r.F,x)/1000,wv=beamDeflection(p,r.F,x,r.I),atJump=r.F!==0&&Math.abs(x-a)<=Number.EPSILON*4*p.L;
 line([[X(a),T],[X(a),B]],'#799da4',1,[3,4]);
 line([[X(x),T],[X(x),B]],'#bf5d1c',1,[4,3]);dot(X(x),Y(sh?v:chartMode==='deflection'?wv:m));if(sh&&atJump)dot(X(x),Y(beamShear(p,r.F,a,'left')/1000));
 $('probeReadout').textContent='x = '+fmt(x,1)+' mm · V = '+(atJump?'左 '+fmt(beamShear(p,r.F,a,'left')/1000)+' / 右 '+fmt(beamShear(p,r.F,a,'right')/1000):fmt(v))+' kN · M = '+fmt(m)+' N·m · w = '+fmt(wv)+' mm';
}
let curveCache;
function drawChart(){
 $('curveFeatures').classList.toggle('hidden',chartMode!=='response'||!['tension','compression','torsion','shear'].includes(type));
 if(chartMode!=='response'){drawAnalysisChart();return;}
 let c=$('chart'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;let dpr=Math.min(2,devicePixelRatio||1);c.width=w*dpr;c.height=h*dpr;let ctx=c.getContext('2d');ctx.scale(dpr,dpr);let [xlabel,ylabel]=chartLabels[type];const key=JSON.stringify([type,p]);
 if(curveCache?.key!==key){
  curveCache={key,...responseCurve(type,p)};
  $('featureList').innerHTML='<p>'+xlabel+' · '+ylabel+'</p>'+curveCache.features.map(e=>'<div><span>'+e.label+'</span><b>'+e.xy.map(v=>fmt(v,5)).join(' / ')+'</b></div>').join('');
 }
 const {points,features}=curveCache,cur=chartPoint(type,p,r);
 const xNeg=type==='compression'||type==='torsion'&&p.torqueSign===-1;
 const xa=niceAxis(Math.max(...points.map(q=>Math.abs(q[0])))||1);
 const ya=niceAxis((Math.max(...points.map(q=>Math.abs(q[1])))||1)*1.13);
 let L=w<360?52:64,R=w-22,T=26,B=h-42;
 const X=x=>L+(x/xa.max+(xNeg?1:0))*(R-L),Y=y=>B-(y/ya.max+(xNeg?1:0))*(B-T);
 const ticks=axis=>xNeg?axis.ticks.map(v=>-v):axis.ticks;
 ctx.font='11px system-ui';ctx.fillStyle='#657682';ctx.textAlign='left';ctx.fillText(ylabel,L,14);ctx.strokeStyle='#e3eaeb';ctx.lineWidth=1;for(const val of ticks(ya)){const y=Y(val);ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(R,y);ctx.stroke();ctx.textAlign='right';ctx.fillText(tickLabel(val),L-7,y+4);}for(const val of ticks(xa)){const x=X(val);ctx.strokeStyle='#edf1f2';ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,B);ctx.stroke();ctx.textAlign='center';ctx.fillText(tickLabel(val),x,B+15);}
 ctx.strokeStyle='#9cafb6';ctx.beginPath();ctx.moveTo(X(0),T);ctx.lineTo(X(0),B);ctx.moveTo(L,Y(0));ctx.lineTo(R,Y(0));ctx.stroke();ctx.fillStyle='#657682';ctx.textAlign='center';ctx.fillText(xlabel,(L+R)/2,h-5);
 function path(pts,col,dash=[]){if(!pts.length)return;ctx.strokeStyle=col;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.beginPath();pts.forEach((a,i)=>i?ctx.lineTo(X(a[0]),Y(a[1])):ctx.moveTo(X(a[0]),Y(a[1])));ctx.stroke();ctx.setLineDash([])}
 path(points,'#92a6ae',[5,5]);path(tracedCurve(history,curveCache),'#087e73');
 for(const {xy} of features){
  ctx.fillStyle='#fff';ctx.strokeStyle='#427c80';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(X(xy[0]),Y(xy[1]),3,0,Math.PI*2);ctx.fill();ctx.stroke();
 }
 ctx.fillStyle='#bf5d1c';ctx.beginPath();ctx.arc(X(cur[0]),Y(cur[1]),4.7,0,2*Math.PI);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
 if(type==='buckling'&&r.valid){let cr=X(r.Pcr/1000);ctx.strokeStyle='#bf5d1c';ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(cr,T);ctx.lineTo(cr,B);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#bf5d1c';ctx.save();ctx.textAlign='right';ctx.font='8px system-ui';ctx.fillText('cr',cr-3,T+15);const subWidth=ctx.measureText('cr').width;ctx.font='italic 11px serif';ctx.fillText('P',cr-3-subWidth,T+12);ctx.restore()}
}
function units(v){return ['bending','buckling'].includes(type)?v/1000:v*100}
function fromUnits(v){return ['bending','buckling'].includes(type)?v*1000:v/100}
function update(){
 if(type==='bending'){
  const pos=beamLoadPercent(p),max=p.support==='cantilever'?100:99;$('beamLoadSlider').max=max;$('beamLoadSlider').value=pos;
  if($('loadPos'))$('loadPos').value=pos;$('beamLoadValue').textContent=fmt(pos,1)+'% · '+fmt(r.loadX,1)+' mm';$('beamLoadMessage').textContent=loadPositionMessage||'移动载荷位置，保持当前允许的加载力。';
 }
 const exp=experiments[type],lim=limits(type,p),scale=+$('scale').value;const note=formatNotation(materialNote());if($('note').innerHTML!==note)$('note').innerHTML=note;
 $('driveLabel').innerHTML=formatNotation(exp.drive);$('currentDriving').textContent=fmt(units(r.drive),5)+' '+exp.unit;$('driveUnit').textContent=exp.unit;$('stepUnit').textContent=exp.unit;$('drive').value=numerical(units(r.drive));$('drive').max=numerical(units(lim.max));$('stepAmount').max=numerical(units(lim.max));$('progress').value=Math.round(toProgress(type,p,r.drive)*1000);$('limitLabel').textContent=fmt(units(lim.max))+' '+exp.unit;
 $('rangeHint').textContent=lim.elastic<lim.max*.5?'弹性段精细步进':'加载区间';
 $('status').innerHTML='<span></span>'+(r.drive===0?'准备加载':r.stage);$('status').className='status'+(r.failed||r.plastic||r.buckled?' warn':'');
 const noMore=r.drive>=lim.max||r.failed,canUnload=!locked&&!r.buckled&&r.drive>0;
 $('step').disabled=noMore;$('down').disabled=!canUnload;$('play').disabled=noMore&&!timer;$('unload').disabled=!canUnload;$('progress').disabled=r.failed||loadMode==='auto';$('drive').disabled=r.failed||loadMode==='auto';$('applyDrive').disabled=r.failed||loadMode==='auto';$('stepAmount').disabled=r.failed;
 $('scaleLabel').textContent=displayScaleLabel(type,p,r,scale);
 $('loadHint').textContent=type==='combined'&&r.drive>=lim.max?'已停止：'+r.reason+'。可减载、卸载或修改目标载荷；不预测组合破坏。':p.material&&!r.failed&&r.drive>=lim.max?(materialObservation()||'达到输入数据的计算上限。'):r.failed?'已断裂：载荷归零，破坏瞬间应变已保留。请重新实验。':locked?'已进入不可逆阶段。此版只支持单调塑性加载，禁止反向拖动；重新实验可更换试件。':type==='buckling'?'临界前为理想直杆；临界后只显示第一模态，不模拟后屈曲幅值。':loadMode==='manual'?'拖动滑块、逐步增减或输入目标值；单步量留空为自适应。弹性阶段可卸载。':'启动后自动连续加载，可随时暂停并切回手动模式。';
 const stressable=$('stress').checked&&!r.failed&&!r.plastic&&type!=='buckling';
 const reference=stressScale(type,p,r,$('colorMode').value==='relative'&&r.stress>0);
 $('colorMode').classList.toggle('hidden',!$('stress').checked||type==='buckling');
 $('colorbar').classList.toggle('hidden',!stressable);$('colorbar').classList.toggle('signed',type==='bending');
 $('stressCaption').textContent=(type==='combined'?'Mises 相当应力':type==='bending'?'正应力 σ':type==='torsion'?'表面剪应力 |τ|':type==='shear'?'平均剪应力 τ':'应力绝对值')+' / MPa';
 $('stressMin').textContent=type==='bending'?fmt(-reference):'0';$('stressMax').textContent=fmt(reference);
 $('modelLabel').textContent=type==='shear'&&$('inspect').checked?'销轴透视 · 连接板半透明':type==='bending'?(beamSection(p).name+' · '+(p.support==='cantilever'?'固定夹持支座':'固定铰支座 / 可动铰支座')):type==='combined'?combinedCases[p.combinedCase]?.label+' · 实心圆轴，端部载荷':names[type];
 updateMetrics();updateSection();drawChart();
 viewer?.update(type,p,r,{scale,ghost:$('ghost').checked,mesh:$('mesh').checked,stress:stressable,stressMax:reference,beamProbe: type==='bending'&&['shear','moment','deflection'].includes(chartMode)?probe:null,inspect:type==='shear'&&$('inspect').checked});
}
function record(){
 if(r.beforeFailure)recordState(r.beforeFailure);
 recordState(r);
}
function recordState(r){
 const xy=chartPoint(type,p,r);
 const axial=type==='tension'||type==='compression';
 history.push({xy,eps:axial?r.eps:'',lateral:axial?r.lateral??'':'',N:r.N??'',sigma:axial||type==='buckling'?r.sigma:'',tau:type==='torsion'||type==='shear'||type==='combined'?r.tau:'',gamma:r.gamma??'',M:type==='bending'?r.M:'',stage:r.stage,drive:r.drive,F:r.F,stress:r.stress,delta:r.delta,torque:r.torque,angle:r.angle,combined:type==='combined'?{N:r.N,M:r.M,T:r.T,point:r.selected.where,sigma:r.selected.sigma,tau:r.selected.tau,s1:r.selected.s1,s2:r.selected.s2,s3:r.selected.s3,theta:r.selected.radius>0?r.selected.theta:'',t1:r.selected.theory1,t2:r.selected.theory2,t3:r.selected.theory3,t4:r.selected.theory4}:null});if(history.length>2000)history=history.slice(-2000)}
function setDrive(v){if(!Number.isFinite(v))return;let lim=limits(type,p);v=Math.min(lim.max,Math.max(0,v));if(r.failed||(locked&&v<r.drive)||(r.buckled&&v<r.drive)){update();return;}r=compute(type,p,v);locked=locked||r.plastic||r.failed||r.buckled;record();if(r.failed||r.drive>=lim.max)stop();update()}
function stop(){if(timer){clearInterval(timer);timer=null}$('play').textContent='▶ 开始加载'}
function reset(){stop();loadPositionMessage='';locked=false;r=compute(type,p,0);history=[];record();update()}
function increment(n){let t=toProgress(type,p,r.drive);setDrive(toDrive(type,p,Math.max(0,Math.min(1,t+n))))}
function changeMode(mode){stop();loadMode=mode;
 const auto=mode==='auto';$('manualMode').classList.toggle('active',!auto);$('autoMode').classList.toggle('active',auto);$('manualMode').setAttribute('aria-pressed',String(!auto));$('autoMode').setAttribute('aria-pressed',String(auto));$('manualActions').classList.toggle('hidden',auto);$('autoActions').classList.toggle('hidden',!auto);$('targetGroup').classList.toggle('hidden',auto);update();
}
function applyDrive(){if(loadMode!=='manual'||r.failed)return;stop();const val=$('drive').value;if(val.trim()===''||!Number.isFinite(+val)){update();return;}setDrive(fromUnits(+val))}
function manualStep(direction){if(loadMode!=='manual'||r.failed||(direction<0&&locked))return;stop();let raw=$('stepAmount').value;let step=Number(raw);if(raw!==''&&step>0&&Number.isFinite(step))setDrive(r.drive+direction*fromUnits(step));else increment(direction*.025);}
$('manualMode').onclick=()=>changeMode('manual');$('autoMode').onclick=()=>changeMode('auto');
$('progress').oninput=e=>{if(loadMode!=='manual')return;stop();setDrive(toDrive(type,p,+e.target.value/1000))};
$('applyDrive').onclick=applyDrive;$('drive').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyDrive();}};
$('drive').onchange=e=>{if(!Number.isFinite(+e.target.value))update();};
$('stepAmount').onchange=()=>{let v=$('stepAmount').value;if(v!==''&&(!Number.isFinite(+v)||+v<=0))$('stepAmount').value='';};
$('play').onclick=()=>{if(loadMode!=='auto')return;if(timer){stop();update();return}$('play').textContent='Ⅱ 暂停加载';timer=setInterval(()=>{if(document.hidden)return;increment(.0075*Number($('autoSpeed').value))},90);};
$('step').onclick=()=>manualStep(1);$('down').onclick=()=>manualStep(-1);
$('reset').onclick=reset;$('defaults').onclick=()=>{library.remember('steel');p=defaults(type);if(type==='combined')savedCustomLoads=null;setupExperimentControls();paramUI();$('scale').value='10';$('stepAmount').value='';reset()};$('unload').onclick=()=>{stop();if(!locked)setDrive(0)};
['scale','ghost','mesh','stress','inspect','colorMode'].forEach(id=>$(id).onchange=update);
const viewNames={iso:'立体视图',front:'正视图',side:'侧视图',top:'俯视图'};
function setView(v){currentView=v;viewer?.view(v);$('viewLabel').textContent=viewNames[v];document.querySelectorAll('#views button').forEach(b=>b.classList.toggle('active',b.dataset.view===v))}
document.querySelectorAll('#views button').forEach(b=>b.onclick=()=>setView(b.dataset.view));$('resetView').onclick=()=>setView('iso');
$('csv').onclick=()=>{const head=['实验','材料','E_MPa','nu','L_mm','d_mm','b_mm','h_mm','截面形式','D_mm','腹板厚_mm','翼缘厚_mm','壁厚_mm','I_z_mm4','支承','剪切面','状态','控制幅值_应变或载荷比或力N','力_N','应力幅值或最大Mises_MPa','位移或轴压分量_mm','扭矩_Nmm','转角_rad','曲线x_'+chartLabels[type][0],'曲线y_'+chartLabels[type][1],'材料模型','自定义参数（MPa/无量纲）','组合轴力_N','组合弯矩_Nmm','组合扭矩_Nmm','观察点','sigma_x_MPa','tau_MPa','sigma1_MPa','sigma2_MPa','sigma3_MPa','theta_deg','理论1_MPa','理论2_MPa','理论3_MPa','理论4_MPa','载荷位置_mm','最大挠度位置_mm','左支反力_N','右支反力_N','固支反力矩_Nmm','组合工况','Euler临界力_N','压力临界力比','轴力N_拉正压负_N','轴向名义正应力_MPa','轴向应变','弹性横向应变','剪应力_MPa','剪应变','弯矩极值_带符号_Nmm','扭矩方向','压力大小P_N'];const csvCell=x=>{let value=String(x??'');if(typeof x==='string'&&/^[=+@-]/.test(value))value="'"+value;return '"'+value.replace(/"/g,'""')+'"'};let lines=history.map(a=>[type,p.material?materialLabel(p):p.mat,p.E,p.nu,p.L,p.d,p.b,p.h,p.shape,p.D,p.tw,p.tf,p.t,type==='bending'||type==='combined'?r.I:type==='buckling'?sectionI(p):'',p.support,p.planes,a.stage,a.drive,a.F,a.stress,a.delta,a.torque,a.angle,...a.xy,p.material?.kind??'preset',p.material?JSON.stringify(p.material):'',...(a.combined?Object.values(a.combined):Array(14).fill('')),type==='bending'?r.loadX:'',type==='bending'?r.deflectionX:'',type==='bending'?(p.support==='cantilever'?a.F:a.F*(p.L-r.loadX)/p.L):'',type==='bending'?(p.support==='cantilever'?0:a.F*r.loadX/p.L):'',type==='bending'?(p.support==='cantilever'?a.F*r.loadX:0):'',type==='combined'?p.combinedCase:'',type==='combined'||type==='buckling'?r.Pcr:'',type==='combined'?Math.max(0,-(a.combined?.N??0))/r.Pcr:type==='buckling'?a.F/r.Pcr:'',a.N,a.sigma,a.eps,a.lateral,a.tau,a.gamma,a.M,type==='torsion'?p.torqueSign:'',type==='buckling'?a.F:''].map(csvCell).join(','));let blob=new Blob(['\ufeff'+head.join(',')+'\n'+lines.join('\n')],{type:'text/csv;charset=utf-8'});let u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='mechanics-'+type+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$('help').onclick=()=>$('guide').showModal();$('closeHelp').onclick=$('okHelp').onclick=()=>$('guide').close();
new ResizeObserver(drawChart).observe($('chart'));
new ResizeObserver(drawSection).observe($('sectionDiagram'));
select(type);
