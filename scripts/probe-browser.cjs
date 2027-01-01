// Optional paid test, only for the locally supplied textbook crop. No screenshots or traces.
const {chromium}=require('playwright'),fs=require('node:fs');
(async()=>{
 const key=fs.readFileSync(0,'utf8').trim();
 if(!key||fs.existsSync('evidence/paid-browser.json'))throw Error('Check input or prior evidence');
 const b=await chromium.launch({executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
 const report={id:'Q64g',transport:'Chromium direct',imageRequests:0,connection:false,confirmed:false};
 try{
  const page=await b.newPage({serviceWorkers:'block'});
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin==='http://127.0.0.1:8250'||u.protocol==='blob:')return route.continue();
   if(u.origin==='https://api.deepseek.com'){
    if(u.pathname==='/models')return route.continue();
    if(u.pathname==='/chat/completions'&&route.request().method()==='POST'&&!report.imageRequests){report.imageRequests++;return route.continue()}
   }
   return route.abort();
  });
  await page.goto('http://127.0.0.1:8250/?import=ai',{waitUntil:'networkidle'});
  await page.fill('#gbAIKey',key);await page.click('#gbAITest');
  await page.waitForSelector('#gbAITest:enabled');
  report.connection=(await page.innerText('#gbAIStatus')).includes('连接成功');
  if(!report.connection)return;
  await page.setInputFiles('#gbAIImage','../05-题图核查-仅本地/Q64g.png');
  const before=await page.innerText('#gbReactions');
  await page.click('#gbAIRecognize');
  await page.waitForSelector('#gbAIRecognize:enabled',{timeout:160000});
  report.tokens=Number((await page.innerText('#gbAIStatus')).match(/tokens\D*(\d+)/)?.[1])||null;
  await page.click('#gbAIKeyClear');
  report.clear=(await page.inputValue('#gbAIKey'))==='';
  report.preserved=(await page.innerText('#gbReactions'))===before;
  const txt=await page.inputValue('#gbAIText');
  const {decodeImport,inspectDraft}=await import('../dist/import-review.mjs');
  const {textbook}=await import('./vision-cases.mjs');
  const draft=decodeImport(txt,'ai');
  const normalize=m=>[m.L,m.E,m.A,m.I,m.components.map(({id,...obj})=>JSON.stringify(obj)).sort()];
  report.match=JSON.stringify(normalize(draft.model))===JSON.stringify(normalize(decodeImport(textbook[0].mdl).model));
  if(!report.match||!inspectDraft(draft).ready||!report.preserved||!report.clear)return;
  await page.click('#gbApplyImport');report.confirmed=true;
  report.reactions=await page.innerText('#gbReactions');
  report.metrics=await page.innerText('#gbMetrics');
  report.localStorageClean=await page.evaluate(k=>![localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(k)),key);
 }finally{
  await b.close();
  const s=JSON.stringify(report,null,2);
  if(!s.includes(key)&&!/sk-|bearer/i.test(s)){fs.writeFileSync('evidence/paid-browser.json',s,{flag:'wx'});console.log('Browser check',report.connection,report.imageRequests,report.confirmed)}
 }
})().catch(()=>{console.log('Browser test incomplete');process.exitCode=1})
