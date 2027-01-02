import {view,arrow,label,line,teal,orange,ink,purple,fmt,title} from './drawing.mjs';
function point(x,y,id){
 return `<circle cx="${x}" cy="${y}" r="5" stroke="${ink}" stroke-width="2" fill="white"/>`+label(x-12,y+19,id);
}
export function diagram(t,q){
 const section=!!q.origin;
 const pts=section?[...q.set].map(id=>t.pts.get(id)).concat(q.origin):[t.pts.get(q.id)];
 const w=section?590:430,h=section?350:306;
 const {xy}=view(pts,w,h,100);
 const at=id=>xy(t.pts.get(id));
 let s='';
 if(section){
  for(const e of q.inside){
   const [x,y]=at(e.startNode),[X,Y]=at(e.endNode);
   s+=line(x,y,X,Y,ink,4)+label((x+X)/2+10,(y+Y)/2-9,e.id);
  }
  const [x,y]=xy(q.origin);
  s+=`<circle cx="${x}" cy="${y}" r="13" stroke="${orange}" fill="none" stroke-dasharray="4 2" stroke-width="2"/>`+label(x+20,y-16,'O',orange);
 }
 q.terms.forEach((a,i)=>{
  const [x,y]=at(a.node),bar=a.type==='member',known=a.value!=null;
  const name=bar?(known?a.id+' '+fmt(a.value):'N·'+a.id+' ?'):a.id;
  const color=bar?(known?teal:orange):purple;
  const alike=q.terms.slice(0,i).filter(b=>b.node===a.node&&Math.abs(b.x*a.y-b.y*a.x)<1e-10).length;
  const L=Math.hypot(a.x,a.y)||1,offset=alike*17;
  if(bar&&!section)s+=line(x,y,x+105*a.x,y-105*a.y,'#b3ccd1',6);
  if(bar&&a.value===0)s+=label(x+73*a.x,y-73*a.y,name,color);
  else{
   const sign=bar&&known?Math.sign(a.value):1;
   s+=arrow(x,y,sign*a.x,sign*a.y,section?64:bar?87:112,color,name,sign<0,offset);
  }
 });
 for(const id of section?q.set:[q.id])s+=point(...at(id),id);
 s+=line(23,h-22,54,h-22,ink,1)+line(23,h-22,23,h-52,ink,1)+label(62,h-18,'x')+label(23,h-59,'y');
 return `<svg class="diagram" viewBox="0 0 ${w} ${h}" role="img" aria-label="实际自由体图">${s}</svg>`;
}
const sym=(a,reaction=false)=>a.type==='member'?(reaction?a.id:'N<sub>'+a.id+'</sub>'):a.id;
const signed=v=>v<0?'('+fmt(v)+')':fmt(v);
const sum=terms=>terms.join(' + ').replaceAll('+ (-','− (')||'0';
export function equations(q,reaction=false){
 const keys=q.origin?['x','y','arm']:['x','y'];
 return keys.map((k,i)=>{
  const name=['ΣFₓ','ΣFᵧ','ΣM<sub>'+q.origin?.id+'</sub>'][i];
  const symbolic=q.terms.map(a=>{
   const id=sym(a,reaction);
   if(k==='arm')return a.type==='member'?id+'·d<sub>'+a.id+'</sub>':'M('+id+')';
   return a.type==='member'?id+(k==='x'?' cos α':' sin α')+'<sub>'+a.id+'</sub>':id+'<sub>'+k+'</sub>';
  });
  const sub=q.terms.map(a=>signed(a[k])+(a.type==='member'?' × '+(a.value==null?sym(a,reaction):signed(a.value)):''));
  const simple=q.unknown.filter(a=>a[k]!==0).map(a=>signed(a[k])+' × '+sym(a,reaction));
  return '<div class="formula"><strong>'+name+' = 0</strong><div>'+sum(symbolic)+' = 0</div><div>'+sum(sub)+' = 0</div><b>'+sum(simple)+' = '+fmt(q.rhs[i])+'</b></div>';
 }).join('');
}
export function solution(t,q){
 if(!q.terms)return '<p class="warn">'+q.reason+'</p>';
 const section=!!q.origin;
 const lines=q.terms.map(a=>{
  const bar=a.type==='member',p=t.pts.get(a.node);
  const len=Math.hypot(a.x,a.y);
  const direction=len?fmt(Math.atan2(a.y,a.x)*180/Math.PI)+'°':'—';
  const arm=section?'<td>'+fmt(p.x-q.origin.x)+' × '+signed(a.y)+' − '+signed(p.y-q.origin.y)+' × '+signed(a.x)+' = '+fmt(a.arm)+'</td><td>'+fmt(len?a.arm/len:null)+'</td>':'';
  return '<tr><td>'+a.node+' · '+(bar?(a.value==null?'未知 ':'已知 '):a.type==='reaction'?'反力 ':'外力 ')+a.id+'</td><td>'+direction+'</td><td>'+fmt(a.x)+'</td><td>'+fmt(a.y)+'</td>'+arm+'</tr>';
 });
 const rows=q.terms.filter(a=>a.type==='member').map(a=>{
  const n=a.value??q.answer.get(a.id),ref=t.r.members.find(e=>e.id===a.id);
  if(n==null)return '';
  const note=t.zeros.has(a.id)?' · 零力（'+t.zeros.get(a.id).reason+'）':t.near.has(a.id)?' · 近零待核':' · '+title(ref.N);
  return '<p>'+a.id+' = '+fmt(n)+' kN'+note+(fmt(ref.N)!==fmt(n)?' · 全模型核对 '+fmt(ref.N)+' kN':'')+'</p>';
 }).join('');
 return '<h2>'+(section?'截面自由体 · 对 '+q.origin.id+' 取矩':'节点 '+q.id+' · 自由体')+'</h2>'+diagram(t,q)+
 '<p>橙色未知杆力假设受拉，青色为已知杆力，紫色为外力或支座合反力。箭头表示方向，重合箭头可错位显示。力用 kN，长度用 m。</p>'+
 '<h3>作用线与方向分解</h3><p>α 从 +x 逆时针量取。杆力沿轴线，分量为 N cos α、N sin α。表中杆件列给出方向余弦，其他行直接给出力分量。</p>'+
 (section?'<p>保留杆 '+(q.inside.map(e=>e.id).join('、')||'无')+'。力矩逆时针为正。d = Δx sin α − Δy cos α，外力矩为 Δx Fᵧ − Δy Fₓ。通过取矩点的作用线系数为零。</p>':'')+
 '<div class="scroll"><table><thead><tr><th>来源</th><th>α</th><th>x</th><th>y</th>'+(section?'<th>力矩系数或外力矩</th><th>有向力臂 / m</th>':'')+'</tr></thead><tbody>'+lines.join('')+'</tbody></table></div>'+
 '<h3>列式、代入与化简</h3>'+equations(q)+'<p>独立方程秩 '+q.rank+' · 未知数 '+q.unknown.length+'</p>'+
 (q.ok?'<h3>杆力结论</h3>'+rows:'<p class="warn">'+(q.reason||'此节点无法单独求解，需截面法、联立多个节点或求完整平衡矩阵。')+'</p>');
}
export function reactions(t){
 const r=t.reactions;
 return '<details><summary>先求支座反力 · '+r.source+'</summary>'+(r.eq.ok?'<p>绕 '+r.eq.origin.id+' 取矩。滚动支座沿法线 n，固定铰分解为 x、y 两项。</p>'+equations(r.eq,true):'<p>整体方程不足，本步采用'+r.source+'结果。</p>')+
 r.items.map(a=>'<p>'+a.id+' @ '+a.node+' = ('+fmt(a.fx)+', '+fmt(a.fy)+') kN</p>').join('')+'</details>';
}
