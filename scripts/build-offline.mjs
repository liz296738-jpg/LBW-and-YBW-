// Historical local build utility only. Never publish its output in dist.
// Usage: node scripts/build-offline.mjs [esbuild executable]; default: esbuild in PATH.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dist=path.join(root,'dist');
const entry=path.join(dist,'.offline-entry.mjs'),bundle=path.join(dist,'.offline-bundle.js');
const exe=process.argv[2]||'esbuild';
try{
 fs.writeFileSync(entry,"import './app.mjs';\nimport './workspace.mjs';\n");
 const r=spawnSync(exe,[entry,'--bundle','--format=iife','--target=es2022','--minify','--legal-comments=inline','--outfile='+bundle],{stdio:'inherit'});
 if(r.status!==0)throw new Error('esbuild failed');
 let html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
 html=html.replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g,(_,name)=>'<style>\n'+fs.readFileSync(path.join(dist,name),'utf8')+'\n</style>');
 html=html.replace(/<a class="(?:offline-link|source-link)"[^>]*>.*?<\/a>/g,'');
 html=html.replace(/<script type="module" src="\.\/app.mjs"><\/script><script type="module" src="\.\/workspace.mjs"><\/script>/,()=>'<script>\n'+fs.readFileSync(bundle,'utf8').replace(/<\/script/gi,'<\\/script')+'\n</script>');
 const license=fs.readFileSync(path.join(dist,'vendor','LICENSE-three.txt'),'utf8').replace(/-->/g,'-- >');
 html=html.replace('</head>','<style>header .help{margin-left:auto}</style><!-- Three.js license\n'+license+'\n--></head>').replace('教学模型 / 本地计算','单文件离线版 / 本地计算');
 fs.mkdirSync(path.join(root,'artifacts'),{recursive:true});
 fs.writeFileSync(path.join(root,'artifacts','legacy-local-build.html'),html);
 if(/<script[^>]+src=|<link[^>]+href=/.test(html))throw new Error('External script or CSS remains.');
 console.log('Generated self-contained offline HTML',Buffer.byteLength(html),'bytes');
}finally{for(const f of [entry,bundle])if(fs.existsSync(f))fs.unlinkSync(f)}
