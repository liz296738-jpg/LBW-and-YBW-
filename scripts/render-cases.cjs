const {chromium}=require('playwright'),fs=require('node:fs');
const dir='docs/vision-cases';
function diagram({L,parts,reject}){
 const g=[],X=x=>100+800*x/L,y=215,ink='#172f43',red='#aa431b';
 function line(x,y,u,v,color=ink,w=2,arrow=false){g.push(`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" stroke-width="${w}" ${arrow?'marker-end="url(#tip)"':''}/>`)}
 const dot=(x,y,r=6)=>g.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="white" stroke="${ink}" stroke-width="3"/>`);
 const label=(x,y,t)=>g.push(`<text x="${x}" y="${y}" text-anchor="middle" font-size="21" fill="${ink}" font-family="Arial">${t}</text>`);
 function support(k,x){
  if(k==='C'){
   line(x,y-38,x,y+38,ink,5);for(let a=-37;a<38;a+=9)line(x,y+a,x+(x===100?-13:13),y+a+7);return;
  }
  line(x,y,x-18,y+29);line(x,y,x+18,y+29);line(x-18,y+29,x+18,y+29);dot(x,y,5);
  if(k==='R'){dot(x-9,y+35,5);dot(x+9,y+35,5)}
  line(x-24,y+(k==='R'?42:30),x+24,y+(k==='R'?42:30),ink,4);
 }
 const stations=new Set([0,L]);let track=0;
 if(reject==='FRAME'){
  for(const x of [100,900]){line(x,y,x,85,ink,6);line(x-22,y,x+22,y,ink,6);for(let j=-20;j<=20;j+=8)line(x+j,y,x+j-6,y+12)}
  line(100,85,900,85,ink,6);line(500,24,500,80,red,3,true);label(566,40,'12 kN');
 }else{
  line(100,y,900,y,ink,5);
  if(reject){line(100,y,500,95,ink,4);line(500,95,900,y,ink,4);support('P',100);support('R',900);dot(500,95);line(500,28,500,84,red,3,true);label(560,49,'8 kN')}
 }
 for(const [k,at,a,b,c] of parts||[]){
  const x=X(at);stations.add(at);
  if('CPR'.includes(k))support(k,x);
  if(k==='H')dot(x,y,9);
  if(k==='F'){
   const f=b==='?'?-1:b,n=Math.hypot(a,f),u=x-95*a/n,v=y+95*f/n;
   line(u,v,x,y,red,3,true);
   if(a&&f)label(Math.min(840,Math.max(165,u)),v+(f<0?-15:28),'Fx = '+a+' kN, Fy = '+b+' kN');
   else label(Math.max(65,Math.min(925,u)),v+(f>0?28:-17),(b==='?'?'?':n)+' kN');
  }
  if(k==='M'){
   if(a==='?')label(x,143,'M = ?');
   else{
    const s=Math.sign(a);
    line(x,y-66,x,y+66,red);
    line(x,y-66,x-46*s,y-66,red,3,true);line(x,y+66,x+46*s,y+66,red,3,true);
    label(x,128,Math.abs(a)+' kN·m');
   }
  }
  if(k==='T'||k==='U'){
   stations.add(a);
   const u=X(a),A=b==='?'?1:b,B=c??A,scale=67/Math.max(Math.abs(A),Math.abs(B)),h=y-102*track++;
   line(x,h-A*scale,u,h-B*scale,red);if(h!==y)line(x,h,u,h,ink,1);
   for(let i=0;i<=10;i++){const t=i/10,q=A+(B-A)*t,z=x+(u-x)*t;if(q)line(z,h-q*scale,z,h,red,2,true)}
   if(k==='T'){label(x,h-A*scale+(A<0?24:-16),b+' kN/m');label(u,h-B*scale+(B<0?24:-16),c+' kN/m')}
   else label((x+u)/2,h-A*scale+(A<0?26:-14),(b==='?'?'?':Math.abs(b))+' kN/m');
  }
 }
 const points=[...stations].sort((a,b)=>a-b);
 line(100,365,900,365);
 points.forEach((x,i)=>{line(X(x),343,X(x),377);if(i)label(X((x+points[i-1])/2),355,(x-points[i-1])+' m')});
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="400"><defs><marker id="tip" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${red}"/></marker></defs>${g.join('')}</svg>`;
}
(async()=>{
 const {original,textbook}=await import('./vision-cases.mjs');
 fs.mkdirSync(dir,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.LAB_CHROMIUM});
 try{
  const p=await browser.newPage({viewport:{width:1000,height:400}});
  for(const ex of original){
   await p.setContent('<style>body{margin:0}</style>'+diagram(ex));
   await p.screenshot({path:dir+'/'+ex.id+'.png'});
  }
  fs.writeFileSync(dir+'/index.html',`<!doctype html><meta charset=utf-8><title>题图与参考草稿</title><style>body{font:16px/1.6 system-ui;max-width:1100px;margin:auto;color:#173844}section{display:flex;gap:1em;border-top:1px solid #cdd;margin:16px 0}img{width:60%;object-fit:contain}pre{white-space:pre-wrap}@media(max-width:800px){section{display:block}img{width:100%}}</style><h1>题图与参考草稿</h1><p>32 张自编题图供离线盲测。另附 7 道教材题的人工核对参考，原书截图仅留本机。请核对题图及参考值，再独立复核模型。</p>`+[...original,...textbook].map(e=>`<section>${e.id.startsWith('B')?'<img src="'+e.id+'.png" alt="'+e.id+'">':''}<div><h3>${e.id}　${e.title}</h3><pre>${e.mdl}</pre></div></section>`).join(''));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
