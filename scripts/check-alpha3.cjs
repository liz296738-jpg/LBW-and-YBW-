const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const stage=process.argv[2]||'F',target=process.argv[3]||'chromium',path='evidence/alpha3/'+stage+'/';
 const b=await chromium.launch({headless:true,...(target==='chromium'?{executablePath:process.env.LAB_CHROMIUM}:{channel:target})});
 try{
 const p=await b.newPage({viewport:{width:1366,height:768}}),err=[];
 p.on('pageerror',e=>err.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(6000);
 const click=s=>p.locator(s).first().click(),set=(k,v)=>p.fill(k,String(v)),choose=(k,v)=>p.selectOption(k,v);
 const shot=async name=>{if(target==='chromium')await p.screenshot({path:path+name+'.png',fullPage:true})};
 const host=process.env.LAB_URL||'http://127.0.0.1:8304/';
 await p.goto(host+'truss/');
 const {build}=await import('../dist/truss/library.mjs'),{solve}=await import('../dist/planar/solver.mjs');
 const m=build([[0,0],[3,0],[1,3]],'AB AC BC',[['C',0,-3],['B',0,1]],'B',13);
 const load=async data=>{await click('#upload');await set('#source',JSON.stringify(data));await click('#confirm')};
 await load(m);await click('[data-mode="quiz"]');await click('[data-topic="joint"]');await choose('#joint','B');
 for(const [i,v] of [0,0,2/3,-Math.sqrt(13)/3].entries())await set('[name="n'+i+'"]',v);
 await choose('#s2','受拉');await choose('#s3','受压');await click('#quiz button');
 assert.match(await p.innerText('#feedback'),/全部正确/);await shot('grade');
 console.log('PASS 13 degree roller, zero x/y, graded joint B');
 if(stage>='B'){
  assert.equal(await p.locator('#warp').isVisible(),false);
  await click('[data-mode="props"]');await click('#moved');
  assert.equal(await p.locator('.moved').count(),3);await shot('deform');
  await choose('#factor','1');assert.match(await p.innerText('#scale'),/×1$/);
  await choose('#factor','manual');await set('#multiple',200);await p.press('#multiple','Tab');
  assert.match(await p.innerText('#scale'),/200/);await click('#ref');
  await click('[data-mode="quiz"]');assert.equal(await p.locator('.moved').count(),0);
  m.materials[0].E=null;await load(m);assert.equal(await p.locator('#warp').isVisible(),false);
  await choose('#sample','mechanism');assert.equal(await p.locator('#warp').isVisible(),false);
  console.log('PASS deformation, scale, hidden for quiz, missing EA, mechanism');
 }
 if(stage>='C'){
  await p.goto(host+'planar/');await choose('#example','hinged');
  const pick=(k,i)=>click('#tree [data-select="'+k+':'+i+'"]');
  assert.equal(await p.innerText('#state'),'计算通过');await shot('hinge');
  await pick('nodes',2);assert.equal(await p.inputValue('#edit-connection'),'hinge');
  await choose('#edit-connection','rigid');await click('#apply');
  await pick('members',1);await choose('#edit-ends','j');await click('#apply');await click('#undo');await click('#redo');
  assert.equal(await p.inputValue('#edit-ends'),'j');
  await choose('#example','portal');await pick('members',1);await click('#splitbox summary');await set('#splitX',2);await click('#split');
  assert.match(await p.innerText('#count'),/5 节点/);await click('#undo');assert.match(await p.innerText('#count'),/4 节点/);
  await click('#redo');assert.equal(await p.innerText('#state'),'计算通过');
  console.log('PASS hinge, release, splitting and history');
 }
 if(stage>='D'){
  const {span}=await import('../dist/planar/actions.mjs');await load(span('fixed'));
  const bar=()=>click('#tree [data-select="members:0"]');
  await bar();await click('#addAction');await choose('#edit-type','memberForce');await set('#edit-x',1);await set('#edit-fx',3);await click('#apply');
  await bar();await click('#addAction');await choose('#edit-type','memberMoment');await click('#apply');
  await bar();await click('#addAction');await choose('#edit-system','local');await set('#edit-endFy',2);await click('#apply');
  await bar();await click('#reverse');assert.equal(await p.innerText('#state'),'计算通过');
  await click('#tree [data-select="loads:1"]');assert.equal(await p.inputValue('#edit-x'),'3');await click('#remove');await click('#undo');
  const [dl]=await Promise.all([p.waitForEvent('download'),click('#download')]);
  const obj=JSON.parse(require('node:fs').readFileSync(await dl.path(),'utf8'));assert.equal(obj.loads.length,4);
  await load(obj);assert.equal(await p.innerText('#state'),'计算通过');await shot('actions');
  console.log('PASS member actions, local/global, reverse, history, JSON roundtrip');
 }
 if(stage>='E'){
  await choose('#example','F10');
  for(const k of ['N','V','M']){await click('[data-plot="'+k+'"]');assert.ok(await p.locator('#drawing polygon').count())}
  await click('[data-tab="detail"]');assert.match(await p.innerText('#out'),/2 kN·m/);await shot('moment');
  await click('[data-tab="learn"]');assert.match(await p.innerText('#out'),/ΣM/);await shot('learning');
  await choose('#example','F09');await click('[data-tab="learn"]');await set('#at',2);await choose('#where','left');assert.match(await p.innerText('#out'),/M = 4 kN/);
  await choose('#where','right');assert.match(await p.innerText('#out'),/M = -4 kN/);
  await choose('#example','F10');await set('#amp',1000);assert.match(await p.innerText('#legend'),/1000/);
  await click('#fold');await click('#fold');await click('[data-plot="M"]');await click('[data-tab="learn"]');
  for(const [width,height] of [[390,844],[768,1024],[1024,768],[1366,768],[1920,1080],[2560,1440]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(150);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' overflow');
   if([390,1366].includes(width))await shot('frame-'+width);
  }
  console.log('PASS N V M, moment limits, fixed-end deformation, study and six widths');
 }
 if(stage==='F'){
  await p.setViewportSize({width:1366,height:860});
  await click('#new');await click('#apply');await click('[data-add="nodes"]');await set('#edit-x',4);await click('#apply');
  await click('[data-add="members"]');await click('#apply');await click('[data-add="supports"]');
  await choose('#edit-type','fixed');await click('#apply');
  await click('#tree [data-select="members:0"]');await click('#addAction');await click('#apply');
  assert.equal(await p.innerText('#state'),'计算通过');await click('[data-tab="reactions"]');assert.match(await p.innerText('#out'),/24/);
  await choose('#example','F17');assert.equal(await p.innerText('#state'),'结构不稳定');assert.equal(await p.locator('#drawing polyline').count(),0);
  await choose('#example','F13');await click('[data-plot="M"]');await shot('portal');
  const touch=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
  await touch.goto(host+'planar/');await touch.selectOption('#example','F08');await touch.tap('[data-plot="M"]');await touch.tap('[data-tab="learn"]');
  await touch.waitForSelector('.sketch');await touch.close();
  console.log('PASS blank frame build, reactions, mechanism, touch emulation');
 }
 // NEXT
 assert.deepEqual(err,[]);console.log('PASS no page errors');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
