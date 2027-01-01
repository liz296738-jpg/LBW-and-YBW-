const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
async function verify(target){
 const fallback=target==='software',builtIn=['software','chromium'].includes(target);
 const browser=await chromium.launch({headless:true,...(builtIn?{executablePath:process.env.LAB_CHROMIUM}:{channel:target}),args:[fallback?'--disable-webgl':'--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[],log={target,version:browser.version(),modules:[],errors};
  p.on('pageerror',e=>{console.log('page error',e.message);errors.push(e.message)});p.on('requestfailed',r=>console.log('request',r.url(),r.failure()?.errorText));p.on('dialog',d=>d.accept());
  p.setDefaultTimeout(9000);
  await p.goto(host+'?module=tension',{waitUntil:'networkidle'});
  const renderer=await p.locator('#viewport').getAttribute('data-renderer');
  log.renderer=renderer;
  if(fallback)assert.equal(renderer,'software');
  for(const k of ['tension','compression','shear','torsion','bending','buckling','combined']){
   await p.evaluate(async k=>(await import('./app.mjs')).openExperiment(k),k);
   console.log('module',k,await p.evaluate(()=>document.body.dataset.module));await p.waitForFunction(k=>document.body.dataset.module===k,k,{polling:100});
   assert.ok(await p.locator('#viewport canvas').first().isVisible());
   await p.click('#reset');log.modules.push(k);
  }
  if(fallback)await p.screenshot({path:'evidence/no-webgl.png'});
  await p.evaluate(async()=>(await import('./app.mjs')).openExperiment('general'));
  await p.selectOption('#gbExamples','simple');
  await p.fill('#gbE','205');await p.press('#gbE','Tab');
  await p.click('#diagramStart');await p.selectOption('#dpReact','given');
  await p.fill('#dpNew','3');await p.click('#dpAdd');await p.click('#dpSplit');await p.fill('#dpLeft','6');await p.fill('#dpRight','-6');
  await p.selectOption('#dpDegree','0');await p.click('[data-pick="0"]');await p.fill('#dpLeft','6');await p.selectOption('#dpDegree','0');
  await p.click('[data-pick="2"]');await p.fill('#dpLeft','-6');await p.click('#dpSubmit');
  log.score=await p.textContent('#dpGrade');assert.match(log.score,/100 分/);
  await p.click('#dpClose');
  if(target==='chromium'){
   const session=await p.context().newCDPSession(p);await session.send('Performance.enable');
   log.cycles=[];
   for(let i=0;i<4;i++){
    await p.evaluate(async()=>{
     const {openSectionLab}=await import('./section-ui.mjs'),{openDiagrams}=await import('./diagram-ui.mjs');
     for(let j=0;j<25;j++){
      openDiagrams();document.querySelector('#dpClose').click();
      openSectionLab('geometry');document.querySelector('#slStress').click();document.querySelector('#slClose').click();
     }
    });
    await p.waitForTimeout(350);await session.send('HeapProfiler.collectGarbage');
    const data=await session.send('Memory.getDOMCounters'),perf=await session.send('Performance.getMetrics');
    log.cycles.push({...data,heap:perf.metrics.find(v=>v.name==='JSHeapUsedSize').value});
   }
   assert.equal(await p.locator('#dmLab').count(),1);assert.equal(await p.locator('#slDialog').count(),1);
  }
  await p.goto(host+'?tool=section',{waitUntil:'networkidle'});
  await p.selectOption('#slShape','tube');await p.click('#slStress');await p.fill('#slnu','-0.25');await p.click('#slMohr');
  assert.equal(await p.inputValue('#ssNu'),'-0.25');
  assert.deepEqual(errors,[]);
  fs.writeFileSync('evidence/compat-'+target+'.json',JSON.stringify(log,null,2));console.log(JSON.stringify(log));
 }finally{await browser.close()}
}
verify(process.argv[2]||'chromium').catch(e=>{console.error(e);process.exitCode=1});
