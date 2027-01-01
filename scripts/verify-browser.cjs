// Local browser verification only. No outside requests, keys or user data.
const {chromium}=require('playwright'), http=require('node:http'), path=require('node:path');
const fs=require('node:fs/promises'), assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), before=!!process.argv[2], label=before?'before':'after';
const out=path.join(root,'evidence','regression');
async function run(){
 await fs.mkdir(out,{recursive:true});
 const files=new Map();
 if(before){
  const zip=await require('jszip').loadAsync(await fs.readFile(process.argv[2]));
  for(const obj of Object.values(zip.files)){
   const m=obj.name.match(/^[^/]+\/dist\/(.+)$/);
   if(m&&!obj.dir)files.set(m[1],await obj.async('nodebuffer'));
  }
 }
 const server=http.createServer(async(req,res)=>{
  const pathname=req.url.split('?')[0];
  const key=pathname==='/'?'index.html':pathname.slice(1);
  const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'}[path.extname(key)];
  if(!mime||!/^(vendor\/)?[\w.-]+$/.test(key))return res.writeHead(404).end();
  try{
   const src=before?files.get(key):await fs.readFile(path.join(root,'dist',key));
   if(!src)throw Error('missing');
   res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'}).end(src);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port+'/';
 let browser;
 try{
 browser=await chromium.launch({headless:true,downloadsPath:out,executablePath:process.env.LAB_CHROMIUM || undefined,args:['--enable-unsafe-swiftshader']});
 const errors=[];
 const page=async(cpu=false)=>{
  const p=await browser.newPage({viewport:{width:1580,height:1030},deviceScaleFactor:1});
  p.setDefaultTimeout(9000);
  await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  if(cpu)await p.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(id,...args){return id.startsWith('webgl')?null:orig.call(this,id,...args)}});
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  await p.goto(before?base:base+'?module=tension',{waitUntil:'networkidle'});
  await p.waitForSelector('#viewport canvas');
  return p;
 };
 const p=await page();
 const read=async sel=>(await p.innerText(sel)).replace(/\s+/g,' ');
 const nav=async t=>{
  if(before)return p.click('#nav [data-type="'+t+'"]');
  const item=p.locator('[data-go="'+t+'"]');
  if(!await item.isVisible())await item.locator('..').locator('summary').click();
  await item.click();
 };
 const drive=async n=>{await p.fill('#drive',String(n));await p.click('#applyDrive')};
 const pic=async(name,target='#canvasWrap')=>p.locator(target).screenshot({path:path.join(out,label+'-'+name+'.png'),animations:'disabled'});
 const renderer=async tab=>tab.locator('#viewport').evaluate(el=>el.dataset.renderer||'WebGL');
 console.log(label,'Chromium',browser.version(),await renderer(p),await read('footer'));
 console.log('Graphics path',await p.evaluate(()=>{
  const gl=document.querySelector('#viewport canvas').getContext('webgl2');
  const dbg=gl?.getExtension('WEBGL_debug_renderer_info');
  return dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'unspecified';
 }));
 console.log('physics comparison',await p.evaluate(async()=>{
  const {compute,limits,defaults}=await import('./physics.mjs');
  const p=defaults('torsion'),gy=limits('torsion',p).elastic,t=defaults('tension');
  return {Ty:compute('torsion',p,gy).torque,Tnext:compute('torsion',p,gy*(1+1e-9)).torque,
   TyNegative:compute('torsion',{...p,torqueSign:-1},gy).torque,
   firstUniform:compute('tension',t,.26/120).sigma,
   atYield:compute('tension',t,235/206000).sigma};
 }));
 await p.selectOption('#scale','100');
 for(const v of ['0.114','0.115']){
  await drive(v);
  console.log('yield',v,await read('#scaleLabel'),await read('#status'),await read('#metrics'));
  await pic('yield-'+v.slice(-3));
 }
 await nav('compression');
 await p.fill('#L','24');await p.locator('#L').blur();
 await drive(0.09);
 console.log('compression',await read('#formula'),await read('#metrics'),await read('#details'));
 await pic('compression','.workspace');
 await nav('general');if(!before)await p.selectOption('#gbExamples','simple');
 async function edit(id,value){await p.fill(id,String(value));await p.press(id,'Tab')}
 await edit('#gbEditValue','0.002');
 console.log('small beam',await read('#gbMetrics'));
 if(before)await p.selectOption('#gbLearningMode','practice');else await p.click('#training');
 const grade=async v=>{await p.fill('#gbAnswerV',v);await p.click('#gbCheckAnswer');const t=await read('#gbAnswerStatus');console.log('V='+v,t);return t};
 const zero=await grade('0'),wrong=await grade('-0.001'),correct=await grade('0.001');
 await edit('#gbEditValue','0.004');
 assert.equal(await read('#gbAnswerStatus'),'');
 console.log('U01 cleared');
 if(!before){
  assert.doesNotMatch(zero,/V[：:]\s*正确/);assert.match(wrong,/符号|正负/);assert.match(correct,/V[：:]\s*正确/);
  await verifyNew({p,page,read,nav,drive,pic,renderer,edit,grade});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS browser checks',label);
 }finally{await browser?.close(); server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
async function verifyNew({p,page,read,nav,drive,pic,renderer,edit,grade}){
 const material=val=>p.selectOption('#mat',val);
 const csv=async(selector,filename)=>{
  const wait=p.waitForEvent('download');
  await p.click(selector);
  const file=await wait;await file.saveAs(path.join(out,filename));await file.delete();
  return (await fs.readFile(path.join(out,filename),'utf8')).trim();
 };
 await p.click('#training');
 await edit('#gbEditValue','2e-12');
 const tiny=await read('#gbProbeValues');
 console.log('beam probe',tiny);
 assert.match(tiny,/e-12/);
 const beamCSV=await csv('#gbCSV','tiny-beam.csv');
 assert.match(beamCSV,/dV_kN/);assert.match(beamCSV,/-2e-12/);
 await p.click('[data-tab=results]');await pic('tiny','#gbProbeValues');await p.click('[data-tab=edit]');
 await p.click('#ioBtn');
 await p.fill('#gbModelText',['MDL 1.0','UNITS m kN GPa cm2 cm4','BEAM L=6 E=? A=? I=?','SUPPORT PIN X=0','SUPPORT ROLLER X=6 ANGLE=90','FORCE X=3 FX=0 FY=-1000000','FORCE X=3 FX=0 FY=-0.000000000001','FORCE X=3 FX=0 FY=1000000'].join('\n'));
 await p.click('#gbPreview');
 console.log('cancellation draft',await read('#gbIOStatus'));
 assert.ok(await p.isEnabled('#gbApplyImport'));
 await p.click('#gbApplyImport');
 const warning=await read('#gbResultNote');console.log('cancellation',warning);
 assert.match(warning,/精度不足/);assert.ok(await p.isDisabled('#gbCSV'));assert.ok(await p.isDisabled('#gbSVG'));
 await p.click('#training');
 if(await p.isEnabled('#gbCheckAnswer'))assert.match(await grade('0'),/精度不足/);
 await p.click('#training');
 await p.selectOption('#gbExamples','simple');
 await p.click('#ioBtn');await p.click('#gbExampleCode');await p.click('#gbPreview');await p.click('#gbApplyImport');
 assert.match(await read('#gbResultNote'),/未计算/);
 console.log('MDL',await read('#gbMetrics'));
 await nav('compression');await drive(.09);
 assert.match(await read('#details'),/0.027/);
 const data=await csv('#csv','compression.csv');
 const row=data.split('\n').at(-1).split(',').map(v=>v.replaceAll('"',''));
 const header=data.split('\n')[0].split(',');
 assert.equal(header.length,row.length);
 // Compare raw decimal export with Hooke's law, at binary64 resolution.
 const reference=-206000*.09/100;
 assert.ok(Math.abs(Number(row[header.indexOf('轴向名义正应力_MPa')])-reference)<=Number.EPSILON*Math.abs(reference));
 assert.ok(+row[header.indexOf('弹性横向应变')]>0);
 console.log('compression sign CSV verified',row.slice(-9));
 await drive(24);await pic('barrel');
 await material('iron');await drive(.65);await pic('iron-compression');
 assert.match(await read('#details'),/-650/);
 await nav('tension');await material('steel');await drive(22);
 await p.locator('#curveFeatures').evaluate(el=>el.open=true);
 await pic('neck','.workspace');
 console.log('features',await read('#curveFeatures'));
 assert.match(await read('#curveFeatures'),/410/);
 await drive(26);await pic('steel-tension');
 const failed=await csv('#csv','tension.csv');
 assert.match(failed,/断裂前/);
 await material('iron');await drive(.18);await pic('iron-tension');
 await nav('torsion');await material('steel');
 await p.selectOption('#torqueSign','-1');await drive(.05);
 console.log('negative torque',await read('#metrics'));
 assert.match(await read('#metrics'),/扭矩 T -/);
 const negative=await csv('#csv','torsion.csv');
 assert.match(negative.split('\n').at(-1),/"-0.0005"/);
 await p.click('[data-chart="radial"]');await pic('negative-radial','.chart-panel');
 await p.click('[data-chart="response"]');await drive(32);await pic('steel-torsion');
 await material('iron');await p.selectOption('#scale','10');
 for(const s of ['1','-1']){
  await p.selectOption('#torqueSign',s);
  await drive(.25);await pic('torque'+s);
  await drive(.45);await pic('helical'+s);
  console.log('fracture '+s,await read('#observation'),await read('#details'));
  assert.match(await read('#status'),/断裂/);
 }
 await nav('shear');await material('steel');await p.check('#inspect');
 for(const n of ['1','2']){
  await p.selectOption('#planes',n);await drive(8);await pic('pin'+n);
  await drive(32);await pic('cut'+n);
  assert.match(await read('#status'),/断裂/);
 }
 await nav('bending');await drive(.2);await p.click('[data-chart="moment"]');
 console.log('beam M and V',await read('#probeReadout'));
 await pic('bending','.chart-panel');
 await nav('buckling');await drive(1.6);await pic('buckling');
 await nav('combined');await edit('#d',5);await drive(100);
 await p.click('#openMohr');
 const res=await read('#ssResults');
 assert.match(res,/达到限值/);assert.doesNotMatch(res,/超过限值/);
 console.log('yield comparison',res);
 await edit('#ssX',0);await edit('#ssY',0);await edit('#ssT',40);await edit('#ssA',45);
 console.log('pure shear',await read('#ssResults'));
 assert.match(await read('#ssResults'),/τₓ′ᵧ′ 0 MPa/);
 await pic('mohr','#specialTools');
 await nav('section');await p.selectOption('#scShape','channel');await p.click('#scApply');
 assert.match(await read('#title'),/通用梁/);
 await p.selectOption('#gbExamples','simple');
 await p.click('#training');
 assert.match(await grade('6'),/V：正确/);
 await p.selectOption('#gbCutLimit','right');
 assert.equal(await read('#gbAnswerStatus'),'');
 assert.match(await grade('-6'),/V：正确/);
 await p.click('#training');
 await p.click('#back');
 await p.click('#forward');
 console.log('undo/redo and right limit verified',await read('#gbMetrics'));
 await nav('tension');await material('steel');await p.click('#autoMode');await p.click('#play');
 await p.waitForFunction(()=>Number(document.querySelector('#progress').value)>0);
 await p.click('#play');await p.click('#manualMode');await p.click('#reset');
 assert.match(await read('#status'),/准备加载/);
 const cpu=await page(true);assert.equal(await renderer(cpu),'software');
 await cpu.selectOption('#scale','100');await cpu.fill('#drive','0.115');await cpu.click('#applyDrive');
 console.log('forced fallback',await renderer(cpu),await cpu.innerText('#scaleLabel'));
 assert.match(await cpu.innerText('#scaleLabel'),/塑性/);
 await cpu.locator('#canvasWrap').screenshot({path:path.join(out,'after-cpu-yield.png')});
 await cpu.click('[data-go="shear"]');await cpu.selectOption('#planes','2');await cpu.check('#inspect');
 await cpu.fill('#drive','8');await cpu.click('#applyDrive');
 await cpu.locator('#canvasWrap').screenshot({path:path.join(out,'after-cpu-pin2.png')});
 await cpu.close();
}
