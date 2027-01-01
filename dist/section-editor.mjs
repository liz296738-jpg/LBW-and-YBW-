import {schema,part,properties,defaults,standard} from './section-geometry.mjs';
export const bounds=p=>{
 const {vertices:v,c,r}=part(p);
 return [0,1].map(i=>r?[c[i]-r,c[i]+r]:[Math.min(...v.map(t=>t[i])),Math.max(...v.map(t=>t[i]))]);
};
export function editor(){
 let state={shape:'angle',dims:{...defaults},selected:0,revision:1},past=[],future=[],seq=1;
 const model=()=>state.shape?{...standard(state.shape,state.dims),revision:state.revision}:state.custom;
 function edit(fn){
  const s=structuredClone(state);
  fn(s);s.revision=++seq;
  if(!s.shape)s.custom.revision=seq;
  past.push(state);if(past.length>80)past.shift();future=[];state=s;
 }
 function load(m){
  const q=properties(m);seq=Math.max(seq,q.revision);
  edit(s=>{s.shape='';s.custom=schema(q.model.parts,q.id,q.revision);s.selected=0});
 }
 function custom(s){
  if(s.shape){s.custom=schema(model().parts,'custom');s.shape='';s.selected=0}
  return s.custom.parts;
 }
 return {
  get s(){return state},model,load,edit,
  undo(){if(past.length){future.push(state);state=past.pop()}},
  redo(){if(future.length){past.push(state);state=future.pop()}},
  get undoable(){return past.length>0},get redoable(){return future.length>0},
  detach(){edit(custom)},
  select(i){state.selected=i},
  change(values){edit(s=>Object.assign(custom(s)[s.selected],values))},
  add(type,operation){
   edit(s=>{
    const a=custom(s),first=a.find(t=>t.operation==='add'),hole=operation==='subtract';
    let i=1;while(a.some(p=>p.id==='p'+i))i++;
    const c=first?part(first).c:[0,0],z=a.length?Math.max(...a.map(p=>bounds(p)[0][1])):0;
    const size=hole?4:20;
    const p={type,operation,id:'p'+i,rotation:0,z:hole?c[0]:z+(type==='triangle'?0:size/2),y:c[1]};
    if(type==='circle')p.radius=size/2;else Object.assign(p,{width:size,height:size});
    if(type==='triangle')p.skew=0;
    s.selected=a.length;a.push(p);
   });
  },
  remove(){edit(s=>{const a=custom(s);a.splice(s.selected,1);s.selected=Math.max(0,s.selected-1)})},
  align(index,action){
   edit(s=>{
    const a=custom(s),p=a[s.selected],ref=a[index];
    if(!ref||ref===p)throw Error('请选择另一构件作为对齐基准');
    const [axis,m,n]=action.split('').map(Number),k=axis?'y':'z';
    const pos=(v,i)=>i===2?part(v).c[axis]:bounds(v)[axis][i];
    p[k]+=pos(ref,n)-pos(p,m);
   })
  }
 };
}
