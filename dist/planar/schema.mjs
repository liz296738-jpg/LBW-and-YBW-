import {units} from './model.mjs';
const id={type:'string',pattern:'^[A-Za-z0-9_一-龥-]{1,32}$'},num={type:'number'},positive={...num,exclusiveMinimum:0};
const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,properties,required});
const list=(items,minItems=0,maxItems=512)=>({type:'array',items,minItems,maxItems});
const eq=value=>({const:value});
const node=obj({id,x:num,y:num,name:{type:'string',maxLength:60}},['id','x','y']);
const schema=obj({schema:eq('mechanics.structure'),version:eq(2),units:obj(Object.fromEntries(Object.entries(units).map(([k,v])=>[k,eq(v)]))),
 nodes:list(node,2,80),materials:list(obj({id,E:positive}),1),sections:list(obj({id,A:positive,I:positive}),1),
 members:list(obj({id,startNode:id,endNode:id,type:eq('frame2d'),material:id,section:id,localAxis:eq('startToEnd'),releases:list({},0,0)}),1,240),
 supports:list({oneOf:[obj({id,node:id,type:{enum:['fixed','pin']}}),obj({id,node:id,type:eq('roller'),normalDeg:num})]}),
 loads:list({oneOf:[obj({id,node:id,type:eq('force'),fx:num,fy:num,caseId:id,system:eq('global')}),obj({id,node:id,type:eq('moment'),mz:num,caseId:id,system:eq('global')})]}),
 loadCases:list(obj({id}),1,1),analysis:obj({id,type:eq('linearStatic'),caseId:id})});
const truss=structuredClone(schema),p=truss.properties;
const stiffness={...positive,type:['number','null']};
p.members=list(obj({id,startNode:id,endNode:id,type:eq('truss2d'),material:id,section:id}),1,240);
p.sections=list(obj({id,A:stiffness,I:positive},['id']),1);
p.materials=list(obj({id,E:stiffness},['id']),1);
p.supports.items.oneOf[0].properties.type.enum=['pin'];
p.loads.items.oneOf.pop();
schema.properties.nodes.items.properties.connection={enum:['rigid','hinge']};
schema.properties.members.items.properties.releases={...list({enum:['i','j']},0,2),uniqueItems:true};
const action={id,member:id,x:num,system:{enum:['local','global']},caseId:id};
schema.properties.loads.items.oneOf.push(
 obj({...action,type:eq('memberForce'),fx:num,fy:num}),
 obj({...action,type:eq('memberMoment'),mz:num}),
 obj({...action,type:eq('lineLoad'),end:num,fx:num,fy:num,endFx:num,endFy:num}));
export default {$schema:'https://json-schema.org/draft/2020-12/schema',title:'Mechanics Structure 2 / planar alpha3',oneOf:[schema,truss]};
