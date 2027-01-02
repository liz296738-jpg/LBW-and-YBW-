// Use the same npm CLI as the caller, including installations without npm on PATH.
import {spawnSync} from 'node:child_process';
const npm=process.env.npm_execpath;
if(!npm)throw Error('请通过 npm run test:v272 启动');
for(const args of [[npm,'test'],[npm,'run','test:audit'],[npm,'run','test:archive'],
 ['scripts/audit-v272.mjs'],['scripts/check-v272-ui.cjs','chromium'],['scripts/check-v272-nodes.cjs','chromium']]){
 const result=spawnSync(process.execPath,args,{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status??1);
}
