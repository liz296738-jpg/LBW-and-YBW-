// Check the shortest round-trip decimal spellings of the finite inputs.
// BigInt is used only to distinguish exact cancellation in ill-conditioned
// groups, never to replace the binary64 solver or to recover lost input digits.
export function decimalZero(values){
 const terms=values.map(v=>{
  const [s,e='0']=String(v).split('e');
  return [BigInt(s.replace('.','')),Number(e)-(s.split('.')[1]?.length??0)];
 });
 const min=Math.min(...terms.map(t=>t[1]));
 return terms.reduce((a,[v,e])=>a+v*10n**BigInt(e-min),0n)===0n;
}
