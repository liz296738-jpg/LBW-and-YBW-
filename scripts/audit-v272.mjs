import {state,rounded} from './audit-271.mjs';
import {catalog,variant} from '../dist/lesson-bank.mjs';
import {evaluate} from '../dist/diagram-grade.mjs';
import {writeFileSync} from 'node:fs';
import {results} from './cases-v272.mjs';
import assert from 'node:assert/strict';
const cases=results();
writeFileSync('evidence/cases272.json',JSON.stringify(cases,null,2));
for(const row of cases){
 console.log(...row);
 if(row[0]==='N01'){assert.match(row[4],/暂停判分/);assert.equal(row[5],undefined)}
 else assert.equal(row[2],100);
}
assert.equal(catalog.length,33);
const rows=[],bad=[];
for(const version of [1,2])for(const def of catalog){
 const counts={3:0,5:0,8:0};
 for(let seed=100;seed<200;seed++){
  const st=state(variant(def,seed,version).modelData);
  for(const digits of [3,5,8]){
   const g=evaluate(st,rounded(st,digits));
   if(g.score===100)counts[digits]++;else bad.push([version,def.modelId,seed,digits,g.issues?.slice(0,2),g.blocked]);
  }
 }
 rows.push({version,id:def.modelId,counts});
}
console.log('seeds 100..199',19800-bad.length,'/19800',bad.slice(0,2));
writeFileSync('evidence/extra272.json',JSON.stringify({rows,bad},null,2));
assert.equal(bad.length,0);
