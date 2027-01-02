import {localize,equivalent} from './actions.mjs';
import {mv,mul,transpose,dot} from './frame-element.mjs';
// Eliminate only released rotations. Kss is positive definite (one or two rows).
export function condense(k,p,S){
 if(!S.length)return {stiff:k,load:p,recover:u=>u};
 const [i,j]=S;
 function solve(b){
  if(S.length===1)return [b[0]/k[i][i]];
  const d=k[j][i]/k[i][i],y=(b[1]-d*b[0])/(k[j][j]-d*k[i][j]);
  return [(b[0]-k[i][j]*y)/k[i][i],y];
 }
 const alpha=k.map(row=>solve(S.map(q=>row[q])));
 const load=p.map((v,r)=>S.includes(r)?0:v-dot(alpha[r],S.map(q=>p[q])));
 const stiff=k.map((row,r)=>row.map((v,c)=>{
  if(S.includes(r)||S.includes(c)||S.length===2&&(r%3||c%3))return 0;
  return v-dot(alpha[r],S.map(q=>k[q][c]));
 }));
 function recover(u){
  const v=u.map((a,j)=>S.includes(j)?0:a);
  const turns=solve(S.map(q=>p[q]-dot(k[q],v)));
  S.forEach((q,j)=>v[q]=turns[j]);return v;
 }
 return {stiff,load,recover};
}
export function prepare(f,e,a,b,loads){
 const S=[];
 if(a.connection==='hinge'||e.releases.includes('i'))S.push(2);
 if(b.connection==='hinge'||e.releases.includes('j'))S.push(5);
 const internal=loads.filter(a=>a.member===e.id).map(a=>localize(f,a));
 const p=equivalent(f,internal);
 const {stiff,load,recover}=condense(f.k,p,S);
 return {...f,internal,S,p,recover,K:mul(transpose(f.T),mul(stiff,f.T)),external:mv(transpose(f.T),load)};
}
// Strain-free motion requires zero axial extension and an end rotation
// equal to the chord slope at each rigid end. Project these conditions
// onto the actual unconstrained coordinates before testing rank.
export function hasMechanism(elements,Q,scale){
 const n=Q[0].length,rows=[];
 for(const {index:[i,,r,j,,s],c,s:t,L,S} of elements){
  const chord=Q[i].map((_,k)=>c*(Q[j+1][k]-Q[i+1][k])-t*(Q[j][k]-Q[i][k]));
  rows.push(Q[i].map((_,k)=>c*(Q[j][k]-Q[i][k])+t*(Q[j+1][k]-Q[i+1][k])));
  for(const [idx,key] of [[r,2],[s,5]])if(!S.includes(key))rows.push(chord.map((v,k)=>v-Q[idx][k]*L/scale));
 }
 for(let j=0;j<n;j++){
  let p=j;
  for(let i=j+1;i<rows.length;i++)if(Math.abs(rows[i][j])>Math.abs(rows[p][j]))p=i;
  if(!rows[p]||Math.abs(rows[p][j])<32*Number.EPSILON)return true;
  [rows[j],rows[p]]=[rows[p],rows[j]];
  for(let i=j+1;i<rows.length;i++){
   const f=rows[i][j]/rows[j][j];if(f)for(let k=j;k<n;k++)rows[i][k]-=f*rows[j][k];
  }
 }
 return false;
}
