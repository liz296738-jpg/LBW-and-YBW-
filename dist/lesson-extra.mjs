const pin=x=>({kind:'pin',x}),roller=x=>({kind:'roller',x}),fixed=x=>({kind:'fixed',x}),p=(x,value,fx=0)=>({kind:'point',x,value,fx}),m=(x,value)=>({kind:'couple',x,value}),u=(x,end,value)=>({kind:'udl',x,end,value}),q=(x,end,value,endValue)=>({kind:'linear',x,end,value,endValue});
const ex=(name,...components)=>({name,L:6,E:206,I:8000,components});
export const extraLessons={
 endPoint:ex('悬臂 · 自由端力',fixed(0),p(6,8)),
 faceMoment:ex('悬臂 · 端弯矩',fixed(0),m(6,-9)),
 rightFixed:ex('右固端 · 局部均布',fixed(6),u(0,4,6)),
 innerMoment:ex('简支 · 跨内力偶',pin(0),roller(6),m(2,12)),
 twoMoments:ex('简支 · 反向双力偶',pin(0),roller(6),m(1,-8),m(5,8)),
 opposite:ex('简支 · 方向相反的集中力',pin(0),roller(6),p(2,12),p(4,-6)),
 doubleOver:ex('双外伸 · 两端集中力',pin(1),roller(5),p(0,7),p(6,4)),
 leftOver:ex('左外伸 · 弯矩换号',pin(2),roller(6),p(0,4),p(4,12)),
 axial:ex('悬臂 · 轴向分段',fixed(0),p(2,0,12),p(5,0,-7)),
 oblique:ex('悬臂 · 左上斜力',fixed(0),p(6,-6,-8)),
 patch:ex('简支 · 跨中均布',pin(0),roller(6),u(1,5,5)),
 roof:ex('简支 · 帐篷形荷载',pin(0),roller(6),q(0,3,0,6),q(3,6,6,0)),
 signedCant:ex('悬臂 · 零合力分布',fixed(0),q(0,6,6,-6)),
 prop:ex('撑杆悬臂 · 均布',fixed(0),roller(6),u(0,6,4)),
 twoFixed:ex('两端固定 · 点载荷',fixed(0),fixed(6),p(2,9)),
 uneven:ex('不等跨连续梁 · 组合荷载',pin(0),roller(2),roller(6),p(1,8),u(2,6,3)),
 tiny:ex('简支 · 微小剪力',pin(0),roller(6),p(3,2e-12))
};
