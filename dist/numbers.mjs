// d is the preferred decimal precision. Keep at least three significant
// digits for small nonzero values and never round a nonzero value to 0.
export function formatNumber(n,d=3){
 if(!Number.isFinite(n))return '—';
 if(n===0)return '0';
 const x=Math.abs(n),digits=Math.min(9,Math.max(0,Math.trunc(d)));
 if(x<10**(-digits)||x>=1e9)return n.toExponential(Math.min(8,Math.max(2,digits-1)));
 const decimals=Math.min(9,Math.max(digits,2-Math.floor(Math.log10(x))));
 return String(Number(Number(n.toPrecision(9)).toFixed(decimals)));
}
