// Compare supplied archive values, not a claim to have executed a historical binary.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const docs=new URL('../docs/',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(new URL(p,docs),'utf8'));
const src=read('verification/archive-v22.json'),run=read('standard-case-results.json');
assert.equal(src.cases.length,46);
assert.equal(run.cases.length,src.cases.length);
const rows=[['case','name','field','archive','rerun','delta','reference','allowed_error']];
const maxima={};
let changed=0;
for(const [i,a] of src.cases.entries()){
 const b=run.cases[i],{actual:old,...meta}=a,{actual:now,...same}=b;
 assert.deepEqual(meta,same);
 assert.deepEqual(Object.keys(old),Object.keys(now));
 if(Object.keys(old).some(k=>old[k]!==now[k]))changed++;
 for(const [k,v] of Object.entries(old)){
  const r=a.expected[k],allowed=1e-7*Math.max(1,Math.abs(r)),delta=now[k]-v;
  assert.ok(Number.isFinite(r)&&Math.abs(v-r)<=allowed&&Math.abs(now[k]-r)<=allowed);
  maxima[k]=Math.max(maxima[k]||0,Math.abs(delta));
  rows.push([i+1,a.name,k,v,now[k],delta,r,allowed]);
 }
}
const quote=v=>'"'+String(v).replaceAll('"','""')+'"';
fs.writeFileSync(new URL('verification/archive-compare.csv',docs),'\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\n')+'\n');
console.log('Archive version',src.version,'cases',src.cases.length,'cases with changes in actual',changed,'scalar comparisons',rows.length-1);
console.log('Maximum absolute deltas by original field:',maxima);
console.log('PASS same inputs, theory and limits, both result sets within their original reference bounds.');
