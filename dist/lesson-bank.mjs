import refs from './lesson-refs.mjs';
import {beamExamples,exampleBeam,validateBeamModel,componentTypes} from './general-beam.mjs';
import {solveBeamForAvailableData} from './beam-statics.mjs';
import {beamDisplay} from './beam-precision.mjs';
function describe(id,modelData){
 const kinds=modelData.components.map(c=>c.kind),tags=[...new Set(kinds.map(k=>componentTypes[k].name))];
 const hyper=['prop','continuous','twoFixed','uneven','guideDemo'].includes(id);
 const focus=kinds.includes('hinge')?'用内铰零弯矩分段列平衡式。':hyper?'比较支座反力与协调条件，检查跨间弯矩。':kinds.includes('linear')?'从 q 的端值积分，核对 V 和 M 的阶数。':kinds.includes('couple')?'核对力偶处弯矩的单侧极限。':kinds.includes('point')?'分解集中力，检查截面跳量及端部平衡。':'核对均布区间的斜率与跨内极值。';
 return {modelId:id,modelVersion:1,title:beamExamples[id].name,question:'梁长 '+modelData.L+' m。按图作答。'+focus,knowledgeTags:[hyper?'超静定':'静定',...tags],difficulty:hyper||kinds.includes('hinge')?'进阶':kinds.includes('linear')||kinds.length>3?'提高':'基础',modelData,expectedResults:refs[id],referenceDerivation:refs[id].method+' '+focus,conditions:'等截面、小变形、线弹性直梁；图示荷载为静力作用。',testStatus:'有独立参考，见 tests-v26.mjs',parameterTemplate:{version:2,legacyVersion:1,seed:'uint32',spanScale:[.8,1.2],loadScale:[.6,1.4]}};
}
export const catalog=Object.keys(beamExamples).map(id=>describe(id,exampleBeam(id)));
export function variant(base,seed,version=2){
 if(version!==1&&version!==2)throw Error('未知的题目生成版本');
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('种子应为 0 至 4294967295 的整数');
 const m=exampleBeam(base.modelId);let x=seed;
 const rng=()=>((x=(Math.imul(1664525,x)+1013904223)>>>0)/4294967296);
 if(version===2){
  // All 33 prototypes have integral event coordinates. Generate the lattice
  // in hundredths of a metre and keep all coincident events in one map.
  rng();rng();
  const unit=80+5*Math.floor(rng()*9),load=60+5*Math.floor(rng()*17);
  const map=new Map([0,m.L,...m.components.flatMap(c=>[c.x,c.end]).filter(Number.isFinite)].map(u=>[u,u*unit/100]));
  m.L=map.get(m.L);
  for(const c of m.components){
   c.x=map.get(c.x);if('end' in c)c.end=map.get(c.end);
   // One amplitude ratio keeps load reversals, cancellations and roof joins intact.
   for(const key of ['value','fx','endValue'])if(key in c)c[key]=c[key]*load/100;
  }
 }else{
 const scale=(80+Math.floor(rng()*41))/100;
 const pos=a=>+(a*scale).toPrecision(12);
 const xs=[...new Set([0,m.L,...m.components.flatMap(c=>[c.x,c.end]).filter(Number.isFinite)])].sort((a,b)=>a-b);
 const map=new Map(xs.map((a,i)=>[a,pos(i&&i<xs.length-1?a+(rng()-.5)*.35*Math.min(a-xs[i-1],xs[i+1]-a):a)]));
 m.L=pos(m.L);
 for(const c of m.components){
  c.x=map.get(c.x);if('end'in c)c.end=map.get(c.end);
  const factor=(60+Math.floor(rng()*81))/100*(c.kind==='couple'&&rng()<.5?-1:1);
  for(const k of ['value','fx','endValue'])if(k in c)c[k]=+(c[k]*factor).toPrecision(12);
 }
 }
 validateBeamModel(m);
 const result=solveBeamForAvailableData(m);
 if(beamDisplay(m,result).issue)throw Error('该种子存在精度风险，请更换种子。');
 return {...describe(base.modelId,m),parameterTemplate:{...base.parameterTemplate,version},generatorVersion:version,seed,expectedResults:null,referenceDerivation:'变式采用数值求解，原型参考值不适用。',testStatus:'仅通过模型合法性与求解预检'};
}
