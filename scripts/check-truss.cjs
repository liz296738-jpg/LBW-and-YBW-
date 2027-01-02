const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const host=process.env.LAB_URL||'http://127.0.0.1:8302/',stage=process.argv[2]||'P2',target=process.argv[3]||'chromium';
 const out='evidence/alpha2/'+stage+'/';
 const b=await chromium.launch({headless:true,...(target==='chromium'?{executablePath:process.env.LAB_CHROMIUM}:{channel:target}),args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 const errors=[];
 try{
 const p=await b.newPage({viewport:{width:1440,height:940}});p.setDefaultTimeout(5500);
 let dialogs=0;p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dialogs++;return d.accept()});
 const click=s=>p.locator(s).first().click(),txt=s=>p.locator(s).innerText(),key=(id,where='#tree')=>click(where+' [data-key="'+id+'"]');
 const sample=v=>p.selectOption('#sample',v),tool=i=>key('tool:'+i,'#tools');
 const fill=(name,v)=>p.fill('[name="'+name+'"]',String(v)),apply=()=>click('#edit .primary');
 const shot=async name=>{if(target==='chromium')await p.screenshot({path:out+name+'.png',fullPage:true})};
 await p.goto(host);const link=p.locator('a[href="./truss/"]');await link.evaluate(e=>e.parentElement.open=true);await link.click();
 await p.waitForSelector('#edit');await shot('workbench');
 assert.match(await txt('#state'),/稳定静定/);assert.match(await txt('#output'),/7.2111/);
 await key('members:0','#scene');assert.match(await txt('#inspect'),/AB/);
 for(const id of ['warren','roof','bridge','zero','offset','inclined','roller','redundant','mechanism']){
  await sample(id);assert.match(await txt('#state'),id==='mechanism'?/机构/:/校核通过/);
 }
 await click('#blank');
 const scene=p.locator('#scene'),box=await scene.boundingBox();
 for(const [x,y] of [[-100,80],[100,81],[0,-70]])await scene.click({position:{x:box.width/2+x,y:box.height/2+y}});
 assert.equal(await p.locator('#scene [data-key^="nodes:"]').count(),3);
 await tool(0);
 for(const [i,x,y] of [[0,0,0],[1,4,0],[2,2,3]]){
  await key('nodes:'+i);await fill('x',x);await fill('y',y);await apply();
 }
 await tool(2);
 for(const i of [0,1,0,2,1,2])await key('nodes:'+i,'#scene');
 await tool(3);await key('nodes:0');await apply();
 await tool(3);await key('nodes:1');await p.selectOption('[name=type]','roller');await apply();
 await tool(4);await key('nodes:2');await fill('fy',-12);await apply();
 assert.match(await txt('#state'),/未计算位移/);assert.match(await txt('#output'),/7.2111/);
 await click('#undo');assert.doesNotMatch(await txt('#output'),/7.2111/);await click('#redo');assert.match(await txt('#output'),/7.2111/);
 await key('materials:0');await fill('E',206);await apply();await key('sections:0');await fill('A',100);await apply();
 assert.match(await txt('#state'),/直接刚度法/);
 const [dl]=await Promise.all([p.waitForEvent('download'),click('#save')]);
 const json=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));assert.equal(json.members.length,3);assert.equal(json.loads[0].fy,-12);
 await sample('mechanism');await click('#upload');await p.fill('#source','{}');await click('#confirm');assert.ok(await txt('#error'));
 await p.fill('#source',JSON.stringify(json));await click('#confirm');assert.match(await txt('#state'),/稳定静定/);
 console.log(target,'library, create, edit, history, JSON, stiffness OK');
 for(const width of [320,390,768,1024,1366,1920,2560]){
  await p.setViewportSize({width,height:900});
  await p.waitForTimeout(80);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' overflow');
  if(width===390)await shot('mobile');
 }
 if(stage!=='P1'){
  await p.setViewportSize({width:1440,height:940});
  const mode=v=>click('[data-mode="'+v+'"]'),topic=v=>click('[data-topic="'+v+'"]'),submit=()=>click('#quiz button');
  await sample('triangle');await mode('joint');await key('nodes:0','#scene');assert.match(await txt('#output'),/AC = -7.2111/);await shot('joint');
  await key('nodes:2','#scene');assert.match(await txt('#output'),/节点 C/);assert.match(await txt('#output'),/未知数 2/);await click('#output summary');assert.match(await txt('#output'),/R1 @ A/);
  await sample('warren');await mode('cut');await click('.checks [value="D"]');assert.match(await txt('#output'),/DE = -8/);await shot('section');
  await p.selectOption('#center','C');assert.match(await txt('#output'),/对 C 取矩/);
  await click('.checks [value="A"]');assert.match(await txt('#inspect'),/共点/);
  await sample('zero');await mode('zero');assert.match(await txt('#output'),/CD/);
  await mode('quiz');assert.doesNotMatch(await txt('#output'),/零力杆判断|7.2111/);
  await key('members:0','#scene');await submit();assert.match(await txt('#feedback'),/CD/);await click('#hint');assert.match(await txt('#feedback'),/遗漏/);
  await click('#hint');assert.match(await txt('#feedback'),/共线/);await click('#hint');assert.match(await txt('#output'),/局部节点/);
  await key('members:0','#scene');await key('members:4','#scene');await submit();assert.match(await txt('#feedback'),/全部正确/);
  await sample('triangle');await mode('quiz');await topic('joint');await p.selectOption('#joint','A');
  await p.selectOption('#unit','N');for(const [i,v] of [0,6000,4000,-7210].entries())await fill('n'+i,v);
  await p.selectOption('#s2','受拉');await p.selectOption('#s3','受压');await submit();assert.match(await txt('#feedback'),/全部正确/);await shot('practice');
  await fill('n3',7210);assert.equal(await txt('#feedback'),'');await submit();await click('#hint');assert.match(await txt('#feedback'),/符号错误/);
  await sample('warren');await mode('quiz');await topic('cut');await click('.checks [value="D"]');await p.selectOption('#target','DE');
  await fill('n0',-8);await p.selectOption('#s0','受压');await submit();assert.match(await txt('#feedback'),/全部正确/);
  await p.selectOption('#center','E');assert.equal(await txt('#feedback'),'');
  await mode('cut');
  for(const width of [320,390,768,1024,1440,2560]){
   await p.setViewportSize({width,height:900});await p.waitForTimeout(80);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' lesson overflow');
  }
  await sample('redundant');await mode('joint');assert.match(await txt('#inspect'),/位移协调/);
  await sample('mechanism');await mode('quiz');assert.match(await txt('#inspect'),/通过结构校核/);
  await sample('triangle');await key('loads:0');await fill('fy',-6);await apply();assert.match(await txt('#output'),/3.60555/);
  const count=dialogs;await sample('bridge');assert.equal(dialogs,count+1);
  await mode('zero');assert.match(await txt('#output'),/精确分子为零/);
  await mode('props');await key('supports:1');await fill('normalDeg',71);await apply();
  await mode('quiz');await topic('zero');assert.match(await txt('#exercise'),/暂不判分/);
  console.log('zero, joint, section, rank, quiz, hints, reset, responsive lesson OK');
 }
 assert.deepEqual(errors,[]);console.log('responsive OK');
 }finally{console.log('errors',errors);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
