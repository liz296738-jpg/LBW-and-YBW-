// Plane stress: tensile positive, positive shear on +x face toward +y.
// theta rotates the local x' axis CCW in physical space. Mohr positive tau upward.
export function planeStress(sx,sy,tau,theta=0,nu=.3){
 if(![sx,sy,tau,theta,nu].every(Number.isFinite)||nu<=-1||nu>=.5)throw Error('应力参数必须有限，且 −1 < ν < 0.5。');
 const center=(sx+sy)/2,d=(sx-sy)/2,radius=Math.hypot(d,tau),a=center+radius,b=center-radius;
 const [s1,s2,s3]=[a,b,0].sort((x,y)=>y-x),t=theta*Math.PI/90;
 const principalAngle=radius>0?.5*Math.atan2(tau,d)*180/Math.PI:null;
 const sxRot=center+d*Math.cos(t)+tau*Math.sin(t),tauRot=-d*Math.sin(t)+tau*Math.cos(t);
 return {center,radius,a,b,s1,s2,s3,principalAngle,sxRot,syRot:2*center-sxRot,tauRot,tauMaxInPlane:radius,tauMax3D:(s1-s3)/2,theory1:s1,theory2:s1-nu*(s2+s3),theory3:s1-s3,theory4:Math.sqrt((sx-sy/2)**2+.75*sy**2+3*tau**2)};
}
