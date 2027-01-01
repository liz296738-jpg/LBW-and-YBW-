// Only the presentation changes. Keep the original controls, canvases, subscriptions
// and experiment state alive across layouts, scene changes and viewport resizes.
const $=id=>document.getElementById(id);
const prompts={
 tension:'在弹性段，标距加倍时，同一应变下的伸长量如何变化？',
 compression:'对比压缩应变与横向应变的符号，再观察端面的约束作用。',
 shear:'保持总剪力相同，比较单剪与双剪的平均剪应力。',
 torsion:'从 +x 端看向原点，反转扭矩后标线转向如何变化？',
 bending:'移动集中力，比较最大弯矩和最大挠度所在的位置。',
 buckling:'保持杆长和直径不变，比较不同端部约束的临界力。',
 combined:'选择截面上缘、下缘和圆心，比较主应力与强度判据。'
};
let lab,special,watcher,previousModule;
const remembered=new Map();
function tabs(host,options,fallback,key,show){
 let bar=host.querySelector(':scope > .lab-switch');
 if(!bar){
  bar=document.createElement('div');bar.className='lab-switch';
  bar.setAttribute('role','group');bar.setAttribute('aria-label','选择工作区内容');
  host.prepend(bar);
 }
 const select=page=>{
  host.dataset.page=page;
  for(const b of bar.children)b.setAttribute('aria-pressed',String(b.dataset.page===page));
  show(page);
 };
 if(bar.dataset.key!==key){
  bar.dataset.key=key;
  bar.replaceChildren(...options.map(([page,label])=>{
   const b=document.createElement('button');b.type='button';b.dataset.page=page;b.textContent=label;
   b.addEventListener('click',()=>{remembered.set(key,page);select(page);});
   return b;
  }));
 }
 bar.hidden=!options.length;
 select(remembered.get(key)??fallback);
}
function labLayout({scene,module},width){
 const mode=width<755?'phone':scene!=='teach'&&width>=1100?'wide':'pair';
 lab.dataset.desk=mode;
 lab.style.gridTemplateColumns=tracks[mode]||'';
 const phone=mode==='phone',wide=mode==='wide';
 const heading=lab.querySelector('.viewer h2');
 const label=phone?$('title').textContent:'三维实验台';
 if(heading.textContent!==label)heading.textContent=label;
 const options=[];
 if(phone)options.push(['model','模型'],['readout','结果']);
 if(!wide)options.push(['plot',phone?'图表':'响应图表']);
 options.push(['params',phone?'参数':'实验参数'],['theory',phone?'原理':'计算原理']);
 if(module==='bending')options.push(['section',phone?'截面':'截面性质']);
 const def=phone?'model':scene==='learn'?'theory':wide?'params':'plot';
 tabs(lab,options,def,[module,scene,mode].join('/'),page=>{
  const visible={model:!phone||page==='model',readout:!phone||page==='readout',
   plot:wide||page==='plot',params:page==='params',theory:page==='theory',section:page==='section'};
  for(const node of lab.querySelectorAll('[data-lab-panel]')){
   node.classList.toggle('lab-inactive',!visible[node.dataset.labPanel]);
  }
 });
 const question=lab.querySelector('.lab-question');
 question.hidden=scene!=='learn';
 question.textContent=prompts[module]??'';
}
function specialLayout({scene,module},width){
 const grid=special.querySelector('.special-grid');
 if(!grid)return;
 // Keep angle control alongside the diagrams, including on the narrow drawing
 // page. Use the original slider and the exact input value, without rounding.
 const slider=$('ssSlider');
 if(module==='mohr'&&slider&&!slider.closest('.lab-angle')){
  const field=slider.parentElement,output=document.createElement('output');
  field.classList.add('lab-angle');field.append(output);output.htmlFor.add('ssA','ssSlider');
  $('ssCircle').after(field);
  const showAngle=()=>{output.textContent=$('ssA').value===''?'—':$('ssA').value+'°';};
  slider.addEventListener('input',showAngle);$('ssA').addEventListener('input',showAngle);showAngle();
 }
 const mode=width<725?'phone':width>=990&&scene!=='teach'?'wide':'pair';
 special.dataset.desk=mode;
 const items=mode==='wide'?[]:[['input',module==='section'?'截面尺寸':'应力输入'],['results','计算结果']];
 if(mode==='phone')items.unshift(['drawing',module==='section'?'截面图':'莫尔圆']);
 const def=mode==='phone'?'drawing':scene==='teach'?'results':'input';
 tabs(special,items,def,[module,scene,mode].join('/'),page=>{
  const [entry,plot,results]=grid.children;
  entry.classList.toggle('lab-inactive',mode!=='wide'&&page!=='input');
  plot.classList.toggle('lab-inactive',mode==='phone'&&page!=='drawing');
  results.classList.toggle('lab-inactive',mode!=='wide'&&page!=='results');
 });
}
export function updateLab(){
 if(!lab)return;
 const state=document.body.dataset;
 if(state.module==='general'){previousModule='general';return;}
 const standalone=['mohr','section'].includes(state.module);
 const host=standalone?special:lab;
 if(!host.clientWidth)return;
 const style=getComputedStyle(host);
 const width=host.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
 (standalone?specialLayout:labLayout)(state,width);
 if(previousModule!==state.module){
  for(const pane of host.querySelectorAll('.panel,.data-column'))pane.scrollTop=0;
  previousModule=state.module;
 }
}
export function mountLab(){
 if(lab)return;
 lab=document.querySelector('main .workspace');special=$('specialTools');
 // The section inspector belongs to the editing rail; the diagram remains the
 // original one watched by app.mjs. Move it once, never during a page switch.
 lab.querySelector('.settings-column').append($('sectionInfo'));
 lab.querySelector('.parameters h2').textContent='试件与材料';
 lab.querySelector('.principle h2').textContent='公式与适用条件';
 const note=$('materialAssumption'),fold=document.createElement('details');
 fold.className='lab-assumption';
 const summary=document.createElement('summary');summary.textContent='材料参数说明';
 note.before(fold);fold.append(summary,note);
 for(const [key,selector] of Object.entries({model:'.model-column',plot:'.chart-panel',readout:'.results',
  theory:'.principle',params:'.parameters',section:'#sectionInfo'})){
  lab.querySelector(selector).dataset.labPanel=key;
 }
 const head=lab.querySelector('.viewer > .panel-head');
 const question=document.createElement('div');question.className='lab-question';question.hidden=true;
 head.after(question);
 const phase=document.createElement('span');phase.className='lab-phase';
 head.insertBefore(phase,$('resetView'));
 const sync=()=>{
  const status=$('status'),text=status.textContent.trim();
  if(phase.textContent!==text)phase.textContent=text;
  phase.classList.toggle('warn',status.classList.contains('warn'));
 };
 new MutationObserver(sync).observe($('status'),{childList:true,attributes:true});sync();
 // Start in one click during lectures, without silently changing the mode on entry.
 const run=document.createElement('button');run.id='labRun';run.type='button';
 run.className='primary';run.textContent='▶ 开始加载';
 run.addEventListener('click',()=>{$('autoMode').click();$('play').click();});
 $('manualActions').prepend(run);
 const availability=()=>{run.disabled=$('play').disabled;};
 new MutationObserver(availability).observe($('play'),{attributes:true,attributeFilter:['disabled']});availability();
 // Keep the formula disclosure independent of panel navigation.
 $('principleToggle').onclick=()=>{
  const body=$('principleBody'),toggle=$('principleToggle');
  body.hidden=!body.hidden;toggle.textContent=body.hidden?'展开':'收起';
  toggle.setAttribute('aria-expanded',String(!body.hidden));
 };
 // The compact workspace opens on the model. Directory shortcuts to stress or
 // strength results should also reveal the corresponding page before focusing it.
 for(const link of document.querySelectorAll('[data-go="critical"],[data-go="strength"]')){
  link.addEventListener('click',()=>queueMicrotask(()=>{
   if(document.body.dataset.module==='combined')lab.querySelector('.lab-switch [data-page="readout"]')?.click();
  }));
 }
 bindLabHandles();
 watcher=new ResizeObserver(updateLab);
 watcher.observe(lab);watcher.observe(special);
 new MutationObserver(updateLab).observe(special,{childList:true});
 updateLab();
}
// Allow the two- and three-column layouts to have independent proportions.
// Fractional tracks still adapt when the user opens or closes the directory.
const tracks={};
function bindLabHandles(){
 const widths=()=>getComputedStyle(lab).gridTemplateColumns.split(' ').map(parseFloat);
 const reset=()=>{delete tracks[lab.dataset.desk];lab.style.gridTemplateColumns=''};
 document.addEventListener('lab:resetLayout',()=>{delete tracks.pair;delete tracks.wide;reset()});
 [document.getElementById('splitFirst'),document.getElementById('splitSecond')].forEach((handle,i)=>{
  let start,initial;
  function adjust(values,delta){
   const mode=lab.dataset.desk,mins=mode==='wide'?[466,330,268]:[396,330];
   if(values.length!==mins.length||i+1>=mins.length)return;
   const dx=Math.max(mins[i]-values[i],Math.min(delta,values[i+1]-mins[i+1]));
   const next=values.slice();next[i]+=dx;next[i+1]-=dx;
   tracks[mode]=next.map((v,j)=>'minmax('+mins[j]+'px,'+Math.round(v)+'fr)').join(' ');
   lab.style.gridTemplateColumns=tracks[mode];
   handle.setAttribute('aria-valuenow',Math.round(next[i]));
  }
  handle.onpointerdown=e=>{
   initial=widths();start=e.clientX;handle.setPointerCapture(e.pointerId);
   document.body.classList.add('sizing');
  };
  handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId))adjust(initial,e.clientX-start)};
  handle.onlostpointercapture=()=>document.body.classList.remove('sizing');
  handle.ondblclick=reset;
  handle.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();adjust(widths(),e.key==='ArrowLeft'?-12:12)}};
 });
}
