const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
try{const p=await b.newPage({viewport:{width:1366,height:768}});const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
p.on('pageerror',e=>console.log(e.stack));p.on('console',e=>{if(e.type()==='error')console.log(e.text())});
const go=async(mode='A',scene='quick')=>{await p.goto(host+'?scene='+scene,{waitUntil:'networkidle'});};
const shot=async(name)=>{await p.waitForTimeout(420);await p.screenshot({path:name+'.png'})};
const click=async s=>p.locator(s).first().click({timeout:2200});

const fs=require('node:fs'),assert=require('node:assert/strict'),errors=[],checks=[],screens=[];
p.on('pageerror',e=>errors.push(e.stack));p.setDefaultTimeout(6600);
const take=async name=>{await shot('evidence/section-'+name);screens.push(name)};
const check=(x,t)=>{assert.ok(x,t);checks.push(t);console.log('OK',t)};
const choose=(k,t)=>p.selectOption('#sl'+k,t);
const fill=async(k,n)=>{await p.fill('#sl'+k,String(n));await p.press('#sl'+k,'Tab')};
const note=()=>p.innerText('#slNote');
const lab=async tool=>{await p.goto(host+'?tool='+tool,{waitUntil:'networkidle'});await p.waitForSelector('#slDialog[open]')};
const fit=async()=>p.evaluate(()=>[...document.querySelectorAll('#slDialog,#slGrid,#slCenter,#slTools,#slRight')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id));
await lab('section');await take('angle');await click('#slStress');await take('angle-stress');await click('#slGeometry');
for(const k of ['rect','i','t','channel','circle','tube','box','angle','cross','offT','asymI','walls']){
 await choose('Shape',k);assert.equal(await note(),'');assert.ok(await p.locator('#slRight .sl-row').count()>6);
}
check(true,'12 standard sections');
await choose('Shape','rect');await fill('h',300);await click('#slBeam summary');
check(await p.isDisabled('#slTo3D')&&!await p.isDisabled('#slToBeam'),'separate size ranges');
await fill('h',80);await click('#slDetach');await click('#slch');await fill('radius',12);await fill('z',10);
await click('#slSave');await click('#slSteps summary');await take('custom');
const promise=p.waitForEvent('download');await click('#slExport');const file=await (await promise).path();
const exported=JSON.parse(fs.readFileSync(file,'utf8'));check(exported.parts[1].z===10,'section JSON export');
await fill('z',90);check((await note()).length>0&&await p.isDisabled('#slExport'),'hole outside rejected');await click('#slUndo');assert.equal(await note(),'');
await click('#slRedo');assert.ok(await note());await click('#slRestore');assert.equal(await note(),'');
const C=await p.locator('#slSvg circle[data-part="1"]').boundingBox();const x=C.x+C.width/2,y=C.y+C.height/2;
await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+26,y,{steps:5});await p.mouse.up();
check(+(await p.inputValue('#slz'))>10,'SVG drag');
await p.setInputFiles('#slFile',file);await p.waitForFunction(()=>document.querySelector('#slSvg circle[data-part="1"]')&&document.querySelector('#slSummary').textContent);
await click('[data-index="1"]');check(await p.inputValue('#slz')==='10','section JSON import');
await click('#slStress');await fill('T',1);check((await note()).length>0&&!await p.locator('#slMohr').count(),'non-round torsion rejected');
await fill('T',0);await click('#slDouble');check(await p.inputValue('#slMode')==='eccentric','eccentric mode');
await take('eccentric');await choose('Mode','resultant');await fill('angle',65);await take('resultant');
await click('#slGeometry');await choose('Shape','tube');await click('#slStress');
await choose('Mode','direct');await fill('T',.5);await fill('N',0);await choose('Criterion','theory1');await click('#slTake');
await p.fill('#slPz','0');await p.fill('#slPy','45');await click('#slRead');check((await note()).length>0,'observation in hole rejected');
await p.fill('#slPz','27');await p.fill('#slPy','81');await click('#slRead');await take('tube');
await click('#slMohr');check(Math.abs(+(await p.inputValue('#ssT'))-5e5*45/(Math.PI*(45**4-39**4)/2))<1e-7,'Mohr exact tangential transfer');
await lab('section');await choose('Shape','rect');await fill('h',80);await click('#slBeam summary');await click('#slTo3D');
check(await p.inputValue('#h')==='80'&&await p.inputValue('#shape')==='rect','3D bending');
await lab('section');await choose('Shape','circle');await fill('D',20);await click('#slBuck summary');await choose('Support','mixed');await click('#slToBuck');
check(await p.inputValue('#d')==='20'&&await p.inputValue('#support')==='mixed','3D buckling');
await lab('section');await click('#slBeam summary');await click('#slToBeam');
check(await p.evaluate(async()=>{const m=(await import('./general-beam-ui.mjs')).beamState().model,s=(await import('./app.mjs')).sectionTransfer();return s.section.id==='angle'&&m.A===s.section.A/100&&Math.abs(m.I-s.section.principalMin/10000)<1e-8}),'beam context and units');
check(await p.evaluate(async()=>{const beam=await import('./general-beam-ui.mjs');beam.applyGeneralBeamSection(10,22);return !(await import('./app.mjs')).sectionTransfer()}),'beam association invalidated');
await p.goto(host+'?module=combined&tool=stress',{waitUntil:'networkidle'});await click('#slShaft');await click('#slGeometry');check(await p.inputValue('#slShape')==='circle','combined seed');
await lab('section');
for(const [width,height] of [[1366,768],[1920,1080],[2560,1440],[1024,768],[390,844],[320,680]]){
 await p.setViewportSize({width,height});await click('#slGeometry');assert.deepEqual(await fit(),[]);
 if(width===390||width===1024)await take('geometry-'+width);
 await click('#slStress');assert.deepEqual(await fit(),[]);
 if(width===390||width===1920||width===2560){if(width===390)await p.locator('#slCenter').scrollIntoViewIfNeeded();await take('stress-'+width)}
 check(true,'layout '+width+'x'+height);
}
assert.deepEqual(errors,[]);fs.writeFileSync('evidence/section-ui.json',JSON.stringify({browser:b.version(),checks,screens,errors},null,2));
}finally{await b.close()}})().catch(err=>{console.error(err);process.exitCode=1})
