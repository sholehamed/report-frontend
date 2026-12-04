// RPT-23: data-only contract shared by output and future filter editors.
export interface FieldTransformation {function:string;arguments:Record<string,string>}
export type ExpressionType='text'|'number'|'date'|'other';
type Arg={key:string;label:string;kind:'position'|'text';initial:string};
type FunctionDefinition={id:string;label:string;accept:ExpressionType[];result:ExpressionType;args:Arg[]};
const pos=(key:string,label:string,initial:string):Arg=>({key,label,kind:'position',initial});
const txt=(key:string,label:string):Arg=>({key,label,kind:'text',initial:''});
export const expressionFunctions:FunctionDefinition[]=[
 {id:'left',label:'استخراج از ابتدا (LEFT)',accept:['text'],result:'text',args:[pos('length','تعداد کاراکتر','4')]},
 {id:'right',label:'استخراج از انتها (RIGHT)',accept:['text'],result:'text',args:[pos('length','تعداد کاراکتر','2')]},
 {id:'substring',label:'استخراج بخشی از متن',accept:['text'],result:'text',args:[pos('start','موقعیت شروع','6'),pos('length','تعداد کاراکتر','2')]},
 {id:'trim',label:'حذف فاصله ابتدا و انتها',accept:['text'],result:'text',args:[]},
 {id:'upper',label:'حروف بزرگ',accept:['text'],result:'text',args:[]},
 {id:'lower',label:'حروف کوچک',accept:['text'],result:'text',args:[]},
 {id:'length',label:'طول متن (LEN)',accept:['text'],result:'number',args:[]},
 {id:'replace',label:'جایگزینی متن',accept:['text'],result:'text',args:[txt('search','متن مورد جستجو'),txt('replacement','مقدار جایگزین')]},
 {id:'coalesce',label:'جایگزینی مقدار خالی',accept:['text'],result:'text',args:[txt('value','مقدار جایگزین NULL')]},
 {id:'nullIf',label:'تبدیل مقدار مشخص به NULL',accept:['text'],result:'text',args:[txt('value','مقدار مورد مقایسه')]},
 {id:'toInteger',label:'تبدیل به عدد صحیح',accept:['text','number'],result:'number',args:[]},
 {id:'toDecimal',label:'تبدیل به عدد اعشاری',accept:['text','number'],result:'number',args:[]},
 {id:'year',label:'سال تاریخ واقعی (میلادی)',accept:['date'],result:'number',args:[]},
 {id:'month',label:'ماه تاریخ واقعی (میلادی)',accept:['date'],result:'number',args:[]},
 {id:'day',label:'روز تاریخ واقعی (میلادی)',accept:['date'],result:'number',args:[]}
];
export const expressionType=(type:string|undefined):ExpressionType=>{
 const t=(type??'').split('(')[0].toLowerCase();
 return /^(text|char|varchar|nchar|nvarchar)$/.test(t)?'text':/^(number|tinyint|smallint|int|bigint|decimal|numeric|money|smallmoney|real|float)$/.test(t)?'number':/^(date|datetime|datetime2|smalldatetime)$/.test(t)?'date':'other';
};
export const expressionDigits=(v:string)=>v.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).trim();
export const expressionFunction=(id:string)=>expressionFunctions.find(f=>f.id===id);
export const allowedFunctions=(type:ExpressionType)=>expressionFunctions.filter(f=>f.accept.includes(type));
export function newTransformation(id:string):FieldTransformation{
 const f=expressionFunction(id);return {function:id,arguments:Object.fromEntries((f?.args??[]).map(a=>[a.key,a.initial]))};
}
export function transformedType(type:string|undefined,steps:readonly FieldTransformation[]|null|undefined):ExpressionType|null{
 let current=expressionType(type);
 if(!steps?.length)return current;
 if(steps.length>8)return null;
 for(const step of steps){
  const f=expressionFunction(step?.function);
  if(!f||!f.accept.includes(current)||!step.arguments||Object.keys(step.arguments).length!==f.args.length)return null;
  for(const a of f.args){
   const value=step.arguments[a.key];
   if(typeof value!=='string'||value.length>256)return null;
   if(a.kind==='position'&&(!/^\d+$/.test(expressionDigits(value))||Number(expressionDigits(value))<1||Number(expressionDigits(value))>4000))return null;
   if(f.id==='replace'&&((a.key==='search'&&!value.length)||value.includes('\0')))return null;
  }
  current=f.result;
 }
 return current;
}
export function normalizeTransformations(steps:FieldTransformation[]):FieldTransformation[]{
 return steps.map(s=>({function:s.function,arguments:Object.fromEntries((expressionFunction(s.function)?.args??[]).map(a=>[a.key,a.kind==='position'?expressionDigits(s.arguments[a.key]):s.arguments[a.key]]))}));
}
export const transformationLabel=(step:FieldTransformation)=>expressionFunction(step.function)?.label??'تبدیل نامعتبر';
export const expressionTypeLabel=(t:ExpressionType|null)=>t==='text'?'متنی':t==='number'?'عددی':t==='date'?'تاریخ':t==='other'?'سایر':'نامعتبر';

// Keep semantic identifier/boolean types when no transformation is present.
export function effectiveSourceField<T extends {fieldType:string}>(field:T|undefined,steps:FieldTransformation[]|null|undefined):T|undefined{
 if(!field||!steps?.length)return field;
 const type=transformedType(field.fieldType,steps);return type===null?undefined:{...field,fieldType:type};
}
