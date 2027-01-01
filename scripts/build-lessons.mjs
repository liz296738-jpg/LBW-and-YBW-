import {referenceStiffness} from './reference-stiffness.mjs';
import {beamExamples,exampleBeam} from '../dist/general-beam.mjs';
import fs from 'node:fs';
const cases={};
for(const id of Object.keys(beamExamples)){
 const model=exampleBeam(id);
 if(id==='guideDemo'||id==='linkDemo'){
  const link=id==='linkDemo';
  cases[id]={method:link?'整体平衡：竖向反力各 6，链杆斜率为 1，水平分量等于竖向分量。':'位移协调：以导向端为固定参考，左端竖向反力 P a²(3L−a)/(2L³)，a=L/2。',reactions:link?[{x:0,R:6,Rx:-6,C:0},{x:6,R:6,Rx:6,C:0}]:[{x:0,R:3.75,Rx:0,C:0},{x:6,R:8.25,Rx:0,C:-13.5}],limits:link?[{x:3,left:{N:6,V:6,M:18},right:{N:6,V:-6,M:18}}]:[{x:3,left:{N:0,V:3.75,M:11.25},right:{N:0,V:-8.25,M:11.25}}]};continue;
 }
 const r=referenceStiffness(model);
 const pick=t=>t&&({N:t.N,V:t.V,M:t.M});
 cases[id]={method:'独立直接刚度法。按荷载边界分段，用一致节点力组装，施加支座与内铰约束，回代端力。',reactions:r.reactions,limits:[...r.nodes.values()].map(n=>({x:n.x,left:pick(n.left),right:pick(n.right)}))};
}
fs.writeFileSync('dist/lesson-refs.mjs','export default '+JSON.stringify(cases,null,1)+';\n');
