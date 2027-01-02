import {solve} from '../planar/solver.mjs';
import {readJSON,validate} from '../planar/validation.mjs';
import {empty,force,support} from '../planar/model.mjs';
import {bar,catalog,lesson} from './library.mjs';
import {draw,fmt,title} from './drawing.mjs';
import {Tutor} from './tutor.mjs';
const tutor=new Tutor();
const $=id=>document.getElementById(id);
const labels={nodes:'节点',members:'杆件',supports:'支座',loads:'荷载',materials:'材料',sections:'截面'};
const tools=['选择 / 查看','添加节点','连接杆件','添加支座','施加载荷'];
const tips=['选择图中构件或模型树条目，编辑后自动重算。','点击画布添加节点，或在属性中输入坐标。靠近已有坐标时自动对齐。','依次选择起点和终点。交叉处不会自动连接。','选择节点，设置铰支座或滚动法线。','选择节点，输入全局 x、y 分力（kN）。'];
const options=(pairs,sel)=>pairs.map(([v,t])=>`<option value="${v}" ${v===sel?'selected':''}>${t}</option>`).join('');
const ids=k=>m[k].map(e=>[e.id,e.id]);
const input=(k,t,v,optional=false)=>`<label>${t}<input name="${k}" type="number" step="any" ${optional?'placeholder="未知"':'required'} value="${v??''}"></label>`;
const select=(k,t,p,v)=>`<label>${t}<select required name="${k}">${options(p,v)}</select></label>`;
const button=(k,t,on=false)=>`<button class="${on?'active':''}" data-key="${k}">${t}</button>`;
const current=()=>{const [k,i]=key.split(':');return [k,+i,m[k]?.[i]]};
const snapshot=()=>structuredClone({m,key});
let source='triangle',m=lesson(source),r,key='members:1',tool=0,start='',tab='members',draft=null,view,lock,history=[],future=[],editing=false,saved=JSON.stringify(m);
const changed=()=>editing||saved!==JSON.stringify(m);
const discard=()=>!editing||confirm('尚有未应用的输入，放弃输入？');
const leave=()=>!changed()||confirm('模型有未导出的更改，确认替换？');
window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue=true}});
function uid(k,prefix){
 const has=id=>m[k].some(e=>e.id===id);
 if(k==='nodes')for(const id of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')if(!has(id))return id;
 let i=1;while(has(prefix+i))i++;return prefix+i;
}
function commit(fn,keep=false){
 tutor.reset();
 history.push(snapshot());future=[];fn();editing=false;draft=null;start='';
 if(!keep){tool=0;lock=null}
 render();
}
function restore(from,to){
 if(!from.length||!discard())return;
 tutor.reset();to.push(snapshot());({m,key}=from.pop());editing=false;tool=0;start='';draft=lock=null;render();
}
function reset(data,id){
 tutor.reset();source=id;m=data;key=m.nodes.length?'nodes:0':'';draft=lock=null;editing=false;
 saved=JSON.stringify(m);tool=0;start='';history=[];future=[];$('sample').value=id;render();
 if(!m.nodes.length)setTool(1);
}
function create(k,v){
 tutor.reset();draft={k,v};key='';render();
}
function setTool(i){
 if(!discard())return;
 tutor.reset();editing=false;start='';draft=null;tool=i;lock=i===1?view:null;
 if(i===1)return create('nodes',{id:uid('nodes','N'),x:0,y:0});
 render();
}
function add(k,v,keep=false){
 commit(()=>{m[k].push(v);key=k+':'+(m[k].length-1)},keep);
}
function pick(a){
 if(!discard())return;
 editing=false;draft=null;
 const [kind,index]=a.split(':'),node=m.nodes[index]?.id;
 if(tutor.pick(kind,m[kind]?.[index]?.id)){key=a;updateStudy();return}
 tutor.reset();
 if(kind==='nodes'&&tool){
  if(tool===2){
   if(!start){start=node;key=a;render();return}
   if(node===start||m.members.some(e=>[e.startNode,e.endNode].includes(start)&&[e.startNode,e.endNode].includes(node))){$('tip').textContent='请改选另一节点，不能重复连接。';return}
   const id=start+node;
   add('members',bar(id.length<=32&&!m.members.some(e=>e.id===id)?id:uid('members','M'),start,node,m.materials[0].id,m.sections[0].id),true);return;
  }
  if(tool===3){
   const i=m.supports.findIndex(s=>s.node===node);
   if(i<0)return create('supports',support(uid('supports','R'),node,'pin'));
   a='supports:'+i;
  }
  if(tool===4)return create('loads',force(uid('loads','F'),node,0,-10,m.analysis.caseId));
 }
 key=a;tool=0;lock=null;start='';render();
}
function inspector(){
 let [k,i,v]=current();
 if(draft)({k,v}=draft);
 let fields='',meta='';
 if(v){
  if(k==='nodes')fields=input('x','x 坐标 / m',v.x)+input('y','y 坐标 / m',v.y);
  if(k==='members'){
   const f=r.members?.[i];
   fields=select('startNode','起点',ids('nodes'),v.startNode)+select('endNode','终点',ids('nodes'),v.endNode)+select('material','材料',ids('materials'),v.material)+select('section','截面',ids('sections'),v.section);
   if(f?.uncertain)meta='<p>近零待核，不能确定拉压</p>';else if(f)meta='<p>长度 '+fmt(f.L)+' m · '+title(f.N)+' '+fmt(f.N)+' kN</p>';
  }
  if(k==='loads'||k==='supports')fields=select('node','作用节点',ids('nodes'),v.node);
  if(k==='loads')fields+=input('fx','Fₓ / kN',v.fx)+input('fy','Fᵧ / kN',v.fy);
  if(k==='supports')fields+=select('type','约束', [['pin','固定铰支座'],['roller','方向滚动支座']],v.type)+input('normalDeg','滚动支座法线角 / °（从 +x 逆时针）',v.normalDeg??90);
  if(k==='materials'||k==='sections')fields=(k==='materials'?input('E','弹性模量 E / GPa',v.E,true):input('A','面积 A / cm²',v.A,true))+'<p>留空表示未知，仅支持稳定静定内力计算。</p>';
 }
 const entry=catalog.find(t=>t.id===source);
 $('inspect').innerHTML=(v?`<section><h2>${draft?'新建':'选中'}${labels[k]} · ${v.id}</h2>${meta}<form id="edit">${fields}<div class="row"><button class="primary">${draft?'添加':'应用修改'}</button><button type="button" id="remove">${draft?'取消':'删除'}</button></div></form><p id="notice" class="warn"></p></section>`:'<section>选择节点或杆件查看属性。</section>')+
 '<section><h2>分析条件</h2><p>'+m.materials.map(e=>e.id+' · E '+fmt(e.E)+' GPa').join('<br>')+'</p><p>'+m.sections.map(e=>e.id+' · A '+fmt(e.A)+' cm²').join('<br>')+'</p><p>铰接二力杆，仅承受节点力。理想模型中 V = M = 0，实际连接可能产生弯曲。</p><p>+x 向右，+y 向上。拉为正，压为负。</p></section>'+
 (entry?'<section><h2>'+entry.level+' · '+entry.topic+'</h2><p>'+entry.assumption+'</p></section>':'');
 if(!v)return;
 $('edit').oninput=()=>{
  editing=true;$('notice').textContent='输入尚未应用，当前模型保持原值。';$('dirty').textContent='编辑中';$('output').innerHTML='';$('state').textContent='应用修改后重新计算';refresh();
 };
 $('edit').onsubmit=e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.target));
  const next={...v};
  for(const [field,value] of Object.entries(data))next[field]=['x','y','fx','fy','normalDeg','A','E'].includes(field)?(value===''?null:Number(value)):value;
  if(next.type==='pin')delete next.normalDeg;
  if(['A','E'].some(x=>next[x]!=null&&next[x]<=0)){$('notice').textContent='请输入正数或留空';return}
  if(draft)add(k,next);else commit(()=>m[k][i]=next);
 };
 $('remove').onclick=()=>{
  if(draft){draft=null;editing=false;setTool(0);return}
  if(k==='nodes'&&(m.members.some(e=>[e.startNode,e.endNode].includes(v.id))||[...m.loads,...m.supports].some(e=>e.node===v.id))||
   ['materials','sections'].includes(k)&&(m[k].length===1||m.members.some(e=>e[k.slice(0,-1)]===v.id))){
   $('notice').textContent='请先解除关联，并保留至少一项材料及截面。';return
  }
  commit(()=>{m[k].splice(i,1);key=''});
 };
}
function report(){
 const d=r.structure,g=r.diagnostics;
 const ok=r.status==='Success';
 $('state').innerHTML='<b class="'+(ok?'ok':'warn')+'">'+r.message+'</b>'+(d?`<p>${d.mechanisms?'机构':d.D?'稳定超静定':'稳定静定'} · D = m + r − 2j = ${d.m} + ${d.r} − 2×${d.j} = ${d.D}　平衡矩阵秩 ${d.rank} / ${2*d.j}</p>`:'')+
 (ok?'<p>'+(r.analysis==='elastic'?(d.D?'直接刚度法':'节点平衡 × 直接刚度法')+' · 小变形':'独立节点平衡 · E 或 A 未知，未计算位移')+' · 节点残差 '+fmt(g.local)+' kN</p>':'');
 if(!ok){$('output').innerHTML='';return}
 const rows={members:['杆件','轴力 / kN','拉压','长度 / m','伸长 / mm'],nodes:['节点','uₓ / mm','uᵧ / mm'],reactions:['支座','节点','Rₓ / kN','Rᵧ / kN']};
 const mm=v=>v===null?'—':fmt(v*1000);
 $('output').innerHTML='<nav>'+[['members','杆件轴力'],['reactions','支座反力'],['nodes','节点位移']].map(([k,t])=>button('tab:'+k,t,k===tab)).join('')+'</nav><div class="scroll"><table><thead><tr>'+rows[tab].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+
 r[tab].map((e,i)=>{
  const a=(tab==='reactions'?'supports':tab)+':'+i;
  const cells=tab==='members'?[e.id,fmt(e.N),e.uncertain?'近零待核':title(e.N),fmt(e.L),mm(e.extension)]:tab==='nodes'?[e.id,mm(e.ux),mm(e.uy)]:[e.id,e.node,...['fx','fy'].map(k=>fmt(e[k])+(e.quality[k].status==='uncertain'?' 待核':''))];
  return '<tr data-key="'+a+'" class="'+(a===key?'active':'')+'">'+cells.map(t=>'<td>'+t+'</td>').join('')+'</tr>';
 }).join('')+'</tbody></table></div>';
}
$('scene').insertAdjacentHTML('beforebegin','<div class="bar" id="warp"><label><input id="moved" type="checkbox"> 桁架变形</label><label><input id="ref" type="checkbox" checked> 原轮廓</label><select id="factor" aria-label="变形倍率"><option value="0">自动放大</option><option value="1">真实 1×</option><option value="manual">手动倍率</option></select><input id="multiple" aria-label="手动倍率" type="number" min="0.01" max="1000000" value="100" style="width:86px" hidden><small id="scale"></small></div>');
$('warp').onchange=refresh;
function refresh(){
 const usable=!editing&&!tutor.quiz&&r.analysis==='elastic';
 $('warp').hidden=!usable;$('warp').style.display=usable?'flex':'none';
 if(!usable)$('moved').checked=false;
 const enabled=usable&&$('moved').checked;
 $('multiple').hidden=$('factor').value!=='manual';
 $('scale').textContent='';
 const factor=$('multiple').hidden?Number($('factor').value):Math.min(1e6,Math.max(.01,Number($('multiple').value)||1));
 view=draw($('scene'),m,editing||tutor.quiz?null:r,key,tutor.highlight(),lock,{enabled,original:$('ref').checked,factor,legend:$('scale')});
 if(enabled){
  $('legend').innerHTML='青色 · 变形后　灰虚线 · 原轮廓　橙色 · 位移方向　实际位移见节点位移表';
  return;
 }
 $('legend').innerHTML=(!editing&&!tutor.quiz&&r.members?'<b class="tension">━ 受拉 +</b><b class="compression">━ 受压 −</b><b class="zero">━ 零力</b>'+(r.members.some(e=>e.uncertain)?'<b>━ 近零待核</b>':'')+'':'')+'<span>○ 铰接</span><span>↘ 节点力</span><span class="spacer"></span><span>m · kN</span>';
}
function render(){
 r=solve(m);$('name').textContent=catalog.find(t=>t.id===source)?.title||'自定义桁架';
 $('dirty').textContent=changed()?'未导出':'';
 $('undo').disabled=!history.length;$('redo').disabled=!future.length;
 $('tools').innerHTML=tools.map((v,i)=>button('tool:'+i,v,i===tool)).join('');
 $('tip').textContent=start?'起点 '+start+' · 请选择终点':tips[tool];
 $('tree').innerHTML=Object.entries(labels).map(([k,name])=>'<details open><summary>'+name+' · '+m[k].length+'</summary>'+m[k].map((v,i)=>button(k+':'+i,v.id+(v.node?' @ '+v.node:''),key===k+':'+i)).join('')+(['materials','sections'].includes(k)?button('add:'+k,'＋'):'')+'</details>').join('');
 report();inspector();updateStudy();
}
function updateStudy(){
 tutor.render(m,r,updateStudy);refresh();
}
$('modes').onclick=e=>{
 const mode=e.target.dataset.mode;
 if(!mode||!discard())return;
 editing=false;draft=null;tool=0;start='';lock=null;
 tutor.reset();render();tutor.enter(mode,m,r);
 if(mode==='joint'&&current()[0]==='nodes')tutor.node=current()[2].id;
 if(mode!=='props'){key='';updateStudy()}
};
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-key]')?.dataset.key;
 if(!a)return;
 const [k,i]=a.split(':');
 if(k==='tool')return setTool(+i);
 if(k==='tab'){if(!editing&&tutor.mode==='props'){tab=i;report()}return}
 if(k==='add'){
  if(!discard())return;editing=false;tool=0;
  return create(i,i==='materials'?{id:uid(i,'Mat'),E:null}:{id:uid(i,'Sec'),A:null});
 }
 pick(a);
});
$('scene').onclick=e=>{
 if(tool!==1||e.target.closest('[data-key^="nodes:"]')||!discard())return;
 e.stopPropagation();
 const rect=$('scene').getBoundingClientRect();
 const [x,y]=view.world(e.clientX-rect.left,e.clientY-rect.top);
 const snap=(a,d)=>m.nodes.find(p=>Math.abs(p[d]-a)*view.k<8)?.[d]??Math.round(a*10)/10;
 const point={id:uid('nodes','N'),x:snap(x,'x'),y:snap(y,'y')};
 if(m.nodes.some(p=>p.x===point.x&&p.y===point.y))return;
 add('nodes',point,true);
};
$('fit').onclick=()=>{lock=null;refresh();if(tool===1)lock=view};
$('undo').onclick=()=>restore(history,future);$('redo').onclick=()=>restore(future,history);
$('sample').innerHTML=options([...catalog.map(t=>[t.id,t.title]),['custom','自定义桁架']],source);
$('sample').onchange=e=>{const v=e.target.value;if(!leave()){$('sample').value=source;return}if(v==='custom')blank();else reset(lesson(v),v)};
function blank(){
 const data=empty();data.materials=[{id:'Mat1',E:null}];data.sections=[{id:'S1',A:null}];reset(data,'custom');
}
$('blank').onclick=()=>{if(leave())blank()};
$('save').onclick=()=>{
 if(editing)return alert('请先应用修改');
 try{validate(m)}catch(e){return alert(e.message)}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:'application/json'}));
 a.download='truss-v2.json';a.click();saved=JSON.stringify(m);$('dirty').textContent='';setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('upload').onclick=()=>{$('error').textContent='';$('source').value=$('file').value='';$('io').showModal()};
$('cancel').onclick=()=>$('io').close();
$('file').onchange=async()=>{const f=$('file').files[0];if(f&&f.size<=1048576)$('source').value=await f.text();else $('error').textContent='请选择 1 MB 以内的 JSON'};
$('confirm').onclick=()=>{
 try{const data=readJSON($('source').value);if(data.members[0].type!=='truss2d')throw Error('请在二维刚架中打开此模型');
 if(leave()){reset(data,'custom');$('io').close()}}catch(e){$('error').textContent=e.message}
};
new ResizeObserver(()=>{lock=null;refresh();if(tool===1)lock=view}).observe($('scene'));render();
