import {JoinCondition} from '../../../Services/Report-client';
export function newJoinCondition():JoinCondition{return {side:'dest',column:'',operator:'eq',kind:'value',otherSide:null,otherColumn:null,values:['']};}
export const joinOperators=[{id:'eq',label:'مساوی (=)'},{id:'ne',label:'نامساوی (<>)'},{id:'gt',label:'بزرگ‌تر'},{id:'gte',label:'بزرگ‌تر یا مساوی'},{id:'lt',label:'کوچک‌تر'},{id:'lte',label:'کوچک‌تر یا مساوی'},{id:'isNull',label:'NULL است'},{id:'isNotNull',label:'NULL نیست'}];
export function setJoinKind(c:JoinCondition,kind:'column'|'value'){
 c.kind=kind;c.otherTransformations=null;c.operator='eq';c.otherSide=kind==='column'?(c.side==='src'?'dest':'src'):null;c.otherColumn=kind==='column'?'':null;c.values=kind==='value'?['']:null;
}
export function setJoinSide(c:JoinCondition,side:'src'|'dest'){c.side=side;c.column='';c.transformations=null;c.otherTransformations=null;if(c.kind==='column'){c.otherSide=side==='src'?'dest':'src';c.otherColumn='';}}
export function setJoinOperator(c:JoinCondition,op:string){c.operator=op;if(c.kind==='value')c.values=['isNull','isNotNull'].includes(op)?[]:[''];}
export function completeJoinCondition(c:JoinCondition,src:string[],dest:string[]){
 const own=c.side==='src'?src:dest,other=c.side==='src'?dest:src;
 return own.includes(c.column)&&(c.kind==='column'?!!c.otherColumn&&other.includes(c.otherColumn):['isNull','isNotNull'].includes(c.operator)||!!c.values?.length&&c.values[0].trim()!=='');
}
export function describeJoinCondition(c:JoinCondition){const label=c.side==='src'?'منبع اول':'منبع دوم',right=c.kind==='column'?(c.otherSide==='src'?'منبع اول':'منبع دوم')+'.'+c.otherColumn:(c.values??[]).join(', ');return label+'.'+c.column+' '+(joinOperators.find(o=>o.id===c.operator)?.label??c.operator)+' '+right;}
