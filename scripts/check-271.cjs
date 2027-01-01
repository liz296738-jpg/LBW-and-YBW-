const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
try{const p=await b.newPage({viewport:{width:1366,height:768}});const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
p.on('pageerror',e=>console.log(e.stack));p.on('console',e=>{if(e.type()==='error')console.log(e.text())});
const go=async(mode='A',scene='quick')=>{await p.goto(host+'?scene='+scene,{waitUntil:'networkidle'});};
const shot=async(name)=>{await p.waitForTimeout(420);await p.screenshot({path:name+'.png'})};
const click=async s=>p.locator(s).first().click({timeout:2200});

const errors=[],fs=require('node:fs'),assert=require('node:assert/strict');
p.on('pageerror',e=>errors.push(e.stack));p.on('dialog',d=>d.accept());p.setDefaultTimeout(5000);
const before=process.argv.includes('--baseline'),dir='evidence/'+(before?'before271/':'');
const open=async tool=>{const r=await p.goto(host+'?tool='+tool,{waitUntil:'networkidle'});assert.equal(r.status(),200)};
await open('section');await shot(dir+'section271');
await open('diagrams');await p.selectOption('#dpLesson','simple');await click('#dpLesson + p + details summary');
if(!before)await p.selectOption('#dpVersion','1');
await p.fill('#dpSeed','123');await click('#dpVariant');
await p.fill('#dpNew','2.668');await click('#dpAdd');
const info=await p.evaluate(()=>({text:document.querySelector('#dpNotice').textContent, x:document.querySelector('#dpFields input').value,svg:document.querySelector('#dpStructure').innerHTML}));
await shot(dir+'seed271');console.log(info.text,info.x);
fs.writeFileSync(dir+'seed271.json',JSON.stringify(info,null,2));
await p.selectOption('#dpLesson','triangular');
await shot(dir+'triangle271');
if(before){assert.equal(info.x,'2.668');console.log('V2.7 display mismatch reproduced');return}
assert.equal(info.x,'2.66801673758');assert.match(info.text,/已吸附/);
assert.ok(await p.locator('#dpStructure g polygon').count());
const clean=async()=>p.evaluate(()=>({
 badge:/x = |已选/.test(document.querySelector('#dpStructure').textContent),
 extra:document.querySelectorAll('#dpStructure svg > polyline,#dpStructure svg > polygon,#dpStructure [tabindex]').length,
 answer:document.querySelector('#dpAnswer').textContent,
 reaction:document.querySelector('#dpRx span')?.textContent||''
}));
console.log(await clean());
assert.deepEqual(await clean(),{badge:false,extra:0,answer:'',reaction:''});
await p.selectOption('#dpLesson','innerMoment');
assert.ok(await p.locator('#dpStructure g polyline').count());
assert.deepEqual(await clean(),{badge:false,extra:0,answer:'',reaction:''});
await shot(dir+'couple271');
await p.selectOption('#dpLesson','simple');await p.selectOption('#dpReact','given');
await click('#dpSubmit');await click('#dpHint');
await p.fill('#dpLeft','6');assert.match(await p.innerText('#dpUsed'),/1/);
assert.match(await p.innerText('#dpGrade'),/尚未/);
await p.evaluate(()=>{const r=JSON.parse(localStorage.getItem('mvl-diagrams-1'))[0];if(r.hintLevel!==1||r.score!=null)throw Error('stale history')});
await click('#dpClose');
for(const width of [1024,390,1366]){
 await p.setViewportSize({width,height:width===390?844:768});
 await open('diagrams');await p.selectOption('#dpLesson','signedLinear');
 await p.locator('details:has(#dpKnown) summary').click();
 assert.match(await p.textContent('#dpKnown'),/kN/);
 await p.fill('#dpNew','1.5');await p.click('#dpAdd');await p.fill('#dpLeft','-2');
 await p.click('#dpSubmit');await p.click('#dpHint');await p.click('#dpHint');await p.click('#dpHint');
 assert.ok((await p.textContent('#dpHintText')).length);
 assert.ok(await p.evaluate(()=>['dmLab','dpFields','dpKnown','dpHintText'].every(id=>{let el=document.getElementById(id);return el.scrollWidth<=el.clientWidth+3})));
 await shot(dir+'hint'+width);
}
assert.deepEqual(errors,[]);console.log('PASS display coordinates, input, SVG and hint history');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
