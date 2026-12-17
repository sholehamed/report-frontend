import type {VisualLayout} from './independent-visual-layout';
import type {ExpressionProgram} from './independent-expression';
import type {PivotDefinition} from './independent-pivot';
import type {IndependentPrintSettings} from './independent-print-settings';
import type {IndependentReportPreview} from './independent-report.service';
import {compileTable,ReportTableLayout} from './report-table-layout';
import {compileFooter,ReportTableFooter,TableGrouping} from './report-table-footer';

export interface IndependentTableDesign{table:ReportTableLayout;footer:ReportTableFooter|null;grouping:TableGrouping|null}
export interface IndependentLayoutDocument{contractVersion:1;tables:IndependentTableDesign[];printSettings?:IndependentPrintSettings|null;pivots?:PivotDefinition[]|null;expressions?:ExpressionProgram[]|null;visualLayout?:VisualLayout|null}
export interface IndependentLayoutState{reportGuid:string;revisionGuid:string|null;document:IndependentLayoutDocument|null}
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const invalid=()=>new Error('ساختار طرح گزارش معتبر نیست.');
export function freezeLayoutDocument(preview:IndependentReportPreview,document:IndependentLayoutDocument):IndependentLayoutDocument{
 if(!document||document.contractVersion!==1||!Array.isArray(document.tables)||document.tables.length>8)throw invalid();
 const ids=new Set<string>(),datasets=new Set<string>();
 const tables=document.tables.map(item=>{
  if(!item||!item.table)throw invalid();
  const schema=preview.datasets.find(d=>d.datasetGuid===item.table.datasetGuid);
  if(!schema||datasets.has(schema.datasetGuid))throw invalid();
  const table=compileTable(item.table,schema).layout;
  if(ids.has(table.tableGuid))throw invalid();
  ids.add(table.tableGuid);datasets.add(schema.datasetGuid);
  if(item.footer===null){
   if(item.grouping!==null)throw invalid();
   return {table,footer:null,grouping:null};
  }
  const f=compileFooter(table,schema,{footer:item.footer,grouping:item.grouping});
  return {table,footer:f.footer,grouping:f.grouping};
 });
 return {contractVersion:1,tables};
}
export function freezeLayoutState(preview:IndependentReportPreview,state:IndependentLayoutState):IndependentLayoutState{
 if(!state||state.reportGuid!==preview.guid)throw invalid();
 if(state.revisionGuid===null&&state.document===null)return {reportGuid:state.reportGuid,revisionGuid:null,document:null};
 if(!guid(state.revisionGuid)||!state.document)throw invalid();
 return {reportGuid:state.reportGuid,revisionGuid:state.revisionGuid,document:freezeLayoutDocument(preview,state.document)};
}
export const emptyLayout=():IndependentLayoutDocument=>({contractVersion:1,tables:[]});
export const sameLayout=(a:IndependentLayoutDocument,b:IndependentLayoutDocument)=>JSON.stringify(a)===JSON.stringify(b);
