// Playwright integration for the V2.7.1 workbench. No online API.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const dir=path.resolve(__dirname,'../evidence');
fs.mkdirSync(dir,{recursive:true});
const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
const log={browser:'',screens:[],checks:[],errors:[],external:[]};
const step=s=>{log.checks.push(s);console.log('OK',s)};
async function main(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM||undefined,args:['--enable-unsafe-swiftshader']});
 log.browser=browser.version();
 const page=async mobile=>{
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,locale:'zh-CN'});
  p.setDefaultTimeout(4500);
  p.on('pageerror',e=>log.errors.push(e.stack));
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(url.startsWith(host)||/^(blob|data):/.test(url))return r.continue();
   log.external.push(url);return r.abort();
  });
  return p;
 };
 const shot=async(p,name)=>{
  await p.mouse.move(0,0);await p.waitForTimeout(250);
  await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
 };
 try{
  const p=await page(false),click=s=>p.locator(s).first().click();
  const change=async(s,v)=>{await p.locator(s).fill(String(v));await p.locator(s).press('Tab')};
  const layout=async k=>{
    if(await p.getAttribute('body','data-scene')==='teach')return;
    if(await p.locator('#directory').isVisible()!==(k==='open'))await click('#toggleMenu');
  },scene=k=>click('[data-scene-to='+k+']');
  const module=async(name,group)=>{
   if(!(await p.locator('#directory').isVisible()))await click('#toggleMenu');
   const b='[data-go='+name+']';
   if(!await p.locator('#group'+group).evaluate(d=>d.open))await click('#group'+group+' summary');
   await click(b);await p.waitForTimeout(120);
  };
  const value=s=>p.locator(s).inputValue();
  const visible=s=>p.locator(s).first().isVisible();
  const checkScreen=async(p,mode,w,h)=>{
   await p.waitForTimeout(220);
   const state=await p.evaluate(()=>{
    const el=s=>document.querySelector(s),active=n=>n.getBoundingClientRect().width>0;
    const overflow=['#topbar','.switches','.ribbon','#studio','#paper','#plots','#drawingTools','#cursorBar','#sideNav','#insScroll','#pages'].filter(s=>active(el(s))&&el(s).scrollWidth>el(s).clientWidth+2);
    const plots=['#gbSketch','#gbShear','#gbMoment'].map(s=>{const n=el(s),r=n.getBoundingClientRect();return {id:s,width:Math.floor(r.width),height:Math.floor(r.height),valid:!/(NaN|Infinity)/.test(n.innerHTML)&&!!n.querySelector('path,polyline')}});
    return {overflow,plots,modelScroll:el('#paper').scrollHeight-el('#paper').clientHeight,
     before:el('#gbProbePosition').textContent,values:[el('#valueV').textContent,el('#valueM').textContent]};
   });
   log.screens.push({mode,width:w,height:h,...state});
   assert.deepEqual(state.overflow,[],mode+' '+w+' horizontal overflow');
   assert.ok(state.plots.every(g=>g.valid&&g.width>=240&&g.height>=100));
   assert.equal(state.modelScroll,0);
   assert.deepEqual(state.values,['1.5 kN','13.5 kN·m']);
   await shot(p,mode+'-'+w+'x'+h);
  };
  await p.goto(host,{waitUntil:'networkidle'});
  for(const [width,height] of [[1366,768],[1280,800],[1920,1080],[2560,1440],[1024,768]]){
   await p.setViewportSize({width,height});
   if(width>=1200){
    await layout('open');await checkScreen(p,'open',width,height);
    const before=(await p.locator('#gbSketch').boundingBox()).width;
    await layout('closed');await checkScreen(p,'closed',width,height);
    assert.ok((await p.locator('#gbSketch').boundingBox()).width-before>175);
   }else{
    await checkScreen(p,'tablet',width,height);
    await click('#toggleMenu');await shot(p,'tablet-directory');await p.keyboard.press('Escape');assert.ok(!await visible('#directory'));
   }
   step(width+'×'+height+' 目录与联动图');
  }
  await p.setViewportSize({width:1366,height:768});await layout('closed');
  await p.reload({waitUntil:'networkidle'});assert.ok(!await visible('#directory'));
  await click('#resetLayout');assert.ok(await visible('#directory'));
  step('折叠状态独立保存、刷新后恢复、重置布局');
  await scene('learn');await shot(p,'open-learn');await click('.gb-cut-svg');assert.ok(await visible('#explain svg'));await click('#closeExplain');
  await layout('closed');await shot(p,'focus-learn');
  await scene('teach');await shot(p,'focus-teach');await click('#sweep');await p.waitForTimeout(400);await click('#sweep');
  assert.ok(Number(await value('#gbProbeExact'))>3);await click('#rewind');assert.equal(await value('#gbProbeExact'),'0');
  await click('#returnEdit');await layout('open');assert.equal(await p.getAttribute('body','data-scene'),'learn');
  step('截面图放大、课堂扫描/暂停/复位和返回');
  await scene('quick');await click('#toggleMenu');assert.ok(!await visible('#directory'));
  await click('#toggleMenu');await click('#toggleSide');assert.ok(!await visible('#inspector'));await click('#toggleSide');
  for(const [id,area] of [['#leftGrip','#directory'],['#grip','#inspector']]){
   const grip=await p.locator(id).boundingBox(), before=(await p.locator(area).boundingBox()).width;
   await p.mouse.move(grip.x+grip.width/2,grip.y+100);await p.mouse.down();await p.mouse.move(grip.x+(id==='#grip'?-25:27),grip.y+100,{steps:4});await p.mouse.up();
   assert.ok((await p.locator(area).boundingBox()).width>before+10);
   await p.locator(id).dblclick();
  }
  step('折叠左右栏、拖动调宽和双击恢复');
  await scene('learn');
  for(const id of ['triangular','gerber','uniform']){
   await p.selectOption('#gbExamples',id);
   const count=await p.locator('#gbSketch [data-id]').count();
   assert.ok(count>=3);
   const props=()=>p.evaluate(()=>['gbLength','gbE','gbA','gbI'].map(k=>document.getElementById(k).value));
   const previous=await props();
   await p.selectOption('#gbExamples',{label:'自定义模型'});
   assert.deepEqual(await props(),previous);
   assert.equal(await p.locator('#gbSketch [data-id],#gbComponents button,#parts button').count(),0);
   assert.equal(await p.textContent('#gbReactions'),'');
   assert.ok(await p.isDisabled('#gbCSV'));
   assert.match(await p.textContent('#gbStatus'),/空梁/);
   await click('#back');assert.equal(await p.locator('#gbSketch [data-id]').count(),count);
   await click('#forward');assert.equal(await value('#gbExamples'),'');
  }
  await shot(p,'custom-empty');
  await click('#addPart');await click('#gbPalette [data-tool=pin]');await change('#gbPlaceX',0);await click('#gbAddExact');
  assert.equal(await p.locator('#gbComponents button').count(),1);
  assert.notEqual(await value('#gbExamples'),'');
  await p.selectOption('#gbExamples',{label:'自定义模型'});
  assert.equal(await p.locator('#gbComponents button').count(),0);
  await click('#back');assert.equal(await p.locator('#gbComponents button').count(),1);
  await scene('quick');
  step('自定义模型从空梁开始，保留梁参数，支持重新添加、清空和撤销重做');
  await p.selectOption('#gbExamples','simple');
  await change('#gbEditValue',20);await change('#gbE',200);
  const point=await p.locator('#gbSketch [data-id="3"] rect').boundingBox(),sketch=await p.locator('#gbSketch').boundingBox();
  await p.mouse.move(point.x+point.width/2,point.y+point.height/2);await p.mouse.down();await p.mouse.move(sketch.x+sketch.width*.65,point.y+point.height/2,{steps:5});await p.mouse.up();
  const position=await value('#gbEditX');assert.ok(Number(position)>3);
  await click('#back');assert.equal(await value('#gbEditX'),'3');
  await click('#ioBtn');await click('#gbExampleCode');await click('#gbPreview');
  const draft=await value('#gbModelText');assert.ok(draft.length>20);await click('#gbIOClose');
  const snapshot=async()=>p.evaluate(()=>['gbEditValue','gbEditX','gbE','gbProbeExact','gbLearningMode','gbModelText'].map(k=>document.getElementById(k).value).concat(['gbReactions','gbProbeValues'].map(k=>document.getElementById(k).textContent)));
  const saved=await snapshot();
  for(const m of ['closed','open'])for(const s of ['quick','learn','teach']){await scene(s);await layout(m);assert.deepEqual(await snapshot(),saved)}
  await scene('quick');await click('#forward');assert.equal(await value('#gbEditX'),position);await click('#back');
  await click('#ioBtn');assert.equal(await value('#gbModelText'),draft);await click('#gbIOClose');
  step('真实拖动集中力、编辑 E 和荷载、撤销、跨视图草稿与重做');
  await click('[data-plot=nw]');assert.ok(await visible('#gbAxial'));assert.ok(await visible('#gbDeflection'));await click('[data-plot=vm]');
  const chart=await p.locator('#gbMoment').boundingBox();
  await p.mouse.click(chart.x+chart.width*.3,chart.y+50);
  const x=Number(await value('#gbProbeExact'));assert.ok(x>0&&x<3);
  await scene('learn');await change('#gbProbeExact',2);await p.selectOption('#gbCutSide','right');
  await p.selectOption('#gbCutLimit','right');await click('#segments summary');await p.waitForTimeout(60);await change('#gbProbeExact',2.1);assert.ok(!await p.locator('#segments').evaluate(d=>d.open));
  await change('#gbProbeExact',2);await click('#training');
  for(const key of ['N','V','M'])await p.locator('#gbAnswer'+key).fill(({N:'0',V:'10',M:'20'})[key]);
  await click('#gbCheckAnswer');assert.equal((await p.textContent('#gbAnswerStatus')).match(/正确/g)?.length,3);
  for(const m of ['open','closed'])for(const s of ['quick','learn','teach']){
   await scene(s);await layout(m);
   for(const sel of ['#gbReactions','#plots','#gbMetrics','#gbSectionMethod','#gbProbeValues','#gbKeyPoints','#exports','.gb-cut-svg'])assert.equal(await visible(sel),false,sel);
   assert.equal(await value('#gbAnswerM'),'20');
  }
  await scene('quick');await shot(p,'focus-practice');await click('#gbRevealAnswer');
  assert.ok(await visible('#gbSectionMethod'));assert.ok(await visible('#plots'));
  step('N/w、V/M 切换、图上探针、极限、分段折叠、练习判分和主动揭示');
  await scene('quick');await layout('open');
  for(const id of ['gbCSV','gbSVG']){
   const [file]=await Promise.all([p.waitForEvent('download'),click('#'+id)]);
   const data=fs.readFileSync(await file.path(),'utf8');
   assert.ok(data.length>120);if(id==='gbSVG')assert.ok(!data.includes('NaN'));
  }
  await click('#addPart');await click('#gbPalette [data-tool=point]');await change('#gbPlaceX',1);await click('#gbAddExact');
  assert.equal(await p.locator('#gbComponents button').count(),4);await click('#back');assert.equal(await p.locator('#gbComponents button').count(),3);
  await change('#gbLength',50);assert.equal(await value('#gbLength'),'50');await change('#gbLength',70);assert.ok(await visible('#gbStatus.gb-error'));
  await click('#back');await click('#partsBtn');await click('#gbComponents button');await click('#gbDelete');assert.ok(await visible('#gbStatus.gb-error'));
  await click('#back');assert.ok(!await visible('#gbStatus.gb-error'));
  step('CSV 与 SVG、添加与移除构件、梁长边界及无效支承提示');
  await module('tension',0);
  await p.selectOption('#mat','iron');await change('#d',18);await p.locator('#drive').fill('0.08');await click('#applyDrive');
  const specimen=async()=>p.evaluate(()=>['mat','d','progress'].map(id=>document.getElementById(id).value).concat(document.getElementById('metrics').textContent));
  const initial=await specimen();assert.equal(initial[0],'iron');assert.ok(+initial[2]>0);
  await p.setViewportSize({width:1920,height:1080});await p.waitForTimeout(230);
  for(const [handle,panel] of [['#splitFirst','.model-column'],['#splitSecond','.data-column']]){
   const area=p.locator(panel),old=(await area.boundingBox()).width;
   await p.locator(handle).press('ArrowRight');await p.waitForTimeout(150);
   assert.ok((await area.boundingBox()).width>old+6,handle+' expanded');
   await p.locator(handle).dblclick();
   assert.deepEqual(await specimen(),initial);
  }
  await p.setViewportSize({width:1366,height:768});await p.waitForTimeout(250);
  step('三维分栏键盘调宽、双击恢复和试件状态');
  await shot(p,'open-3D');
  for(const m of ['open','closed'])for(const s of ['quick','learn','teach']){await scene(s);await layout(m);assert.deepEqual(await specimen(),initial)}
  await shot(p,'focus-3D');
  await scene('quick');await module('general',2);await module('tension',0);assert.deepEqual(await specimen(),initial);
  step('灰铸铁试件、直径、加载量及结果在布局和视图间保留，进入通用梁后可回到刚才的试件');
  for(const [id,i] of [['compression',0],['shear',0],['torsion',0],['bending',0],['buckling',0],['combined',1],['mohr',3],['section',3],['general',2]]){
   await module(id,i);assert.equal(await p.getAttribute('body','data-module'),id);
  }
  step('原有十个功能模块可进入');
  await p.close();
  const m=await page(true);await m.goto(host,{waitUntil:'networkidle'});
  const tap=async s=>m.locator(s).first().tap();
  for(const w of [320,390]){
   await m.setViewportSize({width:w,height:844});
   await checkScreen(m,'phone',w,844);
   step(w+'×844 触控视口');
  }
  await tap('[data-page-to=results]');await tap('#jumpKeys');
  await tap('#gbKeyPoints button');assert.ok(await m.locator('#gbSketch').isVisible());
  await tap('[data-page-to=method]');await shot(m,'open-mobile-method');
  await tap('[data-page-to=edit]');await m.locator('#gbLength').fill('8');await tap('#modelProps .minor');await tap('[data-page-to=model]');assert.equal(await m.locator('#gbLength').inputValue(),'8');
  await tap('#toggleMenu');await tap('#parts button');assert.ok(!await m.locator('#directory').isVisible());
  assert.ok(await m.locator('#gbEditX').isVisible());
  await m.locator('#gbLength').fill('55');await tap('#modelProps .minor');assert.ok(await m.locator('#editAlert').isVisible());
  step('触控目录选中构件后自动关闭，参数页显示越界提示');
  await tap('#toggleMenu');await tap('#group0 summary');await tap('[data-go=shear]');assert.equal(await m.getAttribute('body','data-module'),'shear');
  step('手机点按目录、模型、参数、结果、推导，关键点可跳回模型');
  assert.deepEqual(log.errors,[]);assert.deepEqual(log.external,[]);
  step('本轮未见未捕获脚本异常或外部访问');
 }finally{
  fs.writeFileSync(path.join(dir,'ui-checks.json'),JSON.stringify(log,null,2)+'\n');
  await browser.close();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
