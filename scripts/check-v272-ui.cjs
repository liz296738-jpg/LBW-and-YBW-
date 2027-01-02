const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const features=[
 {id:'F01',lesson:'triangular',k:'M',x:Math.sqrt(12),typed:3.46,mark:'极大',degree:3,L:6,fn:x=>6*x-x**3/6},
 {id:'F02',lesson:'trapezoid',k:'V',x:Math.sqrt(52/3)-2,typed:2.16,mark:'零点',degree:2,L:4,fn:x=>20/3-2*x-x*x/2}
];
const sig=x=>+x.toPrecision(3);
function controls(f,ideal){
 const z=ideal?f.x:f.typed;
 return [[0,z],[z,f.L]].map(([l,r])=>Array.from({length:f.degree-1},(_,j)=>sig(f.fn(l+(j+1)*(r-l)/f.degree))));
}
(async()=>{
 const host=process.env.LAB_URL||'http://127.0.0.1:8274/',before=process.argv.includes('--before'),target=process.argv[2]||'chromium';
 const browser=await chromium.launch({headless:true,...(['chrome','msedge'].includes(target)?{channel:target}:{executablePath:process.env.LAB_CHROMIUM}),args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 const dir=before?'evidence/before272/':'evidence/',report={browser:browser.version(),runs:[],errors:[]};
 try{
  const p=await browser.newPage({viewport:{width:1366,height:768}});p.setDefaultTimeout(7500);
  p.on('dialog',d=>d.accept());p.on('pageerror',e=>report.errors.push(e.message));p.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())});
  const click=id=>p.click('#dp'+id),fill=(id,n)=>p.fill('#dp'+id,String(n)),choose=(id,v)=>p.selectOption('#dp'+id,String(v)),pick=i=>p.click('[data-pick="'+i+'"]');
  await p.goto(host+'?tool=diagrams',{waitUntil:'networkidle'});
  for(const f of features)for(const path of before?['typed']:['typed','mouse','off']){
   await choose('Lesson',f.lesson);await choose('Mode',f.k);if(path==='mouse'){
    await choose('React','self');
    await p.locator('#dpSupports').evaluate(el=>el.open=true);
    const reactions=f.id==='F01'?[0,6,0,12]:[0,6.67,0,9.33];
    for(let j=0;j<4;j++)await p.locator('#dpRx input').nth(j).fill(String(reactions[j]));
   }else await choose('React','given');
   await p.locator('#dpSnap').setChecked(path!=='off');
   if(path==='mouse'){
    await p.locator('#dpBoard').click({position:{x:205,y:100}});
    await fill('X',f.typed);await p.press('#dpX','Tab');
   }else{await fill('New',f.typed);await click('Add')}
   await choose('Mark',f.mark);
   const v=f.mark==='零点'?0:sig(f.fn(f.x)),parts=controls(f,path!=='off');
   for(let i=0;i<3;i++){
    await pick(i);await fill('Left',i===1?v:sig(f.fn(i===0?0:f.L)));
    if(i<2){
     await choose('Degree',f.degree);await fill('U',parts[i][0]);
     if(f.degree===3)await fill('V',parts[i][1]);
    }
   }
   await pick(1);await click('Submit');
   const grade=await p.innerText('#dpGrade'),x=await p.inputValue('#dpX');
   console.log(f.id,path,x,grade);report.runs.push({id:f.id,path,x,grade,parts});
   if(path==='typed')await p.screenshot({path:dir+f.id+'-'+target+'.png'});
   if(before)continue;
   assert.match(grade,/^100 分/);assert.equal(+x,f.typed);assert.equal(await p.textContent('#dpAnswer'),'');
   await fill('Left',v+2);assert.match(await p.innerText('#dpGrade'),/尚未/);
   await click('Submit');assert.doesNotMatch(await p.innerText('#dpGrade'),/^100/);await click('Hint');
   await click('Undo');assert.match(await p.innerText('#dpGrade'),/尚未/);await click('Redo');await click('Undo');await click('Submit');
   assert.match(await p.innerText('#dpGrade'),/^100/);assert.match(await p.innerText('#dpUsed'),/1/);
  }
  if(!before){
   const history=await p.evaluate(()=>JSON.parse(localStorage.getItem('mvl-diagrams-1')));
   report.completed=history.filter(r=>r.status==='已完成'&&r.hintLevel===1&&r.score===100).map(r=>r.modelId);
   assert.deepEqual(report.completed,['trapezoid','trapezoid','trapezoid','triangular','triangular','triangular']);
   console.log('PASS independent completed attempts and hint history',report.completed.join(','));
  }
  assert.deepEqual(report.errors,[]);
 }finally{fs.writeFileSync(dir+'features-'+target+'.json',JSON.stringify(report,null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
