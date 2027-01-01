// Mock the upstream before navigating. Only loopback traffic is allowed.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
 const report=[],pass=s=>{console.log('OK',s);report.push(s)};
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[],external=[];
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  let calls=0,wait=false,release,started=false;
  const fake='fixture-only-123456789',read=id=>JSON.parse(fs.readFileSync('evidence/api-'+id+'.json')).text;
  let raw=read('Q64g');
  await p.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin===host.slice(0,-1)||url.protocol==='blob:'||url.protocol==='data:')return r.continue();
   if(url.origin!=='https://api.deepseek.com'){external.push(url.origin);return r.abort()}
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
   assert.equal(req.headers().authorization,'Bearer '+fake);
   if(url.pathname==='/models')return r.fulfill({headers,json:{data:[{id:'deepseek-flash'}]}});
   assert.equal(url.pathname,'/chat/completions');assert.ok(!req.postData().includes(fake));calls++;
   if(wait)await new Promise(done=>{release=done;started=true});
   return r.fulfill({headers,json:{choices:[{message:{content:raw},finish_reason:'stop'}]}}).catch(()=>{});
  });
  const click=s=>p.locator(s).first().click(),val=s=>p.locator(s).inputValue(),status=()=>p.locator('#gbDraftStatus').innerText();
  const go=k=>p.goto(host+'?import='+k,{waitUntil:'networkidle'});
  const shot=name=>p.screenshot({path:'evidence/'+name+'.png'});
  await go('ai');const current=await p.locator('#gbReactions').textContent();
  await p.fill('#gbAIKey',fake);await p.setInputFiles('#gbAIImage','docs/vision-cases/B03.png');
  await p.waitForSelector('#gbAIRecognize:enabled');assert.equal(calls,0);
  await click('#gbAIRecognize');await p.waitForSelector('#gbApplyImport:enabled');
  assert.equal(await p.locator('#gbDraftFields [data-kind]').count(),5);
  assert.equal(await p.locator('#gbReactions').textContent(),current);
  pass('选择图片只在本地处理，模拟返回可编辑，确认前工作区未改变');
  await p.fill('[data-draft-id="3"][data-key="value"]','16');
  raw=read('Q65d');wait=true;await click('#gbAIRecognize');
  for(let i=0;!started&&i<200;i++)await p.waitForTimeout(25);assert.ok(started);
  await p.fill('[data-draft-id="3"][data-key="value"]','14');release();wait=false;
  await p.waitForSelector('#gbAIUsePending:visible');
  await click('#gbAITest');await p.waitForFunction(()=>document.getElementById('gbAIStatus').textContent.includes('连接成功'));
  assert.ok(await p.isVisible('#gbAIUsePending'));
  started=false;wait=true;await click('#gbAIRecognize');for(let i=0;!started&&i<200;i++)await p.waitForTimeout(25);assert.ok(started);
  await click('#gbAICancel');release();wait=false;
  await click('#gbAIKeyClear');assert.ok(await p.isVisible('#gbAIUsePending'));
  assert.equal(await val('[data-draft-id="3"][data-key="value"]'),'14');
  await click('#gbIOClose');await click('#ioBtn');await click('#gbExchange [data-entry=ai]');
  assert.equal(await val('#gbAIKey'),'');await click('#gbAIUsePending');
  assert.equal(await val('#gbAIText'),raw);assert.ok(await p.isDisabled('#gbApplyImport'));
  pass('识别期间编辑、测试连接、取消、清空密钥、关闭重开均保留暂存结果');
  await p.fill('[data-draft-id="3"][data-key="value"]','-20');await click('#gbWarnings button');
  assert.ok(await p.isEnabled('#gbApplyImport'));await click('#gbSaveDraft');
  assert.equal(await p.evaluate(k=>JSON.stringify(localStorage).includes(k),fake),false);
  await click('#gbApplyImport');assert.notEqual(await p.locator('#gbReactions').textContent(),current);
  pass('力偶警告、手改旋向、显式确认、本机草稿不含密钥');
  await go('file');await click('#gbRestoreDraft');assert.ok(await p.isEnabled('#gbApplyImport'));
  await p.setInputFiles('#gbModelFile',{name:'draft.mdl',mimeType:'text/plain',buffer:Buffer.from(read('Q64j'))});
  await p.waitForFunction(()=>document.getElementById('gbMissing').textContent.includes('大小'));
  assert.ok(await p.isDisabled('#gbApplyImport'));await click('#gbExchange [data-entry=library]');await click('[data-preset=simple]');
  assert.ok(await p.isEnabled('#gbApplyImport'));await click('#gbExchange [data-entry=paste]');
  await p.fill('#gbModelText','UNKNOWN 桁架');await click('#gbPreview');assert.match(await status(),/超出范围/);
  await p.fill('#gbModelText',read('Q65a'));await click('#gbPreview');assert.ok(await p.isEnabled('#gbApplyImport'));
  await click('#gbDraftAdd');assert.ok(await p.isDisabled('#gbApplyImport'));await click('[data-remove="4"]');
  assert.ok(await p.isEnabled('#gbApplyImport'));
  pass('文件导入、恢复、模型库、手动粘贴、拒绝桁架、增删构件均不需要密钥');
  await go('ai');raw=(await import('./vision-cases.mjs')).original[2].mdl+'\n# CHECK SUPPORT=2 HINGE=0 FORCE=3 MOMENT=0 UDL=0 LINEAR=0';
  await p.fill('#gbAIKey',fake);await p.setInputFiles('#gbAIImage','docs/vision-cases/B03.png');await click('#gbAIRecognize');await p.waitForSelector('#gbApplyImport:enabled');
  await click('#gbAIKeyClear');await p.locator('.ex-source').evaluate(n=>n.scrollTop=0);await shot('ai-review-mock');
  for(const width of [320,390,768,1024]){
   await p.setViewportSize({width,height:844});
   for(const k of ['ai','paste','file','library']){
    await click('#gbExchange [data-entry='+k+']');
    const overflow=await p.evaluate(()=>['#gbExchange','.ex-main','.ex-source','.ex-review','.ex-foot'].filter(s=>{const e=document.querySelector(s);return e.scrollWidth>e.clientWidth+1}));
    assert.deepEqual(overflow,[],width+' '+k+' '+overflow);
    if(k==='ai'&&width===390)await shot('ai-390-mock');
   }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  pass('320、390、768、1024 四种宽度的四个入口未横向溢出，无未处理异常及外部访问');
  fs.writeFileSync('evidence/import-ui.json',JSON.stringify({simulation:true,report},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
