// Versioned interchange for the single straight Euler–Bernoulli beam workspace.
import {componentTypes,validateBeamModel,isDistributed} from './general-beam.mjs';
export const MODEL_SCHEMA='mechanics.beam';
export const MODEL_VERSION=1;
export const MODEL_UNITS={length:'m',force:'kN',modulus:'GPa',area:'cm2',inertia:'cm4',moment:'kN*m',load:'kN/m'};
const own=(o,k)=>Object.hasOwn(o,k);
const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const requireKeys=(o,required,optional=[],at='模型')=>{
 if(!object(o))throw Error(at+' 必须是对象。');
 for(const k of required)if(!own(o,k))throw Error(at+' 缺少 '+k+'。');
 for(const k of Object.keys(o))if(!required.includes(k)&&!optional.includes(k))throw Error(at+' 存在未知属性 '+k+'。');
};
function modelShape(input,{draft=false}={}){
 requireKeys(input,['L','E','I','A','components'],[],'梁');
 if(!Array.isArray(input.components)||input.components.length>40)throw Error('构件数必须为 0–40。');
 const model={L:input.L,E:input.E,I:input.I,A:input.A,components:input.components.map((c,i)=>{
  const at='构件 '+(i+1);
  if(!object(c)||typeof c.kind!=='string'||!own(componentTypes,c.kind))throw Error(at+' 类型不支持。');
  const t=componentTypes[c.kind],required=['id','kind','x'],optional=[];
  if(t.directional)optional.push('angle');
  if(t.unit)required.push('value');
  if(c.kind==='point')optional.push('fx');
  if(isDistributed(c))required.push('end');
  if(c.kind==='linear')required.push('endValue');
  requireKeys(c,required,optional,at);
  const next={id:c.id,kind:c.kind,x:c.x};
  if(t.directional)next.angle=own(c,'angle')?c.angle:90;
  if(t.unit)next.value=c.value;
  if(c.kind==='point')next.fx=own(c,'fx')?c.fx:0;
  if(isDistributed(c))next.end=c.end;
  if(c.kind==='linear')next.endValue=c.endValue;
  return next;
 })};
 if(!draft)validateBeamModel(model);
 else {
 const isNumber=v=>v===null||typeof v==='number'&&Number.isFinite(v);
 if(!['L','E','I','A'].every(k=>isNumber(model[k])))throw Error('草稿属性须为有限数值或 null。');
 const ids=new Set();for(const c of model.components){if(!Number.isSafeInteger(c.id)||c.id<1||ids.has(c.id))throw Error('构件 ID 必须为唯一正整数。');ids.add(c.id);if(Object.entries(c).some(([k,v])=>!['id','kind'].includes(k)&&!isNumber(v)))throw Error('构件 '+c.id+'：参数须为有限数值或 null。');}
 }
 return model;
}
export function normalizeBeamModel(input){return modelShape(input)}
export function normalizeBeamDraft(input){return modelShape(input,{draft:true})}
export function modelEnvelope(model){return {schema:MODEL_SCHEMA,version:MODEL_VERSION,units:{...MODEL_UNITS},model:normalizeBeamModel(model)}}
export function encodeBeamJSON(model){return JSON.stringify(modelEnvelope(model),null,2)}
export function decodeBeamJSON(input){
 const d=typeof input==='string'?JSON.parse(input):input;
 requireKeys(d,['schema','version','units','model']);
 if(d.schema!==MODEL_SCHEMA||d.version!==MODEL_VERSION)throw Error('不支持的模型协议或版本；当前仅 mechanics.beam 1。');
 requireKeys(d.units,Object.keys(MODEL_UNITS),[],'单位');
 for(const [k,v] of Object.entries(MODEL_UNITS))if(d.units[k]!==v)throw Error('单位 '+k+' 必须为 '+v+'。');
 return normalizeBeamModel(d.model);
}
const numberPattern=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
function fields(tokens,required,optional=[],draft=false){
 const out={};for(const tok of tokens){
  const m=/^([A-Z][A-Z0-9]*)=(.*)$/.exec(tok);
  if(!m||!required.includes(m[1])&&!optional.includes(m[1]))throw Error('未知或无效参数 '+tok);
  const [,k,raw]=m;if(own(out,k))throw Error('重复参数 '+k);
  if(raw==='?'){if(!draft||k==='ID')throw Error(k+' 尚未识别，请人工确认。');out[k]=null;continue;}
  if(!numberPattern.test(raw)||!Number.isFinite(Number(raw)))throw Error(k+' 必须是有限数字，不能包含单位或公式。');
  out[k]=Number(raw);
 }
 for(const k of required)if(!own(out,k))throw Error('缺少 '+k);
 return out;
}
function parseMDLInternal(text,draft=false){
 if(typeof text!=='string'||text.length>64000)throw Error('MDL 文本过长（最多 64,000 字符）。');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/),components=[],ids=new Set(),warnings=[];
 let beam,header=false,units=false,nextId=1,beamLine=0;
 for(let i=0;i<lines.length;i++){
  const line=lines[i].replace(/#.*/,'').trim();if(!line)continue;
  const [cmd,...tokens]=line.split(/\s+/);
  try{
   if(!header){if(line!=='MDL 1.0')throw Error('首条有效语句必须是 MDL 1.0');header=true;continue;}
   if(!units){if(line!=='UNITS m kN GPa cm2 cm4')throw Error('第二条有效语句必须是 UNITS m kN GPa cm2 cm4');units=true;continue;}
   if(!beam){
    if(cmd!=='BEAM')throw Error('UNITS 之后必须先定义 BEAM');
    const f=fields(tokens,['L','E','A','I'],[],draft);beam={L:f.L,E:f.E,A:f.A,I:f.I,components};beamLine=i+1;if(!draft)normalizeBeamModel(beam);continue;
   }
   let c,f;
   if(cmd==='SUPPORT'){
    const type=tokens.shift()?.toLowerCase();if(!['fixed','pin','roller','link','guide'].includes(type))throw Error('支座类型须为 FIXED/PIN/ROLLER/LINK/GUIDE。');
    const directional=componentTypes[type].directional;
    f=fields(tokens,directional?['X','ANGLE']:['X'],['ID'],draft);
    c={kind:type,x:f.X,...(directional?{angle:f.ANGLE}:{})};
   }else if(cmd==='HINGE'){f=fields(tokens,['X'],['ID'],draft);c={kind:'hinge',x:f.X};}
   else if(cmd==='FORCE'){f=fields(tokens,['X','FX','FY'],['ID'],draft);c={kind:'point',x:f.X,fx:f.FX,value:f.FY===null?null:(f.FY===0?0:-f.FY)};}
   else if(cmd==='MOMENT'){f=fields(tokens,['X','M'],['ID'],draft);c={kind:'couple',x:f.X,value:f.M};}
   else if(cmd==='UDL'){f=fields(tokens,['X','END','Q'],['ID'],draft);c={kind:'udl',x:f.X,end:f.END,value:f.Q};}
   else if(cmd==='LINEAR'){f=fields(tokens,['X','END','Q0','Q1'],['ID'],draft);c={kind:'linear',x:f.X,end:f.END,value:f.Q0,endValue:f.Q1};}
   else if(cmd==='UNKNOWN'){if(draft){if(warnings.length>=40||tokens.join(' ').length>950)throw Error('UNKNOWN 警告数量或长度超限。');warnings.push('第 '+(i+1)+' 行 UNKNOWN：'+tokens.join(' '));continue;}throw Error('存在未识别信息：'+tokens.join(' '));}
   else throw Error('不支持的指令 '+cmd+'（当前仅等截面单一直梁）。');
   while(ids.has(nextId))nextId++;
   c.id=f.ID??nextId++;if(!Number.isSafeInteger(c.id)||c.id<1||ids.has(c.id))throw Error('ID 必须是唯一正整数。');
   ids.add(c.id);
   if(components.length>=40)throw Error('最多 40 个构件。');
   // Validate each component with the actual model semantics and progressively detect duplicate supports.
   if(!draft)normalizeBeamModel({...beam,components:[...components,c]});
   components.push(c);
  }catch(e){throw Error('第 '+(i+1)+' 行：'+e.message);}
 }
 if(!header||!units||!beam)throw Error('MDL 不完整，请提供标题、单位及 BEAM。');
 try{return draft?{model:normalizeBeamDraft(beam),warnings}:normalizeBeamModel(beam)}catch(e){throw Error('第 '+beamLine+' 行（BEAM）：'+e.message);}
}
export function parseMDL(text){return parseMDLInternal(text)}
const n=x=>x===null?'?':String(Object.is(x,-0)?0:x);
function encodeMDLInternal(model,draft=false){
 const b=draft?normalizeBeamDraft(model):normalizeBeamModel(model),rows=['MDL 1.0','UNITS m kN GPa cm2 cm4','BEAM L='+n(b.L)+' E='+n(b.E)+' A='+n(b.A)+' I='+n(b.I)];
 for(const c of b.components){
  const id=' ID='+c.id,x=' X='+n(c.x);
  if(componentTypes[c.kind].category==='support')rows.push('SUPPORT '+c.kind.toUpperCase()+x+(componentTypes[c.kind].directional?' ANGLE='+n(c.angle):'')+id);
  else if(c.kind==='hinge')rows.push('HINGE'+x+id);
  else if(c.kind==='point')rows.push('FORCE'+x+' FX='+n(c.fx)+' FY='+n(c.value===null?null:-c.value)+id);
  else if(c.kind==='couple')rows.push('MOMENT'+x+' M='+n(c.value)+id);
  else if(c.kind==='udl')rows.push('UDL'+x+' END='+n(c.end)+' Q='+n(c.value)+id);
  else if(c.kind==='linear')rows.push('LINEAR'+x+' END='+n(c.end)+' Q0='+n(c.value)+' Q1='+n(c.endValue)+id);
 }
 return rows.join('\n')+'\n';
}
export function encodeMDL(model){return encodeMDLInternal(model)}
export function encodeDraftMDL(model){return encodeMDLInternal(model,true)}
export function decodeModel(text){
 if(typeof text!=='string'||text.length>64000)throw Error('模型文件过长（最多 64,000 字符）。');
 const clean=text.trim().replace(/^\uFEFF/,'');
 return clean.startsWith('{')?decodeBeamJSON(clean):parseMDL(clean);
}
// The strict v1 reader above remains unchanged in contract. Draft import is separate.
export const DRAFT_SCHEMA='mechanics.beam.draft';
export function draftEnvelope(model,warnings=[]){
 if(!Array.isArray(warnings)||warnings.length>40||warnings.some(w=>typeof w!=='string'||w.length>1000))throw Error('草稿警告格式无效。');
 return {schema:DRAFT_SCHEMA,version:1,units:{...MODEL_UNITS},model:normalizeBeamDraft(model),warnings:[...warnings]};
}
export function encodeDraftJSON(model,warnings=[]){return JSON.stringify(draftEnvelope(model,warnings),null,2)}
export function decodeBeamDraftJSON(input){
 const j=typeof input==='string'?JSON.parse(input):input;
 if(j?.schema===MODEL_SCHEMA)return {model:decodeBeamJSON(j),warnings:[],notes:[]};
 requireKeys(j,['schema','version','units','model'],['warnings'],'草稿');
 if(j.schema!==DRAFT_SCHEMA||j.version!==1)throw Error('不支持的草稿协议或版本。');
 requireKeys(j.units,Object.keys(MODEL_UNITS),[],'单位');
 for(const [k,v] of Object.entries(MODEL_UNITS))if(j.units[k]!==v)throw Error('单位 '+k+' 必须为 '+v+'。');
 return {...draftEnvelope(j.model,j.warnings??[]),notes:[]};
}
export function prepareDraftText(input){
 if(typeof input!=='string'||input.length>64000)throw Error('模型文本最多 64,000 字符。');
 let text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim(),notes=[];
 const fences=[...text.matchAll(/^\s*```[^\n]*\n([\s\S]*?)^\s*```[ \t]*$/gm)];
 if(fences.length>1)throw Error('检测到多个代码块，请单独粘贴你要导入的模型。');
 if(fences.length===1){
  const f=fences[0],outside=text.slice(0,f.index)+text.slice(f.index+f[0].length);
  if(/^\s*(?:MDL\s+[0-9]|BEAM\s|SUPPORT\s|FORCE\s|MOMENT\s|UDL\s|LINEAR\s|HINGE\s|UNKNOWN\s|NODE\s|MEMBER\s|[A-Z][A-Z0-9_]*\s+[^\n]*=|\{)/m.test(outside)||outside.includes('```'))throw Error('代码块外仍有疑似模型内容，请明确选择一个模型。');
  text=f[1].trim();notes.push('已提取唯一 Markdown 代码块；外围说明未作为指令执行。');
 }else if(text.includes('```'))throw Error('Markdown 围栏未配对，请修正。');
 if(text.startsWith('{'))return {text,notes};
 const ascii=text.replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/\u3000/g,' ').replace(/[−]/g,'-');
 if(ascii!==text)notes.push('已转换全角 ASCII 字符 / 数学负号。');
 let lines=ascii.split('\n'),headers=lines.map((l,i)=>/^\s*MDL\s+\d/.test(l)?i:-1).filter(i=>i>=0);
 if(headers.length!==1)throw Error(headers.length?'发现多个 MDL 模型，请选择一个。':'找不到唯一 MDL 标题。');
 const header=headers[0];
 if(header>0){if(lines.slice(0,header).some(l=>/^\s*(?:(?:BEAM|SUPPORT|FORCE|MOMENT|UDL|LINEAR|HINGE|UNKNOWN|NODE|MEMBER)\b|[A-Z][A-Z0-9_]*\s+.*=)/.test(l)))throw Error('标题前存在模型指令，请手动确认。');notes.push('已提取标题前的说明文字。');lines=lines.slice(header);}
 // Only explicit note lines may be stripped; never guess that an unsupported command is prose.
 let after=lines.findIndex((l,i)=>i>2&&/^\s*(?:说明|备注|注释|Note|Explanation)[:：]/i.test(l));
 if(after>=0){if(lines.slice(after+1).some(l=>/^\s*(?:[A-Z][A-Z0-9_]*\s|MDL\s)/.test(l)))throw Error('说明段后仍出现疑似模型指令，请手动确认。');notes.push('已识别明确标记的尾部说明。');lines=lines.slice(0,after);}
 text=lines.map(l=>l.trim().replace(/\s*=\s*/g,'=').replace(/[ \t]+/g,' ')).join('\n');
 return {text,notes};
}
export function decodeBeamDraft(input){
 const {text,notes}=prepareDraftText(input);
 const d=text.startsWith('{')?decodeBeamDraftJSON(text):parseMDLInternal(text,true);
 return {model:d.model,warnings:d.warnings??[],notes};
}
export function confirmBeamDraft(draft){
 if(draft.warnings?.length)throw Error('存在 UNKNOWN 或未支持信息，请修正原模型描述后重新解析。');
 const model=normalizeBeamDraft(draft.model);
 // Missing structural values can never enter the calculation workspace.
 if(model.L===null||model.components.some(c=>Object.values(c).some(v=>v===null)))throw Error('请先确认梁长、构件位置、约束方向及全部载荷。');
 validateBeamModel(model,{allowMissingProperties:true});
 return model;
}
export const AI_MDL_PROMPT=`你是工程力学教材图的结构化识别助手。结合题目全文、尺寸标注与结构图，将题目转换为 Mechanics Virtual Lab 的 MDL 1.0。只输出一个模型，不解题，不据图片比例猜真实尺寸。当前只支持一根水平、等截面、线弹性直梁。遇折线、桁架、刚架、柔索、杆件交叉、多杆连接、温度、自重、弹簧、沉降等非支持模型，明确输出 UNKNOWN 原因，不得强行转换。不要增加支座、载荷、材料或截面参数。连续梁下外部铰支座或滚动支座不代表内铰；只有明确的梁内铰才用 HINGE。
第一、二行必须是：
MDL 1.0
UNITS m kN GPa cm2 cm4
第三行 BEAM L=长度 E=弹性模量 A=截面面积 I=惯性矩。未知字段用 ?（包括 E/A/I、尺寸、载荷、角度）；不确定的结构或不支持的构件用 UNKNOWN 说明。参数须为有限数字（十进制或科学计数）；不写单位或代数式。L、X、END 用 m；FX/FY 用 kN；M 用 kN*m；Q/Q0/Q1 用 kN/m；E GPa、A cm²、I cm⁴。坐标从梁左端 0 到 L。Fx 右正、Fy 上正，M 逆时针正；分布 q 向下正。可附唯一正整数 ID=。
逐行构件命令：
SUPPORT FIXED X=0
SUPPORT PIN X=0
SUPPORT ROLLER X=4 ANGLE=90
SUPPORT LINK X=4 ANGLE=45
SUPPORT GUIDE X=4
HINGE X=2
FORCE X=2 FX=0 FY=-20
MOMENT X=2 M=12
UDL X=0 END=4 Q=3
LINEAR X=0 END=4 Q0=0 Q1=6
ROLLER ANGLE 是法向反力方向，LINK ANGLE 是链杆轴线方向（自+x 逆时针，0–180°）；GUIDE 只允许水平移动，限制竖向位移和转角。集中斜力必须按全局分量分解，方向不明用 ?。集中力偶逆时针正；顺时针负。三角形、梯形、变号分布荷载使用 LINEAR，端点强度按实际符号写；可分段并允许叠加。不要把两个重合支座偷偷合并；标为 UNKNOWN。若只有几何与载荷已知，E/A/I=? 可以进入草稿，学生确认后可对静定梁只求反力及 N/V/M；不会生成虚假挠度。超静定结构须补全材料截面刚度参数。尺寸或载荷未知必须人工补齐。不能识别结构时可输出 MDL 标题、UNITS、BEAM L=? E=? A=? I=?、UNKNOWN 原因。
不对缺失的水平分量、滚轮法线、连接关系、力偶方向作默认推断。仅在明确竖直时写 FX=0。可辨识部分保留；支座类型不清用 UNKNOWN 支座类型未定 X=...。有两种读法用 UNKNOWN 歧义 ...，模糊信息用 UNKNOWN 不确定 ...，不支持的结构用 UNKNOWN 超出范围 ...。不要附带姓名、凭证、程序代码或网址。
遇到 kN·m 标注的成对水平箭头，应按同一力偶判读。逐个核对上下箭头，若上箭头向右且下箭头向左则顺时针，M 写负值；上左下右则逆时针，M 写正值。即使与支座重合也要记录。大小或旋向不清时写 M=? 并用 UNKNOWN 保留可读信息。
符号尺寸 a、3a 或符号载荷 q 没有给数值时，对应位置、总长或强度字段只写 ?，另用 UNKNOWN 记录各代数关系，绝不令 a=1。
最后另写一行 MDL 注释，按原图逐项清点外部支座、内铰、集中力、力偶、均布与线性分布载荷的数量，格式为 # CHECK SUPPORT=2 HINGE=0 FORCE=1 MOMENT=0 UDL=0 LINEAR=0，按实际情况填写，不照抄示例。不得把反力算作外荷载。
例：跨度4m，简支梁跨中20kN竖向向下，题目没给材料或截面：
MDL 1.0
UNITS m kN GPa cm2 cm4
BEAM L=4 E=? A=? I=?
SUPPORT PIN X=0
SUPPORT ROLLER X=4 ANGLE=90
FORCE X=2 FX=0 FY=-20\n# CHECK SUPPORT=2 HINGE=0 FORCE=1 MOMENT=0 UDL=0 LINEAR=0`;
