import type {PivotDefinition,PivotResult} from './independent-pivot';
import {stackable,VisualChartMode} from './independent-visual-layout';

export function pivotAxisLabel(key:(string|null)[],depth:number){
 return key.map(v=>v===null?'NULL':v===''?'متن خالی':v).join(' / ')+(key.length<depth?' (جمع گروه)':'');
}
export interface VisualChartSeries{label:string;values:(string|null)[]}
export interface VisualChartModel{
 title:string;mode:VisualChartMode;labels:string[];series:VisualChartSeries[];partial:boolean;sourceRows:number;
}
// Plot only leaf categories: including subtotal rows/columns would double count
// them. Bound canvas cardinality independently from the verified Pivot matrix.
export function visualChartModel(pivot:PivotResult,definition:PivotDefinition,measureGuid:string,mode:VisualChartMode):VisualChartModel{
 const i=definition.measures.findIndex(m=>m.measureGuid===measureGuid);
 if(i<0||pivot.datasetGuid!==definition.datasetGuid||pivot.measures[i]?.measureGuid!==measureGuid||
  (mode!=='grouped'&&mode!=='stacked')||mode==='stacked'&&!stackable(definition.measures[i]))throw new Error('invalid visual chart');
 const leaves=pivot.rows.filter(row=>row.key.length===definition.rowDimensions.length);
 const categories=pivot.columns.flatMap((key,index)=>key.length===definition.columnDimensions.length?[{key,index}]:[]);
 const rows=leaves.slice(0,8),columns=categories.slice(0,6);
 return {title:definition.measures[i].label,mode,labels:rows.map(r=>pivotAxisLabel(r.key,definition.rowDimensions.length)),
  series:columns.map(c=>({label:pivotAxisLabel(c.key,definition.columnDimensions.length),values:rows.map(r=>r.cells[c.index][i])})),
  partial:leaves.length>rows.length||categories.length>columns.length,sourceRows:pivot.sourceRows};
}
