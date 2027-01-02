import {openSectionLab} from './section-ui.mjs';
import {walk} from './key-walk.mjs';
import {openDiagrams} from './diagram-ui.mjs';
import {openExperiment as activate,currentExperiment} from './app.mjs';
import {beamState,refreshDrawing,setProbe} from './general-beam-ui.mjs';
import {formatLimits} from './beam-precision.mjs';
import {formatNumber as fmt} from './numbers.mjs';
import {mountLab,updateLab} from './lab-layout.mjs';

const $=id=>document.getElementById(id), one=(s,root=document)=>root.querySelector(s), all=(s,root=document)=>[...root.querySelectorAll(s)];
const body=document.body, beam=$('generalBeam'), param=new URLSearchParams(location.search);
const scene=()=>body.dataset.scene, activeModule=()=>body.dataset.module;
const small=()=>matchMedia('(max-width: 759px)').matches;
const floating=()=>scene()==='teach'||innerWidth<1200;
const practice=()=>beam.dataset.learning==='practice';
const paths={
 menu:'M3 5h18M3 12h18M3 19h18', close:'M5 5l14 14M19 5L5 19',
 panel:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1M9 4v16',
 side:'M3 4h18v16H3zM15 4v16', chevron:'M9 6l6 6-6 6', next:'M4 12h16m-6-6 6 6-6 6',
 cube:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4l9 5',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 beam:'M2 8h20M5 8l-3 8h6zM19 8l-3 8h6zM15 19h8M12 1v5m-2-2 2 2 2-2',
 calc:'M4 2h16v20H4zM8 6h8v3H8zM8 13h.1m4 0h.1m4 0h.1M8 17h.1m4 0h.1m4 0h.1',
 folder:'M2 19V5h8l2 2h10v12zM3 10h18',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2M12 17h.1',
 quick:'M14 2L4 14h7l-1 8 10-12h-7z',
 learn:'M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
 teach:'M2 3h20M4 3v13h16V3M12 16v6m-5 0 5-5 5 5M7 12l4-4 3 2 3-4',
 expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6', collapse:'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6',
 undo:'M9 5L3 11l6 6M3 11h10q8 0 8 8',redo:'M15 5l6 6-6 6M21 11H11q-8 0-8 8',
 cross:'M2 12h5m10 0h5M12 2v5m0 10v5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 12h.1',
 add:'M5 12h14m-7-7v14', io:'M3 8h16l-5-5m7 13H5l5 5',
 edit:'M4 20l4-1L21 6l-4-4L4 15zM14 5l4 4M3 22h17',
 results:'M3 3v18h18M7 16l5-8 4 5 5-9',
 down:'M6 9l6 6 6-6', check:'M4 12l5 5L20 6', rotate:'M4 5v6h6M4 11a8 8 0 1 1 2 7',
 play:'M6 3l14 9-14 9z', pause:'M8 4v16m8-16v16', dot:'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
 scale:'M4 4h16M12 4v16M7 20h10M6 4l-4 9h8zm12 0-4 9h8z',
};
const icon=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const tool=(id,name,title,extra='')=>`<button class="ic" id="${id}" title="${title}" aria-label="${title}" ${extra}>${icon(name)}</button>`;
const groups=[
 ['cube','基础实验',{tension:'轴向拉伸',compression:'轴向压缩',shear:'连接件剪切',torsion:'圆轴扭转',bending:'梁的弯曲',buckling:'压杆稳定'}],
 ['layers','组合变形',{combined:'组合载荷',biaxial:'双向弯曲与偏心',critical:'危险截面与危险点',strength:'强度理论'}],
 ['beam','自由建模',{general:'通用直梁'}],
 ['calc','专项计算',{section:'截面几何性质',sectionLab:'组合截面工作台',mohr:'应力状态与莫尔圆'}],
 ['folder','模型库与教学练习',{examples:'经典模型',vision:'AI 图片识别',local:'本地模型',exchange:'MDL / JSON 导入导出',practice:'自主练习',diagrams:'内力图练习'}],
 ['help','帮助与设置',{guide:'操作说明',assumptions:'力学假设',units:'单位与符号约定',ai:'AI 识图设置',version:'版本信息'}],
];
const sceneNames={quick:'快速验题',learn:'过程学习',teach:'课堂演示'};
body.dataset.scene=Object.hasOwn(sceneNames,param.get('scene'))?param.get('scene'):'quick';
one('header').hidden=true;
body.insertAdjacentHTML('afterbegin',`
<div id="topbar">
 <div class="identity">${tool('toggleMenu','panel','展开或收起实验目录','aria-controls="directory"')}
 <div class="emblem">${one('.logo').innerHTML}</div><strong>力学研习室</strong><i></i><span id="moduleName"></span></div>
 <div class="modes" role="group" aria-label="使用场景">${Object.entries(sceneNames).map(([k,name])=>`<button data-scene-to="${k}">${icon(k,17)}${name}</button>`).join('')}</div>
 <div class="switches">${tool('resetLayout','rotate','恢复布局，不重置实验')}<button id="instructions" aria-label="操作说明">${icon('help',17)}<span>操作说明</span></button>
 ${tool('full','expand','全屏展示')}</div>
</div>`);
one('.shell').insertAdjacentHTML('afterbegin',`
<div id="shade"></div>
<aside id="directory" aria-label="实验目录">
 <div class="dirHead">实验目录${tool('closeDir','panel','收起目录')}</div>
 <div class="dirItems">${groups.map(([ic,title,items],i)=>`<details id="group${i}"><summary>${icon(ic,18)}<span>${title}</span>${icon('chevron',14)}</summary>
 ${Object.entries(items).map(([k,name])=>`<button data-go="${k}">${name}</button>`).join('')}${items.general?'<a class="structLink" href="./truss/">平面桁架</a><a class="structLink" href="./planar/index.html">二维刚架（实验版）</a>':''}</details>`).join('')}</div>
 <div id="selection"><div class="partsTitle">模型构件 <span id="partCount"></span></div><div id="parts"></div></div>
 <div class="dirEnd">${icon('cube',15)}<a href="./planar/" style="font-weight:600;color:#00796f">二维结构 ↗</a><button id="ver">V3.0 α3</button></div>
 <div id="leftGrip" role="separator" aria-orientation="vertical" tabindex="0" aria-label="调整目录宽度"></div>
</aside>`);
body.insertAdjacentHTML('beforeend',`<dialog id="explain">${tool('closeExplain','close','关闭')}<div id="explainBody"></div></dialog>`);
const help={
 version:'<h2>力学研习室 · 虚拟实验室</h2><p>V3.0 α3　平面桁架与二维刚架教学</p><p>桌面可收起目录，拖动分隔线调整宽度。计算采用 V2.3.2 β 的力学模块，结果仅供教学。模型和草稿保存在当前浏览器。</p>',
 assumptions:'<h2>力学假设</h2><p>通用直梁采用平面 Euler–Bernoulli 梁，等截面、线弹性、小变形。仅在静定且条件充分时允许缺少刚度，此时仅由平衡方程给出反力与内力。滚动约束、链杆按双向理想约束考虑。</p><p>三维材料实验采用解析量与简化本构，失效、颈缩和后屈曲形态为教学示意。每项实验的原理栏提供适用条件。</p>',
 units:'<h2>单位与符号约定</h2><p>通用梁长度用 m，载荷用 kN，分布载荷用 kN/m，力矩用 kN·m。E 用 GPa，A 用 cm²，I 用 cm⁴，挠度用 mm。</p><p>x 向右，y 向上。竖向外载 Pᵧ、q 向下为正，外力偶逆时针为正。轴力拉正压负。截取左段时，正剪力向下，正弯矩逆时针。正弯矩绘于梁下侧。</p><p>材料实验与专项计算采用各输入框及图表标注的单位。</p>',
};
function explain(name){$('explainBody').innerHTML=help[name];$('explain').showModal()}
$('instructions').onclick=()=>$('help').click();$('ver').onclick=()=>explain('version');
$('closeExplain').onclick=()=>$('explain').close();
// Persist only deliberate desktop choices. A narrow viewport or a lecture
// temporarily uses a drawer without changing the desktop preference.
const prefsKey='mechanics-workbench-v2.4';
let prefs={};
try{prefs=JSON.parse(localStorage.getItem(prefsKey))||{}}catch{}
if(typeof prefs!=='object'||Array.isArray(prefs))prefs={};
let pinned=prefs.directory!==false,drawer=false,inspector=true;
function saveLayout(){
 prefs.directory=pinned;
 try{localStorage.setItem(prefsKey,JSON.stringify(prefs))}catch{}
}
function navigation(open,remember=false){
 const overlay=floating();
 drawer=overlay&&open;
 if(!overlay&&remember){pinned=open;saveLayout()}
 const shown=overlay?drawer:pinned;
 body.dataset.nav=shown?'show':'hide';
 body.classList.toggle('overlayNav',overlay);
 $('toggleMenu').setAttribute('aria-expanded',String(shown));
 const label=shown?'收起实验目录':'展开实验目录';
 $('toggleMenu').title=label;
 $('toggleMenu').setAttribute('aria-label',label);
 $('toggleMenu').innerHTML=icon(shown?'panel':'menu')+'<span>目录</span>';
 one('main').inert=drawer;
}
$('toggleMenu').onclick=()=>{navigation(body.dataset.nav!=='show',true);if(drawer)$('closeDir').focus()};
$('closeDir').onclick=$('shade').onclick=()=>{navigation(false,true);$('toggleMenu').focus()};
$('resetLayout').onclick=()=>{
 pinned=true;inspector=true;prefs={};saveLayout();
 for(const name of ['--rail','--inspect'])body.style.removeProperty(name);
 navigation(false);updateInspector();document.dispatchEvent(new Event('lab:resetLayout'));
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drawer&&!one('dialog[open]'))navigation(false)});
function openExchange(action){
 activate('general');
 $('gbModelIO').dataset.entry=({ai:'ai',vision:'ai',local:'file',examples:'library'})[action]||'paste';
 $('gbModelIO').click();
}
function go(id){
 if(floating())navigation(false);
 if(id==='guide')return $('help').click();
 if(help[id])return explain(id);
 if(['examples','vision','local','exchange','ai'].includes(id))return openExchange(id);
 if(id==='sectionLab'||id==='biaxial'){stopScan();openSectionLab(id==='biaxial'?'stress':'geometry');return}
 if(id==='diagrams'){activate('general');stopScan();openDiagrams();return}
 if(id==='practice'){activate('general');if(scene()==='teach')setScene('quick');if(!practice())togglePractice();else mobile('model');return}
 if(['critical','strength'].includes(id)){
  activate('combined');
  requestAnimationFrame(()=>{
   const target=one(`[data-metric="${id==='strength'?'strength':'state'}"]`);target?.click();
   target?.scrollIntoView({block:'nearest'});target?.focus();
   if(id==='critical')explain('critical');
  });return
 }
 activate(id);
}
help.critical='<h2>危险截面与危险点</h2><p>这里的组合载荷作用于等截面圆杆。当前模型采用给定截面的轴力、弯矩和扭矩，未求沿轴线变化的内力包络。</p><p>在实验参数中将应力观察点设为自动，可定位最大等效应力边缘。切换上缘、下缘与轴心，再在实时计算中对比应力。弯曲实验或通用直梁可用弯矩图寻找最大弯矩截面。</p>';
all('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));

activate('general');
const old=one('.gb-workspace'), q=s=>one(s,old);
const labels={edit:'模型参数',results:'计算结果',method:'过程推导',keys:'关键点'};
const grid=q('.gb-controls-body > .gb-field-grid'), paramHint=grid.nextElementSibling, hideOld=x=>{x.replaceChildren(...['gbModelIO','gbUndo','gbRedo','gbCount','gbLearningMode'].map($));x.hidden=true};
const figures=all('.gb-diagram',old),fields=q('.gb-probe .gb-field-grid'),theory=q('.gb-theory > div:last-child'),scale=q('.gb-sketch-toolbar');
beam.insertAdjacentHTML('beforeend',`
<div class="ribbon">
 <div class="rig"><span id="exampleHolder"></span><span class="editTools">${tool('back','undo','撤销') }${tool('forward','redo','重做')}</span>
 <div class="actionTools"><button id="addPart">${icon('add',16)}添加构件</button><button id="ioBtn">${icon('io',16)}<span>导入导出</span></button></div></div>
 <div class="walk"><button id="sweep"></button>${tool('rewind','rotate','探针回到起点')}<button id="returnEdit">返回编辑</button></div>
 <div class="rig extra"><button id="diagramStart">内力图练习</button><button id="training">${icon('edit',16)}<span>自主练习</span></button>${tool('toggleSide','side','收起或展开分析面板')}</div>
</div>
<div id="studio">
 <div id="paper">
  <div id="drawing"><div id="drawingTools"><strong>${icon('beam',18)}结构模型</strong></div><div id="stage"></div>
  <div id="drawFooter"><span id="tips"></span><span id="solverState"></span></div></div>
  <div id="cursorBar"><b>${icon('cross',17)}<span>截面探针</span></b><div id="scrubber"></div>
   <div id="plotsSwitch"><button data-plot="vm">剪力 / 弯矩</button><button data-plot="nw">轴力 / 挠度</button></div>
   <span id="markings"></span><span id="exports"></span>
  </div>
  <div id="plots"></div>
  <div id="exercise" class="gb-mode-controls"><h3>自主练习</h3><p>移动探针或输入截面位置，填写该截面的三个内力值。</p><div id="practiceFields"></div></div>
 </div>
 <div id="grip" tabindex="0" role="separator" aria-orientation="vertical" aria-label="调整分析面板宽度"></div>
 <aside id="inspector">
 <div id="sideNav">${['edit','results','method'].map(k=>`<button data-tab="${k}">${labels[k]}</button>`).join('')}</div>
 <div id="insScroll">
  <section id="palette"><div class="minor">添加构件 ${tool('closePalette','close','关闭构件工具')}</div><div id="place"></div><div id="paletteBody"><b>支座与连接</b></div></section>
  <section id="modelProps"><div class="minor">梁参数<button id="partsBtn">${icon('layers',15)}构件列表</button></div><div id="props"></div>
  <details id="modelNote"><summary>参数与单位说明</summary></details></section>
  <section id="componentEdit"><div class="minor">选中构件</div></section>
  <section id="partList"><div class="minor">全部构件 <button id="closeParts">返回参数</button></div></section>
  <section id="reactions" class="answer"><div class="minor">支座反力 <span>kN · kN·m</span></div></section>
  <section id="numbers" class="answer"><div class="minor">截面内力 <button id="jumpKeys">关键点表 ${icon('chevron',13)}</button></div></section>
  <section id="maxima" class="answer"><div class="minor">极值与刚度</div></section>
  <details id="narrowPlots" class="answer"><summary>图表标记与导出</summary><label><input type="checkbox" id="narrowKeys" checked> 标记关键点</label><button id="copySVG">SVG</button><button id="copyCSV">CSV</button></details>
  <section id="method" class="answer">
   <div class="minor">截面法 <button id="showRx">查看反力</button></div>
   <div id="studyFields"></div><div class="key-walk" id="walk"></div><div id="studyBody"></div>
  </section>
  <section id="keys" class="answer"><div class="minor">关键截面 <span>左 / 右极限</span></div><p>沿梁从左向右，点击坐标定位截面。数值表可左右滑动。</p><div id="keyList" class="gb-keypoints"></div></section>
  <details id="theory"><summary>计算原理与适用条件</summary></details>
  <section id="lock">${icon('edit',22)}<h3>正在自主练习</h3><p>请回到模型填写答案，提交后可自行选择查看完整过程。</p><button id="backPractice">返回作答</button></section>
 </div>
 </aside>
</div>
<div id="pages">${[['model','beam','模型'],['edit','edit','参数'],['results','results','结果'],['method','learn','推导']].map(([k,i,s])=>`<button data-page-to="${k}">${icon(i)}${s}</button>`).join('')}</div>`);
const move=(dest,...nodes)=>$(dest).append(...nodes.map(n=>typeof n==='string'?$(n):n));
move('exampleHolder','gbExamples');$('gbExamples').setAttribute('aria-label','经典模型');
move('drawingTools',scale);move('stage','gbSketch');move('tips','gbInstruction');move('solverState','gbStatus');
move('scrubber','gbProbePosition','gbProbe');move('markings',q('.gb-keybar label'));move('exports','gbSVG','gbCSV');
move('exercise','gbPractice');move('place','gbPlacement');move('paletteBody','gbPalette');
move('props',grid);move('modelNote',paramHint);move('componentEdit','gbEditor');
move('partList','gbComponents');one('#partList>.minor').append($('gbClear'));
move('reactions','gbReactions','gbEquilibrium');move('numbers','gbProbeValues');move('maxima','gbMetrics','gbResultNote');
move('studyFields',fields);move('studyBody','gbSectionMethod');move('keyList','gbKeyPoints');move('theory',theory);
beam.insertBefore($('gbReplacementNotice'),$('studio'));
const mobileAlert=document.createElement('div');
mobileAlert.id='editAlert';mobileAlert.setAttribute('role','status');
beam.insertBefore(mobileAlert,$('studio'));
const updateAlert=()=>{mobileAlert.textContent=$('gbStatus').classList.contains('gb-error')?$('gbStatus').textContent:''};
new MutationObserver(updateAlert).observe($('gbStatus'),{childList:true,attributes:true});
const plotTitles=[['N','轴力','kN'],['V','剪力','kN'],['M','弯矩','kN·m'],['w','挠度','mm']];
figures.forEach((f,i)=>{
 const [k,label,unit]=plotTitles[i], title=one('h3',f), desc=one('small',title)?.textContent||'';
 title.innerHTML=`<span><i>${k}</i> ${label}图 <small>${unit}</small></span><em>${desc}</em><output id="value${k}"></output>`;
 f.dataset.chart=k;move('plots',f);
});
hideOld(old);
$('narrowKeys').onchange=()=>{$('gbShowKeys').checked=$('narrowKeys').checked;redraw()};
$('gbShowKeys').addEventListener('change',()=>{$('narrowKeys').checked=$('gbShowKeys').checked});
for(const ext of ['CSV','SVG']){
 const original=$('gb'+ext), proxy=$('copy'+ext);
 proxy.onclick=()=>original.click();
 new MutationObserver(()=>{proxy.disabled=original.disabled}).observe(original,{attributes:true,attributeFilter:['disabled']});
}
$('gbShowDeform').parentElement.lastChild.textContent='变形';
$('gbShowKeys').parentElement.lastChild.textContent='关键点';
$('gbInstruction').textContent='拖动构件调整位置，点击图形移动探针';
$('gbSketch').setAttribute('preserveAspectRatio','xMidYMid meet');
const tokens=['equations','segments'], folding={equations:true,segments:true};
function fitCut(){
 const svg=one('#gbSectionMethod svg');
 if(!svg||svg.clientWidth===0)return;
 const bbox=svg.getBBox();
 const w=Math.max(bbox.width+26,255);
 svg.setAttribute('viewBox',[bbox.x-(w-bbox.width)/2,bbox.y-11,w,bbox.height+22].join(' '));
}
function foldDerivation(){
 const box=$('gbSectionMethod');
 if(!one('svg',box))return;
 const opened=tokens.map(k=>folding[k]);
 const cut=one('svg',box);
 cut.tabIndex=0;cut.setAttribute('role','button');cut.setAttribute('aria-label','放大自由体图');
 cut.onclick=()=>{const zoom=cut.cloneNode(true);zoom.removeAttribute('role');zoom.removeAttribute('tabindex');zoom.setAttribute('aria-label','自由体图');$('explainBody').innerHTML='<h2>截面自由体图</h2>'; $('explainBody').append(zoom,box.firstElementChild.cloneNode(true));$('explain').showModal()};
 cut.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();cut.onclick()}};
 fitCut();
 const nodes=[...box.children];
 const group=(k,title,children)=>{
  if(!children.length)return;
  const el=document.createElement('details');el.id=k;el.open=opened[tokens.indexOf(k)];
  el.ontoggle=()=>{if(el.isConnected)folding[k]=el.open};
  el.innerHTML=`<summary>${title}</summary>`;box.append(el);el.append(...children);
 };
 group('equations','截面平衡方程',nodes.slice(2).filter(el=>!el.matches('.gb-polynomial,.gb-hint')));
 group('segments','分段内力函数',nodes.filter(el=>el.matches('.gb-polynomial,.gb-hint')));
}
const fold=new MutationObserver(()=>{if(!one('details',$('gbSectionMethod')))foldDerivation()});
fold.observe($('gbSectionMethod'),{childList:true});
let lastParts='',tab='edit',page='model',timer=0,layoutFrame=0;
function redraw(){
 cancelAnimationFrame(layoutFrame);
 layoutFrame=requestAnimationFrame(()=>{if(activeModule()==='general'){refreshDrawing();fitCut()}});
}
function sync(){
 walk($('walk'),beamState(),setProbe,practice());
 const {view,model,probeX,solution,selected}=beamState();
 const p=view?.issue?null:view?.inspect(probeX);
 $('gbProbe').style.setProperty('--progress',(100*probeX/model.L)+'%');
 for(const [k,label,u] of plotTitles){
  const v=p&&!practice()?formatLimits(p,k,k==='w'?1000:1):'—';
  $('value'+k).textContent=v==='—'||v==='未计算'?v:v+' '+u;
 }
 $('partCount').textContent=String(model.components.length);
 const parts=$('gbComponents').innerHTML;
 if(parts!==lastParts){
  lastParts=parts;
  $('parts').replaceChildren(...all('#gbComponents button').map((b,i)=>{
   const a=b.cloneNode(true);a.onclick=()=>{if(drawer)navigation(false);if(scene()==='teach')setScene(lastScene);all('#gbComponents button')[i]?.click()};return a;
  }));
 }
 $('componentEdit').hidden=selected===null;
 $('plots').classList.toggle('noDeflect',solution?.analysis==='statics');
 $('plotsSwitch').lastElementChild.textContent=solution?.analysis==='statics'?'轴力':'轴力 / 挠度';
 $('scrubber').title='点击任意图或移动滑块调整截面坐标';
 $('back').disabled=$('gbUndo').disabled;$('forward').disabled=$('gbRedo').disabled;
 $('exports').hidden=practice();
}
beam.addEventListener('beamresults',sync);
new MutationObserver(sync).observe($('gbComponents'),{childList:true});
for(const id of ['gbUndo','gbRedo'])new MutationObserver(sync).observe($(id),{attributes:true,attributeFilter:['disabled']});
for(const [id,original] of [['back','gbUndo'],['forward','gbRedo']])$(id).onclick=()=>$(original).click();
$('ioBtn').setAttribute('aria-label','导入导出');
$('ioBtn').title='模型导入导出';
$('training').setAttribute('aria-label','自主练习');
$('ioBtn').onclick=()=>openExchange('exchange');
new ResizeObserver(redraw).observe($('plots'));
function pressed(selector,key,value){
 all(selector).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===value)));
}
function plotMode(value){
 beam.dataset.plots=value;pressed('[data-plot]','plot',value);redraw();
}
all('[data-plot]').forEach(b=>b.onclick=()=>plotMode(b.dataset.plot));plotMode('vm');
function mobile(next){
 page=next;beam.dataset.page=page;
 pressed('[data-page-to]','pageTo',next);
 $('paper').scrollTop=0;redraw();
}
all('[data-page-to]').forEach(b=>b.onclick=()=>{
 const n=b.dataset.pageTo;
 if(n!=='model')showTab(n);
 mobile(n);
});
function updateInspector(){
 beam.dataset.tab=tab;
 beam.dataset.inspector=inspector&&scene()!=='teach'?'show':'hide';
 $('toggleSide').setAttribute('aria-pressed',String(inspector));
 pressed('[data-tab]','tab',tab==='keys'?'results':tab);
 redraw();
}
function showTab(next){
 tab=next;inspector=true;beam.classList.remove('adding','listOpen');
 if(small())mobile(next==='keys'?'results':next);
 updateInspector();$('insScroll').scrollTop=0;
}
function focusPart(){requestAnimationFrame(()=>$('componentEdit').scrollIntoView({block:'nearest'}))}
all('[data-tab]').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
$('jumpKeys').onclick=()=>showTab('keys');
$('showRx').onclick=()=>showTab('results');
$('toggleSide').onclick=()=>{inspector=!inspector;updateInspector()};
$('addPart').onclick=()=>{
 if(beam.classList.contains('adding'))return $('closePalette').click();
 showTab('edit');beam.classList.add('adding');$('insScroll').scrollTop=0;
};
$('closePalette').onclick=()=>{$('gbCancelPlace')?.click();beam.classList.remove('adding')};
$('partsBtn').onclick=()=>{beam.classList.toggle('listOpen');if(beam.classList.contains('listOpen'))$('partList').scrollIntoView({block:'start'})};
$('closeParts').onclick=()=>showTab('edit');
$('gbComponents').addEventListener('click',()=>{showTab('edit');focusPart()});
$('gbPalette').addEventListener('click',e=>{if(e.target.closest('[data-tool]')){$('insScroll').scrollTop=0;if(beamState().tool&&small())mobile('model')}});
new MutationObserver(()=>{
 if(!beam.dataset.tool&&beam.classList.contains('adding')){beam.classList.remove('adding');if(!small())focusPart()}
}).observe(beam,{attributes:true,attributeFilter:['data-tool']});
beam.addEventListener('pickpart',()=>{if(!small()&&scene()!=='teach'){showTab('edit');focusPart()}});
$('gbKeyPoints').addEventListener('click',e=>{if(e.target.closest('[data-x]')&&small())mobile('model')});

function practiceUI(){
 $('training').innerHTML=icon('edit',16)+`<span>${practice()?'退出练习':'自主练习'}</span>`;
 $('training').setAttribute('aria-label',practice()?'退出练习':'自主练习');
 $('training').setAttribute('aria-pressed',String(practice()));
 move(practice()?'practiceFields':'studyFields',fields);
 if(practice()){showTab('edit');mobile('model')}
 sync();redraw();
}
function togglePractice(){
 stopScan();$('gbLearningMode').value=practice()?'process':'practice';
 $('gbLearningMode').dispatchEvent(new Event('change'));practiceUI();
}
$('training').onclick=togglePractice;
$('diagramStart').onclick=()=>{stopScan();openDiagrams()};
$('backPractice').onclick=()=>mobile('model');
$('gbRevealAnswer').addEventListener('click',()=>{practiceUI();setScene('learn');showTab('method')});
function stopScan(){clearInterval(timer);timer=0;$('sweep').innerHTML=icon('play',15)+'扫描截面'}
$('sweep').onclick=()=>{
 if(timer)return stopScan();
 let {probeX,model}=beamState();
 const x=probeX>=model.L?0:probeX, t=performance.now();
 $('sweep').innerHTML=icon('pause',15)+'暂停扫描';
 timer=setInterval(()=>{const L=beamState().model.L,at=x+(performance.now()-t)/16000*L;setProbe(Math.min(L,Math.round(at*1000)/1000));if(at>=L)stopScan()},80);
};
$('rewind').onclick=()=>{stopScan();setProbe(0)};
for(const id of ['gbProbe','gbSketch','plots','gbExamples'])$(id).addEventListener('pointerdown',stopScan);
let lastScene='quick';
$('returnEdit').onclick=()=>setScene(lastScene);
function route(){
 const url=new URL(location.href);
 url.searchParams.delete('layout');
 if(activeModule()==='general')url.searchParams.delete('module');else url.searchParams.set('module',activeModule());
 url.searchParams.set('scene',scene());
 history.replaceState(null,'',url);
}
function updateShell(){
 pressed('[data-scene-to]','sceneTo',scene());
 navigation(floating()?false:pinned);
 updateInspector();route();
 updateLab();
}
function setScene(s){
 if(s===scene())return;
 if(scene()!=='teach')lastScene=scene();
 stopScan();body.dataset.scene=s;
 if(activeModule()==='general'){
  if(s!=='teach')showTab(beamState().tool?'edit':s==='learn'&&!practice()?'method':'edit');
  if(beamState().tool)beam.classList.add('adding');
  if(s!=='learn'||practice())mobile('model');
 }
 updateShell();
}
all('[data-scene-to]').forEach(b=>b.onclick=()=>setScene(b.dataset.sceneTo));
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{setScene(scene()==='teach'?lastScene:'teach')}
};
document.addEventListener('fullscreenchange',()=>{$('full').innerHTML=icon(document.fullscreenElement?'collapse':'expand');$('full').title=document.fullscreenElement?'退出全屏':'全屏展示'});
function moduleChanged(){
 const id=currentExperiment();
 const returning=activeModule()!=='general'&&id==='general';
 body.dataset.module=id;stopScan();$('advancedStress').classList.toggle('hidden',id!=='combined');
 if(returning){
  if(scene()==='learn'&&!practice()&&!beamState().tool)showTab('method');
  else if(small()||scene()==='teach')mobile('model');
 }
 const current=groups.findIndex(([,title,items])=>Object.hasOwn(items,id));
 $('moduleName').textContent=groups[current]?.[2][id]||$('title').textContent;
 groups.forEach((_,i)=>$('group'+i).open=i===current);
 all('[data-go]').forEach(b=>b.setAttribute('aria-current',b.dataset.go===id?'page':'false'));
 one('main').scrollTop=0;
 updateShell();
}
document.addEventListener('lab:module',moduleChanged);
function resizeHandle(id,variable,direction,min,max){
 const h=$(id), target=direction===1?$('directory'):$('inspector');
 let start=0,width=0;
 function size(n){
  const value=Math.round(Math.max(min,Math.min(n,max())));
  body.style.setProperty(variable,value+'px');h.setAttribute('aria-valuenow',value);
 }
 if(Number.isFinite(prefs[variable]))size(prefs[variable]);
 const commit=()=>{prefs[variable]=parseFloat(body.style.getPropertyValue(variable))||target.offsetWidth;saveLayout()};
 h.setAttribute('aria-valuemin',min);
 const watch=new ResizeObserver(()=>{if(target.offsetWidth){h.setAttribute('aria-valuenow',target.offsetWidth);h.setAttribute('aria-valuemax',max())}});
 watch.observe(target);
 h.onpointerdown=e=>{start=e.clientX;width=target.offsetWidth;h.setPointerCapture(e.pointerId);body.classList.add('sizing')};
 h.onpointermove=e=>{if(h.hasPointerCapture(e.pointerId))size(width+direction*(e.clientX-start))};
 h.onlostpointercapture=()=>{body.classList.remove('sizing');commit()};
 h.ondblclick=()=>{body.style.removeProperty(variable);delete prefs[variable];saveLayout()};
 h.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){size(target.offsetWidth+(e.key==='ArrowLeft'?-1:1)*direction*12);commit();e.preventDefault()}};
}
resizeHandle('leftGrip','--rail',1,184,()=>290);
resizeHandle('grip','--inspect',-1,288,()=>Math.min(600,one('main').offsetWidth-445));
window.addEventListener('resize',()=>{navigation(floating()?drawer:pinned);redraw()});
beam.dataset.learning='process';
mountLab();
mobile('model');showTab(scene()==='learn'?'method':'edit');
if(scene()!=='learn'||small()&&scene()==='teach')mobile('model');
sync();moduleChanged();
if(param.has('module'))activate(param.get('module'));
const entry=param.get('import');
if(['ai','file','paste','library'].includes(entry)){
 const url=new URL(location.href);url.searchParams.delete('import');history.replaceState(null,'',url);
 openExchange(({file:'local',library:'examples'})[entry]||entry);
}

if(param.get('tool')==='diagrams')go('diagrams');

document.addEventListener('click',ev=>{
 if(ev.target.closest('#advancedSection'))go('sectionLab');
 if(ev.target.closest('#advancedStress'))go('biaxial');
});
if(param.get('tool')==='section')go('sectionLab');
if(param.get('tool')==='stress')go('biaxial');
