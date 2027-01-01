// Plane stress: tensile positive, positive shear on +x face toward +y.
// theta rotates the local x' axis CCW in physical space. Mohr positive tau upward.
export function planeStress(sx,sy,tau,theta=0,nu=.3){
 if(![sx,sy,tau,theta,nu].every(Number.isFinite)||nu<=-1||nu>=.5)throw Error('应力参数必须有限，且 −1 < ν < 0.5。');
 const center=(sx+sy)/2,d=(sx-sy)/2,radius=Math.hypot(d,tau);
 // Re-express R-|d| as tau²/(R+|d|) to preserve a small principal
 // component when two normal stresses differ by many orders of magnitude.
 const shift=radius?Math.abs(tau)*(Math.abs(tau)/(radius+Math.abs(d))):0;
 const a=Math.max(sx,sy)+shift,b=Math.min(sx,sy)-shift;
 const [s1,s2,s3]=[a,b,0].sort((x,y)=>y-x),deg=(theta%180)*2,t=deg*Math.PI/180;
 const principalAngle=radius>0?.5*Math.atan2(tau,d)*180/Math.PI:null;
 // Use exact quadrants to avoid fictitious shear arrows at a principal axis.
 const k=((deg/90)%4+4)%4,exact=Number.isInteger(deg/90);
 const c=exact?[1,0,-1,0][k]:Math.cos(t),s=exact?[0,1,0,-1][k]:Math.sin(t);
 // Work in original components. A small superposed normal stress is not
 // recovered accurately by subtracting two very large principal values.
 const sum=(x,y,z)=>{
  const a=x+y+z;
  return Math.abs(a)<=4*Number.EPSILON*(Math.abs(x)+Math.abs(y)+Math.abs(z))?0:a;
 };
 const u=(1+c)/2,v=(1-c)/2;
 const sxRot=sum(u*sx,v*sy,tau*s),syRot=sum(v*sx,u*sy,-tau*s),tauRot=sum(-d*s,tau*c,0);
 return {center,radius,a,b,s1,s2,s3,principalAngle,sxRot,syRot,tauRot,tauMaxInPlane:radius,tauMax3D:(s1-s3)/2,theory1:s1,theory2:s1-nu*(s2+s3),theory3:s1-s3,theory4:Math.sqrt((sx-sy/2)**2+.75*sy**2+3*tau**2)};
}
