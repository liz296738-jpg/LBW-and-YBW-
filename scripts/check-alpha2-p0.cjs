const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const host=process.env.LAB_URL||'http://127.0.0.1:8302/',target=process.argv[2]||'chromium';
 const {example,force}=await import('../dist/planar/model.mjs');
 const {exampleBeam}=await import('../dist/general-beam.mjs');
 const {encodeBeamJSON,encodeMDL}=await import('../dist/beam-model.mjs');
 const b=await chromium.launch({headless:true,...(target==='chromium'?{executablePath:process.env.LAB_CHROMIUM}:{channel:target}),args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 const errors=[];
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}});p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  const click=id=>p.click('#'+id),set=(k,v)=>p.fill('#edit-'+k,String(v)),select=(k,v)=>p.selectOption('#edit-'+k,v);
  const pick=(k,i)=>p.click('#tree [data-select="'+k+':'+i+'"]'),add=k=>p.click('[data-add="'+k+'"]');
  const check=async(status='计算通过')=>assert.equal(await p.textContent('#state'),status,await p.textContent('#out'));
  const tab=k=>p.click('[data-tab="'+k+'"]');
  const load=async text=>{await click('upload');await p.fill('#source',text);await click('confirm')};
  const pre=process.argv.includes('--before');
  await p.goto(host+'?module=general',{waitUntil:'networkidle'});
  const beam={L:3,E:206,A:100,I:8000,components:[{id:1,kind:'fixed',x:0},{id:2,kind:'couple',x:1,value:1},{id:3,kind:'udl',x:3/7,end:2.5,value:0}]};
  await p.evaluate(async m=>(await import('./general-beam-ui.mjs')).switchLesson(m),beam);
  const note=await p.textContent('#gbResultNote'),blocked=await p.isDisabled('#gbCSV');
  console.log('beam',note,blocked,await p.textContent('#gbReactions'));assert.equal(blocked,pre);
  await p.goto(host+'planar/',{waitUntil:'networkidle'});
  const m=example('simple');m.loads=[force('V','B',0,-10),...[.1,.2,-.3].map((n,i)=>force('P'+i,'B',n,0))];
  await load(JSON.stringify(m));await tab('reactions');console.log('frame',await p.innerText('#out'));await check(pre?'精度风险':'计算通过');
  if(!pre)assert.match(await p.innerText('#out'),/5/);
  await p.screenshot({path:'evidence/alpha2/'+(pre?'before':'P0')+'/decimal.png'});assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
