// Explicit opt-in only. Read the credential from a pipe, never command-line arguments.
import fs from 'node:fs';
import {testDeepSeek,recognizeDeepSeek,encodeVisionFile} from '../dist/deepseek-vision.mjs';
import {decodeImport,inspectDraft} from '../dist/import-review.mjs';
const key=fs.readFileSync(0,'utf8').trim();
const ids=process.argv.slice(2),repeat=ids[0]==='--repeat';if(repeat)ids.shift();
if(!ids.length||ids.some(id=>!/^Q(?:64[gcjf]|62i|65[ad])$/.test(id)))throw Error('Choose textbook crops by ID');
const filename=id=>'evidence/'+(repeat?'repeat-':'api-')+id+'.json';
if(new Set(ids).size!==ids.length||ids.some(id=>fs.existsSync(filename(id))))throw Error('Duplicate ID or report already exists, no network requests made');
try{
 console.log('models',await testDeepSeek(key));
 for(const id of ids){
  const png=fs.readFileSync('../05-题图核查-仅本地/'+id+'.png');
  const image=await encodeVisionFile(new File([png],id+'.png',{type:'image/png'}));
  const {text,usage}=await recognizeDeepSeek(key,[image]);
  if(/sk-|bearer/i.test(text)||text.includes(key))throw Error('Sensitive response');
  const record={id,usage,text};
  try{const d=decodeImport(text,'ai');record.mode=inspectDraft(d).mode;record.warnings=d.warnings}catch{record.mode='invalid'}
  fs.writeFileSync(filename(id),JSON.stringify(record,null,2),{flag:'wx'});
  console.log(id,usage,record.mode);
 }
}catch(e){
 const msg=String(e.message);
 console.log('Probe stopped',msg.includes(key)||/sk-|bearer/i.test(msg)?'redacted':msg.slice(0,180));
 process.exitCode=1;
}
