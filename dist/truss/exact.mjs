// Certify small/zero forces for determinate textbook geometry. A bar column
// uses its unnormalised vector, so all coefficients are decimal rationals.
function grid(values){
 const parts=values.map(v=>{
  const [s,p=0]=String(v).split('e');
  return [BigInt(s.replace('.','')),Number(p)-(s.split('.')[1]?.length||0)];
 });
 const power=Math.min(0,...parts.map(p=>p[1]));
 if(power< -60)return null;
 return {scale:10**power,ints:parts.map(([a,b])=>a*10n**BigInt(b-power))};
}
export function collinear(a,b,c){
 const g=grid([a.x,a.y,b.x,b.y,c.x,c.y]);
 if(!g)return false;
 const [x,y,u,v,w,z]=g.ints;
 return (u-x)*(z-y)===(v-y)*(w-x);
}
function quotient(n,d){
 if(!n)return 0;
 const sign=(n<0n)!==(d<0n)?-1:1;
 const a=String(n<0n?-n:n),b=String(d<0n?-d:d);
 return sign*(Number(a.slice(0,16))/Number(b.slice(0,16)))*10**(Math.max(a.length-16,0)-Math.max(b.length-16,0));
}
export function certify(m){
 const n=m.nodes.length*2;
 if(n>64||m.supports.some(r=>r.type==='roller'&&r.normalDeg%45!==0))return;
 const geometry=grid(m.nodes.flatMap(p=>[p.x,p.y])),loads=grid(m.loads.flatMap(p=>[p.fx,p.fy]));
 if(!geometry||!loads)return;
 const ids=new Map(m.nodes.map((p,i)=>[p.id,2*i])),xy=geometry.ints;
 const a=Array.from({length:n},()=>Array(n+1).fill(0n)),lengths=[];
 for(const [k,e] of m.members.entries()){
  const i=ids.get(e.startNode),j=ids.get(e.endNode);
  for(const d of [0,1]){a[i+d][k]=xy[j+d]-xy[i+d];a[j+d][k]=-a[i+d][k]}
  lengths.push(Math.hypot(Number(a[i][k]),Number(a[i+1][k])));
 }
 const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
 for(const r of m.supports)for(const [x,y] of r.type==='pin'?[dirs[0],dirs[2]]:[dirs[((r.normalDeg/45)%8+8)%8]]){
  const i=ids.get(r.node),k=lengths.length;
  a[i][k]=BigInt(x);a[i+1][k]=BigInt(y);lengths.push(Math.hypot(x,y));
 }
 if(lengths.length!==n)return;
 m.loads.forEach((l,i)=>{for(const d of [0,1])a[ids.get(l.node)+d][n]-=loads.ints[2*i+d]});
 // Fraction-free elimination. The upper triangular system is solved with
 // the last pivot as a common denominator, including the support columns.
 let prev=1n;
 for(let k=0;k<n;k++){
  let p=k;while(p<n&&!a[p][k])p++;
  if(p===n)return;
  [a[k],a[p]]=[a[p],a[k]];
  const pivot=a[k][k];
  for(let i=k+1;i<n;i++)for(let j=k+1;j<=n;j++)a[i][j]=(pivot*a[i][j]-a[i][k]*a[k][j])/prev;
  prev=pivot;
 }
 const x=Array(n);
 for(let i=n-1;i>=0;i--){
  let v=prev*a[i][n];for(let j=i+1;j<n;j++)v-=a[i][j]*x[j];
  x[i]=v/a[i][i];
 }
 const values=x.map((num,k)=>quotient(num,prev)*lengths[k]*loads.scale);
 if(values.some((v,k)=>!Number.isFinite(v)||v===0&&x[k]!==0n))return;
 return values;
}

// With a pin and a roller, zero external moment about the pin proves
// zero roller force at any independent normal, without trigonometric rounding.
export function zeroMoment(m,p){
 const g=grid(m.nodes.flatMap(a=>[a.x,a.y])),w=grid(m.loads.flatMap(a=>[a.fx,a.fy]));
 if(!g||!w)return false;
 const pos=id=>m.nodes.findIndex(a=>a.id===id)*2,k=pos(p);
 return m.loads.reduce((v,a,i)=>{
  const j=pos(a.node);
  return v+(g.ints[j]-g.ints[k])*w.ints[2*i+1]-(g.ints[j+1]-g.ints[k+1])*w.ints[2*i];
 },0n)===0n;
}
