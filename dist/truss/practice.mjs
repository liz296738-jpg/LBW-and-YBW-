import {answerRadius} from '../beam-precision.mjs';
import {title} from './drawing.mjs';
export function grade(text,unit,state,n){
 if(!String(text).trim())return '未填写';
 if(!['kN','N'].includes(unit))return '单位错误';
 const x=Number(text)/(unit==='N'?1000:1);
 if(!Number.isFinite(x))return '数值无效';
 if(x&&n&&Math.sign(x)!==Math.sign(n))return '符号错误';
 if((!x&&n)||Math.abs(x-n)>answerRadius(n))return '数值或单位不符';
 if(state!=null&&state!==title(n))return '拉压判断错误';
 return '';
}
export function gradeZeros(selected,zeros){
 const errors=[];
 for(const id of selected)if(!zeros.has(id))errors.push({id,reason:'误选受力杆'});
 for(const id of zeros.keys())if(!selected.has(id))errors.push({id,reason:'遗漏零力杆'});
 return errors;
}
