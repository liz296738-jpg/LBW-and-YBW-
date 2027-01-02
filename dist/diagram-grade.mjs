import {answerRadius,gradeBeamAnswer,formatLimits,unitOf} from './beam-precision.mjs';
import {at,critical,curve,conditions,types,orders,fingerprint,matchPosition,locations} from './diagram-answer.mjs';
import {formatNumber as f} from './numbers.mjs';
const weights={value:25,sign:15,jump:15,curve:20,join:10,feature:10,side:5,rx:15};
const laws={N:'沿轴向平衡，ΔN = −ΣFx。拉力为正。',V:'竖向平衡，ΔV = ΣFy。向下集中力引起负跳量，dV/dx = −q。',M:'对微段取矩，ΔM = −ΣC。dM/dx = V，正弯矩画在下侧。'};
const fits=(v,w,scale=Math.abs(w))=>Number.isFinite(v)&&gradeBeamAnswer(v,{left:{N:w},right:{N:w},raw:{left:{N:w,V:0,M:0},right:{N:w,V:0,M:0}},jump:{N:0,V:0,M:0},scales:{left:{N:scale},right:{N:scale}}},'left','N')==='正确';
function change(c,s,h){
 const [a,b=0,d=0,e=0]=c;
 return [at(c,s),h*(b+2*d*s+3*e*s*s),h*h*(d+3*e*s),h*h*h*e];
}
const absMax=c=>Math.max(...[0,1,...critical(c)].map(t=>Math.abs(at(c,t))));
// Coefficients in normalized student coordinates, ordered by interpolation site.
const bases=[
 [[1]],
 [[1,-1],[0,1]],
 [[1,-3,2],[0,4,-4],[0,-1,2]],
 [[1,-5.5,9,-4.5],[0,9,-22.5,13.5],[0,-4.5,18,-13.5],[0,1,-4.5,4.5]]
];
const deriv=c=>c.length>1?c.slice(1).map((v,i)=>v*(i+1)):[0];
// Rebase interior samples only if an entire interval was evaluated using
// the student's rounded feature positions. Preserve each signed input error.
function rebase(a,b,k,view,events){
 if(!curve(a,b)||a.degree<2||(a.drawnX==null&&b.drawnX==null))return;
 const l=a.drawnX??a.x,r=b.drawnX??b.x,changes=[];
 for(let j=1;j<a.degree;j++){
  const t=j/a.degree,x=a.x+(b.x-a.x)*t,u=l+(r-l)*t,prop=j===1?'u':'v';
  if(events.some(z=>z>=Math.min(x,u)&&z<=Math.max(x,u)))return;
  const actual=view.inspect(u),ideal=view.inspect(x);
  if(gradeBeamAnswer(a[prop],actual,'right',k)!=='正确')return;
  changes.push([prop,ideal.right[k]+(a[prop]-actual.right[k]),answerRadius(actual.right[k],actual.scales.right[k])]);
 }
 const copy={...a};
 for(const [prop,value] of changes)copy[prop]=value;
 return {copy,changes};
}
function span(a,b,k,view,events){
 let c=curve(a,b);if(!c)return null;
 const basis=bases[a.degree],h=b.x-a.x;
 const values=[a.r,...(a.degree>=2?[a.u]:[]),...(a.degree===3?[a.v]:[]),b.l];
 const radii=[];let valid=true;
 values.forEach((v,i)=>{
  const end=i===values.length-1,x=end?b.x:a.x+h*i/(values.length-1),side=end?'left':'right';
  const p=view.inspect(x);
  valid&&=gradeBeamAnswer(v,p,side,k)==='正确';
  radii.push(answerRadius(p[side][k],p.scales[side][k]));
 });
 if(!valid&&gradeBeamAnswer(a.r,view.inspect(a.x),'right',k)==='正确'&&gradeBeamAnswer(b.l,view.inspect(b.x),'left',k)==='正确'){
  const alt=rebase(a,b,k,view,events);
  if(alt){
   c=curve(alt.copy,b);valid=true;
   alt.changes.forEach(([,v,r],j)=>{values[j+1]=v;radii[j+1]=r});
  }
 }
 if(!a.degree)radii[0]=Math.max(...radii);
 return {a,b,h,c,basis,radii,valid,scale:Math.max(...values.map(Math.abs))};
}
function envelope(s,t,prime=false){
 return s.basis.reduce((sum,L,i)=>sum+Math.abs(at(prime?deriv(L):L,t))*s.radii[i],0);
}
// On each subinterval between Lagrange roots the absolute-value envelope
// is polynomial. Check both signed residuals at endpoints and all stationary points.
function sameSpan(A,s,x,w){
 if(!s?.valid)return false;
 const offset=(x-s.a.x)/s.h,ratio=w/s.h,B=change(s.c,offset,ratio);
 const residual=A.map((v,i)=>v-B[i]);
 const guard=128*Number.EPSILON*Math.max(absMax(A),s.scale);
 const pieces=s.basis.map(L=>change(L,offset,ratio));
 const cuts=[0,...s.basis.slice(1,-1).map((_,i)=>((i+1)/(s.basis.length-1)-offset)/ratio).filter(t=>t>0&&t<1),1];
 for(let j=1;j<cuts.length;j++){
  const l=cuts[j-1],r=cuts[j],mid=(l+r)/2;
  const bound=A.map((_,i)=>pieces.reduce((z,L,n)=>z+Math.sign(at(L,mid))*s.radii[n]*L[i],0));
  for(const sign of [-1,1]){
   const diff=residual.map((v,i)=>sign*v-bound[i]);
   if(!diff.every(Number.isFinite)||[l,r,...critical(diff)].some(t=>t>=l&&t<=r&&at(diff,t)>guard))return false;
  }
 }
 return true;
}
const close=(a,b,L)=>Math.abs(a-b)<=64*Number.EPSILON*L;
function sideValue(nodes,x,side,L){
 const i=nodes.findIndex(p=>close(p.x,x,L)||p.x>x);
 if(i<0)return null;
 if(close(nodes[i].x,x,L))return nodes[i][side==='left'?'l':'r'];
 if(!i)return null;
 const a=nodes[i-1],b=nodes[i],c=curve(a,b);
 return c?at(c,(x-a.x)/(b.x-a.x)):null;
}
function canonicalNodes(ns,m,view,k){
 const events=locations(m,view.mapping);
 let ambiguous=false;
 const nodes=ns.map(n=>{
  const match=matchPosition(m,n.x,0,view.mapping);
  if(events.includes(n.x))return n;
  // Numerical equivalence of actual node coordinates also holds with snapping off.
  if(match.node&&view.mapping?.locate(n.x)===match.x)return {...n,x:match.x};
  // A display alias is for an event, never a reason to snap an arbitrary annotation.
  if(match.node&&!n.free&&!['manual','custom'].includes(n.position))return {...n,x:match.x};
  if(!n.mark||n.split)return n;
  const options=view.points.filter(p=>p.x>0&&p.x<m.L&&!p.jump[k]&&
   (n.mark==='零点'?p.right[k]===0&&p.names.includes(k==='M'?'零弯矩':'零剪力'):p.names.includes(k+' '+n.mark))&&
   Math.abs(n.x-p.x)<=answerRadius(p.x)&&!events.some(x=>(x-n.x)*(x-p.x)<0));
  if(options.length>1&&!options.some(p=>p.x===n.x))ambiguous=true;
  if(options.length!==1||options[0].x===n.x)return n;
  return {...n,drawnX:n.x,x:options[0].x};
 });
 return {nodes,ambiguous};
}
export function evaluate({model,solution:s,view},answer,mode='全部',reaction='given'){
 if(!s||!view||view.issue||answer.key!==fingerprint(model))return {blocked:view?.issue||'模型已改变或结构不可计算，请重新检查。'};
 const issues=[],stats={},L=model.L;
 function check(cat,pass,k,x,type,why=laws[k]){
  const a=stats[cat]??={yes:0,n:0};a.n++;if(pass){a.yes++;return}
  issues.push({cat,k,x,type,why});
 }
 if(!types.includes(mode)&&mode!=='全部')return {blocked:'请选择作答类型'};
 if(reaction==='self')for(const r of view.reactions){
  for(const j of ['Rx','R',...(['fixed','guide'].includes(r.kind)?['C']:[])]){
   const val=answer.rx[r.id+j];
   check('rx',val!=null&&val!==''&&fits(+val,r[j]),j,r.x,'支座反力或反力矩未填或错误','先作整体受力图。静定梁用平衡方程，超静定梁还需位移协调。反力错误会影响后续各段内力，请先校正反力。');
  }
 }
 for(const k of mode==='全部'?types:[mode]){
  const {nodes:ns,ambiguous}=canonicalNodes(answer.plots[k]??[],model,view,k);
  if(ambiguous)return {blocked:'该位置有多个可能的数学特征，请提高坐标精度后再提交。'};
  const V=(x,side)=>sideValue(ns,x,side,L);
  if(!ns||ns.length<2||ns[0].x!==0||ns.at(-1).x!==L||ns.some((p,i)=>!Number.isFinite(p.x)||i&&p.x<=ns[i-1].x||!p.split&&p.l!==p.r))return {blocked:'请检查区段顺序和左右极限。'};
  const populated=ns.some(n=>Number.isFinite(n.l)||Number.isFinite(n.r));
  const firstIssue=issues.length;
  if(k==='M')check('side',populated&&answer.positiveDown,k,0,'弯矩受拉侧绘图方向错误');
  // Score real beam events and physical spans, not the number of input handles.
  const xs=view.mapping.coords;
  const extras=ns.filter(n=>!xs.includes(n.x)&&n.l!==n.r);
  if(extras.length)check('join',false,k,extras[0].x,'非节点处出现额外跳变（共 '+extras.length+' 处）');
  for(const x of xs){
   const p=view.inspect(x),a=V(x,'left'),b=V(x,'right'),jump=p.jump[k];
   if(x>0&&x<L){
    if(jump){
     const tolerance=answerRadius(p.left[k])+answerRadius(p.right[k]);
     const rounded=a!=null&&b!=null&&fits(a,p.left[k])&&fits(b,p.right[k])&&
       Math.sign(b-a)===Math.sign(jump)&&Math.abs(b-a-jump)<=tolerance&&tolerance<Math.abs(jump)/2;
     check('jump',a!=null&&b!=null&&(fits(b-a,jump)||rounded),k,x,k+' 缺少突变或跳量错误');
    }
    else check('join',a!=null&&a===b,k,x,k+' 无对应节点作用却出现跳变或缺值');
   }
   for(const side of x===0?['right']:x===L?['left']:jump?['left','right']:['right']){
    const v=V(x,side),std=p[side][k];
    const result=v==null?'未填写':gradeBeamAnswer(v,p,side,k);
    if(result.includes('精度不足'))return {blocked:result};
    const hinge=k==='M'&&view.mapping.components.some(c=>c.kind==='hinge'&&close(c.x,x,L));
    const free=(x===0||x===L)&&!view.reactions.some(r=>r.x===x);
    const type=hinge?'内铰处弯矩应为零':free?'自由端边界条件错误':k+' '+(jump?(side==='left'?'左极限':'右极限'):'关键点')+' 数值错误或缺失';
    check('sign',v!=null&&(result==='正确'||Math.sign(v)===Math.sign(std)),k,x,k+' 符号错误或未填');
    check('value',result==='正确',k,x,type,hinge?'真实内铰释放弯矩，连续梁中间外支座不自动释放弯矩。':free?'自由端若有端力或端偶，还应计入它们的作用。':laws[k]);
   }
  }
  const spans=ns.slice(1).map((b,i)=>span(ns[i],b,k,view,xs));
  for(const e of s.elements){
   const ref=view.unloaded?[0]:conditions(k,e),degree=ref.length-1;
   let failure;
   for(let i=1;i<ns.length;i++){
    const a=ns[i-1],b=ns[i],piece=spans[i-1];
    const x=Math.max(e.a,a.x),end=Math.min(e.b,b.x),w=end-x;if(!(w>0))continue;
    const reason=a.degree!==degree?'区段曲线类型错误':!piece?'区段缺少独立条件或常数段端值不同':
     !sameSpan(change(ref,x-e.a,w),piece,x,w)?'区段函数偏离平衡解，请核对输入值与精度':'';
    if(reason){failure={x,reason};break}
   }
   check('curve',!failure,k,failure?.x??e.a,failure?.reason,laws[k]+' 由区段荷载逐次积分确定阶数及系数。');
  }
  for(const p of view.points){
   if(p.x===0||p.x===L||p.jump[k])continue;
   const extremum=p.names.find(t=>t.startsWith(k+' 极'));
   const zero=p.right[k]===0&&(p.names.includes(k==='M'?'零弯矩':k==='V'?'零剪力':'-'));
   if(!zero&&!extremum)continue;
   const i=ns.findIndex(n=>n.x>=p.x),q=ns[i],prev=ns[i-1],c=curve(prev,q);
   const actual=V(p.x,'right'),std=p.right[k];
   const t=(p.x-prev.x)/(q.x-prev.x),marked=ns.find(n=>close(n.x,p.x,L));
   const piece=spans[i-1],guard=128*Number.EPSILON*(piece?.scale||0);
   const consistent=piece?.valid&&actual!=null&&Math.abs(actual-std)<=envelope(piece,t)+guard;
   const zeroOK=marked?actual!=null&&fits(actual,0,p.scales.right[k]):consistent;
   const maxOK=marked?actual!=null&&fits(actual,std):consistent&&Math.abs(at(deriv(c),t))<=envelope(piece,t,true)+guard;
   if(zero)check('feature',zeroOK,k,p.x,'零点位置或数值错误');
   if(extremum)check('feature',maxOK,k,p.x,'极值位置或数值错误');
  }
  for(const n of ns.filter(n=>n.mark)){
   const p=view.inspect(n.x);
   const ok=n.mark==='零点'?!p.jump[k]&&((n.x!==0&&p.left[k]===0&&n.l===0)||(n.x!==L&&p.right[k]===0&&n.r===0)):
    p.names.includes(k+' '+n.mark)&&fits(n.r,p.right[k]);
   if(ok)continue;
   check('feature',ok,k,n.x,n.mark==='零点'?'零点标注错误':'极值标注错误');
  }
  // Only reveal positions the learner already knows. Detailed reference stays at level four.
  for(const issue of issues.slice(firstIssue)){
   if(xs.includes(issue.x))continue;
   const i=ns.findIndex(n=>n.x>=issue.x);
   if(i>=0)issue.x=ns[i].x===issue.x?(ns[i].drawnX??ns[i].x):(ns[i-1]?.drawnX??ns[i-1]?.x??0);
  }
  if(!populated)issues.splice(firstIssue,issues.length-firstIssue,{cat:'curve',k,x:0,type:'本图尚未作答',why:'先填写端点，再补充区间条件。'});
 }
 const active=Object.keys(stats),sum=active.reduce((s,c)=>s+weights[c],0);
 const total=active.reduce((s,c)=>s+weights[c]*stats[c].yes/stats[c].n,0)/sum;
 const score=issues.length?Math.min(99,Math.round(100*total)):100;
 // Keep diagnostic categories for tests and history, coalesce hints at one location.
 const groups=new Map();
 for(const i of issues){
  const id=i.k+'@'+i.x,group=groups.get(id)??{...i,types:new Set()};
  group.types.add(i.type);groups.set(id,group);
 }
 const hints=[...groups.values()].map(({types,...i})=>({...i,type:[...types].join('，')}));
 return {score,stats,issues,hints,summary:hints.length?'还有 '+hints.length+' 处需核对':'各项通过'};
}
export function explain(g,level,state){
 return (g.hints??g.issues).slice(0,80).map(i=>{
  const p=state.view.inspect(i.x);
  return i.k+'　x = '+f(i.x,7)+' m'+(level>=2?'　'+i.type:'')+(level>=3?'。'+i.why:'')+(level>=4&&types.includes(i.k)?' 按右减左，Δ'+i.k+' = '+f(p.right[i.k])+' − ('+f(p.left[i.k])+') = '+f(p.jump[i.k])+' '+unitOf(i.k):'');
 }).join('\n');
}
export function reference({solution:s,view}){
 return ['参考解答　水平向右、竖向向上、力偶逆时针为正',
 ...view.reactions.map(r=>'支座 #'+r.id+'　Rx = '+f(r.Rx)+' kN，Ry = '+f(r.R)+' kN，C = '+f(r.C)+' kN·m'),
 '节点内力　左 / 右，N、V 用 kN，M 用 kN·m',
 ...view.points.map(p=>f(p.x,6)+' m　'+types.map(k=>k+' '+formatLimits(p,k)).join('　')+'　'+p.names.join('、')),
 ...s.elements.map(e=>f(e.a)+' ～ '+f(e.b)+' m，t = x − '+f(e.a)+'\n'+types.map(k=>k+' = '+conditions(k,e).map((v,j)=>'('+f(v,7)+')'+['','t','t²','t³'][j]).join(' + ')).join('　'))].join('\n');
}
