import {transfer} from './actions.mjs';
import {empty,member,support,force} from './model.mjs';
export function hinged(){
 const m=empty();
 m.nodes=[[0,0],[0,3],[2,3],[4,3],[4,0]].map(([x,y],i)=>({id:'ABCDE'[i],x,y}));
 m.nodes[2].connection='hinge';
 m.members=['AB','BC','CD','DE'].map(id=>member(id,id[0],id[1]));
 m.supports=[support('R1','A','pin'),support('R2','E','pin')];
 m.loads=[force('P','C',0,-12)];return m;
}
export function fresh(a,prefix){
 let i=1;while(a.some(e=>e.id===prefix+i))i++;return prefix+i;
}
export function split(m,k,x){
 const e=m.members[k],get=id=>m.nodes.find(a=>a.id===id),a=get(e.startNode),b=get(e.endNode);
 const L=Math.hypot(b.x-a.x,b.y-a.y);
 if(!(x>0&&x<L)||m.nodes.length>=80||m.members.length>=240)throw Error('内铰位置必须在杆内，且不能超过模型容量');
 const id=fresh(m.nodes,'H'),right={...e,id:fresh(m.members,'M'),startNode:id,releases:e.releases.filter(s=>s==='j')};
 const left={...e,endNode:id,releases:e.releases.filter(s=>s==='i')};
 transfer(m,e,right,id,x,a,b,L);
 m.nodes.push({id,x:a.x+x/L*(b.x-a.x),y:a.y+x/L*(b.y-a.y),connection:'hinge'});
 m.members.splice(k,1,left,right);
 return id;
}
