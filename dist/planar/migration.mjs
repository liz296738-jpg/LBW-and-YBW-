// Import only complete v1 beams. Never infer missing stiffness or merge
// nearby coordinates in the planar solver. The v1 locator owns v1 aliases.
import {decodeModel,decodeBeamJSON,normalizeBeamModel} from '../beam-model.mjs';
import {prepareBeamAnalysis} from '../general-beam.mjs';
import {empty,member,force,moment,support} from './model.mjs';
import {validate,readJSON,fail} from './validation.mjs';
export function migrate(input){
 let old;
 try{
  if(typeof input==='string')old=decodeModel(input);
  else old=input?.schema?decodeBeamJSON(input):normalizeBeamModel(input);
 }catch(e){fail('原直梁模型无效。'+e.message)}
 const bad=old.components.find(c=>!['point','couple','fixed','pin','roller','link'].includes(c.kind));
 if(bad)fail('构件 #'+bad.id+'（'+bad.kind+'）暂不可无损迁移。请在直梁工作台保留分布荷载、内铰或导向支座。','Unsupported');
 let plan;
 try{plan=prepareBeamAnalysis(old)}catch(e){fail(e.message)}
 if(plan.axialFree)fail('原模型缺少轴向基准，二维结构需显式消除刚体运动','Unsupported');
 const m=empty();
 m.materials[0]={id:'V1',E:old.E};m.sections[0]={id:'S1',A:old.A,I:old.I};
 m.nodes=plan.coords.map((x,i)=>({id:'N'+i,x,y:0}));
 m.members=m.nodes.slice(1).map((b,i)=>member('M'+i,'N'+i,b.id,'V1'));
 for(const c of plan.components){
  const node='N'+plan.coords.indexOf(c.x),id='V'+c.id;
  if(c.kind==='point')m.loads.push(force(id,node,c.fx??0,-c.value));
  else if(c.kind==='couple')m.loads.push(moment(id,node,c.value));
  else m.supports.push(support(id,node,c.kind==='link'?'roller':c.kind,c.angle??90));
 }
 validate(m);return m;
}
export function importText(text){
 if(typeof text!=='string'||text.length>524288)fail('模型文件过长');
 const s=text.trim();
 if(s.startsWith('MDL'))return migrate(s);
 let d;try{d=JSON.parse(s)}catch{fail('无法解析 JSON 或 MDL 1.0')}
 if(d?.schema==='mechanics.beam')return migrate(d);
 return readJSON(s);
}
