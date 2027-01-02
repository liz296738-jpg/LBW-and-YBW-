import {session,point,empty,types,orders,fingerprint,insert,locations,matchPosition,curve,at,critical} from './diagram-answer.mjs';
import {beamState,questionSketch} from './general-beam-ui.mjs';
import {formatNumber as fmt} from './numbers.mjs';
import {unitOf} from './beam-precision.mjs';
import {evaluate,explain,reference} from './diagram-grade.mjs';
import {catalog,variant} from './lesson-bank.mjs';
import {switchLesson} from './general-beam-ui.mjs';

import {componentTypes} from './general-beam.mjs';
function parameters(m){
 const unit=c=>c.kind==='point'?'Fx '+(c.fx??0)+'，Py '+c.value+' kN':c.kind==='couple'?c.value+' kN·m':
  c.kind==='udl'||c.kind==='linear'?c.value+(c.kind==='linear'?' → '+c.endValue:'')+' kN/m':
  componentTypes[c.kind].directional?(c.angle??90)+'°':'';
 return ['L = '+m.L+' m　E = '+m.E+' GPa　A = '+m.A+' cm²　I = '+m.I+' cm⁴',
 '水平向右、竖向荷载向下、力偶逆时针为正。',
 ...m.components.map(c=>'#'+c.id+' '+componentTypes[c.kind].name+'　'+c.x+(c.end!=null?' ～ '+c.end:'')+' m　'+unit(c))].join('\n');
}
function resolveX(x,width=0){
 if(!Number.isFinite(x))throw Error('请输入有效的梁上位置');
 if(!$('dpSnap').checked){tell('自定义位置 · '+x+' m');return {x,position:'manual',nodeId:undefined}}
 const hit=matchPosition(state.model,x,width,state.view?.mapping);
 if(hit.ambiguous)throw Error('附近有多个节点，未自动选择。请按已知参数输入完整位置，或关闭吸附。');
 tell((hit.node?'已吸附到模型节点':hit.grid?'已吸附到等分点':'自定义位置')+' · '+hit.x+' m');
 return {x:hit.x,position:hit.node?'node':'custom',nodeId:hit.id};
}
function place(x,y,width=0){
 try{
  const pos=resolveX(x,width);
  edit(d=>{const ns=d.plots[k];idx=insert(ns,pos.x,y);Object.assign(ns[idx],pos)});
 }catch(err){tell(err.message)}
}
const $=id=>document.getElementById(id), key='mvl-diagrams-1',opt=(v,t)=>`<option value="${v}">${t}</option>`;
const button=(id,t)=>`<button id="dp${id}" type="button">${t}</button>`;
const num=(id,t,v)=>`<label>${t}<input id="dp${id}" type="number" step="any" value="${v??''}" placeholder="待填"></label>`;
let dialog,S,k='V',idx=0,zoom=1,state,start,level=0,used=0,dirty=false,lesson,attempt,invalid=false;
const nodes=()=>S.data.plots[k],on=(id,fn)=>$('dp'+id).onclick=fn;
const tell=s=>$('dpNotice').textContent=state?.view?.issue||s;
function save(done=false){
 if(!S||!dirty&&!S.grade)return;
 const r={id:attempt,time:new Date().toISOString(),lesson:lesson?.title||'当前模型',modelId:lesson?.modelId,seed:lesson?.seed,generatorVersion:lesson?.generatorVersion,mode:$('dpMode').value,diagram:k,score:S.grade?.score??null,hintLevel:used,errors:[...new Set(S.grade?.issues?.map(i=>i.type)||[])],seconds:Math.round((Date.now()-start)/1000),status:done?'已完成':invalid?'模型已变更':'未完成'};
 try{const rows=records().filter(a=>a.id!==attempt);localStorage.setItem(key,JSON.stringify([r,...rows].slice(0,80)))}catch{tell('浏览器未允许本地记录。')}
}
function records(){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return []}}
function list(){
 $('dpHistory').textContent=records().map(r=>[r.time.slice(0,10),r.lesson,r.seed==null?'':'v'+(r.generatorVersion??1)+' · 种子 '+r.seed,r.mode,r.status,r.score==null?'':r.score+' 分','提示 '+r.hintLevel+' 级',r.seconds+' s',(r.errors??[]).join('、')].join(' ')).join('\n')||'还没有练习记录';
}
function reset(){
 state=beamState(true);S=session(state.model);idx=level=used=0;zoom=1;start=Date.now();attempt=start;invalid=dirty=false;
 if(lesson?.finger!==S.data.key)lesson=catalog.find(l=>fingerprint(l.modelData)===S.data.key);
 $('dpLesson').value=lesson?.modelId||'';
 $('dpQuestion').textContent=lesson?lesson.question+'　'+lesson.difficulty+'　'+lesson.knowledgeTags.join(' / '):'根据当前梁的支座与荷载，完成指定内力图。';
 $('dpKnown').textContent=parameters(state.model)+(state.view?.mapping.mergeNote?'\n计算与作图采用归并节点。'+state.view.mapping.mergeNote:'');
 $('dpVersion').value=String(lesson?.generatorVersion??2);
 $('dpSeed').value=lesson?.seed??1;
 $('dpReact').value='self';$('dpMode').value=k;
 // Construct a fresh problem statement. Do not clone result or probe layers.
 const svg=questionSketch();svg.setAttribute('class','dp-structure');svg.setAttribute('aria-label','原梁、约束与已知载荷');
 svg.querySelectorAll('[tabindex]').forEach(n=>{n.removeAttribute('tabindex');n.removeAttribute('role')});
 svg.querySelectorAll('[id]').forEach(n=>{const id=n.id;n.id='dp-'+id;for(const el of svg.querySelectorAll('[fill="url(#'+id+')"]'))el.setAttribute('fill','url(#dp-'+id+')')});
 $('dpStructure').replaceChildren(svg);
 tell(state.view?.issue||state.view?.mapping.mergeNote||'通常保留 3 位有效数字。邻近节点请用完整坐标。正弯矩画在下侧。');
 render();
}
function edit(fn,full=true){
 const graded=!!S.grade;S.edit(fn);level=0;dirty=true;
 if(graded){save();list()}feedback();if(full)render();else draw();
}
function draw(){
 const m=state.model,L=m.L,n=nodes(),vb=$('dpStructure').querySelector('svg').viewBox.baseVal,W=vb.width,H=Math.max(200,Math.min(360,W*.43)),a=W<450?50:60,w=W-2*a;
 const X=x=>a+w*x/L,sg=k==='M'&&S.data.positiveDown?1:-1;
 const range=+$('dpRange').value>0?+$('dpRange').value:20,Y=y=>H/2+sg*y*(H/2-24)/range;
 const svg=$('dpBoard');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
 $('dpSheet').style.width=(100*zoom)+'%';
 let out='',init=0;
 for(const y of [-range,-range/2,0,range/2,range]){
  out+=`<path d="M${a} ${Y(y)}h${w}" stroke="${y?'#d4e1e6':'#647e8e'}"/><text x="${a-7}" y="${Y(y)+4}" text-anchor="end">${fmt(y,3)}</text>`;
 }
 for(const x of locations(m,state.view?.mapping))out+=`<path stroke="#bdcdd5" stroke-dasharray="4 4" d="M${X(x)} 9V${H-16}"/><text x="${X(x)}" y="${H-2}" text-anchor="middle">${fmt(x,4)}</text>`;
 n.forEach((p,i)=>{
  const b=n[i+1],c=b&&curve(p,b);
  if(c){let d='';for(let j=0;j<=64;j++)d+=(j?' L':'M')+X(p.x+(b.x-p.x)*j/64)+' '+Y(at(c,j/64));
   out+=`<path d="${d}" stroke="#087f77" stroke-width="2.6" fill="none"/>`;
   if(critical(c).some(t=>Math.abs(at(c,t))>range))init++;
  }
  const x=X(p.x);
  if(p.split&&p.l!=null&&p.r!=null)out+=`<path d="M${x} ${Y(p.l)}V${Y(p.r)}" stroke="#b15c22" stroke-width="2"/>`;
  for(const y of new Set([p.l,p.r])){
   if(Math.abs(y)>range)init++;
   out+=`<circle data-p="${i}" cx="${x}" cy="${Y(y??0)}" r="${idx===i?7:5}" stroke="${idx===i?'#bf681f':'#087f77'}" stroke-width="2" fill="${y==null?'white':'#9fe0d8'}"/>`;
  }
  if(p.mark)out+=`<text x="${x}" y="15" text-anchor="middle">${p.mark}</text>`;
 });
 svg.innerHTML=out;
 svg.onclick=e=>{
  if(e.target.hasAttribute('data-p')){idx=+e.target.dataset.p;render();return}
  const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  let x=Math.max(0,Math.min(L,(pos.x-a)*L/w));
  const y=+(sg*(pos.y-H/2)*range/(H/2-24)).toPrecision(4);
  place(x,y,w*svg.getScreenCTM().a);
 };
 $('dpScale').textContent=k+' / '+unitOf(k)+(init?'　超出图幅，请增大量程':'');
 $('dpUndo').disabled=!S.back;$('dpRedo').disabled=!S.forward;
}
function render(){
 const n=nodes();idx=Math.min(idx,n.length-1);const p=n[idx],inside=idx>0&&idx<n.length-1,tail=idx===n.length-1;
 for(const el of dialog.querySelectorAll('[data-kindpick]')){el.disabled=$('dpMode').value!=='全部'&&el.dataset.kindpick!==k;el.setAttribute('aria-pressed',String(k===el.dataset.kindpick))}
 $('dpPoints').innerHTML=n.map((q,i)=>`<button data-pick="${i}" title="${q.x} m" aria-pressed="${i===idx}">${fmt(q.x,4)} m</button>`).join('');
 $('dpFields').innerHTML=`<div class="dp-grid">${num('X','位置 x (m)',p.x)}<label>标记<select id="dpMark"><option value="">普通点</option><option>零点</option><option>极大</option><option>极小</option></select></label></div>
 ${inside?'<label><input id="dpSplit" type="checkbox"> 此处有突变，分填左右极限</label>':''}
 <div class="dp-grid">${num('Left',p.split?'左极限':k+' ('+unitOf(k)+')',p.l)}${p.split?num('Right','右极限',p.r):''}</div>
 ${tail?'':`<label>到 ${fmt(n[idx+1].x)} m 的曲线<select id="dpDegree">${orders.map((s,i)=>opt(i,s)).join('')}</select></label>
 <div class="dp-grid">${p.degree>1?num('U',p.degree===2?'中点值':'1/3 处值',p.u):''}${p.degree===3?num('V','2/3 处值',p.v):''}</div>`}
 ${inside?button('Remove','删除此点'):''}`;
 $('dpX').disabled=!inside;
 if(inside){
  $('dpX').onchange=e=>{
   try{const pos=resolveX(e.target.valueAsNumber);
    if(!(pos.x>n[idx-1].x&&pos.x<n[idx+1].x))throw Error('坐标需在相邻两点之间');
    edit(d=>Object.assign(d.plots[k][idx],pos));
   }catch(err){tell(err.message);render()}
  };
  $('dpSplit').checked=p.split;$('dpSplit').onchange=e=>edit(d=>{const q=d.plots[k][idx];q.split=e.target.checked;q.r=q.split?null:q.l});
  on('Remove',()=>edit(d=>{d.plots[k].splice(idx,1);idx--}));
 }
 $('dpMark').value=p.mark;$('dpMark').onchange=e=>edit(d=>d.plots[k][idx].mark=e.target.value);
 if(!tail){$('dpDegree').value=p.degree;$('dpDegree').onchange=e=>edit(d=>{const q=d.plots[k][idx];q.degree=+e.target.value;q.u=q.v=null})}
 for(const [name,prop] of [['Left','l'],['Right','r'],['U','u'],['V','v']]){
  const el=$('dp'+name);if(el)el.oninput=()=>edit(d=>{const q=d.plots[k][idx];q[prop]=Number.isFinite(el.valueAsNumber)?el.valueAsNumber:null;if(!q.split)q.r=q.l},false);
 }
 $('dpSide').hidden=k!=='M';$('dpOrientation').value=S.data.positiveDown?'down':'up';
 const self=$('dpReact').value==='self';
 $('dpRx').innerHTML=(state.view?.issue?[]:state.view?.reactions)?.map(r=>`<b>支座 #${r.id}　x = ${fmt(r.x)} m</b><div class="dp-grid">${['Rx','R',...(['fixed','guide'].includes(r.kind)?['C']:[])].map(j=>{
  const t={Rx:'水平 → kN',R:'竖向 ↑ kN',C:'力偶 ↺ kN·m'}[j],id=r.id+j;
  return self?num(id,t,S.data.rx[id]):'<span>'+t+' '+fmt(r[j],6)+'</span>'
 }).join('')}</div>`).join('')||'本题无有效反力';
 for(const el of $('dpRx').querySelectorAll('input'))el.oninput=()=>edit(d=>d.rx[el.id.slice(2)]=el.value||null,false);
 draw();feedback();
}
function feedback(){
 const g=S.grade;
 $('dpGrade').textContent=g?.blocked|| (g?g.score+' 分　'+g.summary:'尚未判分');
 $('dpHintText').textContent=g&&!g.blocked&&level?explain(g,level,state):'';
 $('dpHint').disabled=!g?.issues?.length||level>=4;$('dpHint').textContent=level>=4?'已展示解答':'提示 '+(level+1)+' / 4';
 $('dpUsed').textContent=used?'已用 '+used+' 级提示':'未用提示';
 $('dpAnswer').textContent=level===4?reference(state):'';
 $('dpAnswer').hidden=level!==4;
}
function mount(){
 dialog=document.createElement('dialog');dialog.id='dmLab';dialog.className='ml-dialog';
 dialog.innerHTML=`<div class="ml-top"><strong>内力图练习</strong><select id="dpMode" aria-label="练习类型"><option value="N">轴力图 N</option><option value="V">剪力图 V</option><option value="M">弯矩图 M</option><option value="全部">综合 N / V / M</option></select><span id="dpUsed"></span>${button('Close','返回工作台')}</div>
 <div class="dp-main"><div class="dp-left"><b>练习题目</b><select id="dpLesson" aria-label="练习题目"><option value="">当前梁模型</option>${catalog.map(t=>opt(t.modelId,t.title)).join('')}</select><p id="dpQuestion"></p>
 <details><summary>生成相似题目</summary><label>参数版本<select id="dpVersion"><option value="2">v2 · 手算参数</option><option value="1">v1 · 复现 V2.7 记录</option></select></label>${num('Seed','随机种子',1)}${button('Variant','按种子生成')}${button('Another','下一道变式')}</details>
 <details><summary>已知参数 · 完整坐标</summary><p id="dpKnown" style="white-space:pre-wrap;overflow-wrap:anywhere"></p></details><details id="dpSupports"><summary>支座反力</summary><select id="dpReact"><option value="self">自己计算</option><option value="given">已知反力</option></select><div id="dpRx"></div></details>
 <details><summary>本机学习记录</summary>${button('Export','导出')}${button('Forget','清除')}<p id="dpHistory"></p></details></div>
 <div class="dp-center"><div class="dp-bar">${types.map(v=>'<button data-kindpick="'+v+'">'+v+'</button>').join('')}${button('Undo','撤销')}${button('Redo','重做')}${button('Clear','清空本图')}${button('Minus','缩小')}${button('Plus','放大')}</div>
 <div class="dp-view"><div id="dpSheet"><div id="dpStructure"></div><svg id="dpBoard" aria-label="学生绘图区"></svg></div></div>
 <div class="dp-bar"><b id="dpScale"></b><label>量程 ± <input id="dpRange" type="number" min="0" step="any" value="20"></label><label><input type="checkbox" id="dpSnap" checked> 吸附</label></div><p id="dpNotice" role="status"></p>
 <pre id="dpAnswer" hidden></pre></div>
 <div class="dp-right"><b>关键点与区段</b><div class="dp-bar">${num('New','新点 x (m)','')}${button('Add','添加点')}</div><div id="dpPoints"></div><div id="dpFields"></div>
 <label id="dpSide">弯矩正向<select id="dpOrientation"><option value="down">正值向下</option><option value="up">正值向上</option></select></label>
 <div class="dp-bar">${button('Submit','提交判分')}${button('Hint','提示')}${button('Reveal','查看解答')}</div><b id="dpGrade"></b><p id="dpHintText"></p>${button('Retry','重新作答')}</div></div>`;
 document.body.append(dialog);$('dpSupports').open=innerWidth>1170;
 dialog.onclose=()=>{if(!S)return;save(!!S.grade&&!S.grade.blocked);list()};
 on('Close',()=>dialog.close());
 dialog.onclick=e=>{
  const t=e.target.dataset;
  if(t.pick!==undefined){idx=+t.pick;render()}
  if(t.kindpick){k=t.kindpick;idx=0;render()}
 };
 $('dpMode').onchange=e=>{if(e.target.value!=='全部')k=e.target.value;idx=0;S.grade=null;level=0;save();list();render()};
 $('dpReact').onchange=()=>{S.grade=null;level=0;save();list();render()};
 $('dpOrientation').onchange=e=>edit(d=>d.positiveDown=e.target.value==='down');
 $('dpRange').oninput=draw;
 on('Plus',()=>{zoom=Math.min(4,zoom+.5);draw()});on('Minus',()=>{zoom=Math.max(1,zoom-.5);draw()});
 on('Add',()=>{place($('dpNew').valueAsNumber,null);$('dpNew').value=''});
 for(const op of ['Undo','Redo'])on(op,()=>{S[op.toLowerCase()]();dirty=true;level=0;save();list();render()});
 on('Clear',()=>edit(d=>{d.plots[k]=empty(state.model.L);idx=0}));
 on('Retry',()=>{if(confirm('保存本次记录并重新作答？')){save(!!S.grade&&!S.grade.blocked);reset();list()}});
 const grade=()=>{
  S.grade=evaluate(state,S.data,$('dpMode').value,$('dpReact').value);level=0;dirty=true;feedback();save(!S.grade.blocked);list();
 };
 on('Submit',grade);
 on('Hint',()=>{level++;used=Math.max(used,level);feedback();save(true);list()});
 on('Reveal',()=>{if(!S.grade)grade();if(!S.grade.blocked){used=level=4;feedback();save(true);list();$('dpAnswer').scrollIntoView({block:'nearest'})}});
 function choose(v){
  try{
   const def=catalog.find(l=>l.modelId===$('dpLesson').value);
   if(!def)throw Error('请先选一道经典题目');
   const next=v?variant(def,$('dpSeed').valueAsNumber,+$('dpVersion').value):def;
   if(!confirm('将本题载入工作台并开始新练习？可在工作台撤销换题。')){$('dpLesson').value=lesson?.modelId||'';return}
   save(!!S.grade&&!S.grade.blocked);lesson={...next,finger:fingerprint(next.modelData)};S=null;switchLesson(next.modelData);reset();list();
  }catch(e){tell(e.message)}
 }
 $('dpLesson').onchange=()=>choose(false);
 on('Variant',()=>choose(true));on('Another',()=>{$('dpSeed').value=+$('dpSeed').value+1;choose(true)});
 on('Export',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(records(),null,2)],{type:'application/json'}));a.download='diagram-practice.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)});
 on('Forget',()=>{if(confirm('清除本机内力图练习记录？')){localStorage.removeItem(key);dirty=false;S.grade=null;level=used=0;feedback();list()}});
 $('generalBeam').addEventListener('beamresults',()=>{
  if(S&&S.data.key!==fingerprint(beamState().model)){invalid=true;if(!S.grade)save();S=null;}
 });
 window.addEventListener('pagehide',()=>save(!!S?.grade&&!S.grade.blocked));
}
export function openDiagrams(){
 if(!dialog)mount();
 dialog.showModal();
 if(!S||S.data.key!==fingerprint(beamState().model)){
  const warn=invalid||!!S;reset();if(warn)tell('模型已变更，旧作答和成绩已失效，请重新核对。');
 }else render();
 list();
}
