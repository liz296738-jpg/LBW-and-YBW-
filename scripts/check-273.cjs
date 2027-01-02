const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const host=process.env.LAB_URL||'http://127.0.0.1:8278/',target=process.argv[2]||'chromium';
 const {matrix}=await import('./nodes-v272.mjs'),{risk,twin}=await import('./cases-v272.mjs');
 const {encodeBeamJSON,encodeMDL,parseMDL,decodeBeamJSON}=await import('../dist/beam-model.mjs');
 const b=await chromium.launch({headless:true,...(target==='chromium'?{executablePath:process.env.LAB_CHROMIUM}:{channel:target}),args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 const errors=[];
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}});
  p.setDefaultTimeout(6500);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  await p.goto(host+'?module=general',{waitUntil:'networkidle'});
  const select=(id,v)=>p.selectOption('#dp'+id,v),fill=(id,v)=>p.fill('#dp'+id,String(v)),click=id=>p.click('#dp'+id);
  const press=id=>p.evaluate(id=>document.getElementById(id).click(),'gb'+id);
  const change=(id,x)=>p.evaluate(([id,x])=>{const e=document.getElementById(id);e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))},['gb'+id,x]);
  const load=m=>p.evaluate(async m=>(await import('./general-beam-ui.mjs')).switchLesson(m),m);
  const read=()=>p.evaluate(async()=>{const {model,solution,view,probeX}= (await import('./general-beam-ui.mjs')).beamState();
   return {input:model.components.map(c=>[c.x,c.end??null]),ok:!!solution,probeX,nodes:view?.mapping.coords,note:document.querySelector('#gbResultNote').textContent}});
  const download=async id=>{
   const [d]=await Promise.all([p.waitForEvent('download'),press(id)]);
   const data=fs.readFileSync(await d.path(),'utf8');assert.ok(data.length);return data;
  };
  console.log(target,b.version());
  const model=risk(2,'M',false,[1]);model.components.push({kind:'couple',x:5,id:3,value:2});
  await load(model);
  const snap=await read();console.log(snap);assert.ok(snap.ok);
  assert.ok(await p.isEnabled('#gbCSV'));assert.ok(await p.isEnabled('#gbSVG'));
  const rx=await p.textContent('#gbReactions');console.log(rx);assert.match(rx,/−3|-3/);
  const csv=await download('CSV'),rows=csv.trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
  for(const [x,n,v,m] of rows){assert.equal(+v,0);assert.equal(+n,0);if(+x!==2&&+x!==5)assert.equal(+m,+x<2?3:+x<5?2:0)}
  assert.match(await download('SVG'),/<svg/);
  await p.click('#diagramStart');await select('Mode','V');await select('React','given');
  await fill('Left',0);await select('Degree','0');await p.click('[data-pick="1"]');await fill('Left',0);await click('Submit');
  assert.match(await p.innerText('#dpGrade'),/^100 分/);await p.screenshot({path:'evidence/couple273.png'});
  assert.deepEqual(errors,[]);console.log('PASS reaction, CSV rows',rows.length,'SVG, V=0 score 100');
 }finally{console.log('errors',errors);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
