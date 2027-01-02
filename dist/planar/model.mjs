// m, kN, rad. Local x points from start to end, local y is its left normal.
export const units={length:'m',force:'kN',elasticModulus:'GPa',area:'cm2',inertia:'cm4',moment:'kN*m',angle:'deg'};
export const empty=()=>({schema:'mechanics.structure',version:2,units:{...units},nodes:[],members:[],
 materials:[{id:'Steel',E:206}],sections:[{id:'S1',A:100,I:8000}],supports:[],loads:[],
 loadCases:[{id:'LC1'}],analysis:{id:'Static',type:'linearStatic',caseId:'LC1'}});
export const member=(id,startNode,endNode,material='Steel',section='S1')=>({id,startNode,endNode,material,section,type:'frame2d',localAxis:'startToEnd',releases:[]});
export const support=(id,node,type,normalDeg=90)=>({id,node,type,...(type==='roller'?{normalDeg}:{})});
export const force=(id,node,fx,fy,caseId='LC1')=>({id,node,caseId,type:'force',system:'global',fx,fy});
export const moment=(id,node,mz,caseId='LC1')=>({id,node,caseId,type:'moment',system:'global',mz});
export function example(which='portal'){
 const m=empty();
 const pts=which==='portal'?[[0,0],[0,3],[5,3],[5,0]]:which==='elbow'?[[0,0],[0,3],[4,3]]:which==='simple'?[[0,0],[3,0],[6,0]]:[[0,0],[3,4]];
 m.nodes=pts.map(([x,y],i)=>({id:'ABCD'[i],x,y}));
 m.members=m.nodes.slice(1).map(({id},i)=>member('ABCD'[i]+id,'ABCD'[i],id));
 m.supports=[support('R1','A',which==='simple'?'pin':'fixed')];
 if(which==='portal')m.supports.push(support('R2','D','pin'));
 if(which==='simple')m.supports.push(support('R2','C','roller'));
 m.loads=which==='portal'?[force('F1','B',12,0),force('F2','C',0,-24)]:
 which==='simple'?[force('F1','B',0,-12)]:which==='elbow'?[force('F1','C',0,-10)]:[force('F1','B',10,-20)];
 return m;
}
export function rigidity(mat,sec){
 const E=mat.E*1e6;
 return {EA:E*(sec.A*1e-4),EI:E*(sec.I*1e-8)};
}
