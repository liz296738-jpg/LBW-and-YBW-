import {empty,force,support} from '../planar/model.mjs';
export const bar=(id,startNode,endNode,material='Steel',section='S1')=>({id,startNode,endNode,type:'truss2d',material,section});
export function build(xy,links,loads,roller='B',angle=90){
 const m=empty();delete m.sections[0].I;
 m.nodes=xy.map(([x,y],i)=>({id:'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i],x,y}));
 m.members=links.split(' ').map(id=>bar(id,id[0],id[1]));
 m.supports=[support('R1','A','pin'),support('R2',roller,'roller',angle)];
 m.loads=loads.map(([node,x,y],i)=>force('F'+(i+1),node,x,y));
 return m;
}
const s=Math.sqrt(13),T=[[0,0],[4,0],[2,3]],P=[['C',0,-12]],tri='AB AC BC';
const square=[[0,0],[4,0],[4,4],[0,4]],dual=[['D',0,-10],['C',0,-10]],d=-10/Math.SQRT2/(1+Math.SQRT2),h=-d/Math.SQRT2;
const arr=[];
function add(id,title,topic,level,m,reactions,forces,proof){
 const reference=forces?{status:'Success',reactions,forces}:{status:'Unstable'};
 arr.push({id,title,topic,level,model:m,reference,proof,assumption:'平面铰接、节点作用、轴向二力杆。位移按小变形线弹性计算。',test:'见 tests-truss.mjs 与本版本验收记录'});
}
add('triangle','基础三角桁架','对称受力与节点法','基础',build(T,tri,P),[0,6,0,6],[4,-2*s,-2*s],'对 A 取矩得 4Bᵧ=24。A 点竖向平衡给出 AC=−6√13/3，水平平衡得 AB=4。');
add('warren','多三角桁架','三杆截面与取矩','进阶',build([[0,0],[4,0],[8,0],[2,3],[6,3]],'AB BC AD DB BE EC DE',[['B',0,-12]],'C'),[0,6,0,6],[4,4,-2*s,2*s,2*s,-2*s,-8],'两端各承担 6。截取 A、D，对 B 取矩得 −24−3N_DE=0。');
add('roof','对称屋架','斜屋面节点分解','进阶',build([[0,0],[8,0],[4,3],[4,0],[2,1.5],[6,1.5]],'AD DB AE EC CF FB DC ED FD',[['E',0,-6],['C',0,-4],['F',0,-6]]),[0,8,0,8],[32/3,32/3,-40/3,-25/3,-25/3,-40/3,6,-5,-5],'两端反力各 8。用 3∶4∶5 的方向余弦依次平衡 A、E 和 D，再取对称侧。');
add('bridge','三跨节间桥桁','等效节点力与零力杆','进阶',build([[0,0],[4,0],[8,0],[12,0],[2,3],[6,3],[10,3]],'AB BC CD AE EB BF FC CG GD EF FG',[['B',0,-9],['C',0,-9]],'D'),[0,9,0,9],[6,12,6,-3*s,3*s,0,0,3*s,-3*s,-12,-12],'两端各 9。E 点平衡给出 EB=3√13，竖向分量正好抵消 B 点荷载，BF=0。');
add('zero','含零力杆桁架','两杆共线与第三杆','基础',build([...T,[2,0]],'AD DB AC BC CD',P),[0,6,0,6],[4,4,-2*s,-2*s,0],'D 无外力，AD 与 DB 共线，垂直方向平衡得 CD=0。');
add('offset','非对称三角桁架','偏置顶点与力臂','基础',build([[0,0],[4,0],[1,3]],tri,P),[0,9,0,3],[3,-3*Math.sqrt(10),-Math.sqrt(18)],'顶点距 A 水平距离为 1，Bᵧ=12/4。分别解两端节点。');
add('inclined','斜向节点力','水平与竖向分量','基础',build(T,tri,[['C',4,-12]]),[-4,3,0,9],[6,-s,-3*s],'4Bᵧ=12×2+4×3。Aₓ=−4，B 点水平平衡得 AB=6。');
add('roller','斜向滚动支座','约束法线与反力分解','进阶',build(T,tri,P,'B',45),[-6,6,6,6],[10,-2*s,-2*s],'B 点法线角为 45°，Bₓ=Bᵧ=6，再解节点 B。');
add('redundant','交叉斜撑桁架','一次超静定与变形协调','挑战',build(square,'AB BC CD DA AC BD',dual),[0,10,0,10],[h,h-10,h,h-10,d,d],'交叉处未连接。对称性使两斜杆力同为 X，水平杆力为 −X/√2，竖杆力为 −10−X/√2。令轴向应变能对 X 的导数为零得 X=−10/[√2(1+√2)]。');
add('mechanism','无斜撑四边形','机构与稳定性','基础',build(square,'AB BC CD DA',dual),null,null,'上弦可水平瞬移而不产生一阶轴向伸长。需增加独立约束或斜撑。');
export const catalog=arr;
export const lesson=id=>structuredClone(arr.find(t=>t.id===id).model);
