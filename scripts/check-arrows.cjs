const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.LAB_CHROMIUM});
 try{
 const p=await b.newPage();await p.goto(process.env.LAB_URL+'truss/');
 const result=await p.evaluate(async()=>{
  const {lesson,build}=await import('./library.mjs'),{study,joint}=await import('./teaching.mjs'),{diagram}=await import('./fbd.mjs'),{solve}=await import('../planar/solver.mjs');
  const m=lesson('warren'),t=study(m,solve(m)),q=joint(t,'D');
  const el=document.createElement('section');el.style='width:590px;background:white';el.id='compare';
  el.innerHTML='<h2>多三角桁架 · 节点 D · 已知 AD 受压</h2>'+diagram(t,q)+'<p>AD 沿左下方延伸。受压时，力应从左下沿杆指向 D（右上方）。</p>';
  document.body.replaceChildren(el);
  const r=solve(build([[0,0],[3,0],[1,3]],'AB AC BC',[['C',0,-3],['B',0,1]],'B',13));
  return [q.terms,r.reactions];
 });console.log(JSON.stringify(result));
 await p.locator('#compare').screenshot({path:'evidence/alpha3/'+process.argv[2]+'/AD.png'});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
