import {cases} from './library.mjs';
import {details} from './plots.mjs';
import {critical} from './response.mjs';
import {length,reverse,strip} from './actions.mjs';
import {split,hinged} from './connections.mjs';
import {example,empty,member,support,force,moment} from './model.mjs';
import {importText} from './migration.mjs';
import {solve} from './solver.mjs';
import {draw,fmt} from './drawing.mjs';
import {validate} from './validation.mjs';
const $=id=>document.getElementById(id),names={nodes:'节点',members:'杆件',materials:'材料',sections:'截面',supports:'支座',loads:'荷载'};
const fields={nodes:[['x','X 坐标 (m)'],['y','Y 坐标 (m)']],members:[['startNode','起点','nodes'],['endNode','终点','nodes'],['material','材料','materials'],['section','截面','sections']],
 materials:[['E','弹性模量 E (GPa)']],sections:[['A','面积 A (cm²)'],['I','惯性矩 I (cm⁴)']]};
const types={memberForce:'杆内集中力',memberMoment:'杆内集中力偶',lineLoad:'区间线性荷载',fixed:'固定端',pin:'固定铰',roller:'滚动支座',force:'集中力',moment:'集中力偶'};
const statuses={Success:'计算通过',Invalid:'输入有误',Unstable:'结构不稳定',Unsupported:'暂不支持',Warning:'精度风险'};
let m=example(),choice={key:'nodes',i:1},tab='nodes',result,initial='portal',draft=null;
const past=[],ahead=[];
const snapshot=()=>structuredClone({m,choice});
function save(){past.push(snapshot());ahead.length=0}
function restore(from,to){
 if(!from.length)return;
 to.push(snapshot());({m,choice}=from.pop());draft=null;$('example').value='custom';render();
}
$('undo').onclick=()=>restore(past,ahead);$('redo').onclick=()=>restore(ahead,past);
$('fold').onclick=()=>{$('fold').textContent=document.querySelector('main').classList.toggle('folded')?'展开模型树':'收起模型树'};
$('new').onclick=()=>{initial='blank';$('example').value='custom';replace(empty());add('nodes')};
for(const a of cases)$('example').add(new Option(a.id+' · '+a.name,a.id));
const preset=id=>cases.some(a=>a.id===id)?structuredClone(cases.find(a=>a.id===id).m):id==='hinged'?hinged():id==='blank'?empty():example(id);
const refs=key=>m[key].map(n=>n.id);
const summaries={
 nodes:v=>(v.connection==='hinge'?'内铰 ':'')+fmt(v.x)+', '+fmt(v.y),members:v=>(v.releases.join('')||'')+' '+v.startNode+' → '+v.endNode,
 materials:v=>fmt(v.E)+' GPa',sections:v=>fmt(v.A)+' cm²',
 supports:v=>v.node+' · '+types[v.type],loads:v=>v.member?v.member+' · '+types[v.type]:v.node+' · '+(v.type==='moment'?fmt(v.mz)+' kN·m':fmt(Math.hypot(v.fx,v.fy))+' kN')
};
function tree(){
 const closed=new Set([...$('tree').querySelectorAll('details:not([open])')].map(e=>e.dataset.group));
 $('count').textContent=m.nodes.length+' 节点 / '+m.members.length+' 杆';
 $('tree').innerHTML=Object.entries(names).map(([k,name])=>`<details data-group="${k}" ${closed.has(k)&&choice.key!==k?'':'open'}><summary>${name} <button type="button" data-add="${k}" aria-label="新增${name}">＋</button></summary>`+
 m[k].map((v,i)=>`<button data-select="${k}:${i}" class="row ${choice.key===k&&choice.i===i&&!draft?'active':''}">${v.id}<span>${summaries[k](v)}</span></button>`).join('')+'</details>').join('');
}
function add(k){
 const ids=refs(k),prefix={nodes:'N',members:'M',materials:'Mat',sections:'S',supports:'R',loads:'F'}[k];
 let j=1;while(ids.includes(prefix+j))j++;const id=prefix+j,last=m.nodes.at(-1);
 const vacant=refs('nodes').find(n=>!m.supports.some(a=>a.node===n));
 const init={nodes:{id,x:(last?.x??-1)+1,y:last?.y??0},members:member(id,m.nodes.at(-2)?.id,last?.id,m.materials[0].id,m.sections[0].id),
 materials:{id,E:206},sections:{id,A:100,I:8000},supports:support(id,vacant??last?.id,'pin'),loads:force(id,last?.id,0,-10,m.analysis.caseId)};
 choice={key:k,i:m[k].length};draft=init[k];render();focusEditor();
}
function focusEditor(){if(innerWidth<=1000)$('editor').scrollIntoView({block:'start'})}
function editor(){
 const {key:k,i}=choice,v=draft??m[k][i];
 $('item').textContent=(draft?'新增':'')+names[k]+(v?' '+v.id:'');
 const form=$('editor');form.replaceChildren();if(!v)return;
 const field=(key,title,options)=>{
  const label=document.createElement('label');label.textContent=title;
  const el=document.createElement(options?'select':'input');el.id='edit-'+key;el.name=key;
  if(options){
   for(const o of options)el.add(new Option(key==='type'?types[o]:o,o));
  }else if(key==='id'){el.pattern='[A-Za-z0-9_一-龥\\-]{1,32}';el.maxLength=32;el.title='使用字母、数字、汉字、短横线或下划线'}
  else{el.type='number';el.step='any'}
  el.required=true;el.value=v[key]??'';label.append(el);form.append(label);
 };
 field('id','编号');
 for(const [key,title,ref] of fields[k]??[])field(key,title,ref?refs(ref):null);
 if(k==='nodes'){
  field('connection','节点连接',['rigid','hinge']);
  const s=$('edit-connection');s.options[0].text='刚接 · 共用转角';s.options[1].text='内铰 · 各端独立转动';s.value=v.connection||'rigid';
 }
 if(k==='members'){
  field('ends','转动释放',['none','i','j','ij']);
  const s=$('edit-ends');['无单独释放','i 端释放','j 端释放','两端释放'].forEach((t,k)=>s.options[k].text=t);
  s.value=v.releases.slice().sort().join('')||'none';
  if(!draft){
   const [a,b]=[v.startNode,v.endNode].map(id=>m.nodes.find(p=>p.id===id));
   const L=Math.hypot(b.x-a.x,b.y-a.y);
   form.insertAdjacentHTML('beforeend','<details id="splitbox"><summary>插入内铰 · L = '+fmt(L)+' m</summary><label>距 i 端 (m)<input id="splitX" type="number" step="any" value="'+L/2+'"></label><button id="split" type="button">分割并插铰</button></details>');
   $('split').onclick=()=>{
    try{
     if(form.dataset.dirty==='true')return error('请先应用属性修改');
     const next=structuredClone(m);split(next,i,$('splitX').valueAsNumber);
     save();m=next;choice={key:'nodes',i:m.nodes.length-1};$('example').value='custom';render();
    }catch(e){error(e.message)}
   };
  }
 }
 if(k==='members'&&!draft){
  form.insertAdjacentHTML('beforeend','<div class="actions"><button type="button" id="addAction">＋ 杆内荷载</button><button type="button" id="reverse">交换 i / j</button></div>');
  $('addAction').onclick=()=>{
   if(form.dataset.dirty==='true')return error('请先应用编辑');
   const L=length(m,v);add('loads');
   draft={...strip(0,L,-3),id:draft.id,member:v.id,caseId:m.analysis.caseId};render();focusEditor();
  };
  $('reverse').onclick=()=>{
   if(form.dataset.dirty==='true')return error('请先应用编辑');
   save();reverse(m,i);$('example').value='custom';render();
  };
 }
 if(k==='loads'&&v.member){
  field('member','所属杆件',refs('members'));
  field('type','荷载类型',['lineLoad','memberForce','memberMoment']);
  field('system','荷载坐标系',['global','local']);$('edit-system').options[0].text='全局 X / Y';$('edit-system').options[1].text='局部 x / y（左法线）';
  const group=document.createElement('div');form.append(group);
  const update=()=>{
   const type=$('edit-type').value,L=length(m,m.members.find(a=>a.id===$('edit-member').value));
   group.replaceChildren();
   const items=type==='memberMoment'?[['mz','逆时针力偶 (kN·m)',2]]:type==='memberForce'?[['fx','x 分力 (kN)',0],['fy','y 分力 (kN)',-5]]:
    [['end','区间终点 (m)',L],['fx','起点 qₓ (kN/m)',0],['fy','起点 qᵧ (kN/m)',-3],['endFx','终点 qₓ (kN/m)',0],['endFy','终点 qᵧ (kN/m)',-3]];
   for(const [key,t,val] of [['x','距 i 端 (m) · L = '+fmt(L),type==='lineLoad'?0:L/2],...items]){
    field(key,t);const el=$('edit-'+key);el.value=type===v.type?v[key]:val;group.append(el.parentElement);
   }
  };
  $('edit-type').onchange=update;$('edit-member').onchange=update;update();
 }else if(['supports','loads'].includes(k)){
  field('node','作用节点',refs('nodes'));
  field('type','类型',k==='loads'?['force','moment']:['fixed','pin','roller']);
  const group=document.createElement('div');form.append(group);
  const update=()=>{
   group.replaceChildren();const type=$('edit-type').value;
   for(const [key,title,val] of type==='roller'?[['normalDeg','约束法线角 (°)',90]]:type==='moment'?[['mz','逆时针力偶 (kN·m)',1]]:type==='force'?[['fx','全局 Fx (kN)',0],['fy','全局 Fy (kN)',-10]]:[]){
    field(key,title);const el=$('edit-'+key);el.value=v[key]??val;group.append(el.parentElement);
   }
  };
  $('edit-type').onchange=update;update();
 }
 form.insertAdjacentHTML('beforeend','<div class="actions"><button class="primary" id="apply">'+(draft?'添加':'应用修改')+'</button><button type="button" id="remove">'+(draft?'取消':'删除')+'</button></div><p class="hint" role="status" id="tip"></p>');
 $('tip').textContent=({nodes:'相同坐标的不同编号不会自动连接。',members:'局部 x 轴从起点指向终点。内铰节点优先于单杆释放设置。',supports:'法线角从全局 +X 逆时针量起。90° 限制竖向移动。',loads:'力的分量按全局坐标输入。'})[k]||'仅支持有限正数。';
 if(v.member)$('tip').textContent='区间两端强度相同为均布。切换坐标系后按新基准输入分量。';
 $('remove').onclick=()=>{
  if(!draft){
   if((k==='members'&&m.loads.some(l=>l.member===v.id))||(k==='nodes'&&[...m.members,...m.supports,...m.loads].some(a=>[a.node,a.startNode,a.endNode].includes(v.id)))||
   (['materials','sections'].includes(k)&&(m[k].length===1||m.members.some(a=>a[k==='materials'?'material':'section']===v.id))))return error('请先修改引用或保留至少一个材料和截面。');
   save();m[k].splice(i,1);$('example').value='custom';
  }
  draft=null;choice={key:'nodes',i:0};render();
 };
}
function error(msg){$('tip').className='hint bad';$('tip').textContent=msg}
$('editor').onsubmit=event=>{
 event.preventDefault();
 const {key:k,i}=choice,v=draft??m[k][i],data={};
 for(const e of event.target.querySelectorAll('input[name],select[name]'))data[e.name]=e.type==='number'?e.valueAsNumber:e.value;
 if(!/^[A-Za-z0-9_一-龥-]{1,32}$/u.test(data.id)||m[k].some((a,j)=>a.id===data.id&&j!==i))return error('编号重复或格式不正确。');
 if(Object.values(data).some(n=>typeof n==='number'&&!Number.isFinite(n))||['E','A','I'].some(x=>data[x]<=0))return error('请输入有限数值，刚度参数必须为正。');
 if(k==='members'&&(data.startNode===data.endNode||m.members.some((e,j)=>j!==i&&[e.startNode,e.endNode].includes(data.startNode)&&[e.startNode,e.endNode].includes(data.endNode))))return error('请选择两个不同的节点，避免重复杆件。');
 if(k==='supports'&&m.supports.some((s,j)=>j!==i&&s.node===data.node))return error('同一节点只能设置一个支座。');
 if(k==='members'){
  data.releases=data.ends==='none'?[]:[...data.ends];delete data.ends;
 }
 if(data.member){
  const L=length(m,m.members.find(a=>a.id===data.member));
  if(data.type==='lineLoad'?!(data.x>=0&&data.end>data.x&&data.end<=L*(1+8*Number.EPSILON)):!(data.x>0&&data.x<L))return error('位置越界。集中作用请放在杆内，区间满足 0 ≤ 起点 < 终点 ≤ L。');
 }
 save();
 if(k==='members'&&!draft&&data.startNode===v.endNode&&data.endNode===v.startNode){
  reverse(m,i);data.releases=v.releases;
 }
 if(!draft&&data.id!==v.id){
  const keys={members:['member'],nodes:['node','startNode','endNode'],materials:['material'],sections:['section']}[k]??[];
  for(const a of [...m.supports,...m.loads,...m.members])for(const name of keys)if(a[name]===v.id)a[name]=data.id;
 }
 m[k][i]=k==='supports'?support(data.id,data.node,data.type,data.normalDeg):
 k==='loads'?data.member?{...data,caseId:m.analysis.caseId}:data.type==='moment'?moment(data.id,data.node,data.mz,m.analysis.caseId):force(data.id,data.node,data.fx,data.fy,m.analysis.caseId):{...v,...data};
 draft=null;$('example').value='custom';render();
};
let kind='base',idx=0,probeId='';
const learning=()=>tab==='learn'||tab==='detail';
function detail(){
 const e=result.members[idx],x=Math.max(0,Math.min(e.L,Number($('at').value)||0));$('at').value=x;
 $('out').innerHTML=details(e,kind==='base'?'M':kind,x,$('where').value,tab==='learn');
 $('out').scrollTop=0;
}
$('plotbar').onclick=e=>{
 if(!e.target.dataset.plot||$('editor').dataset.dirty==='true')return;
 kind=e.target.dataset.plot;refresh();
 if(learning()&&result.members)detail();
};
$('plotbar').oninput=()=>refresh();
$('where').onchange=$('at').onchange=detail;
$('keypoint').onchange=()=>{if($('keypoint').value!==''){$('at').value=$('keypoint').value;detail()}};
$('bar').onchange=()=>{choice={key:'members',i:+$('bar').value};draft=null;render()};
function refresh(){
 const good=result?.status==='Success'&&$('editor').dataset.dirty!=='true';
 $('plotbar').querySelectorAll('button').forEach(b=>{b.classList.toggle('active',b.dataset.plot===kind);b.disabled=!good});
 $('stretch').hidden=kind!=='base';$('height').hidden=kind==='base';
 $('deform').disabled=!good||kind!=='base';
 const opts={kind,original:$('outline').checked,labels:$('labels').checked,size:+$('size').value,amp:Math.max(0,+$('amp').value||0),index:idx};
 $('legend').innerHTML=draw($('drawing'),m,good?result:null,choice,$('deform').checked,$('dims').checked,opts);
}
function results(){
 const s=result,good=s.status==='Success';
 $('state').textContent=statuses[s.status];$('state').className=good?'':'bad';$('deform').disabled=!good;
 for(const b of $('tabs').children)b.className=b.dataset.tab===tab?'active':'';
 $('out').replaceChildren();
 idx=choice.key==='members'&&!draft?choice.i:Math.min(idx,Math.max(0,m.members.length-1));
 $('probe').hidden=!good||!learning();document.querySelector('.center').classList.toggle('inspect',learning()&&good);
 if(!good){
  const p=document.createElement('p');p.className='diagnosis';p.textContent=s.status+' · '+s.message;$('out').append(p);
  if(!s.diagnostics||tab!=='diag')return;
 }
 if(learning()&&good){
  const e=s.members[idx];$('bar').replaceChildren(...s.members.map((a,i)=>new Option(a.id,i)));$('bar').value=idx;
  if(probeId!==e.id){$('at').value=e.L/2;probeId=e.id}
  $('at').max=e.L;
  $('keypoint').replaceChildren(new Option('关键点',''),...critical(e).map(x=>new Option(fmt(x)+' m',x)));
  detail();return;
 }
 const diag={freeResidual:'自由方程残差 (kN 等效)',forceX:'ΣFx (kN)',forceY:'ΣFy (kN)',moment:'ΣM (kN·m)',constraint:'约束位移 (m 等效)',compatibility:'端点协调 (m 等效)',memberResidual:'单元平衡 (kN 等效)',minPivot:'最小缩放主元',equilibrium:'相对平衡误差'};
 const [titles,rows]={
  nodes:[['节点','uₓ (mm)','uᵧ (mm)','θ (rad)'],s.nodes?.map(n=>[n.id,n.ux*1000,n.uy*1000,n.theta])],
  reactions:[['支座 / 节点','Rx (kN)','Ry (kN)','M (kN·m)'],s.reactions?.map(a=>[a.id+' / '+a.node,a.fx,a.fy,a.mz])],
  members:[['杆件','Nᵢ (kN)','Vᵢ (kN)','Mᵢ (kN·m)','Mⱼ (kN·m)'],s.members?.map(a=>[a.id,a.N,a.V,a.Mi,a.Mj])],
  diag:[['诊断指标','数值'],Object.entries(diag).map(([k,label])=>[label,s.diagnostics[k]])]
 }[tab];
 if(tab==='diag'&&s.eliminated?.length)$('out').insertAdjacentHTML('beforeend','<p class="diagnosis">'+s.eliminated.map(a=>a.node+' · '+a.reason).join('，')+'</p>');
 $('out').insertAdjacentHTML('beforeend','<table><thead><tr>'+titles.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((v,i)=>'<td>'+(i?fmt(v):v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>');
}
function calculate(){result=solve(m);results();refresh()}
function render(){$('undo').disabled=!past.length;$('redo').disabled=!ahead.length;$('editor').dataset.dirty='false';$('download').disabled=false;tree();editor();calculate()}
$('tree').onclick=$('drawing').onclick=event=>{
 const addKey=event.target.closest('[data-add]')?.dataset.add;
 if(addKey){event.preventDefault();return add(addKey)}
 const pair=event.target.closest('[data-select]')?.dataset.select;if(!pair)return;
 const [key,i]=pair.split(':');choice={key,i:+i};draft=null;render();focusEditor();
};
$('tabs').onclick=e=>{if($('editor').dataset.dirty!=='true'&&e.target.dataset.tab){tab=e.target.dataset.tab;results()}};
$('deform').onchange=$('dims').onchange=refresh;
$('solve').onclick=()=>{if(draft||$('editor').dataset.dirty==='true')$('editor').requestSubmit();else calculate()};
$('editor').oninput=e=>{if(!e.target.name)return;$('editor').dataset.dirty='true';$('state').textContent='编辑中 · 尚未应用';$('out').textContent='应用修改后重新计算';$('download').disabled=true;$('probe').hidden=true;refresh()};
function replace(v){idx=0;probeId='';kind='base';past.length=ahead.length=0;m=v;draft=null;choice={key:'nodes',i:1};tab='nodes';render()}
$('example').onchange=e=>{initial=e.target.value;replace(preset(initial))};
$('reset').onclick=()=>{$('example').value=initial;replace(preset(initial))};
$('upload').onclick=()=>{$('error').textContent='';$('source').value='';$('file').value='';$('io').showModal()};
$('file').onchange=async()=>{const file=$('file').files[0];if(!file)return;if(file.size>1048576){$('error').textContent='文件过大';return}$('source').value=await file.text()};
$('confirm').onclick=()=>{
 try{const model=importText($('source').value);if(model.members[0].type==='truss2d')throw Error('请在自由建模 → 平面桁架中打开');$('example').value='custom';replace(model);$('io').close()}
 catch(e){$('error').textContent=e.message}
};
$('download').onclick=()=>{
 try{validate(m)}catch(e){$('state').textContent='无法导出，请修正模型';return}
 const url=URL.createObjectURL(new Blob([JSON.stringify(m,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='structure-v2.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
};
new ResizeObserver(refresh).observe($('scene'));render();
