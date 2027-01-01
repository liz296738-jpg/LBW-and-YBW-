// Independent of the application modules. Rectangular raw moments by endpoint integration.
import {writeFileSync} from 'node:fs';
const R=(l,r,b,t,s=1)=>[[0,0],[1,0],[0,1],[0,2],[2,0],[1,1]].map(([i,j])=>s*(r**(i+1)-l**(i+1))*(t**(j+1)-b**(j+1))/((i+1)*(j+1)));
const outer=R(-50,50,0,150),bottom=R(-50,50,0,14),top=R(-50,50,136,150);
const refs={
 rect:[outer],i:[bottom,top,R(-5,5,14,136)],t:[top,R(-5,5,0,136)],
 channel:[outer,R(-40,50,14,136,-1)],box:[outer,R(-44,44,6,144,-1)],
 angle:[outer,R(-40,50,14,150,-1)],cross:[R(-5,5,0,150),R(-50,-5,68,82),R(5,50,68,82)],
 offT:[top,R(13,23,0,136)],asymI:[bottom,R(-40,40,140,150),R(13,23,14,140)],
 walls:[outer,R(-41,44,12,140,-1)]};

const results={};
function add(name,A,cz,cy,Iz,Iy,Izy){
 const r=Math.hypot((Iz-Iy)/2,Izy);
 results[name]={A,cz,cy,Iz,Iy,Izy,I1:(Iz+Iy)/2+r,I2:(Iz+Iy)/2-r};
}
for(const [k,terms] of Object.entries(refs)){
 const [A,Z,Y,U,V,W]=terms.reduce((a,b)=>a.map((x,i)=>x+b[i]));
 add(k,A,Z/A,Y/A,U-Y*Y/A,V-Z*Z/A,W-Z*Y/A);
}
for(const r of [0,39]){
 const I=Math.PI*(45**4-r**4)/4;
 add(r?'tube':'circle',Math.PI*(45**2-r**2),0,45,I,I,0);
}
for(const t of [-45,0,30,45,90,135,180,317]){
 const a=t*Math.PI/90;
 add('60x20@'+t,1200,75,-25,2e5-16e4*Math.cos(a),2e5+16e4*Math.cos(a),16e4*Math.sin(a));
}
add('rightTriangle',600,95,-25+20/3,600*20**2/18,600*60**2/18,-(60**2)*20**2/72);
const B=25*Math.PI,A=1200-B;
add('eccentricHole',A,75-5*B/A,-25-3*B/A,40000-B*25/4-9*1200*B/A,360000-B*25/4-25*1200*B/A,-15*1200*B/A);
const stress=[];
for(const N of [0,30,-30])for(const ey of [0,10,-30])for(const ez of [0,20]){
 const My=N*ez/1000,Mz=-N*ey/1000;
 const mean=N/15,span=6e6*(Math.abs(My)/(150*100**2)+Math.abs(Mz)/(100*150**2));
 stress.push({N,ey,ez,My,Mz,minimum:mean-span,maximum:mean+span});
}
writeFileSync(new URL('../docs/references-v27.json',import.meta.url),JSON.stringify({results,stress},null,2)+'\n');
