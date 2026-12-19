import type {IndependentReportPreview,IndependentSavedDefinition,IndependentDatasetPreview} from './independent-report.service';
import {validCompositionColumns} from './composition-author.service';
import {compileTable,CompiledTableLayout} from './report-table-layout';
import {ReportTableFooter,TableGrouping} from './report-table-footer';
import {freezeLayoutDocument} from './independent-layout';
import {orderedExpressionCells,verifiedExpressionFormats,type ExpressionColumn,type ExpressionScope,type ExpressionValue} from './independent-expression';

import {freezeVisual,stackable,type VisualLayout} from './independent-visual-layout';
import {verifiedPivotResult,type PivotDefinition,type PivotResult} from './independent-pivot';
import {normalizePivots} from './pivot-persistence';

export interface IndependentRenderedPivot{definition:PivotDefinition;result:PivotResult}
export interface TableFooterValue{cellGuid:string;row:number;column:number;colSpan:number;kind:'label'|'blank'|'aggregate';value:string|null}
export interface TableGroupSubtotal{key:(string|null)[];rowCount:number;cells:TableFooterValue[]}
export interface IndependentRenderedTable{header:CompiledTableLayout;footer:ReportTableFooter|null;grouping:TableGrouping|null;cells:TableFooterValue[];groups:TableGroupSubtotal[]}
export interface IndependentRenderedExpression{
 datasetGuid:string;scope:ExpressionScope;rowsRead:number;complete:boolean;hasMore:boolean;
 columns:ExpressionColumn[];rows:ExpressionValue[][];values:ExpressionValue[];
}
export interface IndependentLayoutPreview{reportGuid:string;revisionGuid:string|null;preview:IndependentReportPreview;tables:IndependentRenderedTable[];expressions?:IndependentRenderedExpression[];visualLayout?:VisualLayout;visualPivots?:IndependentRenderedPivot[];pivots?:IndependentRenderedPivot[]}

const invalid=()=>new Error('ساختار پیش‌نمایش طرح گزارش معتبر نیست.');
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
export function validIndependentPreview(definition:IndependentSavedDefinition,d:IndependentReportPreview){
 return !!d&&d.guid===definition.guid&&d.name===definition.name&&d.metadataVerified===true&&d.previewLimitPerDataset===100&&d.totalPreviewLimit===800&&
  Array.isArray(d.datasets)&&d.datasets.length===definition.manifest.datasets.length&&
  d.datasets.every((s,i)=>s&&s.datasetGuid===definition.manifest.datasets[i].datasetGuid&&s.label===definition.manifest.datasets[i].label&&
   s.previewLimit===100&&typeof s.hasMore==='boolean'&&validCompositionColumns(s.columns)&&s.columns.length<=64&&
   Array.isArray(s.rows)&&s.rows.length<=100&&s.rows.every(row=>Array.isArray(row)&&row.length===s.columns.length&&row.every(v=>v===null||typeof v==='string')))&&
  d.datasets.reduce((sum,s)=>sum+s.rows.length,0)<=800;
}
function footerValues(footer:ReportTableFooter,cells:TableFooterValue[],minRows:number,maxRows:number){
 if(!Array.isArray(cells)||cells.length!==footer.rows.reduce((sum,r)=>sum+r.cells.length,0))throw invalid();
 let i=0;
 const result:TableFooterValue[]=[];
 for(let row=0;row<footer.rows.length;row++){
  let column=0;
  for(const definition of footer.rows[row].cells){
   const cell=cells[i++];
   if(!cell||cell.cellGuid!==definition.cellGuid||cell.row!==row||cell.column!==column||cell.colSpan!==definition.colSpan||cell.kind!==definition.kind)throw invalid();
   const value=cell.value;
   if(definition.kind==='label'){if(value!==definition.label)throw invalid();}
   else if(definition.kind==='blank'){if(value!==null)throw invalid();}
   else if(definition.operation==='count'||definition.operation==='countRows'){
    if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,4})$/.test(value)||Number(value)>maxRows||
     definition.operation==='countRows'&&Number(value)<minRows)throw invalid();
   }else if(value!==null&&(typeof value!=='string'||value.length>64||! /^-?(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$/.test(value)))throw invalid();
   result.push({cellGuid:cell.cellGuid,row,column,colSpan:cell.colSpan,kind:cell.kind,value});
   column+=cell.colSpan;
  }
 }
 return result;
}
function compareKeys(a:(string|null)[],b:(string|null)[]){
 for(let i=0;i<a.length;i++){
  if(a[i]===b[i])continue;
  if(a[i]===null)return -1;
  if(b[i]===null)return 1;
  return (a[i] as string)<(b[i] as string)?-1:1;
 }
 return 0;
}
function validateGroups(d:IndependentDatasetPreview,table:IndependentRenderedTable,footer:ReportTableFooter,grouping:TableGrouping){
 if(!Array.isArray(table.groups)||table.groups.length>256)throw invalid();
 const groups:TableGroupSubtotal[]=[];
 let total=0,cells=0;
 for(const g of table.groups){
  if(!g||!Array.isArray(g.key)||g.key.length!==grouping.keyColumnGuids.length||
   !g.key.every(k=>k===null||typeof k==='string'&&k.length<=256)||
   !Number.isInteger(g.rowCount)||g.rowCount<1||g.rowCount>10000||
   groups.length>0&&compareKeys(groups[groups.length-1].key,g.key)>=0)throw invalid();
  const values=footerValues(footer,g.cells,g.rowCount,g.rowCount);
  total+=g.rowCount;cells+=values.length;
  if(total>10000||cells>8192)throw invalid();
  groups.push({key:[...g.key],rowCount:g.rowCount,cells:values});
 }
 if(d.hasMore?total<=d.rows.length:total!==d.rows.length)throw invalid();
 const ordinals=grouping.keyColumnGuids.map(id=>table.header.layout.columns.find(c=>c.columnGuid===id)!.field.ordinal-1);
 const sampled=new Map<string,number>(),available=new Map(groups.map(g=>[JSON.stringify(g.key),g.rowCount]));
 for(const row of d.rows){const key=JSON.stringify(ordinals.map(i=>row[i]));sampled.set(key,(sampled.get(key)??0)+1);}
 for(const [key,count] of sampled)if((available.get(key)??0)<count)throw invalid();
 return {groups,cells,total};
}
function validRead(dataset:IndependentDatasetPreview,item:IndependentRenderedExpression){
 const {complete,hasMore,rowsRead}=item;
 if(typeof complete!=='boolean'||hasMore!==dataset.hasMore||!Number.isInteger(rowsRead)||rowsRead<0||rowsRead>10000)return false;
 if(!hasMore)return complete&&rowsRead===dataset.rows.length;
 // A complete read may exceed the display limit. A sampled read stops exactly at it.
 return dataset.rows.length===dataset.previewLimit&&(complete?rowsRead>dataset.previewLimit:rowsRead===dataset.previewLimit);
}
function freezeExpressions(preview:IndependentReportPreview,items:IndependentRenderedExpression[]):IndependentRenderedExpression[]{
 if(!Array.isArray(items)||items.length>Math.min(16,2*preview.datasets.length))throw invalid();
 const scopes=new Set<string>(),ids=new Set<string>();
 const reads=new Map<string,number>();
 let bytes=0;
 const encoder=new TextEncoder();
 return items.map(item=>{
  const {datasetGuid,scope,rowsRead,complete,hasMore}=item;
  const dataset=preview.datasets.find(d=>d.datasetGuid===datasetGuid);
  const key=datasetGuid+':'+scope;
  if(!dataset||!guid(datasetGuid)||(scope!=='row'&&scope!=='dataset')||scopes.has(key)||
   !validRead(dataset,item)||(reads.has(datasetGuid)&&reads.get(datasetGuid)!==rowsRead))throw invalid();
  scopes.add(key);reads.set(datasetGuid,rowsRead);
  if(!Array.isArray(item.columns)||!item.columns.length||item.columns.length>64||
   !Array.isArray(item.rows)||!Array.isArray(item.values))throw invalid();
  const columns=verifiedExpressionFormats(item.columns.map(({cellGuid,label,valueType,conditionalFormat})=>{
   if(!guid(cellGuid)||ids.has(cellGuid.toLowerCase())||typeof label!=='string'||!label.trim()||label.length>256||
    !['text','number','boolean'].includes(valueType))throw invalid();
   ids.add(cellGuid.toLowerCase());
   return {cellGuid,label,valueType,conditionalFormat};
  }));
  const check=(cells:ExpressionValue[])=>{
   const ordered=orderedExpressionCells(cells,columns);
   for(const cell of ordered){
    bytes+=128+encoder.encode(cell.value??'').length;
    if(bytes>2_000_000)throw invalid();
   }
   return ordered;
  };
  if(scope==='row'?item.values.length!==0||item.rows.length!==dataset.rows.length:item.rows.length!==0)throw invalid();
  return {datasetGuid,scope,rowsRead,complete,hasMore,columns,rows:item.rows.map(check),values:scope==='dataset'?check(item.values):[]};
 });
}
export function freezeLayoutPreview(definition:IndependentSavedDefinition,value:IndependentLayoutPreview):IndependentLayoutPreview{
 if(!value||value.reportGuid!==definition.guid||!validIndependentPreview(definition,value.preview)||
  !Array.isArray(value.tables)||value.tables.length>8||
  (value.revisionGuid===null?value.tables.length!==0:!guid(value.revisionGuid)))throw invalid();
 const document=freezeLayoutDocument(value.preview,{contractVersion:1,tables:value.tables.map(t=>({table:t.header.layout,footer:t.footer,grouping:t.grouping}))});
 let groupCells=0,groupRows=0;
 const tables=document.tables.map((design,i)=>{
  const raw=value.tables[i],dataset=value.preview.datasets.find(d=>d.datasetGuid===design.table.datasetGuid)!;
  const header=compileTable(design.table,dataset);
  if(raw.header.headerRows!==header.headerRows||!Array.isArray(raw.header.headerCells)||raw.header.headerCells.length!==header.headerCells.length||
   !header.headerCells.every((h,j)=>{const a=raw.header.headerCells[j];return !!a&&h.headerGuid===a.headerGuid&&h.label===a.label&&h.columnGuid===a.columnGuid&&
    h.row===a.row&&h.column===a.column&&h.rowSpan===a.rowSpan&&h.colSpan===a.colSpan;}))throw invalid();
  if(!Array.isArray(raw.cells)||!Array.isArray(raw.groups))throw invalid();
  let cells:TableFooterValue[]=[],groups:TableGroupSubtotal[]=[];
  if(!design.footer){if(raw.cells.length||raw.groups.length)throw invalid();}
  else if(design.footer.scope==='group'){
   if(raw.cells.length||!design.grouping)throw invalid();
   const checked=validateGroups(dataset,{...raw,header},design.footer,design.grouping);
   groups=checked.groups;groupCells+=checked.cells;groupRows+=checked.total;
   if(groupCells>16384||groupRows>20000)throw invalid();
  }else{
   if(raw.groups.length)throw invalid();
   const complete=design.footer.scope==='dataset'&&dataset.hasMore;
   cells=footerValues(design.footer,raw.cells,dataset.rows.length+(complete?1:0),complete?10000:dataset.rows.length);
  }
  return {header,footer:design.footer,grouping:design.grouping,cells,groups};
 });
 const result:IndependentLayoutPreview={reportGuid:value.reportGuid,revisionGuid:value.revisionGuid,preview:value.preview,tables};
 if(value.expressions!==undefined){
  if(!value.revisionGuid)throw invalid();
  result.expressions=freezeExpressions(value.preview,value.expressions);
 }
 const freezePivots=(items:IndependentRenderedPivot[],ids:Set<string>)=>{
  if(!Array.isArray(items)||items.length!==ids.size||items.length>8)throw invalid();
  const seen=new Set<string>();
  return items.map(item=>{
   const dataset=value.preview.datasets.find(d=>d.datasetGuid===item?.definition?.datasetGuid);
   if(!dataset||!ids.has(dataset.datasetGuid)||seen.has(dataset.datasetGuid))throw invalid();
   seen.add(dataset.datasetGuid);
   const definition=normalizePivots(value.preview,[item.definition])[0],matrix=verifiedPivotResult(item.result,definition);
   if(dataset.hasMore?matrix.sourceRows<=dataset.rows.length:matrix.sourceRows!==dataset.rows.length)throw invalid();
   if(result.expressions?.some(e=>e.datasetGuid===dataset.datasetGuid&&(!e.complete||e.rowsRead!==matrix.sourceRows)))throw invalid();
   return {definition,result:{datasetGuid:matrix.datasetGuid,sourceRows:matrix.sourceRows,measures:definition.measures,columns:matrix.columns,rows:matrix.rows.map(r=>({key:r.key,cells:r.cells,totals:r.totals})),columnTotals:matrix.columnTotals,grandTotals:matrix.grandTotals}};
  });
 };
 if(value.pivots!==undefined){
  if(!value.revisionGuid||value.visualLayout!==undefined||value.visualPivots!==undefined||!Array.isArray(value.pivots)||!value.pivots.length)throw invalid();
  const ids=new Set(value.pivots.map(p=>p?.definition?.datasetGuid));
  result.pivots=freezePivots(value.pivots,ids);
 }
 if(value.visualLayout!==undefined||value.visualPivots!==undefined){
  if(!value.revisionGuid||!value.visualLayout||!Array.isArray(value.visualPivots))throw invalid();
  const visual=freezeVisual(value.preview,value.visualLayout)!;
  const ids=new Set(visual.blocks.filter(b=>b.kind==='pivot'||b.kind==='pivotChart').map(b=>b.datasetGuid!));
  const pivots=freezePivots(value.visualPivots,ids);
  for(const block of visual.blocks){
   if(block.kind==='pivotChart'){
    const measure=pivots.find(p=>p.definition.datasetGuid===block.datasetGuid)?.definition.measures.find(m=>m.measureGuid===block.measureGuid);
    if(!measure||block.chartMode==='stacked'&&!stackable(measure))throw invalid();
   }
   if(block.kind==='rowExpressions'||block.kind==='datasetExpressions'){
    if(!result.expressions?.some(e=>e.datasetGuid===block.datasetGuid&&e.scope===(block.kind==='rowExpressions'?'row':'dataset')))throw invalid();
   }
  }
  result.visualLayout=visual;result.visualPivots=pivots;
 }
 return result;
}
