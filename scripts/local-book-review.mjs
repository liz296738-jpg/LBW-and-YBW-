// This optional local page is written beside the private crops, outside the project and dist.
import fs from 'node:fs';
import {textbook} from './vision-cases.mjs';
const dir='../05-题图核查-仅本地';
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const comments={
 Q64g:'初测一致。浏览器复核得到两端反力各 20 kN，跨中最大弯矩 30 kN·m。',
 Q62i:'初测一致。两端各有 1 m 均布载荷，另有跨中 20 kN 向下力。',
 Q65a:'初测一致。固定端在右侧，左端 6 kN 向上。',
 Q64c:'初测一致。两对箭头的旋向相反。',
 Q64j:'初测遗漏两个力偶的数值。复测与参考一致，上箭头向右、下箭头向左，两端力偶均为负。',
 Q65d:'初测力偶符号错误。复测改为负，仍有不确定提示，竖向约束按链杆输出。请复核支座符号。',
 Q64f:'初测给出代数式，原生 MDL 无法读取。复测保留未知量及代数关系，竖向约束按链杆输出。'
};
function response(id,prefix){
 const file='evidence/'+prefix+'-'+id+'.json';
 return fs.existsSync(file)?'<h3>'+(prefix==='api'?'首测':'针对性复测')+'</h3><pre>'+escape(JSON.parse(fs.readFileSync(file)).text)+'</pre>':'';
}
const rows=textbook.map(({title,id,mdl})=>`<section><h2>${escape(title)}</h2><p>${comments[id]}</p><div class="cols"><div><img alt="${id}" src="${id}.png"><h3>核对参考</h3><pre>${escape(mdl)}</pre></div><div>${response(id,'api')}${response(id,'repeat')}</div></div></section>`);
fs.writeFileSync(dir+'/教材识图复核.html',`<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>教材识图复核</title><style>body{max-width:1130px;margin:auto;padding:24px;font:15px/1.65 system-ui;color:#203c4d;background:#f4f8fa}h1,h2,h3{color:#09685e;margin:.45em 0}section{padding:18px 25px;background:white;border-radius:12px;margin:20px auto;border:1px solid #d4e5e8;break-inside:avoid}.cols{display:grid;grid-template-columns:1fr 1fr;gap:20px}.cols div{min-width:0}img{width:100%}pre{font:14px/1.5 Consolas,monospace;background:#f2f8f7;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:760px){.cols{display:block}}</style><h1>教材识图复核 · 7 道题</h1><p>《精编工程力学》教材图仅供项目内部核对。右侧为真实响应。参考中采用 ROLLER 90° 表示只提供竖向反力的活动支座，LINK 90° 在当前直梁中可提供相同方向的约束，严格类型比较时分开计。</p>${rows.join('')}</html>`);
