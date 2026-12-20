import type {TableLayoutField} from './report-table-layout';
import type {CustomQueryVerifiedColumn} from './custom-query-author.service';

import {PivotFormula,freezeFormula} from './pivot-formula';

export type PivotOperation='countRows'|'count'|'sum'|'avg'|'min'|'max'|'formula';
export interface PivotMeasure{measureGuid:string;label:string;operation:PivotOperation;value:TableLayoutField|null;formula?:PivotFormula|null}
export interface PivotDefinition{contractVersion:2;datasetGuid:string;rowDimensions:TableLayoutField[];columnDimensions:TableLayoutField[];measures:PivotMeasure[];rowSubtotals:boolean;columnSubtotals:boolean}
export type PivotKey=(string|null)[];
export interface PivotRow{key:PivotKey;cells:(string|null)[][];totals:(string|null)[]}
export interface PivotResult{datasetGuid:string;sourceRows:number;measures:PivotMeasure[];columns:PivotKey[];rows:PivotRow[];columnTotals:(string|null)[][];grandTotals:(string|null)[]}
export interface SavedPivotPreview{reportGuid:string;revisionGuid:string;result:PivotResult}
export function verifiedSavedPivot(v:SavedPivotPreview,reportGuid:string,revisionGuid:string,d:PivotDefinition):PivotResult{
 if(!v||v.reportGuid!==reportGuid||v.revisionGuid!==revisionGuid)throw new Error('نسخه پاسخ جدول متقاطع معتبر نیست.');
 return verifiedPivotResult(v.result,d);
}
export const pivotOperations:{value:PivotOperation;label:string}[]=[
 {value:'countRows',label:'تعداد ردیف'},{value:'count',label:'تعداد مقادیر'},{value:'sum',label:'مجموع'},
 {value:'avg',label:'میانگین'},{value:'min',label:'کمینه'},{value:'max',label:'بیشینه'},{value:'formula',label:'فرمول ترکیبی'}];
export const pivotField=(c:CustomQueryVerifiedColumn):TableLayoutField=>({ordinal:c.ordinal,sqlType:c.sqlType,maxLength:c.maxLength,precision:c.precision,scale:c.scale,nullable:c.nullable});
export const numericPivotField=(c:TableLayoutField)=>[48,52,56,127].includes(c.sqlType)?c.scale===0:
 [106,108].includes(c.sqlType)&&c.precision>=1&&c.precision<=28&&c.scale<=8&&c.scale<=c.precision;
const invalid=()=>new Error('ساختار پیش‌نمایش جدول متقاطع معتبر نیست.');
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const sameField=(a:TableLayoutField|null,b:TableLayoutField|null)=>a===null?b===null:!!b&&a.ordinal===b.ordinal&&a.sqlType===b.sqlType&&a.maxLength===b.maxLength&&a.precision===b.precision&&a.scale===b.scale&&a.nullable===b.nullable;
export function validatePivotDefinition(d:PivotDefinition,columns:CustomQueryVerifiedColumn[]):PivotDefinition{
 if(d.contractVersion!==2||!guid(d.datasetGuid)||d.rowDimensions.length<1||d.rowDimensions.length>4||
 d.columnDimensions.length<1||d.columnDimensions.length>4||d.measures.length<1||d.measures.length>8)throw invalid();
 const fields=[...d.rowDimensions,...d.columnDimensions];
 const verified=(f:TableLayoutField)=>columns.some(c=>sameField(f,pivotField(c)));
 if(new Set(fields.map(f=>f.ordinal)).size!==fields.length||!fields.every(verified))throw invalid();
 const ids=new Set<string>();
 const baseIds=new Set(d.measures.filter(m=>m.operation!=='formula').map(m=>m.measureGuid));
 for(const m of d.measures){
  if(!guid(m.measureGuid)||ids.has(m.measureGuid.toLowerCase())||!m.label.trim()||m.label.length>256||/[\x00-\x1f\x7f-\x9f]/.test(m.label)||
  !pivotOperations.some(o=>o.value===m.operation))throw invalid();
  ids.add(m.measureGuid.toLowerCase());
  if(m.operation==='formula'){if(m.value!==null)throw invalid();freezeFormula(m.formula,baseIds);}
  else if(m.formula!=null||(m.operation==='countRows'?m.value!==null:!m.value||!verified(m.value)||(m.operation!=='count'&&!numericPivotField(m.value))))throw invalid();
 }
 return {...structuredClone(d),measures:d.measures.map(m=>{const {formula,...base}=m;return {...structuredClone(base),label:m.label.trim(),...(m.operation==='formula'?{formula:freezeFormula(formula,baseIds)}:{})};})};
}
export function verifiedPivotResult(v:PivotResult,d:PivotDefinition,maxSourceRows=10000):PivotResult{
 const baseIds=new Set(d.measures.filter(m=>m.operation!=='formula').map(m=>m.measureGuid));
 const sameFormula=(m:PivotMeasure,expected:PivotMeasure)=>expected.operation==='formula'?
  JSON.stringify(freezeFormula(m.formula,baseIds))===JSON.stringify(freezeFormula(expected.formula,baseIds)):m.formula==null;
 if(!v||v.datasetGuid!==d.datasetGuid||!Number.isSafeInteger(v.sourceRows)||v.sourceRows<0||v.sourceRows>maxSourceRows||
 !Array.isArray(v.measures)||v.measures.length!==d.measures.length||
 !v.measures.every((m,i)=>!!m&&m.measureGuid===d.measures[i].measureGuid&&m.label===d.measures[i].label&&m.operation===d.measures[i].operation&&sameField(m.value,d.measures[i].value)&&sameFormula(m,d.measures[i]))||
 !Array.isArray(v.rows)||!Array.isArray(v.columns)||!Array.isArray(v.columnTotals)||
 v.columnTotals.length!==v.columns.length||(v.rows.length+1)*(v.columns.length+1)*d.measures.length>65536)throw invalid();
 const vector=(a:unknown):a is (string|null)[]=>Array.isArray(a)&&a.length===d.measures.length&&a.every(x=>x===null||typeof x==='string'&&x.length<=128&&/^-?\d+(\.\d+)?$/.test(x));
 const axis=(keys:PivotKey[],depth:number,subtotals:boolean,limit:number)=>{
  if(keys.length>limit*depth||keys.some(k=>!Array.isArray(k)||k.length<1||k.length>depth||(!subtotals&&k.length!==depth)||k.some(x=>x!==null&&(typeof x!=='string'||x.length>256))))throw invalid();
  const ids=new Set(keys.map(k=>JSON.stringify(k)));
  const leaves=keys.filter(k=>k.length===depth);
  if(ids.size!==keys.length||leaves.length>limit||keys.some(k=>k.length<depth&&!leaves.some(l=>k.every((x,i)=>x===l[i]))))throw invalid();
 };
 if(v.rows.some(r=>!r||!Array.isArray(r.cells)||r.cells.length!==v.columns.length||!r.cells.every(vector)||!vector(r.totals))||!v.columnTotals.every(vector)||!vector(v.grandTotals))throw invalid();
 axis(v.rows.map(r=>r.key),d.rowDimensions.length,d.rowSubtotals,256);
 axis(v.columns,d.columnDimensions.length,d.columnSubtotals,64);
 if(v.sourceRows===0?(v.rows.length!==0||v.columns.length!==0):(!v.rows.length||!v.columns.length))throw invalid();
 return structuredClone(v);
}
