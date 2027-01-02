const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const host=process.env.LAB_URL||'http://127.0.0.1:8301/',target=process.argv[2]||'chromium';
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
  console.log(target,b.version());await p.goto(host,{waitUntil:'networkidle'});
  await p.waitForSelector('a[href="./planar/"]',{state:'attached'});
  if(!await p.isVisible('#directory'))await click('toggleMenu');
  await p.click('a[href="./planar/"]');await p.waitForSelector('#drawing polyline');await check();
  for(const [width,height] of [[1366,768],[1920,1080],[2560,1440],[1024,768],[768,1024],[390,844],[320,844]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(130);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await p.isVisible('#drawing polyline'));
   if(target==='chromium')await p.screenshot({path:'evidence/planar-'+width+'.png'});
  }
  console.log('PASS 7 layouts, original entry, deformed curve');await p.setViewportSize({width:1366,height:768});
  await click('deform');assert.equal(await p.locator('polyline').count(),0);await click('deform');await click('dims');
  await p.selectOption('#example','simple');await check();await tab('members');assert.match(await p.innerText('#out'),/18/);
  await tab('reactions');assert.match(await p.innerText('#out'),/6/);
  await pick('nodes',1);await set('x',2.5);assert.ok(await p.isDisabled('#download'));await click('apply');await check();
  await pick('materials',0);await set('E',200);await click('apply');await pick('sections',0);await set('I',6000);await click('apply');await check();
  await pick('supports',1);await set('normalDeg',45);await click('apply');await check();
  await pick('loads',0);await set('fx',2);await set('fy',-10);await click('apply');await check();
  console.log('PASS coordinates, material, section, normal, nodal load');
  await add('nodes');await set('id','D');await set('x',6);await set('y',2);await click('apply');await check('输入有误');
  await add('members');await select('startNode','C');await select('endNode','D');await click('apply');await check();
  await add('loads');await select('type','moment');await select('node','D');await set('mz',2);await click('apply');await check();
  await add('supports');await select('node','D');await select('type','fixed');await click('apply');await check();
  await tab('diag');assert.match(await p.innerText('#out'),/协调/);
  const [d]=await Promise.all([p.waitForEvent('download'),click('download')]);
  const data=fs.readFileSync(await d.path(),'utf8'),m=JSON.parse(data);assert.equal(m.members.length,3);assert.equal(m.loads.at(-1).mz,2);
  await click('reset');await click('upload');await p.setInputFiles('#file',{name:'frame.json',mimeType:'application/json',buffer:Buffer.from(data)});
  await p.waitForFunction(()=>document.querySelector('#source').value.includes('mechanics.structure'));await click('confirm');await check();
  assert.equal(await p.locator('#tree [data-select^="members:"]').count(),3);
  console.log('PASS connect by ID, add moment, add support, diagnostics, JSON download and import');
  for(const encode of [encodeBeamJSON,encodeMDL]){await load(encode(exampleBeam('simple')));await check();await tab('members');assert.match(await p.innerText('#out'),/18/)}
  await load(encodeMDL(exampleBeam('triangular')));assert.match(await p.innerText('#error'),/无损迁移/);await p.press('#source','Escape');await check();
  await load('{broken');assert.match(await p.innerText('#error'),/解析/);await p.press('#source','Escape');
  const unsupported=example();unsupported.members[0].releases=['rz'];await load(JSON.stringify(unsupported));assert.match(await p.innerText('#error'),/releases/);await p.press('#source','Escape');
  const free=example();free.supports=[];await load(JSON.stringify(free));await check('结构不稳定');assert.equal(await p.locator('#out table').count(),0);
  const risk=example('simple');risk.loads=[1e6,1e-12,-1e6].map((v,i)=>force('P'+i,'B',0,v));
  await load(JSON.stringify(risk));await check('精度风险');assert.equal(await p.locator('#drawing polyline').count(),0);
  await p.selectOption('#example','elbow');await check();await p.click('.note summary');assert.match(await p.innerText('.formula'),/Mᵢ/);
  assert.deepEqual(errors,[]);console.log('PASS MDL + JSON migration, rejected imports, instability, cancellation, recovery and formula');
 }finally{console.log('errors',errors);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
