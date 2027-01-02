import {study,joint,cut} from './teaching.mjs';
import {solution,reactions} from './fbd.mjs';
import {grade,gradeZeros} from './practice.mjs';
import {fmt,title} from './drawing.mjs';
const $=id=>document.getElementById(id);
const names={props:'属性',zero:'零力杆',joint:'节点法',cut:'截面法',quiz:'练习'};
const tabs=(keys,id,attr)=>keys.map(k=>'<button data-'+attr+'="'+k+'" class="'+(id===k?'active':'')+'">'+names[k]+'</button>').join('');
const select=(id,label,keys,v)=>'<label>'+label+'<select id="'+id+'">'+keys.map(k=>'<option '+(k===v?'selected':'')+'>'+k+'</option>').join('')+'</select></label>';
function zeros(t){
 const group=kind=>[...t.zeros].filter(([,a])=>a.kind===kind).map(([id,a])=>{
  const f=t.r.members.find(e=>e.id===id);
  return '<p><strong>'+id+'</strong> · '+a.reason+(f.rawN?'。浮点初值 '+fmt(f.rawN)+' kN':'')+'</p>';
 }).join('')||'<p>本工况无此类杆件。</p>';
 const small=t.r.members.filter(a=>a.N&&a.certified&&Math.abs(a.N)<1e-10*t.r.diagnostics.scale);
 return '<h2>零力杆判断 · '+t.zeros.size+' 根</h2><h3>局部节点规则</h3>'+group('local')+
 '<h3>整体平衡确定</h3>'+group('global')+'<h3>近零与微力</h3><p>精度待核 '+([...t.near].join('、')||'无')+'。待核项不作零力判分。</p>'+
 small.map(a=>'<p>'+a.id+' · 真实非零 '+fmt(a.N)+' kN</p>').join('')+
 '<p>判断仅对当前荷载有效。零力杆仍参与刚度和稳定性计算，改变荷载后需重新分析。</p>';
}
function principle(k){
 return {zero:'先找无其他作用的节点。两杆不共线则都为零，三杆中两杆共线则第三杆为零。其余用完整平衡方程核对。',
 joint:'先用整体平衡求反力。假定杆力背离节点，分别向 x 和 y 投影，负值表示受压。',
 cut:'优先对另外两根截杆作用线的交点取矩，用有向力臂消去未知量，再列两个方向的力平衡。'}[k];
}
export class Tutor{
 mode='props';topic='zero';picked=new Set();
 get kind(){return this.mode==='quiz'?this.topic:this.mode}
 get quiz(){return this.mode==='quiz'}
 reset(){this.mode='props';this.model=null;this.picked.clear()}
 enter(mode,m,r){
  if(this.model!==m||this.result!==r){
   this.model=m;this.result=r;
   this.t=r.members?study(m,r):null;
   this.node=this.t?.steps[0]?.id??m.nodes[0]?.id;
   this.kept=new Set(m.nodes.slice(0,1).map(a=>a.id));
   this.center=m.nodes[1]?.id;this.target=null;
  }
  this.mode=mode;this.picked.clear();
 }
 pick(k,id){
  if(this.mode==='props')return false;
  if(this.kind==='joint'&&k==='nodes')this.node=id;
  else if(this.kind==='cut'&&k==='nodes')this.toggle(this.kept,id);
  else if(this.kind==='zero'&&this.quiz&&k==='members')this.toggle(this.picked,id);
  else if(this.quiz)return true;
  else return false;
  return true;
 }
 toggle(set,id){if(set.has(id))set.delete(id);else set.add(id)}
 highlight(){
  if(this.kind==='zero')return this.quiz?this.picked:new Set(this.t?.zeros.keys());
  if(this.kind==='cut')return new Set(this.q?.unknown?.map(a=>a.id));
 }
 render(m,r,update){
  $('modes').innerHTML=tabs(Object.keys(names),this.mode,'mode');
  if(this.mode==='props')return;
  const box=$('inspect'),out=$('output'),t=this.t,k=this.kind;
  out.innerHTML='';
  if(!t){box.innerHTML='<section>请先完成建模并通过结构校核。</section>';return}
  const ids=m.nodes.map(p=>p.id),set=this.kept;
  const q=this.q=k==='joint'?joint(t,this.node):k==='cut'?cut(t,[...set],this.center):null;
  let controls=this.quiz?'<h2>自主练习</h2><div class="row">'+tabs(['zero','joint','cut'],k,'topic')+'</div>':'<h2>'+names[k]+'分析</h2>';
  if(k==='zero')controls+=this.quiz?'<p>点选图中的所有零力杆，再次点击可取消。无零力杆时直接提交。</p><p>已选 '+([...this.picked].join('、')||'无')+'</p>':'<p>浅蓝边框标记已确认的零力杆。先用节点规则，再用整体平衡复核。</p>';
  if(k==='joint'){
   controls+=select('joint','点击画布节点或选择分析点',ids,this.node);
   if(!this.quiz)controls+='<h3>建议求解顺序</h3><div class="row">'+t.steps.map((a,i)=>'<button data-step="'+a.id+'" class="'+(a.id===this.node?'active':'')+'">'+(i+1)+' · '+a.id+'</button>').join('')+'</div>'+
   '<p>先代入局部零力杆，再逐点传递。'+(q.alternate?'此点也可独立起算。':!q.unknown.length?'此点用于已知杆力复核。':'')+'</p>'+
   (t.stalled.length?'<p class="warn">'+(r.structure.D?'超静定结构需要位移协调，结果取自刚度法。':'局部节点法无法继续。请用截面法、联立多个节点或完整平衡矩阵。')+' 剩余 '+t.stalled.join('、')+'</p>':'');
  }
  if(k==='cut'){
   controls+='<p>点击画布节点或勾选保留部分。浅蓝边框标记截杆。</p><div class="checks">'+ids.map(id=>'<label><input type="checkbox" value="'+id+'" '+(set.has(id)?'checked':'')+'>'+id+'</label>').join('')+'</div>'+select('center','取矩中心 O',ids,this.center);
   if(q.terms)controls+='<p>截断 '+q.unknown.map(a=>a.id).join('、')+' · 秩 '+q.rank+'</p>';
   if(!q.ok)controls+='<p class="warn">'+q.reason+'</p>';
   if(this.quiz&&q.ok){
    const choices=q.unknown.map(a=>a.id);
    if(!choices.includes(this.target))this.target=choices[0];
    controls+=select('target','目标杆',choices,this.target);
   }
  }
  const explain=()=>'<section>'+(k==='zero'?zeros(t):reactions(t)+(k==='joint'?'<details><summary>局部规则与零力复核</summary>'+zeros(t)+'</details>':'')+solution(t,q))+'</section>';
  box.innerHTML='<section>'+controls+'</section><div id="exercise"></div>';
  if(!this.quiz){
   out.innerHTML=explain();
   $('exercise').innerHTML='<section><p>'+principle(k)+'</p><p>自由体图和推导位于画布下方。</p><button id="jump">查看推导 ↓</button></section>';
   $('jump').onclick=()=>out.scrollIntoView({behavior:'smooth'});
  }else{
   $('state').textContent='自主练习 · 结果已隐藏。修改模型或切换题目将清空本次作答。';
   out.innerHTML='<section><h2>题目条件</h2>'+m.nodes.map(p=>p.id+' ('+fmt(p.x)+', '+fmt(p.y)+')').join('　')+' m<p>'+m.supports.map(s=>s.node+(s.type==='pin'?' 固定铰':' 滚动法线 '+s.normalDeg+'°')).join('　')+'</p><p>'+m.loads.map(l=>l.id+' @ '+l.node+' ('+fmt(l.fx)+', '+fmt(l.fy)+') kN').join('　')+'</p></section>';
   this.practice(explain);
  }
  box.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>{this.topic=b.dataset.topic;this.picked.clear();update()});
  box.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{this.node=b.dataset.step;update()});
  box.querySelectorAll('[type=checkbox]').forEach(b=>b.onchange=()=>{this.toggle(set,b.value);update()});
  for(const [id,field] of [['joint','node'],['center','center'],['target','target']])if($(id))$(id).onchange=e=>{this[field]=e.target.value;update()};
 }
 practice(explain){
  const {t,q,kind:k}=this,ex=$('exercise');
  if(k==='cut'&&!q.ok)return;
  const answers=[];
  if(k==='joint')for(const a of q.terms.filter(a=>a.type==='reaction')){
   const r=t.r.reactions.find(v=>v.id===a.id);
   if(Object.values(r.quality).some(a=>a.status==='uncertain')){ex.innerHTML='<section>支座反力近零待核，暂不判分。</section>';return}
   answers.push({id:r.id+' x',n:r.fx},{id:r.id+' y',n:r.fy});
  }
  if(k!=='zero')for(const a of q.terms.filter(a=>a.type==='member'&&(k==='joint'||a.id===this.target))){
   answers.push({id:a.id,n:t.zeros.has(a.id)?0:t.r.members.find(e=>e.id===a.id).N,bar:true});
  }
  if(k==='zero'&&t.near.size||answers.some(a=>a.bar&&t.near.has(a.id))){ex.innerHTML='<section>近零量未能可靠区分，暂不判分。可返回教学分析。</section>';return}
  const fields=answers.map((a,i)=>'<label>'+a.id+'<input name="n'+i+'" type="number" step="any" placeholder="带符号数值"></label>'+(a.bar?select('s'+i,a.id+' 状态',['请选择','受拉','受压','零力'],'请选择'):'')).join('');
  ex.innerHTML='<section><form id="quiz">'+(answers.length?select('unit','力的单位',['kN','N'],'kN')+'<p>拉正压负，保留至少三位有效数字。</p>':'')+fields+'<button class="primary">检查答案</button></form><div id="feedback" role="status"></div></section>';
  const feedback=$('feedback'),out=$('output'),conditions=out.innerHTML;
  $('quiz').oninput=()=>{feedback.innerHTML='';out.innerHTML=conditions};
  $('quiz').onsubmit=e=>{
   e.preventDefault();const form=new FormData(e.target);
   const errors=k==='zero'?gradeZeros(this.picked,t.zeros):answers.map((a,i)=>({id:a.id,reason:grade(form.get('n'+i),$('unit').value,a.bar?$('s'+i).value:null,a.n)})).filter(e=>e.reason);
   let level=1;
   const show=()=>{
    feedback.innerHTML=errors.length?'<p class="warn">第 '+level+' 级 · '+errors.map(e=>e.id+(level>=2?' '+e.reason:'')).join('、')+'</p>':'<p class="ok">全部正确</p>';
    if(level>=3)feedback.innerHTML+='<p>'+principle(k)+'</p>';
    if(level===4){
     out.innerHTML=conditions+explain()+'<section><h2>参考答案</h2>'+answers.map(a=>'<p>'+a.id+' = '+fmt(a.n)+' kN '+(a.bar?title(a.n):'')+'</p>').join('')+'</section>';
     feedback.innerHTML+='<p>解析已展开在画布下方。</p>';return;
    }
    feedback.innerHTML+='<button id="hint">'+(errors.length&&level<3?'下一提示':'查看完整解析')+'</button>';
    $('hint').onclick=()=>{level=errors.length?level+1:4;show()};
   };
   show();
  };
 }
}
