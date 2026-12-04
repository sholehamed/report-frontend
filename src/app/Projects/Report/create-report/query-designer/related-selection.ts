import {FieldTransformation,effectiveSourceField} from '../output-design/field-expression';
import type {SourceField} from '../output-design/output-design.service';
import {normalizeNumber} from '../output-design/output-design.service';
export interface RelatedSort {fieldGuid:string;direction:'asc'|'desc';transformations?:FieldTransformation[]|null}
export interface RelatedCondition {fieldGuid:string;operator:string;otherFieldGuid:string|null;values:string[]|null;transformations?:FieldTransformation[]|null;otherTransformations?:FieldTransformation[]|null}
export interface RelatedSelection {limit:number|null;sort:RelatedSort[];conditions:RelatedCondition[]}
export interface RelatedSelectionDto {revision:string;selection:RelatedSelection}
export interface RelatedSummary {limit:number|null;conditionCount:number}
export const emptySelection=():RelatedSelection=>({limit:null,sort:[],conditions:[]});
export const fieldInstance=(f:SourceField,root:string)=>f.reportTableGuid??root;
export const relationFields=(fields:SourceField[],root:string,src:string,dest:string)=>fields.filter(f=>[src,dest].includes(fieldInstance(f,root)));
export const sortableFields=(fields:SourceField[],root:string,dest:string)=>fields.filter(f=>fieldInstance(f,root)===dest&&f.fieldType!=='other');
const labels:Record<string,string>={eq:'مساوی',ne:'نامساوی',gt:'بزرگ‌تر',gte:'بزرگ‌تر یا مساوی',lt:'کوچک‌تر',lte:'کوچک‌تر یا مساوی',between:'بین دو مقدار',contains:'شامل',starts:'شروع با',ends:'پایان با',isNull:'بدون مقدار',isNotNull:'دارای مقدار',in:'یکی از مقادیر'};
export const opLabel=(op:string)=>labels[op]??op;
export function valueOps(f?:SourceField):string[]{
 const nullOps=['isNull','isNotNull'];if(!f||f.fieldType==='other')return nullOps;
 const common=['eq','ne'];
 if(f.fieldType==='number'||f.fieldType==='date')return [...common,'gt','gte','lt','lte','between',...(f.fieldType==='number'?['in']:[]),...nullOps];
 if(f.fieldType==='text')return [...common,'contains','starts','ends','in',...nullOps];
 return [...common,'in',...nullOps];
}
export function otherFields(fields:SourceField[],f:SourceField|undefined,root:string):SourceField[]{
 return f?fields.filter(x=>fieldInstance(x,root)!==fieldInstance(f,root)&&x.fieldType===f.fieldType&&x.fieldType!=='other'):[];
}
export function columnOps(f?:SourceField){return f&&['number','date'].includes(f.fieldType)?['eq','ne','gt','gte','lt','lte']:['eq','ne'];}
export const fixedCount=(op:string)=>['isNull','isNotNull'].includes(op)?0:op==='between'?2:1;
export const newCondition=(f:SourceField):RelatedCondition=>({fieldGuid:f.guid,operator:f.fieldType==='other'?'isNull':'eq',otherFieldGuid:null,values:f.fieldType==='other'?[]:['']});
const norm=(f:SourceField,v:string)=>f.fieldType==='number'?normalizeNumber(v):v;
function validValue(f:SourceField,v:string):boolean{
 if(v.length>256)return false;
 const s=norm(f,v);
 if(f.fieldType==='number')return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s);
 if(f.fieldType==='date')return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 if(f.fieldType==='boolean')return ['true','false','1','0'].includes(s);
 if(f.fieldType==='identifier')return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
 return f.fieldType==='text';
}
export function validSelection(doc:RelatedSelection,fields:SourceField[],root:string,src:string,dest:string):boolean{
 const allowed=relationFields(fields,root,src,dest);const sort=sortableFields(allowed,root,dest);
 if(doc.limit!==null&&(!Number.isInteger(doc.limit)||doc.limit<1||doc.limit>1000||!doc.sort.length)||doc.limit===null&&doc.sort.length>0||doc.sort.length>10||doc.conditions.length>40)return false;
 if(new Set(doc.sort.map(s=>s.fieldGuid)).size!==doc.sort.length||doc.sort.some(s=>!sort.some(f=>f.guid===s.fieldGuid)||!['asc','desc'].includes(s.direction)||!effectiveSourceField(sort.find(f=>f.guid===s.fieldGuid),s.transformations)))return false;
 return doc.conditions.every(c=>{
  const f=effectiveSourceField(allowed.find(x=>x.guid===c.fieldGuid),c.transformations);if(!f)return false;
  if(c.otherFieldGuid!==null){const other=effectiveSourceField(allowed.find(x=>x.guid===c.otherFieldGuid),c.otherTransformations);return !!other&&otherFields([other],f,root).length>0&&columnOps(f).includes(c.operator)&&!c.values?.length;}
  if(c.otherTransformations?.length)return false;
  if(!valueOps(f).includes(c.operator)||!c.values)return false;
  if(c.operator==='in'?(c.values.length<1||c.values.length>100):c.values.length!==fixedCount(c.operator))return false;
  if(!c.values.every(v=>validValue(f,v)))return false;
  return c.operator!=='between'||(f.fieldType==='number'?Number(norm(f,c.values[0]))<=Number(norm(f,c.values[1])):c.values[0]<=c.values[1]);
 });
}
export function selectionPayload(doc:RelatedSelection,fields:SourceField[]):RelatedSelection{
 return {limit:doc.limit,sort:doc.sort.map(s=>({...s})),conditions:doc.conditions.map(c=>({...c,values:c.otherFieldGuid!==null?null:(c.values??[]).map(v=>{const f=effectiveSourceField(fields.find(x=>x.guid===c.fieldGuid),c.transformations);return f?norm(f,v):v;})}))};
}
export function selectionLabel(mode:'inner'|'left',summary?:RelatedSummary):string{
 const type=mode==='left'?'حفظ مبدا':'فقط مرتبط';
 return summary?.limit!=null?type+' · حداکثر '+summary.limit+' رکورد':type;
}
