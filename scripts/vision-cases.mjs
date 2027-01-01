// Reference cases authored independently of model responses.
// Beam coordinates in m, F uses global x/y, M counterclockwise, q downward.
const ref=[
 ['跨中集中力',6,'P0 R6 F3,0,-12'],
 ['偏心向上力',5,'P0 R5 F1,0,7'],
 ['三处集中力',8,'P0 R8 F2,0,-8 F4,0,-16 F6,0,-8'],
 ['左端固定',4,'C0 F4,0,-14'],
 ['右端固定',3,'C3 F0,0,9'],
 ['右外伸',7,'P0 R5 F7,0,-8'],
 ['左外伸',8,'P2 R8 F0,0,-11'],
 ['双外伸',8,'P2 R6 F0,0,-5 F8,0,-7'],
 ['两跨连续梁',8,'P0 R4 R8 U0,8,5'],
 ['三跨连续梁',9,'P0 R3 R6 R9 F4.5,0,-12'],
 ['带内铰悬臂与简支段',6,'C0 H2 R6 F4,0,-10'],
 ['内铰静定多跨梁',9,'P0 R3 H5 R9 F7,0,-12'],
 ['右下斜向力',6,'P0 R6 F2,6,-8'],
 ['左上斜向力',5,'C0 F5,-3,4'],
 ['水平向右',4,'C0 F4,9,0'],
 ['跨中顺时针力偶',6,'P0 R6 M3,-12'],
 ['自由端逆时针力偶',4,'C0 M4,14'],
 ['相反力偶',6,'C0 M2,-5 M6,5'],
 ['全跨均布',6,'P0 R6 U0,6,4'],
 ['局部向上均布',6,'C0 U2,5,-6'],
 ['端部均布',8,'P1 R7 U0,1,8 U7,8,8'],
 ['递增三角形',5,'P0 R5 T0,5,0,8'],
 ['递减三角形',6,'C6 T1,5,7,0'],
 ['梯形载荷',6,'P0 R6 T0,6,3,7'],
 ['向上梯形',8,'C0 T2,8,-4,-7'],
 ['变号分布',6,'P0 R6 T0,6,6,-6'],
 ['重叠均布',8,'P0 R8 U0,5,4 U3,8,3'],
 ['未知竖向力',5,'P0 R5 F2,0,?'],
 ['强度待定',4,'C0 U1,4,?'],
 ['力偶方向待定',6,'P0 R6 M3,?'],
 ['三角桁架',4,'TRUSS'],
 ['门式刚架',6,'FRAME']
];
const books=[
 ['6-4(g)',4,'P0 R4 F1,0,-10 F2,0,-20 F3,0,-10','Q64g'],
 ['6-2(i)',4,'P1 R3 U0,1,10 F2,0,-20 U3,4,10','Q62i'],
 ['6-5(a)',3,'C3 F0,0,6 U1,3,9','Q65a'],
 ['6-4(c)',3,'C0 M1,-10 M3,10','Q64c'],
 ['6-4(j)',3,'P0 R3 M0,-6 M3,-15 U0,3,4','Q64j'],
 ['6-5(d)',5,'P0 R4 M0,-20 F5,0,-20','Q65d'],
 ['6-4(f) · L=5a，均布 q 从 a 到 4a','?','P0 R? U?,?,?','Q64f']
];
function create([title,L,src,id],i){
 id=id||'B'+String(i+1).padStart(2,'0');
 if(['TRUSS','FRAME'].includes(src))return {title,id,L,reject:src,mdl:'UNKNOWN 超出范围 '+src};
 const parts=src.split(' ').map(s=>[s[0],...s.slice(1).split(',').map(x=>x==='?'?x:+x)]);
 const lines=parts.map(([k,x,a,b,c])=>({
  P:'SUPPORT PIN X='+x,R:'SUPPORT ROLLER X='+x+' ANGLE=90',C:'SUPPORT FIXED X='+x,H:'HINGE X='+x,
  F:'FORCE X='+x+' FX='+a+' FY='+b,M:'MOMENT X='+x+' M='+a,
  U:'UDL X='+x+' END='+a+' Q='+b,T:'LINEAR X='+x+' END='+a+' Q0='+b+' Q1='+c
 })[k]);
 const mdl=['MDL 1.0','UNITS m kN GPa cm2 cm4','BEAM L='+L+' E=? A=? I=?',...lines].join('\n');
 return {title,id,L,parts,mdl};
}
export const original=ref.map(create),textbook=books.map(create);
