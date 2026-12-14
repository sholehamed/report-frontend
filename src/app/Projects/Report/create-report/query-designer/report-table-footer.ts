import type {IndependentDatasetSchema} from './independent-report.service';
import {compileTable,ReportTableLayout,TableLayoutField} from './report-table-layout';

export type FooterScope='dataset'|'group'|'visibleRows';
export type FooterKind='blank'|'label'|'aggregate';
export type FooterOperation='countRows'|'count'|'sum'|'avg'|'min'|'max'|'percent';
export interface TableFooterCell{cellGuid:string;startColumnGuid:string;colSpan:number;kind:FooterKind;label:string|null;operation:FooterOperation|null;valueColumnGuid:string|null;denominatorColumnGuid:string|null}
export interface TableFooterRow{cells:TableFooterCell[]}
export interface ReportTableFooter{contractVersion:1;tableGuid:string;datasetGuid:string;scope:FooterScope;groupGuid:string|null;rows:TableFooterRow[]}
export interface TableGrouping{contractVersion:1;groupingGuid:string;keyColumnGuids:string[]}
export interface FooterDesign{footer:ReportTableFooter;grouping:TableGrouping|null}
export const operations:{value:FooterOperation;label:string}[]=[{value:'countRows',label:'تعداد ردیف‌ها'},{value:'count',label:'تعداد مقادیر'},{value:'sum',label:'مجموع'},{value:'avg',label:'میانگین'},{value:'min',label:'کمترین'},{value:'max',label:'بیشترین'},{value:'percent',label:'درصد وزنی'}];
const invalid=()=>new Error('ساختار پابرگ معتبر نیست.');
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
function id(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
export function numericField(f:TableLayoutField){return ([48,52,56,127].includes(f.sqlType)&&f.scale===0)||
 ([106,108].includes(f.sqlType)&&f.precision>=1&&f.precision<=28&&f.scale<=8&&f.scale<=f.precision);}
export function groupingField(f:TableLayoutField){return [36,40,42,48,52,56,58,61,106,108,127,167,175,231,239].includes(f.sqlType)&&f.maxLength>=0&&f.maxLength<=8000;}
function blank(startColumnGuid:string):TableFooterCell{return {cellGuid:id(),startColumnGuid,colSpan:1,kind:'blank',label:null,operation:null,valueColumnGuid:null,denominatorColumnGuid:null};}
export function compileFooter(table:ReportTableLayout,schema:IndependentDatasetSchema,design:FooterDesign):FooterDesign{
 const layout=compileTable(table,schema).layout,f=design?.footer,g=design?.grouping;
 if(!f||f.contractVersion!==1||f.tableGuid!==layout.tableGuid||f.datasetGuid!==layout.datasetGuid||
  !['dataset','group','visibleRows'].includes(f.scope)||!Array.isArray(f.rows)||f.rows.length<1||f.rows.length>8)throw invalid();
 const columns=new Map(layout.columns.map(c=>[c.columnGuid,c]));
 let grouping:TableGrouping|null=null;
 if(f.scope==='group'){
  if(!g||g.contractVersion!==1||!guid(g.groupingGuid)||f.groupGuid!==g.groupingGuid||!Array.isArray(g.keyColumnGuids)||
   g.keyColumnGuids.length<1||g.keyColumnGuids.length>4)throw invalid();
  const ordinals=new Set<number>();
  for(const key of g.keyColumnGuids){const c=columns.get(key);if(!c||!groupingField(c.field)||ordinals.has(c.field.ordinal))throw invalid();ordinals.add(c.field.ordinal);}
  grouping={contractVersion:1,groupingGuid:g.groupingGuid,keyColumnGuids:[...g.keyColumnGuids]};
 }else if(g!==null||f.groupGuid!==null)throw invalid();
 const ids=new Set<string>();
 const rows=f.rows.map(row=>{
  if(!row||!Array.isArray(row.cells)||row.cells.length<1||row.cells.length>layout.columns.length)throw invalid();
  let pos=0;
  const cells=row.cells.map(c=>{
   if(!c||!guid(c.cellGuid)||ids.has(c.cellGuid.toLowerCase())||pos>=layout.columns.length||
    c.startColumnGuid!==layout.columns[pos].columnGuid||!Number.isInteger(c.colSpan)||c.colSpan<1||pos+c.colSpan>layout.columns.length)throw invalid();
   pos+=c.colSpan;ids.add(c.cellGuid.toLowerCase());
   const noBinding=c.operation===null&&c.valueColumnGuid===null&&c.denominatorColumnGuid===null;
   if(c.kind==='blank'){if(c.label!==null||!noBinding)throw invalid();}
   else if(c.kind==='label'){if(typeof c.label!=='string'||!c.label.trim()||c.label.trim().length>256||/[\x00-\x1f\x7f-\x9f]/.test(c.label)||!noBinding)throw invalid();}
   else if(c.kind==='aggregate'){
    if(c.label!==null||!operations.some(o=>o.value===c.operation))throw invalid();
    if(c.operation==='countRows'){if(c.valueColumnGuid!==null||c.denominatorColumnGuid!==null)throw invalid();}
    else{
     const value=columns.get(c.valueColumnGuid??'');if(!value||(c.operation!=='count'&&!numericField(value.field)))throw invalid();
     if(c.operation==='percent'){const den=columns.get(c.denominatorColumnGuid??'');if(!den||!numericField(den.field))throw invalid();}
     else if(c.denominatorColumnGuid!==null)throw invalid();
    }
   }else throw invalid();
   return {cellGuid:c.cellGuid.toLowerCase(),startColumnGuid:c.startColumnGuid,colSpan:c.colSpan,kind:c.kind,
    label:c.label?.trim()??null,operation:c.operation,valueColumnGuid:c.valueColumnGuid,denominatorColumnGuid:c.denominatorColumnGuid};
  });
  if(pos!==layout.columns.length)throw invalid();return {cells};
 });
 return {footer:{contractVersion:1,tableGuid:layout.tableGuid,datasetGuid:layout.datasetGuid,scope:f.scope,groupGuid:f.groupGuid,rows},grouping};
}
export function createFooter(table:ReportTableLayout,schema:IndependentDatasetSchema){
 return compileFooter(table,schema,{footer:{contractVersion:1,tableGuid:table.tableGuid,datasetGuid:table.datasetGuid,scope:'dataset',groupGuid:null,
  rows:[{cells:table.columns.map(c=>blank(c.columnGuid))}]},grouping:null});
}
function changeRows(table:ReportTableLayout,schema:IndependentDatasetSchema,d:FooterDesign,rows:TableFooterRow[]){
 return compileFooter(table,schema,{...d,footer:{...d.footer,rows}});
}
export function appendFooterRow(t:ReportTableLayout,s:IndependentDatasetSchema,d:FooterDesign){return changeRows(t,s,d,[...d.footer.rows,{cells:t.columns.map(c=>blank(c.columnGuid))}]);}
export function removeFooterRow(t:ReportTableLayout,s:IndependentDatasetSchema,d:FooterDesign,row:number){
 if(!Number.isInteger(row)||row<0||row>=d.footer.rows.length)throw invalid();return changeRows(t,s,d,d.footer.rows.filter((_,i)=>i!==row));
}
export function updateFooterCell(t:ReportTableLayout,s:IndependentDatasetSchema,d:FooterDesign,c:TableFooterCell){
 if(!d.footer.rows.some(r=>r.cells.some(x=>x.cellGuid===c.cellGuid&&x.startColumnGuid===c.startColumnGuid&&x.colSpan===c.colSpan)))throw invalid();
 return changeRows(t,s,d,d.footer.rows.map(r=>({cells:r.cells.map(x=>x.cellGuid===c.cellGuid?c:x)})));
}
export function mergeFooterCells(t:ReportTableLayout,s:IndependentDatasetSchema,d:FooterDesign,selected:string[]){
 const set=new Set(selected);if(set.size<2||set.size!==selected.length)throw invalid();
 let found=false;
 const rows=d.footer.rows.map(r=>{
  const indices=r.cells.flatMap((c,i)=>set.has(c.cellGuid)?[i]:[]);
  if(!indices.length)return r;
  if(found||indices.length!==set.size||indices.some((n,i)=>n!==indices[0]+i))throw invalid();
  found=true;const start=indices[0],cells=r.cells.slice(start,start+indices.length);
  if(cells.slice(1).some(c=>c.kind!=='blank'))throw invalid();
  return {cells:[...r.cells.slice(0,start),{...cells[0],colSpan:cells.reduce((sum,c)=>sum+c.colSpan,0)},...r.cells.slice(start+indices.length)]};
 });
 if(!found)throw invalid();return changeRows(t,s,d,rows);
}
export function splitFooterCell(t:ReportTableLayout,s:IndependentDatasetSchema,d:FooterDesign,cellGuid:string){
 let found=false;
 const rows=d.footer.rows.map(r=>({cells:r.cells.flatMap(c=>{
  if(c.cellGuid!==cellGuid)return [c];if(c.colSpan<2)throw invalid();found=true;
  const start=t.columns.findIndex(x=>x.columnGuid===c.startColumnGuid);
  return [{...c,colSpan:1},...t.columns.slice(start+1,start+c.colSpan).map(x=>blank(x.columnGuid))];
 })}));if(!found)throw invalid();return changeRows(t,s,d,rows);
}
export function setFooterScope(t:ReportTableLayout,s:IndependentDatasetSchema,d:FooterDesign,scope:FooterScope,keys:string[]=[]){
 const grouping:TableGrouping|null=scope==='group'?{contractVersion:1,groupingGuid:d.grouping?.groupingGuid??id(),keyColumnGuids:[...keys]}:null;
 return compileFooter(t,s,{footer:{...d.footer,scope,groupGuid:grouping?.groupingGuid??null},grouping});
}
