import {conditions,orders,types} from './diagram-answer.mjs';
import {beamSegmentAt} from './general-beam.mjs';
import {formatNumber as f} from './numbers.mjs';

export function walk(box,state,go,hide){
 const {probeX:x,view,solution:s}=state;
 box.hidden=hide||!view||!!view.issue;
 if(box.hidden){box.replaceChildren();return}
 const points=view.points,p=view.inspect(x),i=points.indexOf(p);
 const prev=points.filter(a=>a.x<p.x).at(-1),next=points.find(a=>a.x>p.x);
 const e=beamSegmentAt(s,p.x),causes={N:'水平合力取反',V:'竖向合力',M:'合力偶取反'};
 box.innerHTML=`<div class="walk-line"><button id="walkPrev">上一关键点</button><b>${i<0?'探针':(i+1)+' / '+points.length}</b><button id="walkNext">下一关键点</button></div>
 <b>x = ${f(p.x,6)} m　${p.names.join('、')|| (i<0?'区段内部':'驻点候选')}</b>
 <table><thead><tr><th>内力</th><th>左限</th><th>右限</th><th>右减左</th></tr></thead><tbody>${types.map(k=>'<tr><td>'+k+'</td><td>'+(p.x?f(p.left[k],6):'—')+'</td><td>'+(p.x<s.L?f(p.right[k],6):'—')+'</td><td>'+(p.x&&p.x<s.L?f(p.jump[k],6):'—')+'</td></tr>').join('')}</tbody></table>
 <small>N、V 用 kN，M 用 kN·m</small>
 <p>${types.filter(k=>p.jump[k]).map(k=>'Δ'+k+' 取节点'+causes[k]).join('，')||(p.x&&p.x<s.L?'无集中作用引起的跳量。':'梁端只读梁内极限。')}</p>
 ${next?'至 '+f(next.x,6)+' m　'+types.map(k=>k+' '+orders[conditions(k,e).length-1]).join('，'):'已到梁右端。'}`;
 const buttons=box.querySelectorAll('button');
 [prev,next].forEach((t,j)=>{buttons[j].disabled=!t;if(t)buttons[j].onclick=()=>go(t.x)});
}
export function balanceSteps(fb,x,L){
 const left=fb.side==='left',sum=k=>fb.terms.map(t=>'('+f(t[k],6)+')').join(' + ')||'0';
 const terms=fb.terms.map(t=>{
  if(t.kind!=='distributed')return '构件 #'+t.id+'　M = ('+f(t.fy)+') × ('+f(t.x-x)+') + ('+f(t.couple)+') = '+f(t.moment)+' kN·m';
  const l=t.end-t.start;
  return '截取 #'+t.id+'　ℓ = '+f(l)+' m，F = −('+f(t.q0)+' + '+f(t.q1)+')ℓ/2 = '+f(t.force)+' kN，M = F × ('+f(t.start-x)+') − ℓ²('+f(t.q0)+' + 2 × '+f(t.q1)+')/6 = '+f(t.moment)+' kN·m'+(t.center==null?'。直接积分，不能用净力求作用点。':'');
 });
 return '<p><b>① 隔离 '+(left?'0 ～ '+f(x):f(x)+' ～ '+f(L))+' m 梁段，按所选极限计入节点作用。</b></p><p><b>② 对截面取矩</b></p>'+terms.map(v=>'<p>'+v+'</p>').join('')+'<p><b>③ 代入平衡式</b></p><p>N = '+(left?'−':'')+'['+sum('fx')+']</p><p>V = '+(left?'':'−')+'['+sum('fy')+']</p><p>M = '+(left?'−':'')+'['+sum('moment')+']</p>';
}
