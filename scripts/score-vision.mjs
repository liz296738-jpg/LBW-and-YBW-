import fs from 'node:fs';
import {textbook} from './vision-cases.mjs';
import {decodeBeamDraft} from '../dist/beam-model.mjs';
import {componentTypes} from '../dist/general-beam.mjs';
const names=['支座类型','支座位置','集中力方向与大小','力偶旋向','分布载荷区间','内铰位置','尺寸','未知参数保留','完整匹配','超范围拒绝'];
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
function groups(m){
 const list=(filter,fields)=>m.components.filter(filter).map(c=>JSON.stringify(fields(c))).sort();
 const supp=c=>componentTypes[c.kind].category==='support';
 return [
 list(supp,c=>[c.kind,c.angle]),list(supp,c=>c.x),
 list(c=>c.kind==='point',c=>[c.x,c.fx,c.value]),
 list(c=>c.kind==='couple',c=>[c.x,c.value===null?null:Math.sign(c.value)]),
 list(c=>['udl','linear'].includes(c.kind),c=>[c.x,c.end]),
 list(c=>c.kind==='hinge',c=>c.x),
 [m.L,...list(()=>true,c=>[c.x,c.end])],
 [...['L','E','A','I'].filter(k=>m[k]===null),...list(c=>Object.values(c).includes(null),c=>[componentTypes[c.kind].category,...Object.keys(c).filter(k=>c[k]===null).sort()])],
 [m.L,m.E,m.A,m.I,...list(()=>true,c=>[c.kind,c.x,c.angle,c.end,c.fx,c.value,c.endValue])]
 ];
}
function containsAll(got,expected){
 const rest=[...got];
 return expected.every(item=>{const index=rest.indexOf(item);if(index<0)return false;rest.splice(index,1);return true});
}
const samples=[];
for(const prefix of ['api','repeat']){
 const rows=[],metrics=names.map(name=>({name,hit:0,n:0}));
 for(const q of textbook){
  const path='evidence/'+prefix+'-'+q.id+'.json';if(!fs.existsSync(path))continue;
  const raw=JSON.parse(fs.readFileSync(path));
  const expected=groups(decodeBeamDraft(q.mdl).model);
  let actual;
  try{actual=groups(decodeBeamDraft(raw.text).model)}catch{}
  const missed=[];
  expected.forEach((v,i)=>{
   if(!v.length&&!actual?.[i].length)return;
   const ok=actual&&(i===7?containsAll(actual[i],v):same(v,actual[i]))&&(i!==8||!raw.warnings?.length);
   metrics[i].n++;if(ok)metrics[i].hit++;else missed.push(names[i]);
  });
  rows.push({id:q.id,tokens:raw.usage,valid:!!actual,missed});
 }
 samples.push({prefix,requests:rows.length,tokens:rows.reduce((s,r)=>s+r.tokens,0),metrics,rows});
}
fs.writeFileSync('evidence/vision-results.json',JSON.stringify(samples,null,2));
for(const s of samples)console.log(s.prefix,s.requests,s.tokens,s.metrics.map(m=>m.name+' '+m.hit+'/'+m.n).join(' | '));
