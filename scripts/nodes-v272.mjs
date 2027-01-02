import {base,pin,roller,twin} from './cases-v272.mjs';
const point=(id,x,value=3)=>({kind:'point',id,x,value});
export const matrix=[
 ['X01',twin(3)],['X02',twin()],['X03a',twin(3+5.99e-10)],['X03b',twin(3+6.01e-10),true],
 ['X04',twin(3.001)],['X05',twin(3.0008),true],['X06',twin(0)],
 ['X07',base([{id:1,kind:'fixed',x:0},roller,{id:3,kind:'hinge',x:4},point(4,4.0000000001)])],
 ['X08',base([pin,roller,point(3,3),{id:4,kind:'couple',x:3.0000000001,value:4}])],
 ['X09',base([pin,roller,point(3,3),{id:4,kind:'udl',x:1,end:3.0000000001,value:4}])],
 ['X10',base([pin,roller,point(3,1.0015),point(4,1.0025)])]
];
