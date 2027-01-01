// Textbook typography only. All equations mirror the existing teaching formulas.
// Native MathML works without a network, font service or external renderer.
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const subs={R_A:['R','A'],R_B:['R','B'],σ_1:['σ','1'],σ_2:['σ','2'],σ_3:['σ','3'],τ_max:['τ','max'],σ_r1:['σ','r1'],σ_r2:['σ','r2'],σ_r3:['σ','r3'],σ_r4:['σ','r4'],I_z:['I','z'],I_zi:['I','zi'],EI_z:['EI','z'],σ_x:['σ','x'],σx:['σ','x'],Pcr:['P','cr'],Jp:['J','p'],τavg:['τ','avg'],γmax:['γ','max'],ε横:['ε','横'],t_w:['t','w'],t_f:['t','f'],'A₀':['A','0'],'L₀':['L','0'],W上:['W','上'],W下:['W','下'],'dᵢ':['d','i'],A_i:['A','i'],Δy_i:['Δy','i']};
const pattern=new RegExp(Object.keys(subs).sort((a,b)=>b.length-a.length).join('|'),'g');
export function formatNotation(value){
 const source=String(value);
 let out='',pos=0;
 for(const match of source.matchAll(pattern)){
  const [base,sub]=subs[match[0]];
  out+=esc(source.slice(pos,match.index))+'<span class="math-inline"><i>'+esc(base)+'</i><sub>'+esc(sub)+'</sub></span>';
  pos=match.index+match[0].length;
 }
 return out+esc(source.slice(pos));
}
const tag=(name,...parts)=>'<'+name+'>'+parts.join('')+'</'+name+'>';
const v=x=>tag('mi',esc(x)),op=x=>tag('mo',esc(x)),n=x=>tag('mn',esc(x));
const row=(...parts)=>tag('mrow',...parts),sub=(base,index)=>tag('msub',v(base),typeof index==='number'?n(index):v(index));
const pow=(base,p)=>tag('msup',base,n(p)),frac=(top,bottom)=>tag('mfrac',top,bottom),root=x=>tag('msqrt',x);
const par=(...x)=>row(op('('),...x,op(')')),eq=(a,b)=>row(a,op('='),b),neg=x=>row(op('−'),x);
const A0=sub('A',0),L0=sub('L',0),Iz=sub('I','z'),Jp=sub('J','p'),tauAvg=sub('τ','avg');
const product=(...x)=>row(...x),deltaL=product(v('Δ'),v('L'));
const formulas={
 tension:()=>[eq(v('σ'),frac(v('F'),A0)),eq(v('ε'),frac(deltaL,L0)),eq(deltaL,frac(product(v('F'),L0),product(v('E'),A0)))],
 compression:()=>[eq(v('σ'),neg(frac(v('F'),A0))),eq(v('ε'),neg(frac(deltaL,L0))),eq(sub('ε','横'),neg(product(v('ν'),v('ε'))))],
 shear:()=>[eq(tauAvg,frac(v('V'),product(v('n'),v('A')))),eq(v('γ'),frac(tauAvg,v('G')))],
 torsion:()=>[eq(Jp,frac(product(v('π'),pow(v('d'),4)),n(32))),eq(v('τ'),frac(product(v('T'),v('ρ')),Jp)),eq(v('φ'),frac(product(v('T'),v('L')),product(v('G'),Jp)))],
 buckling:()=>[eq(sub('P','cr'),frac(product(pow(v('π'),2),v('E'),v('I')),pow(par(v('K'),v('L')),2))),eq(v('λ'),frac(product(v('K'),v('L')),v('i'))),eq(v('i'),root(frac(v('I'),v('A'))))],
 combined:()=>[eq(v('A'),frac(product(v('π'),pow(v('d'),2)),n(4))),eq(v('I'),frac(product(v('π'),pow(v('d'),4)),n(64))),eq(Jp,product(n(2),v('I'))),eq(sub('σ','x'),row(frac(v('N'),v('A')),op('−'),frac(product(v('M'),v('y')),v('I')))),eq(v('τ'),frac(product(v('T'),v('ρ')),Jp)),eq(sub('σ','1,3'),row(frac(v('σ'),n(2)),op('±'),root(row(pow(par(frac(v('σ'),n(2))),2),op('+'),pow(v('τ'),2))))),eq(sub('σ','r1'),sub('σ',1)),eq(sub('σ','r2'),row(sub('σ',1),op('−'),v('ν'),par(sub('σ',2),op('+'),sub('σ',3)))),eq(sub('σ','r3'),row(sub('σ',1),op('−'),sub('σ',3))),eq(sub('σ','r4'),root(row(pow(v('σ'),2),op('+'),n(3),pow(v('τ'),2))))],
 bending:(shape,support)=>[
  eq(Iz,product(tag('msub',op('∫'),v('A')),pow(v('y'),2),v('d'),v('A'))),
  sectionFormula(shape),
  eq(sub('σ','x'),neg(frac(product(v('M'),v('y')),Iz))),
  eq(product(v('E'),Iz,v('w'),op('″')),v('M')),
  ...(support==='cantilever'?[eq(sub('R','A'),v('F')),eq(sub('M','A'),product(v('F'),v('a')))]:[eq(sub('R','A'),frac(product(v('F'),par(v('L'),op('−'),v('a'))),v('L'))),eq(sub('R','B'),frac(product(v('F'),v('a')),v('L')))])
 ]
};
function sectionFormula(shape){
 let rhs;
 if(shape==='circle')rhs=frac(product(v('π'),pow(v('D'),4)),n(64));
 else if(shape==='tube')rhs=frac(product(v('π'),par(pow(v('D'),4),op('−'),pow(sub('d','i'),4))),n(64));
 else if(shape==='box')rhs=frac(row(v('b'),pow(v('h'),3),op('−'),par(v('b'),op('−'),n(2),v('t')),pow(par(v('h'),op('−'),n(2),v('t')),3)),n(12));
 else if(['i','t','channel'].includes(shape))rhs=product(op('∑'),par(sub('I','zi'),op('+'),sub('A','i'),pow(product(v('Δ'),sub('y','i')),2)));
 else rhs=frac(product(v('b'),pow(v('h'),3)),n(12));
 return eq(Iz,rhs);
}
export function renderPrinciple(el,type,shape='rect',support='simple'){
 const key=type+':'+(type==='bending'?shape+':'+support:'');
 if(el.dataset.formulaKey===key)return;
 el.dataset.formulaKey=key;
 const lines=formulas[type](shape,support);
 const hint=type==='combined'?'中间主应力 σ₂ = 0；第一、第二强度理论采用拉伸形式':type==='bending'?'a 为距左端的载荷位置；弯矩与挠曲线符号依坐标约定':type==='torsion'||type==='shear'?'弹性阶段关系式':'';
 el.innerHTML=lines.map(line=>'<div class="equation"><math xmlns="http://www.w3.org/1998/Math/MathML" display="block">'+line+'</math></div>').join('')+(hint?'<div class="formula-note">'+hint+'</div>':'');
}
