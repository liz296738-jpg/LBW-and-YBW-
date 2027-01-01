import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {exampleBeam} from './dist/general-beam.mjs';
import {encodeBeamJSON,encodeDraftJSON} from './dist/beam-model.mjs';
import {decodeImport,inspectDraft,issueType} from './dist/import-review.mjs';
import {apiError,readVisionResponse,recognizeDeepSeek,encodeVisionFile} from './dist/deepseek-vision.mjs';
import {original,textbook} from './scripts/vision-cases.mjs';
const mdl=original[0].mdl,check='\n# CHECK SUPPORT=2 HINGE=0 FORCE=1 MOMENT=0 UDL=0 LINEAR=0';
const ai=s=>decodeImport(s,'ai');
test('Manual MDL v1 without AI extensions still permits statics',()=>{
 assert.equal(inspectDraft(decodeImport(mdl)).mode,'statics');
 assert.equal(inspectDraft(ai(mdl+check)).mode,'statics');
 assert.equal(inspectDraft(ai(mdl)).mode,'blocked');
});
test('Old JSON defaults are documented, AI omissions remain unknown through save',()=>{
 const o=JSON.parse(encodeBeamJSON(exampleBeam('simple')));
 delete o.model.components[1].angle;delete o.model.components[2].fx;
 const s=JSON.stringify(o),legacy=decodeImport(s),draft=ai(s);
 assert.equal(legacy.notes.length,2);assert.equal(inspectDraft(legacy).mode,'elastic');
 assert.equal(legacy.model.components[1].angle,90);assert.equal(legacy.model.components[2].fx,0);
 const saved=decodeImport(encodeDraftJSON(draft.model,draft.warnings));
 assert.equal(saved.model.components[1].angle,null);assert.equal(saved.model.components[2].fx,null);assert.ok(saved.warnings.length);
});
test('AI missing support direction, horizontal force, moment and quantities',()=>{
 const d=ai(mdl.replace(' ANGLE=90','').replace(' FX=0','')+'\nMOMENT X=0'+check);
 assert.equal(d.model.components[1].angle,null);assert.equal(d.model.components[2].fx,null);assert.equal(d.model.components[3].value,null);
 assert.equal(inspectDraft(d).mode,'blocked');assert.match(d.warnings.join(''),/歧义/);
 assert.throws(()=>decodeImport(mdl.replace(' FX=0','')));
});
test('No loads and missing or inconsistent checklists require review',()=>{
 assert.ok(ai(mdl.split('FORCE')[0]+check).warnings.length>=2);
 assert.ok(ai(mdl+check+check).warnings.length);
 assert.equal(inspectDraft(ai(mdl.replace('PIN','?')+check)).mode,'blocked');
});
test('Unknowns, unsupported and ambiguous structures',()=>{
 assert.deepEqual(['?','不确定','两种读法','刚架'].map(issueType),['未知','不确定','存在歧义','超出范围']);
 assert.equal(inspectDraft(ai(mdl+'\nUNKNOWN 刚架')).mode,'blocked');
 for(const s of ['TRUSS','FRAME','UNKNOWN 桁架',mdl+'\nMEMBER X=0'])assert.throws(()=>ai(s),/范围/);
});
test('Repeated JSON keys or models, illegal input, multiple MDLs',()=>{
 for(const s of ['{"model":1,"model":2}','[{},{}]',mdl+'\n'+mdl,mdl+'\n{}',mdl+'\nFORCE X=1 FX=0 FY=1 FZ=0',mdl+'\n<script>throw 0</script>'])assert.throws(()=>ai(s));
});
test('Candidate, output format and truncation validation',()=>{
 const c={finish_reason:'stop',message:{content:mdl}};
 for(const choices of [[],[c,c],[{message:c.message}],[{...c,finish_reason:'length'}],[{...c,message:{content:''}}]])assert.throws(()=>readVisionResponse({choices}));
 assert.match(apiError(422,'image not supported'),/图片/);assert.match(apiError(429,'quota'),/额度/);
});
test('Reject credential echoes and never include them in diagnostics',async()=>{
 const key='unit'+'-test-only-123456789';
 const fetchImpl=async()=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:key}}]})});
 await assert.rejects(recognizeDeepSeek(key,['data:image/png;base64,AAAA'],'',{fetchImpl}),e=>!e.message.includes(key)&&/凭据/.test(e.message));
 assert.throws(()=>ai(mdl+'\nUNKNOWN '+'sk-'+'z'.repeat(28)),/凭据/);
});
test('Encoded credentials and stripped loads with AI checklist cannot slip through pasted drafts',()=>{
 const json=encodeDraftJSON(decodeImport(mdl).model,['secret-'+'z'.repeat(18)]).replace('secret-',String.raw`\u0073k-`);
 assert.throws(()=>decodeImport(json),/凭据/);
 assert.ok(decodeImport(mdl.split('FORCE')[0]+check.replace('FORCE=1','FORCE=0')).warnings.length);
});
test('Image signatures, MIME and pixel budget',async()=>{
 const png=fs.readFileSync('docs/vision-cases/B01.png');
 await assert.rejects(encodeVisionFile(new Blob([png],{type:'image/jpeg'})));
 png.writeUInt32BE(8193,16);await assert.rejects(encodeVisionFile(new Blob([png])),/过大/);
});
test('All textbook responses preserved, unresolved symbols never become numbers',()=>{
 for(const t of textbook){
  const d=ai(JSON.parse(fs.readFileSync('evidence/api-'+t.id+'.json')).text);
  if(t.id==='Q64f'){assert.equal(d.model.L,null);assert.equal(d.model.components[1].x,null);assert.equal(d.model.components[2].value,null);assert.ok(d.warnings.length>=4)}
  if(['Q64j','Q64f'].includes(t.id))assert.equal(inspectDraft(d).mode,'blocked');
 }
});
for(const t of original)test('Reference import '+t.id+' '+t.title,()=>{
 assert.ok(fs.statSync('docs/vision-cases/'+t.id+'.png').size>1000);
 if(t.reject)return assert.throws(()=>ai(t.mdl),/范围/);
 const d=decodeImport(t.mdl),r=inspectDraft(d);
 assert.equal(r.mode,['B09','B10','B28','B29','B30'].includes(t.id)?'blocked':'statics',r.message);
 assert.deepEqual(decodeImport(encodeDraftJSON(d.model)).model,d.model);
});
