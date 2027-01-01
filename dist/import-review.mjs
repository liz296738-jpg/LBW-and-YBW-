// Import boundary. Keep the released v1 reader intact for saved models.
import {prepareDraftText,decodeBeamDraft,DRAFT_SCHEMA,MODEL_SCHEMA,confirmBeamDraft} from './beam-model.mjs';
import {componentTypes} from './general-beam.mjs';
import {solveBeamForAvailableData} from './beam-statics.mjs';

const categories={point:'FORCE',couple:'MOMENT',udl:'UDL',linear:'LINEAR',hinge:'HINGE'};
const labels={SUPPORT:'支座',HINGE:'内铰',FORCE:'集中力',MOMENT:'力偶',UDL:'均布载荷',LINEAR:'线性载荷'};
const outside=/桁架|刚架|框架|曲梁|折线梁|多杆|柔索|弹簧|沉降|温度|超出范围|不支持|不适用|\b(?:TRUSS|FRAME|NODE|MEMBER|SPRING|UNSUPPORTED)\b/i;
export const issueType=s=>outside.test(s)?'超出范围':/歧义|两种|矛盾|冲突|AMBIGUOUS/i.test(s)?'存在歧义':/不确定|模糊|可能|不清|UNCERTAIN/i.test(s)?'不确定':'未知';
export const countParts=m=>{
 const counts=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));
 for(const c of m.components) counts[categories[c.kind]||'SUPPORT']++;
 return counts;
};
function jsonValue(text){
 // JSON.parse silently discards repeated keys. Detect them before normalization.
 const stack=[];
 for(const match of text.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}]/g)){
  const tok=match[0];
  if(tok==='{')stack.push(new Set());
  else if(tok==='}')stack.pop();
  else if(tok.endsWith(':')&&stack.length){
   const key=JSON.parse(tok.slice(0,-1)),keys=stack.at(-1);
   if(keys.has(key))throw Error('JSON 出现重复字段。每个对象只能包含一份同名数据。');
   keys.add(key);
  }
 }
 try{return JSON.parse(text)}catch{throw Error('JSON 语法错误或包含多个对象，请只提交一个完整模型。')}
}
function patchJSON(obj,ai,notes){
 const m=obj?.model;
 if(![DRAFT_SCHEMA,MODEL_SCHEMA].includes(obj?.schema)||!Array.isArray(m?.components))return;
 if(ai){
  // Recognition has no authority to supply historical defaults.
  if(obj.schema===MODEL_SCHEMA)obj.schema=DRAFT_SCHEMA;
  for(const k of ['L','E','A','I'])if(!Object.hasOwn(m,k))m[k]=null;
 }
 for(const c of m.components){
  if(!c||!Object.hasOwn(componentTypes,c.kind))continue;
  const type=componentTypes[c.kind];
  for(const k of ['x',...(type.directional?['angle']:[]),...(type.unit?['value']:[]),...(c.kind==='point'?['fx']:[]),...(['udl','linear'].includes(c.kind)?['end']:[]),...(c.kind==='linear'?['endValue']:[])]){
   if(Object.hasOwn(c,k))continue;
   if(ai)c[k]=null;
   else if(k==='fx'||k==='angle')notes.push('旧版 JSON 省略了构件 #'+c.id+' 的'+(k==='fx'?'水平分量，按协议取 0 kN。':'方向角，按协议取 90°。'));
  }
 }
}
function patchAI(text,symbols){
 return text.split('\n').map(line=>{
  const [body,...comments]=line.split('#'),cmd=body.trim().split(/\s+/);
  if(cmd[0]==='SUPPORT'&&['?','UNKNOWN','UNCERTAIN'].includes(cmd[1]))return 'UNKNOWN 支座类型不确定 '+body.slice(8);
  const fields={BEAM:['L','E','A','I'],SUPPORT:['X',...(['ROLLER','LINK'].includes(cmd[1])?['ANGLE']:[])],HINGE:['X'],FORCE:['X','FX','FY'],MOMENT:['X','M'],UDL:['X','END','Q'],LINEAR:['X','END','Q0','Q1']};
  if(!Object.hasOwn(fields,cmd[0]))return line;
  const missing=fields[cmd[0]].filter(k=>!cmd.some(t=>t.startsWith(k+'=')));
  const numeric=body.replace(/\b([A-Z][A-Z0-9]*)=([+-]?(?:\d+(?:\.\d+)?)?[a-zA-Zα-ω])(?=\s|$)/g,(full,k,value)=>{
   if(!fields[cmd[0]].includes(k))return full;
   symbols.push('未知 · '+cmd[0]+' '+full+' 是符号量，请按题意换算后核对。');
   return k+'=?';
  });
  return [numeric,...missing.map(k=>k+'=?')].join(' ')+(comments.length?' #'+comments.join('#'):'');
 }).join('\n');
}
function checklist(raw,model,ai,warnings,notes){
 const lines=raw.split('\n').filter(l=>/^#\s*CHECK\b/.test(l));
 const counts=countParts(model);
 if(!lines.length&&ai)warnings.push('不确定 · 未收到数量清单，请逐项比对题图与构件列表。');
 if(lines.length){
  const pairs=lines[0].replace(/^#\s*CHECK\s*/,'').split(/\s+/);
  if(lines.length!==1||pairs.length!==6||Object.keys(labels).some(k=>!pairs.some(v=>new RegExp('^'+k+'=\\d+$').test(v)))){
   warnings.push('不确定 · 数量清单不完整，请人工复核。');
  }else{
   const diff=[];
   for(const t of pairs){
    const [key,v]=t.split('=');
    if(+v!==counts[key])diff.push(labels[key]+'清单 '+v+' 个，草稿 '+counts[key]+' 个');
   }
   if(diff.length)warnings.push('存在歧义 · '+diff.join('。')+'。请补录或核对清单。');
   else notes.push('构件计数与清单相符，仍需对照原图。');
  }
 }
 if(ai&&counts.MOMENT)warnings.push('不确定 · 请单独对照原图，核实所有力偶的大小与旋向后再确认。');
 if((ai||lines.length)&&!model.components.some(c=>componentTypes[c.kind].category==='load'))warnings.push('不确定 · 未发现外载荷，请补录或确认原题确实无载荷。');
}
export function decodeImport(input,source='manual'){
 const ai=source==='ai';
 if(input?.length>64000)throw Error("模型文本最多 64,000 字符。");
 if(typeof input!=='string'||!input.trim())throw Error('请先提供 MDL 或 JSON 文本。');
 if(/sk-[\w-]{12,}/i.test(input))throw Error('请移除文本中的疑似凭据。');
 if(/^\s*(?:TRUSS|FRAME|NODE|MEMBER|SPRING)\b|^\s*(?:桁架|刚架|框架)/im.test(input)||(/^\s*UNKNOWN\b/i.test(input)&&outside.test(input)))throw Error('超出范围 · 仅支持等截面单一直梁，不能转换桁架、刚架或多杆连接。');
 if(/^\s*\[/.test(input))throw Error('请提交一个 JSON 模型，不能选择数组中的任意一项。');
 if(/^\s*MDL\s+\d/im.test(input)&&/^\s*\{/m.test(input))throw Error('检测到多个模型或混合格式，请分别导入。');
 const {text,notes}=prepareDraftText(input);
 const json=text.startsWith('{');
 const symbols=[];let sourceText=text;
 if(json){
  const obj=jsonValue(text);
  if(/sk-[\w-]{12,}/i.test(JSON.stringify(obj)))throw Error('请移除 JSON 中的疑似凭据。');
  if(outside.test(String(obj?.schema||''))||Array.isArray(obj?.members))throw Error('超出范围 · 当前不支持多杆结构。');
  patchJSON(obj,ai,notes);sourceText=JSON.stringify(obj);
 }else if(ai)sourceText=patchAI(text,symbols);
 if(!json&&/\b(?:NODE|MEMBER|TRUSS|FRAME|SPRING)\b/im.test(text.replace(/#.*/g,''))&&!/^UNKNOWN /m.test(text))throw Error('超出范围 · 当前仅支持一根水平直梁。');
 const d=decodeBeamDraft(sourceText);
 d.warnings.push(...symbols);
 checklist(text,d.model,ai,d.warnings,notes);
 if(d.warnings.length>40)throw Error('警告超过 40 条，请拆分题目。');
 return {model:d.model,warnings:d.warnings,notes,source};
}
export function inspectDraft(draft){
 const m=draft.model, counts=countParts(m),issues=draft.warnings.map(issueType);
 const unknown=['L','E','A','I'].filter(k=>m[k]===null);
 const required=unknown.filter(k=>k==='L');
 for(const part of m.components)for(const [k,v] of Object.entries(part))if(v===null){
  const name='#'+part.id+' '+({x:'位置',end:'终点',angle:'方向',value:'大小或方向',fx:'水平分量',endValue:'终点强度'})[k];
  unknown.push(name);required.push(name);
 }
 const r={unknown,counts,issues,ready:null,mode:'blocked'};
 if(issues.includes('超出范围'))return {...r,message:'超出直梁求解范围。保留原题信息，不能直接套用直梁。'};
 if(issues.length)return {...r,message:'请先处理 '+issues.length+' 条核对提示。'};
 if(required.length)return {...r,message:'待补全 · '+required.join('、')};
 try{
  const ready=confirmBeamDraft(draft),s=solveBeamForAvailableData(ready);
  return {...r,ready,mode:s.analysis==='statics'?'statics':'elastic',message:s.analysis==='statics'?'静定分析 · 可求反力与 N / V / M，未计算位移。':'可求反力、内力与位移。'+(s.smallDeflection===false?'超出小变形建议范围。':'')};
 }catch(e){return {...r,message:'力学条件未通过 · '+e.message}}
}
