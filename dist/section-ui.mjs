import {editor} from './section-editor.mjs';
import {properties,dims,shapes} from './section-geometry.mjs';
import {fmt as F,sectionGraphic,coords} from './section-graphic.mjs';
const e=editor(),key='mechanics.section.local.1';
const $=id=>document.getElementById('sl'+id);
const names={b:'宽 b',h:'高 h',tw:'腹板厚',tf:'翼缘厚 tf',D:'外径 D',t:'壁厚',top:'上翼缘宽',cap:'顶厚',offset:'腹板偏移',left:'左厚',right:'右厚',bottom:'底厚',width:'宽',height:'高',z:'位置 z',y:'位置 y',radius:'半径',rotation:'转角 °',skew:'顶点偏移',rectangle:'矩形',triangle:'三角形',circle:'圆'};
const btn=(id,value,go=false,off=false)=>`<button id="sl${id}" class="${go?'go':''}" ${off?'disabled':''}>${value}</button>`;
const pick=(id,value,list)=>`<select id="sl${id}">${Object.entries(list).map(([k,t])=>`<option value="${k}" ${k==value?'selected':''}>${t}</option>`).join('')}</select>`;
const inp=(k,v,t=names[k])=>`<label>${t}<input id="sl${k}" type="number" step="any" value="${Number.isFinite(v)?v:''}"></label>`;
const bar=(...a)=>'<div class="dp-bar">'+a.join('')+'</div>';
const metrics=a=>a.map(([t,v,u=''])=>`<div class="sl-row"><span>${t}</span><b>${typeof v==='string'?v:F(v)} ${u}</b></div>`).join('');
const pair=(a,b)=>F(a)+' / '+F(b);
function geometry(q){
 return metrics([['面积 A',q.A,'mm²'],['形心 z̄ / ȳ',pair(q.cz,q.cy),'mm'],['I_z',q.Iz,'mm⁴'],['I_y',q.Iy,'mm⁴'],['I_zy',q.Izy,'mm⁴'],['主轴 Ⅰ / Ⅱ · mm⁴',pair(q.principalMax,q.principalMin)],['主轴 Ⅰ 角度',q.principalAngle===null?'方向不唯一':F(q.principalAngle)+'°']])+
 '<details id="slMore"><summary>静矩、截面系数与回转半径</summary>'+metrics([['原轴 Q_z / Q_y · mm³',pair(q.Qz,q.Qy)],['W 上 / 下 · mm³',pair(q.Wtop,q.Wbottom)],['W 左 / 右 · mm³',pair(q.Wleft,q.Wright)],['r_z / r_y · mm',pair(q.rz,q.ry)],['极惯性矩 Jp',q.polar,'mm⁴']])+'<p>'+(q.torsion?q.torsion.source+'，J = Jp':'非圆或非同心截面不以 Jp 代替扭转常数。')+'</p></details>';
}
function steps(q){
 return `<details id="slSteps"><summary>展开子截面与平行移轴计算表</summary>
 <p>长度单位 mm。孔洞用负号。先将自身惯性矩转到统一方向，再令 Δz = zᵢ − z̄，Δy = yᵢ − ȳ。沿表格横向查看各项。</p>
 <div class="sl-scroll"><table><thead><tr>${['编号','ID','Aᵢ','zᵢ','yᵢ','Izc','AᵢΔy²','Iz','Iyc','AᵢΔz²','Iy','Izyc','AᵢΔzΔy','Izy'].map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>
 ${q.parts.map((p,i)=>'<tr>'+[i+1,p.id,p.A,...p.c,p.iz,p.Iz-p.iz,p.Iz,p.iy,p.Iy-p.iy,p.Iy,p.izY,p.Izy-p.izY,p.Izy].map(n=>'<td>'+(typeof n==='string'?n:F(n))+'</td>').join('')+'</tr>').join('')}</tbody></table></div>
 <p>A = ΣAᵢ，z̄ = ΣAᵢzᵢ / A，ȳ = ΣAᵢyᵢ / A。Izy = ∫(z−z̄)(y−ȳ)dA。主惯性矩为 (Iz+Iy)/2 ± √[((Iz−Iy)/2)² + Izy²]，主轴 Ⅰ 由 +z 向 +y 逆时针计。</p></details>`;
}
let mode,dialog,frame,drag,q,model,split=true,axes=true,snap=1,ref=0;
function notice(t){$('Note').textContent=t}
function on(id,fn,event='onclick'){if($(id))$(id)[event]=ev=>{try{fn(ev)}catch(err){notice(err.message)}}}
function field(k,fn){
 const input=$(k);if(!input)return;
 // Keep the load input mounted while recomputing the field during typing.
 if(mode==='stress'){
  input.oninput=()=>{
   fn(input.valueAsNumber);
   const left=$('Tools'),scroll=left.scrollTop;
   render(true);
   left.scrollTop=scroll;
  };
 }else input.onchange=()=>{try{fn(input.valueAsNumber);render()}catch(err){notice(err.message)}};
}
function select(k,fn){on(k,ev=>{fn(ev.target.value);render()},'onchange')}
function fileActions(){
 on('Save',()=>{localStorage.setItem(key,JSON.stringify(model));notice('已保存在当前浏览器')});
 on('Restore',()=>{const v=localStorage.getItem(key);if(!v)throw Error('本地尚无截面记录');e.load(JSON.parse(v));render()});
 on('Export',()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(model,null,2)],{type:'application/json'}));a.download='section-'+q.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)});
 on('Import',()=>$('File').click());
 on('File',async ev=>{
  try{const f=ev.target.files[0];if(!f)return;if(f.size>100000)throw Error('文件上限 100 kB');e.load(JSON.parse(await f.text()));render()}catch(err){notice('导入失败 · '+err.message)}finally{ev.target.value=''}
 },'onchange');
}
function controls(){
 const {shape,dims:p,selected:i}=e.s,parts=model?.parts??[],cur=parts[i];
 const keys=shape?dims[shape]:cur?['z','y',...(cur.type==='circle'?['radius']:['width','height',...(cur.type==='triangle'?['skew']:[])]),'rotation']:[];
 const others=Object.fromEntries(parts.flatMap((a,j)=>j===i?[]:[[j,a.id]]));if(!others[ref])ref=Object.keys(others)[0];
 $('Tools').innerHTML='<h3>截面类型</h3>'+pick('Shape',shape,{...shapes,'':'自定义组合'})+
 (shape?bar(btn('Detach','转为自定义编辑',true,!q)):'<h3>添加构件</h3>'+bar(...['rectangle','triangle','circle'].map(t=>btn(t,'＋'+names[t])))+bar(btn('rh','＋矩形孔'),btn('ch','＋圆孔')))+
 '<h3>构件 · '+parts.length+'</h3><div class="sl-list">'+parts.map((a,j)=>`<button data-index="${j}" aria-pressed="${!shape&&i===j}">${j+1}　${a.operation==='add'?'＋':'−'} ${names[a.type]}　${a.id}</button>`).join('')+'</div>'+
 (!shape?bar(btn('Remove','删除选中',false,!cur),btn('Undo','撤销',false,!e.undoable),btn('Redo','重做',false,!e.redoable))+inp('Snap',snap,'拖动吸附 mm · 0 关闭'):bar(btn('Undo','撤销',false,!e.undoable),btn('Redo','重做',false,!e.redoable)))+
 '<h3>截面文件</h3>'+bar(btn('Save','本地保存',false,!q),btn('Restore','恢复'),btn('Export','导出',false,!q),btn('Import','导入'))+'<p>仅保存几何。导入后可继续编辑各构件。</p>';
 $('Right').innerHTML='<h3>'+(shape?'独立尺寸':cur?'构件 '+cur.id:'请添加构件')+' · mm</h3>'+
 (!shape&&cur?pick('Operation',cur.operation,{add:'实体 · 正面积',subtract:'孔洞 · 负面积'})+'<p>'+(cur.type==='triangle'?'参考点为底边起点，顶点偏移从起点沿局部底边量取。':'位置为中心坐标。')+'</p>':'')+
 '<div class="sl-fields">'+keys.map(k=>inp(k,(shape?p:cur)[k],shape==='asymI'&&k==='tf'?'下翼缘厚':names[k])).join('')+'</div>'+
 (!shape&&parts.length>1?'<details id="slAlign"><summary>对齐到其他构件</summary>基准'+pick('Ref',ref,others)+pick('Way','001',{'001':'左边接右边','010':'右边接左边','100':'底边齐平','101':'底边接顶边','110':'顶边接底边','000':'左侧齐平','022':'形心 z 对齐','122':'形心 y 对齐'})+btn('Match','对齐')+'</details>':'')+
 (q?'<h3>几何性质</h3>'+geometry(q):'<p>有效几何确认后显示结果。</p>');
 $('Info').innerHTML=(q?steps(q):'');
 select('Shape',v=>{if(!v)e.detach();else e.edit(s=>{s.shape=v;s.selected=0})});
 for(const k of keys)field(k,v=>shape?e.edit(s=>s.dims[k]=v):e.change({[k]:v}));
 select('Operation',operation=>e.change({operation}));
 on('Match',()=>{ref=+$('Ref').value;e.align(ref,$('Way').value);render()});
 field('Snap',n=>{if(n<0||!Number.isFinite(n))throw Error('吸附步长须为非负数');snap=n});
 for(const [id,fn] of Object.entries({Detach:e.detach,Undo:e.undo,Redo:e.redo,Remove:e.remove,rectangle:()=>e.add('rectangle','add'),circle:()=>e.add('circle','add'),triangle:()=>e.add('triangle','add'),rh:()=>e.add('rectangle','subtract'),ch:()=>e.add('circle','subtract')}))on(id,()=>{fn();render()});
 for(const b of $('Tools').querySelectorAll('[data-index]'))b.onclick=()=>{if(shape)e.detach();e.select(+b.dataset.index);render()};
 fileActions();
}
function paint(m=model,result=q,f){
 frame=sectionGraphic($('Svg'),{model:m,q:result,split,axes,selected:e.s.shape?-1:e.s.selected,frame:f,...(mode==='stress'?display:{})});
}
function bindCanvas(){
 const svg=$('Svg');
 svg.onpointerdown=ev=>{
  if(!frame||ev.button!==0)return;
  const at=coords(svg,ev,frame),i=ev.target.dataset.part;
  if(mode==='stress'){observe(at);return}
  if(e.s.shape||i===undefined)return;
  e.select(+i);drag={at,id:ev.pointerId,i:+i,frame};svg.setPointerCapture(ev.pointerId);
 };
 svg.onpointermove=ev=>{
  if(!frame)return;
  const [z,y]=coords(svg,ev,frame);
  $('Coord').textContent='z '+F(z)+'　y '+F(y)+' mm';
  if(!drag||drag.id!==ev.pointerId)return;
  const m=structuredClone(model),p=m.parts[drag.i],round=x=>snap?Math.round(x/snap)*snap:x;
  drag.delta={z:round(p.z+z-drag.at[0]),y:round(p.y+y-drag.at[1])};
  Object.assign(p,drag.delta);paint(m,null,drag.frame);$('Coord').textContent='定位 '+pair(p.z,p.y)+' mm';
 };
 svg.onpointerup=ev=>{if(drag&&drag.id===ev.pointerId){if(drag.delta)e.change(drag.delta);drag=null;render()}};
 svg.onpointercancel=()=>{drag=null;render()};
}
import {analyze} from './section-stress.mjs';
import {normalizeSection,beamShapes} from './sections.mjs';
import {labTransfer,shaftSeed} from './app.mjs';
import {K} from './physics.mjs';
const buck={E:206,L:2400,support:'pinned',axis:'principalMin'},directions={principalMin:'主轴 Ⅱ · 最小惯性矩',principalMax:'主轴 Ⅰ · 最大惯性矩'};
let beamAxis='principalMin';
function transfer(target,params){labTransfer(target,q,params);dialog.close()}
function links(){
 if(!q?.connected)return;
 const planar=Math.abs(q.Izy)<=1e-12*Math.min(q.Iy,q.Iz);
 const {shape,dims:p}=e.s;
 const norm=normalizeSection({...p,shape});
 const three=Object.hasOwn(beamShapes,shape)&&dims[shape].every(k=>norm[k]===p[k]);
 const round=shape==='circle'&&p.D>=5&&p.D<=40;
 const axes=planar?{Iz:'原方向 · 形心 z 轴',Iy:'转向 · 形心 y 轴',...directions}:directions;
 if(!Object.hasOwn(axes,beamAxis))beamAxis='principalMin';
 const ok=q.A>=1&&q.A<=1e8&&q[beamAxis]>=100&&q[beamAxis]<=1e12;
 $('Info').innerHTML+=`<details id="slBeam"><summary>应用到通用梁或三维弯曲</summary>
 ${pick('BeamAxis',beamAxis,axes)}
 <p>通用梁沿选定主轴弯曲。梁文件只保存 A、I，换题、导入或恢复后请重新关联。${planar?'':'存在耦合，须转到主轴。'} A = ${F(q.A/100)} cm²，I = ${F(q[beamAxis]/10000)} cm⁴。${ok?'':'数值超出通用梁范围。'}</p>
 ${bar(btn('ToBeam','应用到通用梁',true,!ok),btn('To3D','三维弯曲 · Iz',false,!three))}
 <p>三维弯曲仅支持原七种标准截面和试件尺寸（外形 5–100 mm，另有壁厚限制）。${three?'':'此截面不兼容，不缩放。'}</p></details>
 <details id="slBuck"><summary>压杆稳定 · Euler 临界力</summary>
 ${pick('Support',buck.support,{pinned:'两端铰支',free:'一端固定一端自由',fixed:'两端固定',mixed:'一端固定一端铰支'})}
 ${pick('BuckAxis',buck.axis,directions)}
 <div class="sl-fields">${inp('E',buck.E,'E · GPa')}${inp('L',buck.L,'长度 mm')}</div><p id="slEuler"></p>
 <p>理想细长直杆，轴心受压。约束在两方向相同时弱轴先失稳，须另核对比例极限。三维压杆仅传实心圆直径 5–40 mm 与约束，长度与材料在实验中设置。</p>
 ${btn('ToBuck','传入三维压杆',false,!round)}</details>`;
 const k=K(buck),P=Math.PI**2*buck.E*q[buck.axis]/(buck.L*k)**2;
 $('Euler').textContent=buck.E>0&&buck.L>0&&Number.isFinite(P)&&P>0?'K = '+F(k)+'，Pcr = π²EI/(KL)² = '+F(P)+' kN':'请输入有效正长度与弹性模量';
 select('Support',v=>buck.support=v);select('BuckAxis',v=>buck.axis=v);
 field('L',v=>buck.L=v);field('E',v=>buck.E=v);
 select('BeamAxis',v=>beamAxis=v);
 on('ToBeam',()=>transfer('general',{axis:beamAxis}));
 on('To3D',()=>transfer('bending',{shape,...Object.fromEntries(dims[shape].map(k=>[k,p[k]]))}));
 on('ToBuck',()=>transfer('buckling',{d:p.D,support:buck.support}));
}
const loads={mode:'direct',N:-30,My:1,Mz:2,ey:18,ez:10,M:2,angle:35,T:0,nu:.3,kind:'ductile',ft:235,fc:300};
const labels={N:'轴力 N · kN',My:'My · kN·m',Mz:'Mz · kN·m',T:'T · kN·m',ey:'ey · mm',ez:'ez · mm',M:'M · kN·m',angle:'从 +y 向 +z °',ft:'拉限值 MPa',fc:'压限值 MPa',nu:'ν (−1, 0.5)'};
const criteria={max:'最高正应力',min:'最低正应力',theory1:'Ⅰ · 最大主应力',compress:'最小主应力',theory2:'Ⅱ · 最大伸长线应变',theory3:'Ⅲ · Tresca',theory4:'Ⅳ · von Mises'};
let display={},point=null,criterion='theory4';
function observe(x){
 if(!display.stress)return;
 try{display.stress.at(x);point=x;render()}
 catch(err){notice(err.message)}
}
function stressControls(keepInputs){
 const l=loads,keys=['N',...(l.mode==='direct'?['My','Mz']:l.mode==='resultant'?['M','angle']:['ey','ez']),'T'];
 const material=['nu','ft',...(l.kind==='ductile'?[]:['fc'])];
 const fields=keys=>'<div class="sl-fields">'+keys.map(k=>inp(k,l[k],labels[k])).join('')+'</div>';
 if(!keepInputs)$('Tools').innerHTML='<h3>截面与载荷</h3>'+bar(btn('Edit',shapes[e.s.shape]??'自定义截面',true),...(shaftSeed()?[btn('Shaft','读取三维圆轴当前值')]:[]))+
 pick('Mode',l.mode,{direct:'直接输入内力',eccentric:'轴力与偏心距',resultant:'合弯矩与方向'})+
 '<p>轴力拉正压负。'+(l.mode==='eccentric'?'My = N·ez，Mz = −N·ey。':l.mode==='resultant'?'My = M cos θ，Mz = M sin θ。':'输入总弯矩。')+'三种方式互斥。</p>'+fields(keys)+
 '<p>'+(q?.torsion?'圆轴扭转已启用。':'此截面仅支持 T = 0。')+'</p>'+
 bar(btn('Pull','轴拉'),btn('Push','轴压'),btn('Single','单偏心'),btn('Double','双偏心'))+
 '<details id="slMaterial" open><summary>材料与限值</summary>'+pick('Kind',l.kind,{ductile:'延性 · 拉压同屈服',brittle:'脆性 · 拉压分别比较',elastic:'线弹性 · 仅比较'})+fields(material)+'</details>';
 for(const k of [...keys,...material])field(k,v=>l[k]=v);
 select('Mode',v=>l.mode=v);select('Kind',v=>{l.kind=v;criterion=v==='brittle'?'theory1':'theory4'});
 on('Edit',()=>switchMode('geometry'));
 on('Shaft',()=>{const s=shaftSeed();e.edit(v=>{v.shape='circle';v.dims.D=s.diameter});Object.assign(l,s.loads);point=null;render()});
 for(const [id,N,ey,ez] of [['Pull',30,0,0],['Push',-30,0,0],['Single',-30,30,0],['Double',-30,24,20]])on(id,()=>{Object.assign(l,{mode:'eccentric',N,ey,ez,T:0});render()});
 $('Right').innerHTML='';$('Info').innerHTML='';
 display={};
 if(!q){$('Legend').textContent='请切回组合截面修正几何。';return}
 const r=analyze(q,l),{max,min,f,neutral,critical,ratio}=r,h=critical[criterion];
 if(!point)point=h.x;
 let v;try{v=r.at(point)}catch{point=h.x;v=r.at(point)}
 display={stress:r,focus:h,probe:point};
 const rating=ratio===null?'仅比较应力，未作强度判定。':(l.kind==='ductile'?'第四理论':'主应力拉压')+'限值比 '+F(ratio)+(ratio>1?' · 超出限值':' · 未超限');
 $('Right').innerHTML='<h3>截面极值 · MPa</h3>'+metrics([['最大拉应力',max.sigma>0?max.sigma:'无'],['最大压应力',min.sigma<0?min.sigma:'无']])+
 pick('Criterion',criterion,criteria)+
 `<p>★ (z, y) = (${h.x.map(F).join(', ')}) mm<br>${criteria[criterion]}　<b>${F(h[criterion]??(criterion==='compress'?h.s3:h.sigma))} MPa</b></p>${btn('Take','将危险点设为 P')}
 <p>${rating}。教学比较，未计安全系数。</p>
 <h3>观察点 P · mm</h3><div class="sl-fields">${inp('Pz',point[0],'z')}${inp('Py',point[1],'y')}</div>${bar(btn('Read','定位'),btn('Mohr','分析该点应力状态',true))}
 ${metrics([['σx',v.sigma,'MPa'],['τxy / τxz',pair(v.tauXY,v.tauXZ),'MPa'],['局部切向 τ',v.tau,'MPa'],['σ₁ ≥ σ₂ ≥ σ₃',[v.s1,v.s2,v.s3].map(F).join(' / ')],['τmax 面内 / 三维',pair(v.tauMaxInPlane,v.tauMax3D)]])}
 <p>莫尔圆采用轴向与局部正切向。径向为零主应力，角度相对轴向计。</p>`;
 $('Info').innerHTML=`<p>${F(f.N)} kN　My = ${F(f.My)}　Mz = ${F(f.Mz)}　T = ${F(f.T)} kN·m</p>
 <p><b>中性轴 · ${neutral.label}</b>　σx = ${F(r.c)} + (${F(r.a)}) y′ + (${F(r.b)}) z′　MPa</p>
 <p>一阶线弹性小变形。忽略 P–Δ、局部屈曲与塑性发展，不能用于压弯稳定判定。</p>
 <details id="slTheory"><summary>耦合弯曲与四种强度理论</summary>
 <p>z′、y′ 从形心起算。My = ∫z′σ dA，Mz = −∫y′σ dA。Izy = ${F(q.Izy)} mm⁴，D = IzIy − Izy²。a = −(IyMz + IzyMy)/D，b = (IzMy + IzyMz)/D。惯性积耦合两种曲率，中性轴方向由系数共同决定。</p>
 <p>各理论分别取全截面最大值，单位 MPa。第一、二理论展示拉向等效值，第三、四理论通常用于延性材料屈服比较。</p>
 ${metrics([1,2,3,4].map(i=>[criteria['theory'+i],critical['theory'+i]['theory'+i]]))}</details>`;
 select('Criterion',v=>criterion=v);on('Take',()=>observe(h.x));
 on('Read',()=>observe([$('Pz').valueAsNumber,$('Py').valueAsNumber]));
 on('Mohr',()=>transfer('mohr',v.seed));
}

function switchMode(next){mode=next;point=null;drag=null;render();$('Grid').scrollTop=0}
function render(keepInputs=false){
 const expanded=[...dialog.querySelectorAll('details[open]')].map(d=>d.id);
 const scrolled=['Tools','Center','Right'].map(k=>$(k).scrollTop);
 const stress=mode==='stress';
 $('Coord').textContent='z →　y ↑　mm';
 const previous=model;
 model=q=null;display={};notice('');
 $('Geometry').setAttribute('aria-pressed',!stress);$('Stress').setAttribute('aria-pressed',stress);
 $('Split').hidden=stress;$('Axes').hidden=stress;
 $('Svg').classList.toggle('sl-edit',!e.s.shape||stress);
 $('Split').setAttribute('aria-pressed',split);$('Axes').setAttribute('aria-pressed',axes);
 try{model=e.model();q=properties(model);if(!q.connected)notice('构件未沿边连通。仅可查看纯几何性质。')}
 catch(err){notice(err.message)}
 if(previous&&previous.revision!==model?.revision)document.dispatchEvent(new Event('lab:section-revised'));
 $('Summary').textContent=q?q.id+' · r'+q.revision+'　'+F(q.A)+' mm²':'待校验';
 $('Legend').innerHTML=stress?'<b style="color:#19597d">蓝色受压</b>　<b style="color:#ab4017">橙色受拉</b>　深线为中性轴 · 点击材料定位 P':
 'z →　y ↑　C 形心　'+(axes?'橙色形心轴 · 紫色主轴　':'')+(e.s.shape?'选择构件可转为编辑':'拖动构件或精确输入');
 if(stress){try{stressControls(keepInputs)}catch(err){notice(err.message);$('Right').textContent='请修正参数后重新计算。';$('Legend').textContent='当前仅显示几何轮廓'}}
 else{controls();links()}
 paint();
 for(const id of expanded){const d=document.getElementById(id);if(d)d.open=true}
 ;['Tools','Center','Right'].forEach((k,i)=>$(k).scrollTop=scrolled[i]);
}
export function openSectionLab(tab){
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='slDialog';dialog.className='ml-dialog';dialog.setAttribute('aria-label','组合截面与应力');
  dialog.innerHTML=`<div class="ml-top">${btn('Geometry','组合截面')}${btn('Stress','双向弯曲与偏心')}<span id="slSummary"></span>${btn('Close','关闭')}</div>
  <div id="slNote" role="status"></div><div id="slGrid">
  <div id="slTools"></div><div id="slCenter">
  <div class="dp-bar">${btn('Split','子截面')}${btn('Axes','坐标与主轴')}<span id="slCoord">z →　y ↑　mm</span></div>
  <svg id="slSvg" viewBox="0 0 560 424" aria-label="截面工作区"></svg>
  <div id="slLegend"></div><div id="slInfo"></div></div><div id="slRight"></div></div>
  <input id="slFile" type="file" accept=".json,application/json" hidden>`;
  document.body.append(dialog);on('Close',()=>dialog.close());on('Geometry',()=>switchMode('geometry'));on('Stress',()=>switchMode('stress'));
  on('Split',()=>{split=!split;render()});on('Axes',()=>{axes=!axes;render()});bindCanvas();
  dialog.addEventListener('keydown',ev=>ev.stopPropagation());
 }
 dialog.showModal();switchMode(tab);
}
