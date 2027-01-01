// Presentation only: never import or mutate the experiment state.
const shell=document.querySelector('.shell'),main=document.querySelector('main'),workspace=document.querySelector('.workspace');
const model=workspace.querySelector('.model-column'),data=workspace.querySelector('.data-column'),settings=workspace.querySelector('.settings-column');
const results=data.querySelector('.results'),chart=data.querySelector('.chart-panel'),section=data.querySelector('.section-panel');
const parameters=settings.querySelector('.parameters'),principle=settings.querySelector('.principle');
const first=document.getElementById('splitFirst'),second=document.getElementById('splitSecond');
const modeSelect=document.getElementById('layoutMode'),navToggle=document.getElementById('navToggle');
const storageKey='mechanics-lab-workspace-v1.6';
const defaults=()=>({mode:'standard',nav:'auto',wide:[.45,.285,.265],medium:[.62,.38]});
let prefs=defaults();
try{
 const saved=JSON.parse(localStorage.getItem(storageKey)||'null');
 if(saved){
  if(['standard','compact','focus','desk'].includes(saved.mode))prefs.mode=saved.mode;
  if(['auto','expanded','collapsed'].includes(saved.nav))prefs.nav=saved.nav;
  for(const [name,n] of [['wide',3],['medium',2]])if(Array.isArray(saved[name])&&saved[name].length===n&&saved[name].every(v=>Number.isFinite(v)&&v>0))prefs[name]=saved[name];
 }
}catch{}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(prefs))}catch{}}
let layout='',drag=null;
function applyNav(){
 const horizontal=window.innerWidth<800;
 const nav=horizontal?'horizontal':prefs.mode==='focus'?'collapsed':prefs.nav==='auto'?(window.innerWidth<1510?'collapsed':'expanded'):prefs.nav;
 shell.dataset.nav=nav;
 navToggle.hidden=horizontal||prefs.mode==='focus';
 navToggle.setAttribute('aria-expanded',String(nav==='expanded'));
 navToggle.title=nav==='expanded'?'折叠实验目录':'展开实验目录';
 navToggle.setAttribute('aria-label',navToggle.title);
}
function arrange(next){
 // Only move existing data panels when the breakpoint changes; model, renderer,
 // controls, event bindings and experiment state remain in their original nodes.
 if(next===layout)return;
 layout=next;workspace.dataset.layout=next;
 if(next==='medium'){
  model.append(chart);
  settings.prepend(results);
  settings.append(section);
 }else{
  data.append(results,chart,section);
 }
}
function limits(){return layout==='wide'?[400,270,260]:[340,290]}
function columns(){return layout==='wide'?[model,data,settings]:[model,settings]}
function measure(){
 const n=layout==='wide'?3:2, available=workspace.clientWidth-(n===3?36:18),mins=limits();
 const sum=prefs[layout].reduce((a,b)=>a+b,0);
 let widths=prefs[layout].map((weight,i)=>Math.max(mins[i],weight/sum*available));
 let extra=widths.reduce((a,b)=>a+b,0)-available;
 // When resizing the viewport, proportionally distribute only the space above floors.
 const spare=widths.reduce((s,w,i)=>s+Math.max(0,w-mins[i]),0);
 if(extra>0&&spare>0)widths=widths.map((w,i)=>w-extra*Math.max(0,w-mins[i])/spare);
 widths=widths.map(Math.round);
 const remainder=available-widths.reduce((a,b)=>a+b,0);widths[0]+=remainder;
 workspace.style.setProperty('--left-width',widths[0]+'px');
 workspace.style.setProperty('--middle-width',widths[1]+'px');
 if(n===3)workspace.style.setProperty('--right-width',widths[2]+'px');
 first.setAttribute('aria-valuenow',String(Math.round(widths[0]/available*100)));
 first.setAttribute('aria-valuemin','0');first.setAttribute('aria-valuemax','100');
 second.setAttribute('aria-valuenow',String(Math.round((widths[0]+widths[1])/available*100)));
 second.setAttribute('aria-valuemin','0');second.setAttribute('aria-valuemax','100');
}
function stickyPanels(){
 const head=document.querySelector('header').getBoundingClientRect().height;
 for(const col of [model,data,settings])col.classList.toggle('keep-visible',layout==='wide'&&col.getBoundingClientRect().height<=window.innerHeight-head-20);
}
function refresh(){
 applyNav();shell.dataset.mode=prefs.mode;modeSelect.value=prefs.mode;
 const w=workspace.clientWidth;
 const next=prefs.mode==='focus'?'focus':w>=1110?'wide':w>=720?'medium':'narrow';
 arrange(next);
 if(next==='wide'||next==='medium')measure();
 stickyPanels();
}
function adjust(index,delta,base){
 if(!['wide','medium'].includes(layout)||index>=columns().length-1)return;
 const w=base.slice(),mins=limits();
 delta=Math.max(mins[index]-w[index],Math.min(w[index+1]-mins[index+1],delta));
 w[index]+=delta;w[index+1]-=delta;
 const sum=w.reduce((a,b)=>a+b,0);prefs[layout]=w.map(v=>v/sum);measure();
}
function bindDivider(el,index){
 el.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  e.preventDefault();el.setPointerCapture(e.pointerId);
  drag={layout,index,start:e.clientX,widths:columns().map(c=>c.getBoundingClientRect().width)};
  document.body.classList.add('resizing-workspace');
 });
 el.addEventListener('pointermove',e=>{
  if(drag?.index===index&&drag.layout===layout)adjust(index,e.clientX-drag.start,drag.widths);
 });
 const finish=()=>{if(drag?.index===index){drag=null;document.body.classList.remove('resizing-workspace');save()}};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,finish);
 el.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();adjust(index,(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?40:12),columns().map(c=>c.getBoundingClientRect().width));save();
 });
 el.addEventListener('dblclick',()=>{prefs[layout]=defaults()[layout];refresh();save()});
}
bindDivider(first,0);bindDivider(second,1);
const principleToggle=document.getElementById('principleToggle'),principleBody=document.getElementById('principleBody');
function collapsePrinciple(collapsed){principleBody.hidden=collapsed;principleToggle.textContent=collapsed?'展开':'收起';principleToggle.setAttribute('aria-expanded',String(!collapsed));}
principleToggle.onclick=()=>collapsePrinciple(!principleBody.hidden);
modeSelect.onchange=()=>{prefs.mode=modeSelect.value;collapsePrinciple(['compact','desk'].includes(prefs.mode));refresh();save()};
navToggle.onclick=()=>{prefs.nav=shell.dataset.nav==='expanded'?'collapsed':'expanded';refresh();save()};
document.getElementById('layoutReset').onclick=()=>{prefs=defaults();collapsePrinciple(false);refresh();save()};
window.addEventListener('resize',refresh);
new ResizeObserver(refresh).observe(workspace);
const panelObserver=new ResizeObserver(stickyPanels);
for(const col of [model,data,settings])panelObserver.observe(col);
collapsePrinciple(['compact','desk'].includes(prefs.mode));refresh();
