import {balanceSteps} from './key-walk.mjs';
import {plot,sketchStyle} from './beam-plots.mjs';
import {exchangeHTML} from './exchange-view.mjs';
import {decodeImport,inspectDraft} from './import-review.mjs';
import {mountVisionPanel} from './deepseek-vision-ui.mjs';
import {normalizeBeamModel,encodeMDL,encodeBeamJSON,encodeDraftMDL,encodeDraftJSON,AI_MDL_PROMPT} from './beam-model.mjs';
import {componentTypes,beamExamples,exampleBeam,solveGeneralBeam,placeBeamComponent,supportDirection,isDistributed,beamSpanTooShort,beamSegmentAt} from './general-beam.mjs';
import {solveBeamForAvailableData} from './beam-statics.mjs';
import {cutFreeBody} from './beam-teaching.mjs';
import {formatNumber as fmt} from './numbers.mjs';
import {beamDisplay,formatLimits,gradeBeamAnswer,beamCSV,actions,unitOf} from './beam-precision.mjs';
const byId=id=>document.getElementById(id);
let view=null;
const round=v=>Number(v.toPrecision(14));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const symbols={fixed:'▌',pin:'△',roller:'△',link:'○—○',guide:'▥',hinge:'○',point:'↓',udl:'⇊',linear:'⟋',couple:'↺'};
const isDirectional=k=>componentTypes[k]?.directional;
const description=k=>componentTypes[k]?.description??'';
const angleHint=k=>k==='link'?'杆轴与 +x 夹角：0° 水平，90° 竖直；沿杆轴传力。':'法向反力与 +x 夹角：90° 为水平滚动面，0° 为竖直滚动面。';
const supportHelp=k=>description(k)?'<p class="gb-constraint-help">'+description(k)+(isDirectional(k)?' '+angleHint(k):'')+'</p>':'';
const angleInput=(id,k,value=90)=>isDirectional(k)?input(id,k==='link'?'杆轴方向 α (°)':'法向方向 α (°)',value,0,180,1):'';
function paletteIcon(k){
 const shapes={
  fixed:'<path d="M5 3V25M5 5l-4 4m4 1-4 4m4 1-4 4m4 1-4 4M5 13h28"/>',
  pin:'<path d="M2 7h32M18 7l-8 14h16zM6 22h24m-21 0-3 4m10-4-3 4m10-4-3 4m10-4-3 4"/><circle cx="18" cy="7" r="2.6" fill="white"/>',
  roller:'<path d="M2 5h32M18 5l-7 12h14zM6 23h24"/><g fill="white"><circle cx="18" cy="5" r="2.6"/><circle cx="13" cy="20" r="2.6"/><circle cx="23" cy="20" r="2.6"/></g>',
  hinge:'<path d="M2 13h12m8 0h12"/><circle cx="18" cy="13" r="4" fill="white"/>',
  link:'<path d="M7 13h22"/><circle cx="7" cy="13" r="4" fill="white"/><circle cx="29" cy="13" r="4" fill="white"/>',
  guide:'<path d="M2 13h32M13 7h10v12H13zM5 4h26M5 22h26"/><g fill="white"><circle cx="15" cy="5.5" r="1.5"/><circle cx="21" cy="5.5" r="1.5"/><circle cx="15" cy="20.5" r="1.5"/><circle cx="21" cy="20.5" r="1.5"/></g>'
 };
 return shapes[k]?'<svg class="gb-symbol" viewBox="0 0 36 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">'+shapes[k]+'</svg>':symbols[k];
}
let model=exampleBeam('triangular'),selected=3,nextId=4,tool=null,firstPoint=null,probeX=3,solution=null,solveError='',drag=null,initialized=false,showDeform=true,scaleMode='auto';
let wrap,xform,layoutWidth=700,showProbe=true;
const undoStack=[],redoStack=[];
const cloneModel=m=>JSON.parse(JSON.stringify(m));
function historyState(){if(byId('gbUndo')){byId('gbUndo').disabled=!undoStack.length;byId('gbRedo').disabled=!redoStack.length;}}
function remember(m=model){undoStack.push(cloneModel(m));if(undoStack.length>50)undoStack.shift();redoStack.length=0;historyState();}
function applyModel(m){document.dispatchEvent(new Event('lab:beam-replaced'));replacementNotice();model=cloneModel(m);selected=model.components.at(-1)?.id??null;nextId=Math.max(0,...model.components.map(c=>c.id))+1;probeX=clamp(probeX,0,model.L);tool=null;firstPoint=null;byId('gbExamples').value='';syncModelFields();placementUI();renderList();editor();calculate();historyState();}
function traverseHistory(from,to){if(!from.length)return;to.push(cloneModel(model));applyModel(from.pop());}

const accent='#087e73',loadColor='#bb6a32',supportColor='#375b6d',ink='#243f4e',muted='#6c8089';
const ui=()=>byId('generalBeam');
const input=(id,label,value,min,max,step='any')=>'<label class="gb-field" for="'+id+'"><span>'+label+'</span><input id="'+id+'" type="number" value="'+(value??'')+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
function setStatus(text,error=false){const el=byId('gbStatus');el.textContent=text;el.classList.toggle('gb-error',error)}
function replacementNotice(replaced=[],part=null,preview=false){
 const el=byId('gbReplacementNotice');if(!el)return;
 el.classList.toggle('hidden',!replaced.length);
 el.textContent=replaced.length?(preview?'松开后将':'已')+'在 x = '+fmt(part.x)+' m '+(preview?'用':'将')+(preview?componentTypes[part.kind].name:replaced.map(c=>componentTypes[c.kind].name).join('、'))+(preview?'替换 '+replaced.map(c=>componentTypes[c.kind].name).join('、'):'替换为 '+componentTypes[part.kind].name)+'；其他构件及载荷保留。':'';
}
function stateHeader(){
 const chosen=tool?componentTypes[tool].name:'';ui().dataset.tool=tool||'';
 byId('gbInstruction').textContent=tool?(isDistributed(tool)?(firstPoint===null?'点击梁上分布荷载的起点，再选择终点。':'已选择起点 '+fmt(firstPoint)+' m；点击终点。'):'点击梁上的位置放置'+chosen+'，或输入精确坐标。'+(componentTypes[tool]?.category==='support'?' 重合时替换原支座。':'')):'选择构件，再点击梁；拖动已有构件可改变位置。';
 byId('gbPalette').querySelectorAll('button').forEach(b=>{const active=b.dataset.tool===tool;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 byId('gbPlacement').classList.toggle('hidden',!tool);
}
function placementUI(){
 const box=byId('gbPlacement');
 if(!tool){box.innerHTML='';stateHeader();return}
 const t=componentTypes[tool],x=firstPoint??round(model.L/2),isUDL=isDistributed(tool),a=isUDL?(firstPoint??round(model.L*.25)):x,b=isUDL?round(Math.min(model.L,Math.max(a+.001,a+model.L*.3))):0;
 box.innerHTML='<div class="gb-placement-label">放置 '+t.name+'</div><div class="gb-field-grid">'+input('gbPlaceX',isUDL?'起点 x (m)':'位置 x (m)',a,0,model.L)+(isUDL?input('gbPlaceEnd','终点 x (m)',b,0,model.L):'')+angleInput('gbPlaceAngle',tool)+(t.unit?input('gbPlaceValue',tool==='point'?'向下分量 Pᵧ (kN)':tool==='linear'?'起点 q₀ (kN/m)':'大小 ('+t.unit+')',tool==='linear'?0:isDistributed(tool)?3:10,-1e6,1e6):'')+(tool==='point'?input('gbPlaceFx','水平 Fₓ (kN)',0,-1e6,1e6):'')+(tool==='linear'?input('gbPlaceEndValue','终点 q₁ (kN/m)',6,-1e6,1e6):'')+'</div>'+supportHelp(tool)+(t.unit?'<p class="gb-hint">'+(tool==='couple'?'正值逆时针，负值顺时针。':tool==='point'?'Pᵧ 正值向下，Fₓ 正值向右。':'正值向下，负值向上。')+'</p>':'')+'<div class="gb-inline-actions"><button type="button" id="gbCancelPlace">取消</button><button type="button" class="primary" id="gbAddExact">添加构件</button></div>';
 byId('gbCancelPlace').onclick=()=>{tool=null;firstPoint=null;placementUI();draw()};
 byId('gbAddExact').onclick=()=>{const x=readNum('gbPlaceX'),end=isUDL?readNum('gbPlaceEnd'):null,params=placementValues();if(x===null||isUDL&&end===null||!params)return;addComponent(tool,x,end,...params)};
 stateHeader();
}
function readNum(id){
 const el=byId(id);if(!el||el.value.trim()===''||!Number.isFinite(+el.value)||+el.value<+el.min||+el.value>+el.max){if(el){el.focus();el.reportValidity()}setStatus('请在输入范围内填写有效数值。',true);return null}return +el.value;
}
function placementValues(){
 const t=componentTypes[tool],value=t.unit?readNum('gbPlaceValue'):0,angle=isDirectional(tool)?readNum('gbPlaceAngle'):90,fx=tool==='point'?readNum('gbPlaceFx'):0,endValue=tool==='linear'?readNum('gbPlaceEndValue'):0;
 return [value,angle,fx,endValue].some(v=>v===null)?null:[value,angle,fx,endValue];
}
function addComponent(kind,x,end,value,angle=null,fx=0,endValue=0){
 if(isDistributed(kind)&&beamSpanTooShort(x,end,model.L)){setStatus('分布荷载终点须在起点之后至少 1 mm。',true);return}
 const id=nextId,c={id,kind,x};
 if(isDistributed(kind))c.end=end;if(componentTypes[kind].unit)c.value=value;if(isDirectional(kind))c.angle=angle??90;if(kind==='point')c.fx=fx;if(kind==='linear')c.endValue=endValue;
 const placed=placeBeamComponent(model.components,c,model.L);
 if(placed.components.length>40){setStatus('最多 40 个构件或荷载。',true);return;}
 remember();nextId++;model.components=placed.components;replacementNotice(placed.replaced,c);byId('gbExamples').value='';selected=id;tool=null;firstPoint=null;placementUI();renderList();editor();calculate();
}
function label(c){return isDistributed(c)?fmt(c.x)+'–'+fmt(c.end)+' m · '+fmt(c.value)+(c.kind==='linear'?' → '+fmt(c.endValue):'')+' kN/m':fmt(c.x)+' m'+(isDirectional(c.kind)?' · '+fmt(c.angle===undefined?90:c.angle)+'°':'')+(c.kind==='point'?' · Pᵧ '+fmt(c.value)+' / Fₓ '+fmt(c.fx===undefined?0:c.fx)+' kN':componentTypes[c.kind].unit?' · '+fmt(c.value)+' '+componentTypes[c.kind].unit:'')}
function renderList(){
 const list=byId('gbComponents');
 byId('gbCount').textContent=model.components.length+' 个';
 list.innerHTML=model.components.length?model.components.map(c=>'<button type="button" class="gb-component '+(c.id===selected?'active':'')+'" data-id="'+c.id+'" aria-pressed="'+(c.id===selected)+'"><span class="gb-component-icon '+componentTypes[c.kind].category+'">'+paletteIcon(c.kind)+'</span><span class="gb-component-info"><strong>'+componentTypes[c.kind].name+' <small>#'+c.id+'</small></strong><span>'+label(c)+'</span></span><span class="gb-select-mark">'+(c.id===selected?'●':'')+'</span></button>').join(''):'<p class="gb-empty">尚未添加构件。先添加支座，再布置荷载。</p>';
 list.querySelectorAll('button').forEach(b=>b.onclick=()=>{selected=+b.dataset.id;tool=null;firstPoint=null;placementUI();renderList();editor();draw()});
}
function editor(){
 const c=model.components.find(c=>c.id===selected),box=byId('gbEditor');
 box.classList.toggle('hidden',!c);if(!c){box.innerHTML='';return}
 const t=componentTypes[c.kind];
 box.innerHTML='<div class="gb-edit-head"><strong>'+t.name+' #'+c.id+'</strong><button type="button" class="gb-danger" id="gbDelete">移除</button></div><div class="gb-field-grid">'+input('gbEditX',isDistributed(c)?'起点 x (m)':'位置 x (m)',c.x,0,model.L)+(isDistributed(c)?input('gbEditEnd','终点 x (m)',c.end,0,model.L):'')+angleInput('gbEditAngle',c.kind,c.angle??90)+(t.unit?input('gbEditValue',c.kind==='point'?'向下分量 Pᵧ (kN)':c.kind==='linear'?'起点 q₀ (kN/m)':'大小 ('+t.unit+')',c.value,-1e6,1e6):'')+(c.kind==='point'?input('gbEditFx','水平 Fₓ (kN)',c.fx??0,-1e6,1e6):'')+(c.kind==='linear'?input('gbEditEndValue','终点 q₁ (kN/m)',c.endValue,-1e6,1e6):'')+'</div>'+supportHelp(c.kind)+(t.unit?'<p class="gb-hint">'+(c.kind==='couple'?'正值为逆时针，负值为顺时针。':c.kind==='point'?'Pᵧ 正值向下，Fₓ 正值向右。':'正值向下，负值向上。')+'</p>':'');
 box.querySelectorAll('input').forEach(el=>el.onchange=()=>{
  const x=readNum('gbEditX'),end=isDistributed(c)?readNum('gbEditEnd'):null,val=t.unit?readNum('gbEditValue'):null;
  const angle=isDirectional(c.kind)?readNum('gbEditAngle'):90,fx=c.kind==='point'?readNum('gbEditFx'):0,endValue=c.kind==='linear'?readNum('gbEditEndValue'):0;if(x===null||isDistributed(c)&&end===null||t.unit&&val===null||[angle,fx,endValue].some(v=>v===null))return;
  if(isDistributed(c)&&beamSpanTooShort(x,end,model.L)){setStatus('分布荷载终点须在起点之后至少 1 mm。',true);return}
  byId('gbExamples').value='';const revised={...c,x};if(isDistributed(c))revised.end=end;if(t.unit)revised.value=val;if(isDirectional(c.kind))revised.angle=angle;if(c.kind==='point')revised.fx=fx;if(c.kind==='linear')revised.endValue=endValue;
  const placed=placeBeamComponent(model.components,revised,model.L);remember();model.components=placed.components;replacementNotice(placed.replaced,revised);renderList();editor();calculate();
 });
 byId('gbDelete').onclick=()=>{remember();replacementNotice();byId('gbExamples').value='';model.components=model.components.filter(item=>item.id!==selected);selected=null;renderList();editor();calculate()};
}
function syncModelFields(){
 byId('gbLength').value=model.L;byId('gbE').value=model.E??'';byId('gbI').value=model.I??'';byId('gbA').value=model.A??'';
 byId('gbProbe').max=model.L;byId('gbProbe').value=probeX;if(byId('gbProbeExact')){byId('gbProbeExact').max=model.L;byId('gbProbeExact').value=probeX;}
}
function clearComponents(){
 if(model.components.length)remember();
 applyModel({...model,components:[]});
}
function loadExample(id){document.dispatchEvent(new Event('lab:beam-replaced'));remember();replacementNotice();model=exampleBeam(id);selected=model.components.at(-1)?.id??null;nextId=model.components.length+1;probeX=model.L/2;tool=null;firstPoint=null;syncModelFields();placementUI();renderList();editor();calculate()}
function calculate(){
 document.dispatchEvent(new CustomEvent('lab:beam-section',{detail:{A:model.A,I:model.I}}));
 byId('gbAnswerStatus').textContent='';
 view=null;
 const examples=byId('gbExamples');
 showProbe=model.components.length>0;
 ui().toggleAttribute('data-empty',!showProbe);
 if(!model.components.length){
  examples.value='';
  solution=null;
  solveError='';
  setStatus('空梁 · 点击“添加构件”布置支座和荷载');
  draw();renderResults();drawDiagrams();
  return;
 }
 // Keep the empty-beam action selectable after an edit, import or undo.
 if(!examples.value)examples.value='current';
 try{solution=solveBeamForAvailableData(model);solveError='';setStatus(solution.analysis==='statics'?'静定平衡校验通过 · 未补齐刚度，只计算内力及反力':solution.smallDeflection?'静力平衡校验通过':'已求解 · 超出小变形建议范围',solution.smallDeflection===false)}
 catch(e){solution=null;solveError=e.message;setStatus(e.message,true)}
 if(solution){
  view=beamDisplay(model,solution);
  probeX=view.mapping.locate(probeX);
  byId('gbProbe').value=probeX;if(byId('gbProbeExact'))byId('gbProbeExact').value=probeX;
  if(view.issue){solveError=view.issue;solution=null;setStatus(solveError,true)}
 }
 draw();renderResults();drawDiagrams();
}
function renderResults(){
 queueMicrotask(()=>ui().dispatchEvent(new Event('beamresults')));
 const staticOnly=solution?.analysis==='statics';byId('gbDeflectionPanel').classList.toggle('hidden',!!staticOnly);byId('gbShowDeform').disabled=!!staticOnly;byId('gbScale').disabled=!!staticOnly;
 const box=byId('gbMetrics'),rx=byId('gbReactions'),details=byId('gbProbeValues');
 byId('gbAxialDiagram').classList.toggle('hidden',!solution);
 if(!solution){box.innerHTML='<p class="gb-empty" style="grid-column:1/-1">调整模型，待结构可计算后显示结果。</p>';rx.innerHTML='';details.innerHTML='';byId('gbEquilibrium').textContent='';byId('gbResultNote').textContent=solveError;byId('gbProbePosition').textContent='x = '+fmt(probeX,6)+' m';byId('gbCSV').disabled=true;byId('gbSVG').disabled=true;byId('gbKeyPoints').textContent='待结构求解';byId('gbSectionMethod').textContent='待结构求解';return}
 byId('gbCSV').disabled=byId('gbSVG').disabled=!!view.issue;
 const s=solution,ext=s.extrema;
 const data=[['最大 |V|',Math.abs(ext.V.V),'kN',ext.V.x],['最大 |M|',Math.abs(ext.M.M),'kN·m',ext.M.x],...(staticOnly?[]:[['最大 |w|',Math.abs(ext.w.w)*1000,'mm',ext.w.x],['抗弯刚度 EI',s.EI,'kN·m²',null]])];
 box.innerHTML=data.map(([name,v,unit,x])=>'<div class="gb-metric"><span>'+name+'</span><strong>'+fmt(view.unloaded&&x!==null?0:v)+' <small>'+unit+'</small></strong>'+(x!==null?'<span>x = '+fmt(x)+' m</span>':'')+'</div>').join('');
 rx.innerHTML=view.reactions.map(r=>'<div class="gb-reaction"><div><strong>'+componentTypes[r.kind].name+' #'+r.id+'</strong><span>x = '+fmt(r.x)+' m'+(isDirectional(r.kind)?' · '+fmt(r.angle)+'°':'')+'</span></div><div><strong>Rᵧ '+fmt(r.R)+' kN</strong><span>Rₓ '+fmt(r.Rx)+' kN</span>'+(['fixed','guide'].includes(r.kind)?'<span>M '+fmt(r.C)+' kN·m</span>':'')+(isDirectional(r.kind)?'<span>沿约束方向 '+fmt(r.S)+' kN</span>':'')+'</div></div>').join('');
 const r=view.inspect(probeX),pair=key=>formatLimits(r,key);
 details.innerHTML=('<div><span>N (kN)</span><strong>'+pair('N')+'</strong></div>')+'<div><span>V (kN)</span><strong>'+pair('V')+'</strong></div><div><span>M (kN·m)</span><strong>'+pair('M')+'</strong></div>'+(staticOnly?'':'<div><span>w (mm)</span><strong>'+fmt(r.left.w*1000,6)+'</strong></div>');
 for(const k of actions)if(r.jump[k])details.innerHTML+='<div><span>Δ'+k+' · 右减左 ('+unitOf(k)+')</span><strong>'+fmt(r.jump[k],6)+'</strong></div>';
 const exact=actions.map(k=>k+' ('+unitOf(k)+')　'+r.raw.left[k]+((r.jump[k]||r.raw.left[k]!==r.raw.right[k])?' / '+r.raw.right[k]:'')).join('<br>');
 details.innerHTML+='<details class="gb-hint" style="overflow-wrap:anywhere"><summary>查看求解原值</summary>'+exact+'<br>仅显示梁内侧极限。原始值可能含舍入残差，Δ 按节点合力或合矩计算。</details>';
 byId('gbProbePosition').textContent='x = '+fmt(probeX,6)+' m';byId('gbEquilibrium').textContent='ΣFₓ = '+fmt(s.eqX,6)+' kN · ΣFᵧ = '+fmt(s.eqF,6)+' kN · '+(staticOnly?'ΣM右端':'ΣM₀')+' = '+fmt(s.eqM,6)+' kN·m';
 const note=staticOnly?'缺少 E、A 或 I：静定反力及内力来自独立平衡方程，未假设刚度、未计算任何位移、应力或转角。':!s.smallDeflection?'计算结果超出小挠度/小转角建议范围，仅供识别不适用工况。':view.reactions.some(r=>r.kind==='roller'&&r.S<0)?'滚动约束出现负向反力；按理想双向约束计算，实际单侧接触可能脱离。':(s.axialFree?'水平刚体平移未约束且水平外力合力为零，仅将其取零作为位移基准。':'正竖向反力向上，正水平反力向右；内铰弯矩为零，普通支座不释放梁内弯矩。');
 byId('gbResultNote').textContent=view.issue||[view.mapping.mergeNote,note].filter(Boolean).join('。');renderTeaching();
}
const line=(x1,y1,x2,y2,stroke=ink,width=1.5,extra='')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+stroke+'" stroke-width="'+width+'" '+extra+'/>';
const text=(x,y,s,extra='')=>'<text x="'+x+'" y="'+y+'" '+(extra.includes('fill=')?'':'fill="'+muted+'"')+' font-size="11.5" '+(extra.includes('text-anchor=')?'':'text-anchor="middle"')+' '+extra+'>'+s+'</text>';
const circle=(x,y,r,fill,stroke='',sw=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
function arrow(x,y1,y2,color=loadColor,width=2){
 const sign=Math.sign(y2-y1)||1;
 return line(x,y1,x,y2,color,width)+'<path d="M'+(x-4)+' '+(y2-sign*8)+' L'+x+' '+y2+' L'+(x+4)+' '+(y2-sign*8)+'" stroke="'+color+'" stroke-width="'+width+'" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
}
export function questionSketch(){return draw(true)}
function draw(question=false){
 if(!ui()||ui().classList.contains('hidden'))return;
 const source=byId('gbSketch'),svg=question?document.createElementNS('http://www.w3.org/2000/svg','svg'):source,W=Math.max(question?490:310,Math.round(source.getBoundingClientRect().width||700)),H=248,margin=W<450?50:60,A=margin,B=W-margin,baseline=136,X=x=>A+x/model.L*(B-A);
 if(!question){xform={A,B,W,H,baseline};layoutWidth=W}svg.setAttribute('viewBox','0 0 '+W+' '+H);
 let out='<rect x="0" y="0" width="'+W+'" height="'+H+'" rx="6" fill="#f9fcfc"/><defs><pattern id="gbDots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#a6bfc1"/></pattern></defs><rect width="'+W+'" height="'+H+'" fill="url(#gbDots)" opacity=".55"/>';
 out+=line(A,baseline,B,baseline,'#78949b',1.5,'stroke-dasharray="4 5"');
 const displayParts=view?.mapping.components??model.components;
 const selectedC=!question&&displayParts.find(c=>c.id===selected);
 if(!question&&solution&&solution.analysis!=='statics'&&showDeform&&byId('gbLearningMode')?.value!=='practice'){
  const max=Math.abs(solution.extrema.w.w),pixelsPerM=(B-A)/model.L,amp=scaleMode==='real'?1:max>0?Math.min(10000,32/(max*pixelsPerM)):1;
  out+='<polyline points="'+view.samples.map(v=>X(v.x).toFixed(2)+','+(baseline-v.w*pixelsPerM*amp).toFixed(2)).join(' ')+'" fill="none" stroke="#0b9384" stroke-width="3.5" stroke-linejoin="round"/>';
  byId('gbScaleText').textContent='变形 '+(scaleMode==='real'?'真实 1×':'自动 '+fmt(amp,1)+'×');
 }else byId('gbScaleText').textContent='原始梁';
 out+=line(A,baseline,B,baseline,ink,4,'stroke-linecap="round" opacity=".85"');
 const isSelected=c=>!question&&c.id===selected;
 const strokeFor=c=>isSelected(c)?accent:componentTypes[c.kind].category==='load'?loadColor:supportColor;
 const group=(c,content)=>'<g data-id="'+c.id+'" class="gb-sketch-part" tabindex="0" role="button" aria-label="'+componentTypes[c.kind].name+' '+c.id+'，'+label(c)+'">'+content+'</g>';
 const supports=displayParts.filter(c=>componentTypes[c.kind].category==='support');
 for(const c of supports){
  const x=X(c.x),color=strokeFor(c),width=isSelected(c)?2.6:1.7;let part='';
  if(c.kind==='fixed'){
   if(c.x>model.L*1e-6&&model.L-c.x>model.L*1e-6){
    // An intermediate clamp holds a continuous beam, rather than drawing a wall through it.
    part+=line(x-12,baseline-8,x+12,baseline-8,color,2.5)+line(x-12,baseline+8,x+12,baseline+8,color,2.5);
    part+=line(x-12,baseline-8,x-12,baseline+8,color,1.8)+line(x+12,baseline-8,x+12,baseline+8,color,1.8);
    part+=line(x,baseline+9,x,baseline+24,color,2)+line(x-18,baseline+24,x+18,baseline+24,color,1.8);
    for(let i=-15;i<=15;i+=7)part+=line(x+i,baseline+24,x+i-5,baseline+31,color,1);
   }else{
    const side=c.x>=model.L*.99?1:-1,wall=x+side*4;
    part+=line(wall,baseline-23,wall,baseline+24,color,3);
    for(let i=-20;i<=20;i+=9)part+=line(wall,baseline+i,wall+side*10,baseline+i-7,color,1.4);
   }
  }else if(c.kind==='guide'){
   part+=line(x-13,baseline+4,x+13,baseline+4,color,2.4)+line(x-13,baseline+4,x-13,baseline+16,color,1.7)+line(x+13,baseline+4,x+13,baseline+16,color,1.7)+line(x-13,baseline+16,x+13,baseline+16,color,2);
   for(const dx of [-8,0,8])part+=circle(x+dx,baseline+20,3,'#fff',color,1.4);
   part+=line(x-21,baseline+24,x+21,baseline+24,color,1.8)+line(x-21,baseline+29,x+21,baseline+29,color,1.2);
  }else{
   // Draw the support as an external symbol. A hollow joint is only used for an actual internal hinge.
   const d=isDirectional(c.kind)?supportDirection(c):{angle:90,nx:0,ny:1};
   const nearHorizontal=Math.abs(d.ny)<.4,sy=nearHorizontal?baseline+28:baseline;
   // For horizontal-near supports the symbol is offset with a dashed leader so the beam stays readable.
   if(nearHorizontal)part+=line(x,baseline,x,sy,color,1,'stroke-dasharray="3 3"');
   let local='';
   if(c.kind==='link'){
    local+=line(0,4,0,33,color,3)+circle(0,3,4,'#fff',color,width)+circle(0,34,4,'#fff',color,width);
    local+=line(-13,40,13,40,color,1.6);
    for(let i=-10;i<=10;i+=5)local+=line(i,40,i-4,46,color,1);
   }else{
    local+='<path d="M0 1 L-12 22 H12 Z" fill="#edf4f4" stroke="'+color+'" stroke-width="'+width+'"/>';
    const y=c.kind==='roller'?29:23;
    if(c.kind==='roller')for(const dx of [-7,0,7])local+=circle(dx,25,3,'#fff',color,1.4);
    local+=line(-18,y,18,y,color,1.8);
    for(let i=-15;i<=15;i+=7)local+=line(i,y,i-5,y+6,color,1);
   }
   // The angle axis is measured in the x-y engineering coordinates; SVG y points downward.
   part+='<g transform="translate('+x+' '+sy+') rotate('+(90-d.angle)+')">'+local+'</g>';
   part+=circle(x,baseline,2.5,color,color,.8);
  }
  part+=text(x,baseline+66,'#'+c.id+(c.kind==='link'||c.kind==='roller'?' · '+fmt(c.angle===undefined?90:c.angle)+'°':''),'fill="'+color+'" font-weight="650"');
  if(isSelected(c))part+=circle(x,baseline,10,'none',accent,1.2);
  out+=group(c,'<rect x="'+(x-19)+'" y="'+(baseline+2)+'" width="38" height="65" fill="transparent"/>'+part);
 }
 // An internal hinge interrupts the beam outline and releases rotation. Draw after supports.
 for(const c of displayParts.filter(c=>c.kind==='hinge')){
  const x=X(c.x),color=strokeFor(c);
  out+=group(c,circle(x,baseline,7,'#f9fcfc',color,isSelected(c)?2.6:2)+circle(x,baseline,2.2,color)+text(x+11,baseline-9,'H'+c.id,'text-anchor="start" fill="'+color+'" font-weight="650"'));
 }
 // Allocate up to three annotation lanes for neighboring point forces / moments.
 const lanes=[-Infinity,-Infinity,-Infinity];
 const loads=displayParts.filter(c=>componentTypes[c.kind].category==='load').sort((a,b)=>a.x-b.x);
 for(const c of loads){
  const x=X(c.x),color=strokeFor(c),wide=isDistributed(c),x2=wide?X(c.end):x;
  const min=x-22,max=x2+22;let lane=lanes.findIndex(v=>v<min);if(lane<0)lane=lanes.indexOf(Math.min(...lanes));lanes[lane]=max;
  let top=36+lane*26,part='';
  if(c.kind==='point'){
   const fx=c.fx??0,fy=-c.value,m=Math.hypot(fx,fy),len=38,dx=m?fx/m*len:0,dy=m?-fy/m*len:0;
   if(m){const tx=x,ty=baseline-3,ax=tx-dx,ay=ty-dy,ux=dx/len,uy=dy/len;
    part+=line(ax,ay,tx,ty,color,2.2)+'<path d="M'+(tx-ux*8-uy*4)+' '+(ty-uy*8+ux*4)+' L'+tx+' '+ty+' L'+(tx-ux*8+uy*4)+' '+(ty-uy*8-ux*4)+'" fill="none" stroke="'+color+'" stroke-width="2"/>';
   }else part+=circle(x,baseline-7,3,'#fff',color,1.4);
   part+=text(x,top+9,fx?'Fₓ '+fmt(fx,2)+' / Pᵧ '+fmt(c.value,2)+' kN':fmt(c.value,2)+' kN','fill="'+color+'" font-weight="650"');
  }else if(wide){
   const n=Math.max(2,Math.min(20,Math.round((x2-x)/23)+1)),q0=c.value,q1=c.kind==='linear'?c.endValue:q0,maxQ=(Math.max(Math.abs(q0),Math.abs(q1))||1),end=baseline-7,len=Math.max(14,baseline-top-25);
   const tip=t=>end-(q0+(q1-q0)*t)/maxQ*len;
   part+=line(x,tip(0),x2,tip(1),color,2);
   for(let i=0;i<n;i++){const t=i/(n-1),u=x+(x2-x)*t,q=q0+(q1-q0)*t;if(q!==0)part+=arrow(u,tip(t),end,color,1.35)}
   part+=text((x+x2)/2,top+9,fmt(q0,2)+(c.kind==='linear'?' → '+fmt(q1,2):'')+' kN/m','fill="'+color+'" font-weight="650"');
  }else{
   const cy=baseline-28-lane*16,rad=16,sign=Math.sign(c.value)||1,pts=Array.from({length:27},(_,i)=>{const a=-.4-sign*i*4.6/26;return [x+rad*Math.cos(a),cy+rad*Math.sin(a)]}),tail=pts.at(-2),tip=pts.at(-1),dx=tip[0]-tail[0],dy=tip[1]-tail[1],norm=Math.hypot(dx,dy)||1,ux=dx/norm,uy=dy/norm;
   if(c.value)part+='<polyline points="'+pts.map(v=>v.join(',')).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="2"/><path d="M'+(tip[0]-ux*8-uy*4)+' '+(tip[1]-uy*8+ux*4)+' L'+tip[0]+' '+tip[1]+' L'+(tip[0]-ux*8+uy*4)+' '+(tip[1]-uy*8-ux*4)+'" fill="none" stroke="'+color+'" stroke-width="2"/>';
   part+=text(x,Math.max(13,cy-rad-4),fmt(c.value,2)+' kN·m','fill="'+color+'" font-weight="650"');
  }
  out+=group(c,'<rect x="'+(x-10)+'" y="'+(top-5)+'" width="'+Math.max(20,x2-x+20)+'" height="'+(baseline-top+8)+'" fill="transparent"/>'+part);
 }
 if(!question&&firstPoint!==null)out+=line(X(firstPoint),15,X(firstPoint),baseline+8,accent,1.7,'stroke-dasharray="4 4"');
 const px=X(probeX);if(!question)out+=line(px,baseline+9,px,218,'#be7440',1,'stroke-dasharray="3 4"');
 out+=line(A,217,B,217,'#9bb0b5',1);
 for(let i=0;i<=4;i++){let x=X(model.L*i/4);out+=line(x,213,x,222,'#9bb0b5',1)+text(x,237,fmt(model.L*i/4,2)+(i===4?' m':''))}
 if(selectedC)out+='<rect x="8" y="7" width="'+Math.min(200,W*.55)+'" height="22" rx="4" fill="#e6f3ef"/>'+text(16,22,'已选：'+componentTypes[selectedC.kind].name+' #'+selectedC.id,'text-anchor="start" fill="#087e73" font-weight="650"');
 svg.innerHTML=out;
 if(question){
  sketchStyle({svg,model:{...model,components:displayParts},solution:null,view:null,probeX:-2*model.L,A,B,W,H,baseline,showProbe:false});
  return svg;
 }
 sketchStyle({svg,model:{...model,components:displayParts},solution,view,probeX,A,B,W,H,baseline,showProbe});
}
function chart(key,id,unit,down=false,multiplier=1){
 plot({key,id,unit,down,multiplier,model,solution,view,probeX,setProbe});
}
function drawDiagrams(){if(!ui()||ui().classList.contains('hidden'))return;if(!byId('gbAxialDiagram').classList.contains('hidden'))chart('N','gbAxial','kN');chart('V','gbShear','kN');chart('M','gbMoment','kN·m',true);if(solution?.analysis!=='statics')chart('w','gbDeflection','mm',false,1000)}
function setProbe(x){showProbe=true;probeX=clamp(view?.mapping.locate(x)??x,0,model.L);byId('gbProbe').value=probeX;if(byId('gbProbeExact'))byId('gbProbeExact').value=probeX;if(byId('gbAnswerStatus'))byId('gbAnswerStatus').textContent='';draw();drawDiagrams();renderResults();byId('gbProbePosition').textContent='x = '+fmt(probeX,6)+' m'}
function xFromEvent(e,snap=false){
 const rect=byId('gbSketch').getBoundingClientRect(),x=clamp(((e.clientX-rect.left)*xform.W/rect.width-xform.A)/(xform.B-xform.A)*model.L,0,model.L);
 if(snap){const tol=6*model.L/(xform.B-xform.A),targets=[0,model.L/4,model.L/2,model.L*3/4,model.L,...(view?.mapping.coords??model.components.flatMap(c=>isDistributed(c)?[c.x,c.end]:[c.x]))];
  const nearest=targets.reduce((a,b)=>Math.abs(x-b)<Math.abs(x-a)?b:a,targets[0]);if(Math.abs(x-nearest)<=tol)return nearest}
 return round(x)
}
function placeAt(x){
 if(isDistributed(tool)&&firstPoint===null){const values=placementValues();if(!values)return;firstPoint=x;placementUI();byId('gbPlaceValue').value=values[0];if(tool==='linear')byId('gbPlaceEndValue').value=values[3];draw();return}
 const params=placementValues();if(!params)return;
 if(isDistributed(tool)){const a=Math.min(firstPoint,x),b=Math.max(firstPoint,x);if(beamSpanTooShort(a,b,model.L)){setStatus('分布荷载长度须至少为 1 mm。',true);return}if(tool==='linear'&&x<firstPoint)[params[0],params[3]]=[params[3],params[0]];addComponent(tool,a,b,...params)}
 else addComponent(tool,x,null,...params);
}
function bindSketch(){
 const svg=byId('gbSketch');
 svg.onpointerdown=e=>{
  if(e.button!==0||!xform||document.body.dataset.scene==='teach')return;
  const id=e.target.closest('[data-id]')?.dataset.id;
  if(!tool&&id){ui().dispatchEvent(new Event('pickpart'));const c=model.components.find(c=>c.id===+id);selected=c.id;drag={originalModel:cloneModel(model),id:c.id,start:xFromEvent(e),part:{...c},originalComponents:model.components.slice(),originalExample:byId('gbExamples').value,startClient:e.clientX,moved:false,replaced:[]};svg.setPointerCapture(e.pointerId);renderList();editor();draw();e.preventDefault()}
 };
 svg.onpointermove=e=>{
  if(!drag)return;const c=drag.part;
  if(Math.abs(e.clientX-drag.startClient)>3)drag.moved=true;if(!drag.moved)return;
  const delta=xFromEvent(e)-drag.start,max=isDistributed(c)?model.L-(c.end-c.x):model.L;
  let x=round(clamp(c.x+delta,0,max));
  if(componentTypes[c.kind].category==='support'){
   const tol=6*model.L/(xform.B-xform.A),targets=[0,model.L,...drag.originalComponents.filter(a=>a.id!==c.id&&componentTypes[a.kind].category==='support').map(a=>a.x)];
   const nearest=targets.reduce((a,b)=>Math.abs(x-b)<Math.abs(x-a)?b:a,targets[0]);if(Math.abs(x-nearest)<=tol)x=nearest;
  }
  const revised={...c,x};if(isDistributed(c))revised.end=Math.min(model.L,x+(c.end-c.x));
  const placed=placeBeamComponent(drag.originalComponents,revised,model.L);drag.replaced=placed.replaced;drag.revised=revised;
  byId('gbExamples').value='';model.components=placed.components;replacementNotice(placed.replaced,revised,true);
  renderList();editor();calculate();
 };
 svg.onpointerup=e=>{
  if(drag){if(drag.moved){remember(drag.originalModel);replacementNotice(drag.replaced,drag.revised);}drag=null;if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);return}
  if(!xform)return;const x=xFromEvent(e,true);if(tool&&document.body.dataset.scene!=='teach')placeAt(x);else setProbe(x);
 };
 svg.onpointercancel=()=>{if(!drag)return;if(drag.moved){model.components=drag.originalComponents;byId('gbExamples').value=drag.originalExample;replacementNotice();renderList();editor();calculate()}drag=null};
 svg.onkeydown=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selected=+id;renderList();editor();draw()}};
}
function csv(){
 if(!solution)return;
 const data=beamCSV(view,solution.analysis==='statics');
 const blob=new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='通用梁分析-N-V-M-w.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function openGeneralBeam(){
 if(!initialized){
  initialized=true;
  byId('generalBeam').innerHTML=`
  <div class="gb-workspace">
   <aside class="gb-controls panel">
    <div class="panel-head"><h2>构建梁模型</h2><button id="gbClear" type="button" class="text-button">清空构件</button></div>
    <div class="gb-controls-body">
     <div class="gb-model-toolbar"><button id="gbModelIO" type="button" class="primary">模型导入 / 导出</button><div><button id="gbUndo" type="button" disabled>撤销</button><button id="gbRedo" type="button" disabled>重做</button></div></div>
     <label class="gb-field" for="gbExamples"><span>示例工况</span><select id="gbExamples"><option value="">自定义模型</option><option value="current" disabled hidden>当前模型</option>${Object.entries(beamExamples).map(([id,e])=>'<option value="'+id+'">'+e.name+'</option>').join('')}</select></label>
     <div class="gb-field-grid">${input('gbLength','梁长 L (m)',model.L,.5,50)}${input('gbE','弹性模量 E (GPa)',model.E,.01,1000)}${input('gbI','惯性矩 I (cm⁴)',model.I,.01,1e8)}${input('gbA','截面面积 A (cm²)',model.A,.01,1e6)}</div>
     <p class="gb-hint">等截面梁；改变梁长时构件位置按比例移动。E / A / I 可留空，仅静定结构可计算内力。</p>
     <h3 class="gb-label">支座与连接</h3><p class="gb-hint">同一位置的支座会被新支座替换。支座在梁下支承连续梁；只有内铰释放两侧转角。</p>
     <div id="gbPalette"><div class="gb-palette-grid">${['fixed','pin','roller','link','guide','hinge'].map(k=>'<button type="button" data-tool="'+k+'" title="'+description(k)+'" aria-pressed="false"><span>'+paletteIcon(k)+'</span>'+componentTypes[k].name+'</button>').join('')}</div>
     <details class="gb-legend"><summary>约束符号与自由度说明</summary><div>${['fixed','pin','roller','link','guide','hinge'].map(k=>'<div class="gb-legend-item"><span>'+paletteIcon(k)+'</span><div><strong>'+componentTypes[k].name+'</strong><p>'+description(k)+'</p></div></div>').join('')}</div></details><h3 class="gb-label">施加载荷</h3><div class="gb-palette-grid gb-load-palette">${['point','udl','linear','couple'].map(k=>'<button type="button" data-tool="'+k+'" aria-pressed="false"><span>'+symbols[k]+'</span>'+componentTypes[k].name+'</button>').join('')}</div></div>
     <div id="gbPlacement" class="gb-placement hidden"></div>
     <div id="gbEditor" class="gb-editor hidden"></div>
     <div class="gb-list-heading"><h3>已添加构件</h3><span id="gbCount"></span></div><div id="gbComponents"></div>
    </div>
   </aside>
   <section class="gb-center">
    <section class="panel gb-sketch-panel">
     <div class="panel-head"><div><h2>梁与载荷布置</h2><p id="gbInstruction"></p></div></div>
     <svg id="gbSketch" class="gb-sketch" role="group" aria-label="可交互的梁及载荷布置图"></svg>
     <div class="gb-sketch-toolbar"><label><input type="checkbox" id="gbShowDeform" checked> 显示变形</label><select id="gbScale" aria-label="挠度显示比例"><option value="auto">自动放大</option><option value="real">真实 1×</option></select><span id="gbScaleText"></span></div>
     <div id="gbReplacementNotice" role="status" class="gb-replacement-notice hidden"></div><div id="gbStatus" role="status" class="gb-status"></div>
    </section>
    <section class="panel gb-diagrams">
     <div class="panel-head"><div><h2>内力与变形图</h2><p>点击任意图移动截面探针</p></div><div class="gb-export-actions"><button type="button" id="gbSVG" class="icon-button">SVG</button><button type="button" id="gbCSV" class="icon-button">CSV</button></div></div>
     <div class="gb-keybar"><label><input type="checkbox" id="gbShowKeys" checked> 标记关键点</label><small>完整数值见下表，可点击跳转</small></div>
     <div id="gbAxialDiagram" class="gb-diagram hidden"><h3>轴力图 <i>N</i> <small>拉力为正</small></h3><svg id="gbAxial" aria-label="轴力图"></svg></div><div class="gb-diagram"><h3>剪力图 <i>V</i> <small>正值向上绘制，左段切面向下</small></h3><svg id="gbShear" aria-label="剪力图"></svg></div>
     <div class="gb-diagram"><h3>弯矩图 <i>M</i> <small>正弯矩绘于受拉侧（下方）</small></h3><svg id="gbMoment" aria-label="弯矩图"></svg></div>
     <div id="gbDeflectionPanel" class="gb-diagram"><h3>挠曲线 <i>w</i> <small>竖向位移向上为正</small></h3><svg id="gbDeflection" aria-label="挠曲线"></svg></div><details class="gb-keypoints" open><summary>关键截面数值表（左 / 右极限）</summary><div id="gbKeyPoints"></div></details>
    </section>
   </section>
   <aside class="gb-output">
    <section class="panel"><div class="panel-head"><h2>学习模式</h2></div><div class="gb-mode-controls"><select id="gbLearningMode"><option value="process">过程学习</option><option value="quick">快速计算</option><option value="practice">自主练习</option></select><div id="gbPractice" class="hidden"><p>按下列单位填写，非零值建议至少保留 3 位有效数字。梁端只取梁内侧。</p><div class="gb-field-grid">${input('gbAnswerN','N (kN)','',-1e9,1e9)}${input('gbAnswerV','V (kN)','',-1e9,1e9)}${input('gbAnswerM','M (kN·m)','',-1e9,1e9)}</div><button id="gbCheckAnswer">验证答案</button><p id="gbAnswerStatus" role="status"></p><button id="gbRevealAnswer">查看完整过程</button></div></div></section><section class="panel gb-answer-panel"><div class="panel-head"><h2>实时计算</h2><span class="live">联动</span></div><div id="gbMetrics" class="gb-metric-grid"></div><div class="gb-result-note" id="gbResultNote"></div></section>
    <section class="panel gb-answer-panel"><div class="panel-head"><h2>支座反力</h2></div><div id="gbReactions"></div><div class="gb-equilibrium" id="gbEquilibrium"></div></section>
    <section class="panel"><div class="panel-head"><h2>截面探针</h2></div><div class="gb-probe"><label for="gbProbe" id="gbProbePosition"></label><input type="range" id="gbProbe" aria-label="截面位置（m）" min="0" max="${model.L}" step=".001" value="${probeX}"><div class="gb-field-grid">${input('gbProbeExact','精确坐标 x (m)',probeX,0,model.L)}<label class="gb-field"><span>极限</span><select id="gbCutLimit"><option value="left">左侧</option><option value="right">右侧</option></select></label><label class="gb-field"><span>截取部分</span><select id="gbCutSide"><option value="left">左段</option><option value="right">右段</option></select></label></div><div id="gbProbeValues"></div><p class="gb-hint">梁端只取梁内侧。跳量 Δ 为右极限减左极限。</p></div></section>
    <section class="panel gb-teaching-panel"><div class="panel-head"><h2>截面法 · 分段内力</h2></div><div id="gbSectionMethod" class="gb-section-method"></div></section>
    <section class="panel gb-theory"><div class="panel-head"><h2>计算原理</h2></div><div><p>平面 Euler–Bernoulli 梁 · 节点平衡与变形协调</p><p>x 向右，y 向上。Pᵧ、q 向下为正，Fₓ 向右为正，外力偶逆时针为正。N 拉为正。截取左段时，切面上的正 V 向下，正 M 逆时针，梁下缘受拉。截取右段时内力箭头反向，数值符号约定不变。</p><math display="block"><mrow><mi>E</mi><mi>I</mi><mfrac><msup><mi>d</mi><mn>2</mn></msup><mrow><mi>d</mi><msup><mi>x</mi><mn>2</mn></msup></mrow></mfrac><mi>w</mi><mo>=</mo><mi>M</mi></mrow></math><p>刚度齐全时，联立节点平衡与各段内力积分得到的变形协调方程。普通支座不截断梁，共享两侧转角；内铰共享两侧平移但释放转角。斜向链杆或滚动约束按方向限制平移，计入轴向刚度 EA。图中近水平约束以偏移符号和虚线标识作用点。</p><p>等截面、线弹性、小变形直梁。链杆为理想不可伸长的双向约束，滚动面亦理想双向；不含框架、接触脱离、柔索及材料破坏。</p></div></section>
   </aside>
  </div>`;
  byId('gbExamples').value='triangular';
  byId('gbExamples').onchange=e=>{
   if(e.target.value==='')clearComponents();
   else if(Object.hasOwn(beamExamples,e.target.value))loadExample(e.target.value);
  };
  byId('gbClear').onclick=clearComponents;
  byId('gbPalette').querySelectorAll('button').forEach(b=>b.onclick=()=>{tool=tool===b.dataset.tool?null:b.dataset.tool;firstPoint=null;placementUI();draw()});
  byId('gbLength').onchange=()=>{const raw=readNum('gbLength');if(raw===null){syncModelFields();return}remember();replacementNotice();const n=raw,factor=n/model.L,scale=x=>x===model.L?n:x*factor;for(const c of model.components){c.x=scale(c.x);if(isDistributed(c))c.end=scale(c.end)}byId('gbExamples').value='';model.L=n;probeX=clamp(probeX*factor,0,n);firstPoint=null;placementUI();syncModelFields();renderList();editor();calculate()};
  for(const [id,key] of [['gbE','E'],['gbI','I'],['gbA','A']])byId(id).onchange=()=>{const blank=byId(id).value.trim()==='',n=blank?null:readNum(id);if(!blank&&n===null){syncModelFields();return}remember();replacementNotice();byId('gbExamples').value='';model[key]=n;calculate()};
  byId('gbShowDeform').onchange=e=>{showDeform=e.target.checked;draw()};byId('gbScale').onchange=e=>{scaleMode=e.target.value;draw()};
  byId('gbProbe').oninput=e=>setProbe(+e.target.value);
  byId('gbProbeExact').onchange=()=>{const el=byId('gbProbeExact');el.max=model.L;const n=readNum('gbProbeExact');if(n!==null)setProbe(n);};
  for(const id of ['gbCutSide','gbCutLimit'])byId(id).onchange=()=>{byId('gbAnswerStatus').textContent='';if(solution)renderTeaching();};
  const mode=()=>{const v=byId('gbLearningMode').value;ui().dataset.learning=v;byId('gbPractice').classList.toggle('hidden',v!=='practice');byId('gbAnswerStatus').textContent='';calculate();};
  byId('gbLearningMode').onchange=mode;byId('gbRevealAnswer').onclick=()=>{byId('gbLearningMode').value='process';mode()};
  for(const k of actions)byId('gbAnswer'+k).oninput=()=>{byId('gbAnswerStatus').textContent='';};
  byId('gbCheckAnswer').onclick=()=>{
   const status=byId('gbAnswerStatus');
   if(!solution){status.textContent=view?.issue||'模型尚不可计算。';return;}
   if(view.issue){status.textContent='当前模型精度不足，暂不判分。';return;}
   const p=view.inspect(probeX),limit=byId('gbCutLimit').value;
   status.textContent=actions.map(k=>{
    const field=byId('gbAnswer'+k);
    return k+'：'+(field.validity.badInput?'数值无效':gradeBeamAnswer(field.value,p,limit,k));
   }).join(' · ');
  };
  byId('gbCSV').onclick=csv;
  byId('gbUndo').onclick=()=>traverseHistory(undoStack,redoStack);byId('gbRedo').onclick=()=>traverseHistory(redoStack,undoStack);
  byId('gbShowKeys').onchange=drawDiagrams;byId('gbSVG').onclick=exportDiagrams;byId('gbModelIO').onclick=openModelExchange;
  bindSketch();placementUI();renderList();editor();
  new ResizeObserver(()=>{if(!ui().classList.contains('hidden')){draw();drawDiagrams()}}).observe(byId('gbSketch'));
 }
 requestAnimationFrame(calculate);
}

// Teaching output uses exact segment coefficients from the solver; no AI-generated derivation.
function renderTeaching(){
 const points=view.points;
 const pair=(p,k,m=1)=>{
  const value=formatLimits(p,k,m);
  return p.jump[k]&&!value.includes('Δ')?value+'<small style="display:block">Δ'+k+' '+fmt(p.jump[k],6)+'</small>':value;
 };
 const keyEvent=p=>p.names.join('、')||'驻点候选';
 const container=byId('gbKeyPoints');
 container.innerHTML='<table><thead><tr><th>x (m) / 事件</th><th>N (kN)</th><th>V (kN)</th><th>M (kN·m)</th><th>w (mm)</th></tr></thead><tbody>'+points.map(p=>'<tr><td><button type="button" data-x="'+p.x+'">'+fmt(p.x,6)+'</button><small class="gb-key-event" style="white-space:normal;min-width:7em">'+keyEvent(p)+'</small></td><td>'+pair(p,'N')+'</td><td>'+pair(p,'V')+'</td><td>'+pair(p,'M')+'</td><td>'+pair(p,'w',1000)+'</td></tr>').join('')+'</tbody></table>';
 container.querySelectorAll('button[data-x]').forEach(btn=>btn.onclick=()=>setProbe(+btn.dataset.x));
 const box=byId('gbSectionMethod'),left=beamSegmentAt(solution,probeX,'left'),right=beamSegmentAt(solution,probeX,'right'),q=view.inspect(probeX);
 const poly=(a,terms)=>[fmt(a,5),...terms.filter(([v])=>v!==0).map(([v,t])=>(v<0?' − ':' + ')+fmt(Math.abs(v),5)+t)].join('');
 const segment=(source,name)=>{const e=view.unloaded?{...source,N:0,V0:0,M0:0}:source;return '<div class="gb-polynomial"><strong>'+name+' · '+fmt(e.a,6)+'–'+fmt(e.b,6)+' m</strong><p>t = x − '+fmt(e.a,6)+' m</p><p>曲线类型：N 常数 · V '+(e.qSlope!==0?'二次':e.q!==0?'直线':'常数')+' · M '+(e.qSlope!==0?'三次':e.q!==0?'二次':e.V0!==0?'直线':'常数')+'</p><p>N(t) = '+fmt(e.N,5)+' kN</p><p>V(t) = '+poly(e.V0,[[-e.q,'t'],[-e.qSlope/2,'t²']])+' kN</p><p>M(t) = '+poly(e.M0,[[e.V0,'t'],[-e.q/2,'t²'],[-e.qSlope/6,'t³']])+' kN·m</p></div>';};
 const side=byId('gbCutSide').value,limit=byId('gbCutLimit').value,fb=cutFreeBody(model,solution,probeX,side,limit);
 const W=480,y=100,A=36,B=444,X=x=>A+(B-A)*x/model.L,xc=X(probeX),start=side==='left'?A:xc,end=side==='left'?xc:B;
 let svg=line(start,y,end,y,ink,5,'stroke-linecap="round"')+line(xc,15,xc,174,'#bb6a32',1.5,'stroke-dasharray="4 4"');
 const forceArrow=(x,y,fx,fy,col,label)=>{const n=Math.hypot(fx,fy);if(!n)return '';const dx=fx/n,dy=-fy/n,l=38,xx=x-dx*l,yy=y-dy*l;return line(xx,yy,x,y,col,2)+'<path d="M'+(x-dx*7-dy*4)+' '+(y-dy*7+dx*4)+'L'+x+' '+y+'L'+(x-dx*7+dy*4)+' '+(y-dy*7-dx*4)+'" stroke="'+col+'" fill="none" stroke-width="2"/>'+text(xx,yy-5,label,'fill="'+col+'"');};
 const momentArrow=(x,y,m,col,label)=>{if(!m)return '';const sweep=m>0?0:1;return '<path d="M'+(x+15)+' '+y+' A15 15 0 1 '+sweep+' '+x+' '+(y+(m>0?-15:15))+'" fill="none" stroke="'+col+'" stroke-width="2"/>'+text(x+17,y-19,(m>0?'↺ ':'↻ ')+label,'fill="'+col+'"');};
 fb.terms.forEach((t,i)=>{const color=t.kind==='reaction'?supportColor:loadColor,label='#'+t.id;if(t.kind==='distributed'){const x0=X(t.start),x1=X(t.end);for(let j=0;j<=6;j++){const z=j/6,q=t.q0+(t.q1-t.q0)*z;if(q!==0)svg+=arrow(x0+(x1-x0)*z,y-Math.sign(q)*Math.min(43,12+Math.abs(q)*3),y,color,1.2);}svg+=text((x0+x1)/2,24,label,'fill="'+color+'"');}else{svg+=forceArrow(X(t.x),y,t.fx,t.fy,color,label)+momentArrow(X(t.x),y-30,t.couple,color,label);}});
 const sign=side==='left'?1:-1,v=q[fb.limit];
 // Rounding in the sum of external loads can conceal a small action next to
 // much larger reactions. Keep the actual sums visible alongside the probe.
 const sum=(k,value)=>fmt(view.unloaded||!v[k]&&Math.abs(value)<=16*Number.EPSILON*q.scales[fb.limit][k]?0:value,6);
 svg+=forceArrow(xc,y,sign*v.N,0,accent,'N')+forceArrow(xc,y,0,-sign*v.V,accent,'V')+momentArrow(xc,y+35,sign*v.M,accent,'M')+text(xc,177,'x='+fmt(probeX,4)+' m')+text(start,151,fmt(side==='left'?0:probeX)+' m')+text(end,151,fmt(side==='left'?probeX:model.L)+' m');
 const rows=fb.terms.map(t=>'<tr><td>'+t.name+' #'+t.id+(t.kind==='distributed'?' ('+fmt(t.start)+'–'+fmt(t.end)+' m)':'')+'</td><td>'+(t.kind==='distributed'?(t.center==null?'直接积分':fmt(t.center-q.x,4)):fmt(t.x-q.x,4))+'</td><td>'+fmt(t.fx)+'</td><td>'+fmt(t.fy)+'</td><td>'+fmt(t.moment)+'</td></tr>').join('');
 box.innerHTML='<p>截取'+(side==='left'?'左':'右')+'段 · '+(fb.limit==='left'?'左':'右')+'侧极限。箭头按计算方向绘制，表中力矩含力臂项与力偶。</p><svg class="gb-cut-svg" viewBox="0 0 480 186" aria-label="当前截取部分的自由体图">'+svg+'</svg>'+balanceSteps(fb,q.x,model.L)+'<div class="gb-scroll-table"><table><thead><tr><th>来源</th><th>力臂 m</th><th>Fₓ kN</th><th>Fᵧ kN</th><th>M kN·m</th></tr></thead><tbody>'+rows+'</tbody></table></div><p>ΣFₓ = '+sum('N',fb.sum.fx)+' kN；ΣFᵧ = '+sum('V',fb.sum.fy)+' kN；ΣM截面 = '+sum('M',fb.sum.moment)+' kN·m</p><p>平衡：N = '+(side==='left'?'−':'')+'ΣFₓ；V = '+(side==='left'?'':'−')+'ΣFᵧ；M = '+(side==='left'?'−':'')+'ΣM截面</p><p class="gb-cut-values">N = '+fmt(v.N,6)+' kN，V = '+fmt(v.V,6)+' kN，M = '+fmt(v.M,6)+' kN·m</p>'+actions.filter(k=>q.jump[k]).map(k=>'<p>Δ'+k+' = '+fmt(q.jump[k],6)+' '+unitOf(k)+'（右减左）</p>').join('')+segment(left,left===right?'当前区段':'左侧区段')+(left!==right?segment(right,'右侧区段'):'')+'<p class="gb-hint">对线性及变号荷载，直接积分截取范围的合力与力矩；净合力为零也可能有非零力矩。超静定反力由位移协调确定。</p>';

}
function downloadText(filename,data,type='text/plain;charset=utf-8'){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportDiagrams(){
 if(!solution)return;
 const defs=[['gbSketch','梁与载荷'],['gbAxial','轴力 N (kN)'],['gbShear','剪力 V (kN)'],['gbMoment','弯矩 M (kN·m)'],['gbDeflection','挠度 w (mm)']].filter(([id])=>id!=='gbDeflection'||solution.analysis!=='statics').filter(([id])=>id!=='gbAxial'||!byId('gbAxialDiagram').classList.contains('hidden'));
 const w=900,parts=[];let y=12;
 for(const [id,title] of defs){const el=byId(id),vb=el.getAttribute('viewBox').split(' ').map(Number),h=vb[3]*(w-32)/vb[2];parts.push('<text x="16" y="'+(y+16)+'" font-size="15" font-weight="bold" fill="#243f4e">'+title+'</text><svg x="16" y="'+(y+22)+'" width="'+(w-32)+'" height="'+h+'" viewBox="'+vb.join(' ')+'">'+el.innerHTML+'</svg>');y+=h+34;}
 downloadText('通用梁-内力图.svg','<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+(y+12)+'" viewBox="0 0 '+w+' '+(y+12)+'"><rect width="100%" height="100%" fill="white"/>'+parts.join('')+'</svg>','image/svg+xml');
}
const hasUnknown=m=>['E','A','I'].some(k=>m[k]===null);
let exchange=null,importCandidate=null;
function importPreview(m){
 if(!(m.L>0))return '<p>梁长待确认，暂不能按坐标预览。下方保留已读到的构件。</p>';const W=660,y=85,X=x=>40+(W-80)*x/m.L;
 let out=line(40,y,W-40,y,ink,3);
 for(const c of m.components){
  if(c.x===null||c.x<0||c.x>m.L||isDistributed(c)&&(!(c.end>c.x)||c.end>m.L))continue;
  const x=X(c.x),cat=componentTypes[c.kind].category,color=cat==='load'?loadColor:supportColor;
  if(cat==='support'){
   const direction=isDirectional(c.kind)?c.angle:90;
   if(direction===null)out+=circle(x,y,5,'white',color,1.6)+text(x,y+20,'?');
   else if(c.kind==='fixed'){out+=line(x,y-16,x,y+16,color,3);for(let j=-14;j<16;j+=6)out+=line(x,y+j,x+(c.x===m.L?9:-9),y+j+5,color,1);}
   else if(c.kind==='guide'){out+=line(x-11,y+7,x+11,y+7,color,2)+line(x-15,y+19,x+15,y+19,color,2)+circle(x-7,y+13,3,'white',color)+circle(x+7,y+13,3,'white',color);}
   else{const body=c.kind==='link'?line(0,2,0,27,color,2)+circle(0,2,4,'white',color)+circle(0,27,4,'white',color):'<path d="M0 1L-10 17H10Z" fill="#e8f3ef" stroke="'+color+'" stroke-width="1.5"/>'+line(-14,c.kind==='roller'?25:19,14,c.kind==='roller'?25:19,color)+(c.kind==='roller'?circle(-5,21,3,'white',color)+circle(5,21,3,'white',color):'');out+='<g transform="translate('+x+' '+y+') rotate('+(90-direction)+')">'+body+'</g>';}
   out+=text(x,y+48,'#'+c.id,'fill="'+color+'"');
  }else if(c.kind==='hinge')out+=circle(x,y,5,'white',color,2)+text(x,y+15,'H'+c.id);
  else if(isDistributed(c)){
   if(c.value===null||c.kind==='linear'&&c.endValue===null){out+=text((x+X(c.end))/2,y-28,'#'+c.id+' ?');continue;}
   const q0=c.value,q1=c.kind==='linear'?c.endValue:c.value,scale=34/(Math.max(Math.abs(q0),Math.abs(q1))||1);
   out+=line(x,y-q0*scale,X(c.end),y-q1*scale,color,1.6);
   for(let j=0;j<=6;j++){const t=j/6,q=(q0+(q1-q0)*t);if(q!==0)out+=arrow(x+(X(c.end)-x)*t,y-q*scale,y,color,1);}
   out+=text((x+X(c.end))/2,y-49,'#'+c.id);
  }else if(c.kind==='point'){
   if(c.value===null||c.fx===null){out+=text(x,y-22,'#'+c.id+' ?');continue;}const fx=c.fx??0,fy=-c.value,n=Math.hypot(fx,fy);if(n>0){const dx=fx/n,dy=-fy/n;out+=line(x-dx*38,y-dy*38,x,y,color,2)+'<path d="M'+(x-dx*7-dy*4)+' '+(y-dy*7+dx*4)+'L'+x+' '+y+'L'+(x-dx*7+dy*4)+' '+(y-dy*7-dx*4)+'" fill="none" stroke="'+color+'" stroke-width="1.6"/>';}out+=text(x,y-49,'#'+c.id);
  }else out+=text(x,y-20,'#'+c.id+' '+(c.value===null?'?':c.value>0?'↺':c.value<0?'↻':'0'),'fill="'+color+'" font-weight="650"');
 }
 out+=text(40,152,'0 m')+text(W-40,152,fmt(m.L)+' m');
 return '<svg viewBox="0 0 '+W+' 162" role="img" aria-label="结构位置与载荷方向预览"> '+out+'</svg><p><strong>梁长 '+fmt(m.L)+' m</strong> · E '+fmt(m.E)+' GPa · A '+fmt(m.A)+' cm² · I '+fmt(m.I)+' cm⁴</p><ul>'+m.components.map(c=>'<li><strong>'+componentTypes[c.kind].name+' #'+c.id+'</strong><span>'+label(c)+'</span></li>').join('')+'</ul>';
}
function openModelExchange(){
 if(!exchange){
  exchange=document.createElement('dialog');exchange.id='gbExchange';exchange.className='gb-exchange';
  exchange.setAttribute('aria-labelledby','exTitle');exchange.innerHTML=exchangeHTML();
  document.body.append(exchange);
  const txt=byId('gbModelText'),status=byId('gbIOStatus'),preview=byId('gbImportPreview'),apply=byId('gbApplyImport');
  const fields=byId('gbDraftFields'),draftStatus=byId('gbDraftStatus');
  let formal=null;
  const currentMDL=()=>hasUnknown(model)?encodeDraftMDL(model):encodeMDL(model);
  const currentJSON=()=>hasUnknown(model)?encodeDraftJSON(model):encodeBeamJSON(model);
  let baseline='',stale=false,revision=0;
  const edited=()=>importCandidate&&baseline!==JSON.stringify(importCandidate);
  const invalidate=message=>{byId('gbSaveDraft').disabled=byId('gbDownloadDraft').disabled=true;stale=true;revision++;formal=null;apply.disabled=true;draftStatus.dataset.mode='blocked';draftStatus.textContent=message;byId('gbRevert').hidden=!importCandidate;};
  function updateDraft(){
   const m=importCandidate.model,r=inspectDraft(importCandidate);
   revision++;
   preview.innerHTML=importPreview(m);
   byId('gbFacts').textContent=['支座','内铰','集中力','力偶','均布','线性'].map((t,i)=>t+' '+Object.values(r.counts)[i]).join('  ·  ');
   byId('gbMissing').textContent=r.unknown.length?'未知项  '+r.unknown.join('、'):'';
   const warnings=byId('gbWarnings');warnings.replaceChildren();
   if(r.counts.MOMENT){
    const p=document.createElement('p');
    p.textContent='请核对力偶旋向。上箭头向右、下箭头向左表示顺时针（负）。'+m.components.filter(c=>c.kind==='couple').map(c=>' #'+c.id+' '+(c.value===null?'未知':c.value>0?'↺ 逆时针':c.value<0?'↻ 顺时针':'零')).join('，');
    warnings.append(p);
   }
   importCandidate.warnings.forEach((w,i)=>{
    const p=document.createElement('p');p.textContent=r.issues[i]+' · '+w;
    if(r.issues[i]!=='超出范围'){
     const b=document.createElement('button');b.textContent='已核对并处理';
     b.onclick=()=>{if(!confirm('已对照题图检查并修正这一项？'))return;importCandidate.warnings.splice(i,1);updateDraft()};p.append(b);
    }
    warnings.append(p);
   });
   byId('gbEditArea').hidden=false;
   byId('gbDownloadDraft').disabled=byId('gbSaveDraft').disabled=stale;
   if(stale)return;
   formal=r.ready;apply.disabled=!formal;draftStatus.textContent=r.message;draftStatus.dataset.mode=r.mode;
  }
  const number=(id,key,value,label)=>'<label class="gb-field"><span>'+label+'</span><input type="number" step="any" data-draft-id="'+id+'" data-key="'+key+'" value="'+(value??'')+'" placeholder="未知 ?"></label>';
  function paintDraft(){
   const m=importCandidate.model;
   fields.innerHTML='<div class="gb-field-grid">'+[['L','梁长 (m)'],['E','E (GPa)'],['A','A (cm²)'],['I','I (cm⁴)']].map(([k,l])=>number('beam',k,m[k],l)).join('')+'</div>'+m.components.map(c=>'<div class="gb-draft-part"><div class="gb-edit-head"><strong>#'+c.id+'</strong><select aria-label="构件 '+c.id+' 类型" data-kind="'+c.id+'">'+Object.entries(componentTypes).map(([k,t])=>'<option value="'+k+'" '+(k===c.kind?'selected':'')+'>'+t.name+'</option>').join('')+'</select><button data-remove="'+c.id+'" type="button">移除</button></div><div class="gb-field-grid">'+number(c.id,'x',c.x,'位置 / 起点 (m)')+(isDirectional(c.kind)?number(c.id,'angle',c.angle,'方向角 (°)'):'')+(isDistributed(c)?number(c.id,'end',c.end,'终点 (m)'):'')+(componentTypes[c.kind].unit?number(c.id,'value',c.value,c.kind==='point'?'Pᵧ 向下为正 (kN)':c.kind==='couple'?'M 逆时针为正 (kN·m)':c.kind==='linear'?'q₀ (kN/m)':'大小 ('+componentTypes[c.kind].unit+')'):'')+(c.kind==='point'?number(c.id,'fx',c.fx,'Fₓ 向右为正 (kN)'):'')+(c.kind==='linear'?number(c.id,'endValue',c.endValue,'q₁ (kN/m)'):'')+'</div></div>').join('')+'<button id="gbDraftAdd" type="button">添加遗漏构件</button>';
   byId('gbDraftAdd').onclick=()=>{if(m.components.length>=40){draftStatus.textContent='最多允许40个构件。';return;}m.components.push({id:Math.max(0,...m.components.map(c=>c.id))+1,kind:'point',x:null,fx:null,value:null});paintDraft();};
   for(const el of fields.querySelectorAll('[data-draft-id]'))el.oninput=()=>{const target=el.dataset.draftId==='beam'?m:m.components.find(c=>c.id===+el.dataset.draftId);target[el.dataset.key]=el.value.trim()===''?null:+el.value;updateDraft();};
   for(const el of fields.querySelectorAll('[data-kind]'))el.onchange=()=>{const c=m.components.find(c=>c.id===+el.dataset.kind),next={id:c.id,kind:el.value,x:c.x};if(componentTypes[next.kind].unit)next.value=null;if(isDirectional(next.kind))next.angle=null;if(next.kind==='point')next.fx=null;if(isDistributed(next.kind))next.end=null;if(next.kind==='linear')next.endValue=null;m.components=m.components.map(p=>p.id===c.id?next:p);paintDraft();};
   for(const el of fields.querySelectorAll('[data-remove]'))el.onclick=()=>{if(!confirm('确认从草稿移除构件 #'+el.dataset.remove+'？'))return;m.components=m.components.filter(c=>c.id!==+el.dataset.remove);paintDraft();};
   updateDraft();
  }
  const sources={ai:'AI 图片识别',paste:'MDL / JSON',file:'本机文件',library:'经典模型库'};
  const revert=document.createElement('button');revert.id='gbRevert';revert.hidden=true;revert.textContent='继续使用上份草稿';draftStatus.after(revert);
  revert.onclick=()=>{stale=false;revert.hidden=true;status.textContent='继续核对上份草稿。';updateDraft()};
  const pane=k=>{
   for(const tab of exchange.querySelectorAll('[data-entry]'))tab.setAttribute('aria-pressed',tab.dataset.entry===k);
   for(const p of exchange.querySelectorAll('[data-pane]'))p.hidden=p.dataset.pane!==k;
   exchange.querySelector('.ex-source').scrollTop=0;
  };
  for(const tab of exchange.querySelectorAll('[data-entry]'))tab.onclick=()=>pane(tab.dataset.entry);
  function parse(input,source='paste'){
   try{
    const d=decodeImport(input,source);
    if(source!=='ai'&&(edited()||importCandidate?.source==='ai')&&!confirm('用新模型替换待核对的草稿？当前工作模型不变。'))return false;
    importCandidate=d;baseline=JSON.stringify(d);stale=false;revert.hidden=true;
    status.textContent='已生成草稿。'+d.notes.join(' ');
    byId('gbSourceName').textContent=sources[source];
    paintDraft();exchange.querySelector('.ex-review').scrollTop=0;
    if(matchMedia('(max-width:760px)').matches)exchange.querySelector('.ex-review').scrollIntoView({block:'start'});
    return true;
   }catch(e){status.textContent=e.message;invalidate(e.message+(importCandidate?' 仍显示上份草稿。':''));return false}
  }
  const attempt=fn=>{try{fn()}catch(e){status.textContent=e.message;}};
  const copy=async(value)=>{const fallback=byId('gbManualCopy');fallback.hidden=true;try{await navigator.clipboard.writeText(value);status.textContent='已复制。';}catch{fallback.hidden=false;fallback.value=value;fallback.focus();fallback.select();status.textContent='请手动复制选中的文本。';}};
  txt.oninput=()=>invalidate('代码已修改，请重新解析。');byId('gbPreview').onclick=()=>parse(txt.value);
  byId('gbAIText').oninput=()=>invalidate('识别原文已修改，请重新解析。');
  const vision=mountVisionPanel({getEditorText:()=>txt.value,isDirty:()=>importCandidate?String(revision):'',onResult:value=>parse(value,'ai')});
  exchange.addEventListener('close',vision.close);
  byId('gbIOClose').onclick=()=>exchange.close();
  byId('gbExampleCode').onclick=()=>{const code=encodeDraftMDL({...exampleBeam('triangular'),E:null,A:null,I:null});if(parse(code))txt.value=code;};
  for(const el of exchange.querySelectorAll('[data-preset]'))el.onclick=()=>parse(encodeMDL(exampleBeam(el.dataset.preset)),'library');
  byId('gbPromptText').value=AI_MDL_PROMPT;
  byId('gbPrompt').onclick=()=>{byId('gbPromptDetails').open=true;copy(AI_MDL_PROMPT,byId('gbPromptText'));};
  byId('gbSaveDraft').onclick=()=>attempt(()=>{if(!importCandidate||stale)throw Error('请先解析草稿。');localStorage.setItem('mechanics-beam-draft-v1',encodeDraftJSON(importCandidate.model,importCandidate.warnings));status.textContent='已保存草稿。';});
  byId('gbRestoreDraft').onclick=()=>attempt(()=>{const data=localStorage.getItem('mechanics-beam-draft-v1');if(!data)throw Error('没有已保存草稿。');parse(data,'file');});
  byId('gbDownloadDraft').onclick=()=>attempt(()=>{if(!importCandidate)throw Error('请先解析草稿。');downloadText('beam-draft.json',encodeDraftJSON(importCandidate.model,importCandidate.warnings),'application/json')});
  byId('gbModelFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>64000){status.textContent='文件过大（最多 64KB）。';return;}try{const data=await f.text();if(exchange.open)parse(data,'file');}catch(err){status.textContent='文件读取失败：'+err.message;}finally{e.target.value='';}};
  apply.onclick=()=>{if(!formal)return;remember();applyModel(formal);baseline=JSON.stringify(importCandidate);exchange.close();};
  byId('gbCopyMDL').onclick=()=>attempt(()=>copy(currentMDL(),txt));
  byId('gbExportMDL').onclick=()=>attempt(()=>downloadText('beam.mdl',currentMDL()));
  byId('gbExportJSON').onclick=()=>attempt(()=>downloadText('beam.json',currentJSON(),'application/json'));
  byId('gbCopyJSON').onclick=()=>attempt(()=>copy(currentJSON(),txt));
  byId('gbExportStructure').onclick=()=>attempt(()=>{const el=byId('gbSketch');downloadText('beam-structure.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+el.getAttribute('viewBox')+'">'+el.innerHTML+'</svg>','image/svg+xml')});
  byId('gbSaveLocal').onclick=()=>attempt(()=>{localStorage.setItem('mechanics-beam-model-v1',currentJSON());status.textContent='已保存在当前浏览器。';});
  byId('gbRestoreLocal').onclick=()=>attempt(()=>{const val=localStorage.getItem('mechanics-beam-model-v1');if(!val)throw Error('没有已保存的模型。');parse(val,'file');});
 }
 exchange.showModal();exchange.querySelector('[data-entry="'+(byId('gbModelIO').dataset.entry||'paste')+'"]').click();
}

export function applyGeneralBeamSection(A,I){if(!(A>=.01&&A<=1e6&&I>=.01&&I<=1e8))return false;remember();applyModel({...model,A,I});return true;}
export function beamState(ensureReady=false){
 // A deep link can open the exercise before the workspace's first animation frame.
 if(ensureReady===true&&initialized&&!view)calculate();
 return {model,view,solution,probeX,selected,tool};
}
export function refreshDrawing(){draw(); drawDiagrams()}
export {setProbe};

export function switchLesson(m){remember();applyModel(m)}
