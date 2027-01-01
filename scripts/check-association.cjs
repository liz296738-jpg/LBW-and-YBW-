const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
try{const p=await b.newPage({viewport:{width:1366,height:768}});const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
p.on('pageerror',e=>console.log(e.stack));p.on('console',e=>{if(e.type()==='error')console.log(e.text())});
const go=async(mode='A',scene='quick')=>{await p.goto(host+'?scene='+scene,{waitUntil:'networkidle'});};
const shot=async(name)=>{await p.waitForTimeout(420);await p.screenshot({path:name+'.png'})};
const click=async s=>p.locator(s).first().click({timeout:2200});

const assert=require('node:assert/strict');p.setDefaultTimeout(6000);
await p.goto(host+'?tool=section',{waitUntil:'networkidle'});
await p.selectOption('#slShape','rect');
await click('#slBeam summary');await p.selectOption('#slBeamAxis','Iz');await click('#slToBeam');
const data=await p.evaluate(async()=>{
 const beam=await import('./general-beam-ui.mjs'),app=await import('./app.mjs');
 const m=beam.beamState().model,t=app.sectionTransfer(),initial=[m.A,m.I,t.params.axis];
 beam.switchLesson(structuredClone(m));
 return {initial,stale:!!app.sectionTransfer(),badge:!!document.getElementById('sectionSource')};
});
console.log(JSON.stringify(data));assert.deepEqual(data.initial,[150,2812.5,'Iz']);assert.ok(!data.stale&&!data.badge);
const enter=()=>p.evaluate(async()=>(await import('./section-ui.mjs')).openSectionLab('geometry'));
const linked=()=>p.evaluate(async()=>!!(await import('./app.mjs')).sectionTransfer());
await enter();await click('#slSave');await click('#slToBeam');assert.ok(await linked());
await enter();await click('#slRestore');assert.ok(!await linked());assert.equal(await p.locator('#sectionSource').count(),0);
await p.fill('#slheight','70');await p.press('#slheight','Tab');await click('#slUndo');assert.equal(await p.inputValue('#slheight'),'150');
await click('#slRedo');assert.equal(await p.inputValue('#slheight'),'70');
await click('#slToBeam');assert.ok(await linked());
await p.evaluate(()=>document.querySelector('#gbUndo').click());assert.ok(!await linked());
await p.evaluate(()=>document.querySelector('#gbRedo').click());assert.ok(!await linked());
const values=await p.evaluate(async()=>{const {model}= (await import('./general-beam-ui.mjs')).beamState();return [model.A,model.I]});
assert.equal(values[0],70);assert.ok(Math.abs(values[1]-100*70**3/120000)<1e-9);
console.log('PASS R03/R04 section restore, geometry history and beam history',values);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
