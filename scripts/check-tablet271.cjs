const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
try{const p=await b.newPage({viewport:{width:1024,height:768},hasTouch:true});const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
p.on('pageerror',e=>console.log(e.stack));p.on('console',e=>{if(e.type()==='error')console.log(e.text())});
const go=async(mode='A',scene='quick')=>{await p.goto(host+'?scene='+scene,{waitUntil:'networkidle'});};
const shot=async(name)=>{await p.waitForTimeout(420);await p.screenshot({path:name+'.png'})};
const click=async s=>p.locator(s).first().click({timeout:2200});

const assert=require("node:assert/strict");p.setDefaultTimeout(8000);
await p.goto(host+'?tool=diagrams',{waitUntil:'networkidle'});
await p.locator('#dpBoard').scrollIntoViewIfNeeded();
assert.ok(await p.evaluate(()=>document.querySelector('#dpStructure svg').childElementCount>0&&document.querySelector('#dpBoard').viewBox.baseVal.width>0));
const points=p.locator('#dpPoints [data-pick]'),n=await points.count(),rect=await p.locator('#dpBoard').boundingBox();
await p.touchscreen.tap(rect.x+rect.width*.5,rect.y+rect.height*.44);await p.waitForFunction(n=>document.querySelectorAll('#dpPoints [data-pick]').length===n+1,n);await shot('evidence/tablet-drawing');
await p.fill('#dpLeft','4.12');await p.tap('#dpSubmit');assert.match(await p.textContent('#dpGrade'),/分/);console.log('PASS simulated tablet touch placed point and graded');
await p.goto(host+'?tool=section',{waitUntil:'networkidle'});
await p.selectOption('#slShape','rect');await p.tap('#slDetach');await p.tap('#slch');
await p.locator('#slSvg').scrollIntoViewIfNeeded();
const hole=await p.locator('#slSvg circle[data-part="1"]').boundingBox();
const session=await p.context().newCDPSession(p);
for(const [type,dx] of [['touchStart',0],['touchMove',14],['touchMove',23],['touchEnd',0]])await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:hole.x+hole.width/2+dx,y:hole.y+hole.height/2}]});
await p.waitForFunction(()=>Number(document.querySelector('#slz')?.value)>0);
await shot('evidence/tablet-section');console.log('PASS simulated tablet touch dragged hole',await p.inputValue('#slz'));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
