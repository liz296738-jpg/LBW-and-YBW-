const {chromium}=require('playwright');(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.LAB_CHROMIUM,args:['--enable-unsafe-swiftshader']});
try{const p=await b.newPage({viewport:{width:1366,height:768}});const fs=require("node:fs");const host=process.env.LAB_URL||'http://127.0.0.1:8272/';
p.on('pageerror',e=>console.log(e.stack));p.on('console',e=>{if(e.type()==='error')console.log(e.text())});
const go=async()=>p.goto(host,{waitUntil:'networkidle'});
const shot=async(name)=>{await p.waitForTimeout(420);await p.screenshot({path:name+'.png'})};
const click=async s=>p.locator(s).first().click({timeout:2200});

const samples=[];
const check=async(selector,background=null,isSvg=false)=>{
 const row=await p.locator(selector).first().evaluate((el,[bg,svg])=>{
 const rgb=str=>str.match(/[\d.]+/g).map(Number).slice(0,3);
 const luminance=str=>rgb(str).reduce((v,i,k)=>{i/=255;return v+(i<=.04045?i/12.92:((i+.055)/1.055)**2.4)*[.2126,.7152,.0722][k]},0);
 const fg=getComputedStyle(el)[svg?'fill':'color'];
 for(let n=el;n&&!bg;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(c.startsWith('rgb('))bg=c;}
 const a=luminance(fg),b=luminance(bg||'rgb(255,255,255)');
 return {foreground:fg,background:bg,ratio:+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)}
 },[background,isSvg]);
 samples.push({selector,...row});
};
await go();await check('#directory summary');await check('#directory [aria-current=page]');await check('#addPart');await check('#props .gb-field span');await check('#gbShear text[fill="#4e6877"]','rgb(255,255,255)',true);await check('#gbSketch text[fill="#4e6877"]','rgb(249,252,252)',true);await check('#valueM');await check('#valueV');await click('[data-scene-to=learn]');await check('#gbSectionMethod .gb-polynomial p');await check('#topbar #toggleMenu');await check('#topbar [data-scene-to=learn]');await check('#insScroll .minor');console.log(samples.map(x=>[x.selector,x.ratio]));fs.writeFileSync('evidence/contrast.json',JSON.stringify(samples,null,2));if(samples.some(x=>x.ratio<4.5))throw Error('contrast');
}finally{await b.close()}})().catch(e=>{console.log(e);process.exitCode=1});
