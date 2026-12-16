import type {IndependentLayoutState} from './independent-layout';
import type {IndependentReportPreview} from './independent-report.service';
import {PivotDefinition,validatePivotDefinition} from './independent-pivot';

export interface PivotBaseline{revisionGuid:string|null;pivots:PivotDefinition[]}
const invalid=()=>new Error('ساختار طرح ذخیره‌شده جدول متقاطع معتبر نیست.');
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';

export function normalizePivots(preview:IndependentReportPreview,pivots:PivotDefinition[]|null|undefined):PivotDefinition[]{
 if(pivots==null)return [];
 if(!Array.isArray(pivots)||pivots.length>8)throw invalid();
 const seen=new Set<string>();
 return pivots.map(p=>{
  const schema=preview.datasets.find(d=>d.datasetGuid===p?.datasetGuid);
  if(!schema||seen.has(schema.datasetGuid)||
   (p.rowSubtotals!==undefined&&typeof p.rowSubtotals!=='boolean')||
   (p.columnSubtotals!==undefined&&typeof p.columnSubtotals!=='boolean'))throw invalid();
  seen.add(schema.datasetGuid);
  const d=validatePivotDefinition({...p,rowSubtotals:p.rowSubtotals??false,columnSubtotals:p.columnSubtotals??false},schema.columns);
  // Canonical property order and allowlisted semantic fields; do not retain unknown wire data.
  const field=(f:PivotDefinition['rowDimensions'][number])=>({ordinal:f.ordinal,sqlType:f.sqlType,maxLength:f.maxLength,precision:f.precision,scale:f.scale,nullable:f.nullable});
  return {contractVersion:2,datasetGuid:d.datasetGuid,rowDimensions:d.rowDimensions.map(field),columnDimensions:d.columnDimensions.map(field),
   measures:d.measures.map(m=>({measureGuid:m.measureGuid,label:m.label,operation:m.operation,value:m.value?field(m.value):null,...(m.formula?{formula:m.formula}:{})})),
   rowSubtotals:d.rowSubtotals,columnSubtotals:d.columnSubtotals};
 });
}
export function readPivotBaseline(preview:IndependentReportPreview,state:IndependentLayoutState):PivotBaseline{
 if(!state||state.reportGuid!==preview.guid)throw invalid();
 if(state.revisionGuid===null&&state.document===null)return {revisionGuid:null,pivots:[]};
 if(!guid(state.revisionGuid)||!state.document||state.document.contractVersion!==1||!Array.isArray(state.document.tables))throw invalid();
 return {revisionGuid:state.revisionGuid,pivots:normalizePivots(preview,state.document.pivots)};
}
export const samePivots=(a:PivotDefinition[],b:PivotDefinition[])=>JSON.stringify(a)===JSON.stringify(b);
