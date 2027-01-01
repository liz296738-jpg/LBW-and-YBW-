const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
try{const p=await b.newPage({viewport:{width:1366,height:768}});const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
p.on('pageerror',e=>console.log(e.stack));p.on('console',e=>{if(e.type()==='error')console.log(e.text())});
const go=async(mode='A',scene='quick')=>{await p.goto(host+'?scene='+scene,{waitUntil:'networkidle'});};
const shot=async(name)=>{await p.waitForTimeout(420);await p.screenshot({path:name+'.png'})};
const click=async s=>p.locator(s).first().click({timeout:2200});
const assert=require('node:assert/strict'),fs=require('node:fs'),errors=[],widths=[];
p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(6000);
const fill=(id,v)=>p.fill('#dp'+id,String(v)),choose=(id,v)=>p.selectOption('#dp'+id,v);
await go('A','learn');await click('#walkNext');await shot('evidence/teaching-walk');await p.selectOption('#gbExamples','simple');
await click('#diagramStart');await shot('evidence/teaching-blank');
assert.equal(await p.locator('#dpStructure svg > polyline,#dpStructure svg > polygon').count(),0);
await choose('React','given');await fill('New',3);await click('#dpAdd');await click('#dpSplit');await fill('Left',6);await fill('Right',-6);await choose('Degree','0');await click('[data-pick="0"]');await fill('Left',6);await choose('Degree','0');await click('[data-pick="2"]');await fill('Left',-6);
await click('#dpSubmit');assert.match(await p.textContent('#dpGrade'),/100 分/);await shot('evidence/teaching-score');
await fill('Left',6);assert.match(await p.textContent('#dpGrade'),/尚未/);await click('#dpSubmit');
for(let i=0;i<4;i++)await click('#dpHint');assert.ok(await p.isVisible('#dpAnswer'));
await click('#dpUndo');await click('#dpRedo');await choose('Mode','全部');await click('[data-kindpick=M]');
await p.locator('#dpBoard').click({position:{x:150,y:110}});assert.equal(await p.locator('#dpPoints button').count(),3);
await click('#dpClose');await p.selectOption('#gbExamples','uniform');await click('#diagramStart');assert.match(await p.textContent('#dpNotice'),/已失效/);
await click('#dpLesson + p + details summary');await click('#dpVariant');assert.ok((await p.textContent('#dpHistory')).length);
for(const [width,height] of [[1366,768],[1920,1080],[2560,1440],[1024,768],[390,844],[320,844]]){
 await p.setViewportSize({width,height});await p.waitForTimeout(120);
 const extra=await p.evaluate(()=>['#dmLab','.dp-main','.dp-right','.dp-left','.dp-center'].filter(k=>{const e=document.querySelector(k);return e.scrollWidth>e.clientWidth+2}));
 assert.deepEqual(extra,[],width+' '+extra);widths.push(width);
 if(width===390)await shot('evidence/teaching-sm');
}
assert.deepEqual(errors,[]);fs.writeFileSync('evidence/teaching-ui.json',JSON.stringify({widths,errors,score:100,hints:4,stale:true}));console.log('PASS teaching',widths)
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
