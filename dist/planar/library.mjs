import {span,point,couple,strip} from './actions.mjs';
import {hinged} from './connections.mjs';
import {example,force,moment,support,member} from './model.mjs';
// Each model carries independent closed-form checks, in local signs and m, kN.
const EI=16480,EA=2060000;
export const cases=[];
function add(name,m,reference,proof){
 cases.push({id:'F'+String(cases.length+1).padStart(2,'0'),name,m,reference,proof});
}
function beam(type,loads,ends=[]){
 const m=span(type);m.members[0].releases=ends;if(loads)m.loads=loads;return m;
}
const cant=(...loads)=>beam('cantilever',loads),simple=(...loads)=>beam('simple',loads);
const tip=force('T','B',0,-6);
add('悬臂端力',cant(tip),{Ry:6,Rm:24,Mi:-24,V:6,v:-128/EI,t:-48/EI},'PL、−PL³/3EI、−PL²/2EI');
const col=cant(tip);col.nodes[1]={id:'B',x:0,y:4};
add('竖直悬臂轴压',col,{Ry:6,N:-6,u:-24/EA},'−PL/EA');
add('斜悬臂端力',example('incline'),{Rx:-10,Ry:20,Rm:100,N:-10,V:20},'局部投影 (3/5,4/5)，对 A 取矩');
add('悬臂均布',span('cantilever'),{Ry:12,Rm:24,v:-96/EI,t:-32/EI},'−qL⁴/8EI、−qL³/6EI');
add('悬臂递增三角',cant(strip(0,4,0,-3)),{Ry:6,Rm:16,v:-11*3*256/(120*EI)},'合力 6 作用于 2L/3，积分曲率');
add('简支跨中力',simple(point(2,0,-12)),{Ry:6,midM:12,midV:-16/EI},'PL/4、−PL³/48EI');
add('简支偏心力',simple(point(1,0,-12)),{Ry:9,By:3,midM:6},'左支座分担 3/4');
add('简支满跨均布',span(),{Ry:6,By:6,Mi:0,Mj:0,midM:6,midV:-10/EI},'qL²/8、−5qL⁴/384EI');
add('简支跨中力偶',simple(couple(2,8)),{Ry:2,By:-2,midM:-4},'力偶引起 −8 的弯矩跳跃');
add('两端固定均布',span('fixed'),{Ry:6,By:6,Mi:-4,Mj:-4,midM:2,midV:-2/EI,t:0,t0:0},'−qL²/12、qL²/24、−qL⁴/384EI');
add('一端固定一端铰接',span('prop'),{Ry:7.5,By:4.5,Mi:-6,Mj:0},'位移协调得 5qL/8、3qL/8');
add('单杆双端释放',beam('fixed',null,['i','j']),{Mi:0,Mj:0,midM:6,midV:-10/EI},'两端无矩，等效简支');
add('三铰门式刚架',hinged(),{Rx:4,Ry:6,Bx:-4,By:6},'整体竖向平衡，对顶铰分半取矩');
const door=example();door.supports=[support('R1','A','pin'),support('R2','D','roller')];
add('门式刚架',door,{Rx:-12,Ry:-7.2,By:31.2},'5By=24×5+12×3');
const elbow=example('elbow');elbow.supports=[support('R','A','fixed')];elbow.loads=[force('P','C',0,-8)];
add('L 形悬臂',elbow,{Ry:8,Rm:32,N:-8},'支座矩=8×4，竖杆受压');
const sl=example('elbow');sl.supports=[support('R','A','fixed')];sl.nodes[2].y=6;sl.loads=[force('P','C',4,-8)];
add('折线斜杆刚架',sl,{Rx:-4,Ry:8,Rm:56},'支座矩=8×4+4×6');
const mechanism=example('simple');mechanism.nodes[1].connection='hinge';
add('共线三铰机构',mechanism,{unstable:true},'中点竖向一阶无刚度');
const multi=structuredClone(elbow);multi.nodes.push({id:'D',x:-2,y:3});multi.members.push(member('BD','B','D'));multi.loads.push(force('Q','D',0,-6));
add('T 形共节点',multi,{Ry:14,Rm:20},'支座矩=32−12');
add('局部区间均布',simple(strip(1,3,-4)),{Ry:4,By:4,midM:6},'跨中左侧矩 4×2−2×0.5');
add('变号线性分布',cant(strip(0,4,3,-3)),{Ry:0,Rm:8},'正负三角合力相反，力偶 3×8/3');
add('悬臂端偶',cant(moment('T','B',5)),{Rm:-5,midM:5,v:40/EI,t:20/EI},'恒曲率 M/EI');
add('悬臂内力偶',cant(couple(1,8)),{Rm:-8,midM:0,v:28/EI,t:8/EI},'长 1 的常曲率段加 3 m 切线');
add('悬臂轴向区间力',cant({...strip(0,4,0),fx:3,endFx:3}),{Rx:-12,N:12,u:24/EA},'∫q(L−x)dx/EA');
add('悬臂斜向点力',cant(point(2,5,-6)),{Rx:-5,Ry:6,Rm:12,u:10/EA,v:-40/EI},'Pa²(3L−a)/6EI');
add('重叠区间荷载',simple(strip(0,3,-2),{...strip(1,4,-2),id:'q2'}),{Ry:6,By:6,midM:7},'对称叠加，左侧矩 12−4−1');
add('梯形分布',cant(strip(0,4,-1,-4)),{Ry:10,Rm:24},'均布 4 与三角 6 叠加');
add('两端固定跨中力',beam('fixed',[point(2,0,-12)]),{Mi:-6,Mj:-6,midM:6,midV:-4/EI},'−PL/8、−PL³/192EI');
add('轴向两端约束偏心力',beam('fixed',[point(1,8,0)]),{Rx:-6,Bx:-2},'轴向柔度按 1∶3 分担');
add('悬臂端力和反向力偶',cant(tip,moment('Q','B',24)),{Ry:6,Rm:0,midM:12,v:64/EI},'弯矩 6x，二次积分');
add('简支三角形分布',simple(strip(0,4,0,-6)),{Ry:4,By:8,midM:6},'跨中弯矩 4×2−3×(2/3)');
add('简支轴向集中力',simple(point(2,7,0)),{Rx:-7,N:7,u:14/EA},'只有左半杆受拉');
add('中间普通支座连续梁',(()=>{const m=example('simple');m.supports.push(support('R3','B','roller'));m.loads=m.members.map((e,i)=>({...strip(0,3,-4),id:'q'+i,member:e.id}));return m})(),{Ry:4.5,By:4.5,Mj:-4.5},'两等跨三弯矩方程，中支座矩 −qL²/8');
