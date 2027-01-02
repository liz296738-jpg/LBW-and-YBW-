const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const host=process.env.LAB_URL||'http://127.0.0.1:8274/',target=process.argv[2]||'chromium';
 const {matrix}=await import('./nodes-v272.mjs'),{risk,twin}=await import('./cases-v272.mjs');
 const {encodeBeamJSON,encodeMDL,parseMDL,decodeBeamJSON}=await import('../dist/beam-model.mjs');
 const b=await chromium.launch({headless:true,...(target==='chromium'?{executablePath:process.env.LAB_CHROMIUM}:{channel:target}),args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 const errors=[];
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}});
  p.setDefaultTimeout(6500);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  await p.goto(host+'?module=general',{waitUntil:'networkidle'});
  const select=(id,v)=>p.selectOption('#dp'+id,v),fill=(id,v)=>p.fill('#dp'+id,String(v)),click=id=>p.click('#dp'+id);
  const press=id=>p.evaluate(id=>document.getElementById(id).click(),'gb'+id);
  const change=(id,x)=>p.evaluate(([id,x])=>{const e=document.getElementById(id);e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))},['gb'+id,x]);
  const load=m=>p.evaluate(async m=>(await import('./general-beam-ui.mjs')).switchLesson(m),m);
  const read=()=>p.evaluate(async()=>{const {model,solution,view,probeX}= (await import('./general-beam-ui.mjs')).beamState();
   return {input:model.components.map(c=>[c.x,c.end??null]),ok:!!solution,probeX,nodes:view?.mapping.coords,note:document.querySelector('#gbResultNote').textContent}});
  const download=async id=>{
   const [d]=await Promise.all([p.waitForEvent('download'),press(id)]);
   const data=fs.readFileSync(await d.path(),'utf8');assert.ok(data.length);return data;
  };
  console.log(target,b.version());
  for(const [id,m,invalid] of matrix){
   const expected=m.components.map(c=>[c.x,c.end??null]);
   const field=id==='X09'?'end':'x',last=m.components.at(-1),seed=structuredClone(m);
   seed.components.at(-1)[field]=5;
   await load(seed);await change(field==='x'?'EditX':'EditEnd',last[field]);
   const first=await read();assert.deepEqual(first.input,expected,id);
   assert.equal(first.ok,!invalid,JSON.stringify(first));
   await press('Undo');assert.notDeepEqual((await read()).input,expected);
   await press('Redo');assert.deepEqual(await read(),first);
   for(const encode of [encodeBeamJSON,encodeMDL]){
    await press('ModelIO');
    await p.evaluate(value=>{const t=document.querySelector('#gbModelText');t.value=value;t.dispatchEvent(new Event('input',{bubbles:true}))},encode(m));
    await press('Preview');
    const blocked=await p.isDisabled('#gbApplyImport');
    if(blocked){assert.ok(invalid,id+' '+await p.textContent('#gbIOStatus'));await press('IOClose')}
    else {await press('ApplyImport');const snap=await read();assert.deepEqual(snap.input,expected,id);assert.equal(snap.ok,!invalid)}
   }
   console.log(id,'editor + undo/redo + JSON/MDL',first.ok?first.nodes:first.note);
  }
  await load(twin());await change('ProbeExact',3.0000000001);
  const snap=await read();assert.equal(snap.probeX,3);assert.match(snap.note,/归并/);
  const csv=await download('CSV'),svg=await download('SVG');
  assert.ok(csv.includes('3,')&&!csv.includes('3.0000000001,'));assert.ok(svg.includes('<svg'));
  await p.click('#diagramStart');await select('Mode','V');await select('React','given');
  await fill('New',3.0000000001);await click('Add');assert.equal(+await p.inputValue('#dpX'),3);
  await click('Split');await fill('Left',7);await fill('Right',-7);await select('Degree','0');
  await p.click('[data-pick="0"]');await fill('Left',7);await select('Degree','0');
  await p.click('[data-pick="2"]');await fill('Left',-7);await click('Submit');
  const g=await p.innerText('#dpGrade');assert.match(g,/^100 分/);console.log('X01',g,'CSV + SVG',csv.length,svg.length);
  await p.screenshot({path:'evidence/X01-'+target+'.png'});await click('Close');
  for(const statics of [false,true]){
   await load(risk(6,'V',statics));const snap=await read();console.log('N01',statics,snap.note);
   assert.match(snap.note,/精度.*暂停判分/);assert.equal(snap.ok,false);
   for(const id of ['CSV','SVG'])assert.ok(await p.isDisabled('#gb'+id));
   await press('CheckAnswer');assert.match(await p.textContent('#gbAnswerStatus'),/暂停判分/);
   await press('ModelIO');
   const json=await download('ExportJSON'),mdl=await download('ExportMDL');
   for(const text of [json,mdl])assert.match(text,/1e-12|0\.000000000001/);
   if(!statics)for(const doc of [decodeBeamJSON(json),parseMDL(mdl)])assert.deepEqual(doc.components.slice(1).map(c=>c.value),[1e6,1e-12,-1e6]);
   await press('IOClose');
   await p.click('#diagramStart');await select('React','given');await click('Submit');
   assert.match(await p.innerText('#dpGrade'),/暂停判分/);assert.doesNotMatch(await p.innerText('#dpRx'),/Ry|Rᵧ|kN/);
   await click('Reveal');assert.equal(await p.textContent('#dpAnswer'),'');
   await p.screenshot({path:'evidence/N01-'+(statics?'static-':'elastic-')+target+'.png'});await click('Close');
  }
  await load(twin());assert.ok(await p.isEnabled('#gbCSV'));assert.ok(await p.isEnabled('#gbSVG'));
  assert.deepEqual(errors,[]);console.log('PASS nodes, extreme cancellation, export recovery');
 }finally{console.log('errors',errors);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
