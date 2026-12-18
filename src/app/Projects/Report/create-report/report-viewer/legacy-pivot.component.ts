import {Component,Input,OnChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Subscription} from 'rxjs';
import {RuntimeValue} from '../filters/report-filter.service';
import {numericPivotField,pivotOperations,PivotDefinition,PivotResult,verifiedPivotResult} from '../query-designer/independent-pivot';
import type {TableLayoutField} from '../query-designer/report-table-layout';
import {LegacyPivotMeasure,LegacyPivotOperation,LegacyPivotRequest,PreviewColumn,ReportPreviewService} from './report-preview.service';

type Axis='row'|'column';
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
function newGuid(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}

// The existing matrix verifier validates totals, tuple keys, cardinality and response shape.
// Output IDs are resolved by the backend, not inferred from physical SQL aliases.
export function verifyLegacyPivot(result:PivotResult|undefined,reportId:string,request:LegacyPivotRequest):PivotResult{
 if(!result||!Array.isArray(result.measures)||result.measures.length!==request.measures.length)throw new Error('Invalid pivot');
 const projected=[...request.rowOutputGuids,...request.columnOutputGuids];
 for(const m of request.measures)if(m.valueOutputGuid&&!projected.includes(m.valueOutputGuid))projected.push(m.valueOutputGuid);
 const field=(id:string):TableLayoutField=>({ordinal:projected.indexOf(id)+1,sqlType:231,maxLength:0,precision:0,scale:0,nullable:true});
 const measures=request.measures.map((m,i)=>{
  const actual=result.measures[i],value=actual?.value;
  if(!actual||actual.measureGuid!==m.measureGuid||actual.label!==m.label.trim()||actual.operation!==m.operation||actual.formula!=null||
   (m.valueOutputGuid?(!value||value.ordinal!==field(m.valueOutputGuid).ordinal||
    (m.operation!=='count'&&!numericPivotField(value))):value!==null))throw new Error('Invalid measure');
  return {measureGuid:m.measureGuid,label:m.label.trim(),operation:m.operation,value:value??null};
 });
 const definition:PivotDefinition={contractVersion:2,datasetGuid:reportId.toLowerCase(),rowDimensions:request.rowOutputGuids.map(field),
  columnDimensions:request.columnOutputGuids.map(field),measures,rowSubtotals:request.rowSubtotals,columnSubtotals:request.columnSubtotals};
 return verifiedPivotResult(result,definition);
}

@Component({selector:'app-legacy-pivot',standalone:true,imports:[FormsModule,ButtonModule,DropdownComponent],
 templateUrl:'./legacy-pivot.component.html',styleUrl:'./legacy-pivot.component.scss'})
export class LegacyPivotComponent implements OnChanges,OnDestroy{
 @Input({required:true}) reportId='';
 @Input({required:true}) columns:PreviewColumn[]=[];
 @Input() filters:RuntimeValue[]=[];
 open=false;busy=false;error='';result:PivotResult|null=null;
 rows:string[]=[];cols:string[]=[];measures:LegacyPivotMeasure[]=[];
 rowSubtotals=false;columnSubtotals=false;
 readonly operations=pivotOperations.filter(o=>o.value!=='formula');
 private pending?:Subscription;
 constructor(private api:ReportPreviewService){}
 ngOnChanges(){this.invalidate();this.open=false;this.rows=[];this.cols=[];this.measures=[];this.rowSubtotals=false;this.columnSubtotals=false;}
 ngOnDestroy(){this.invalidate();}
 get fields(){const counts=new Map<string,number>();for(const c of this.columns)if(guid(c.outputGuid))counts.set(c.outputGuid,(counts.get(c.outputGuid)??0)+1);return this.columns.filter(c=>guid(c.outputGuid)&&counts.get(c.outputGuid)===1);}
 get axisOptions(){return this.fields.filter(c=>!this.rows.includes(c.outputGuid!)&&!this.cols.includes(c.outputGuid!));}
 get available(){return guid(this.reportId)&&this.fields.length>=2;}
 get canRun(){return this.available&&!this.busy&&this.rows.length>0&&this.cols.length>0&&this.measures.length>0&&
  this.measures.every(m=>m.label.trim()&&m.label.length<=256&&(m.operation==='countRows'?m.valueOutputGuid===null:
  this.valueOptions(m).some(c=>c.outputGuid===m.valueOutputGuid)));}
 private invalidate(){this.pending?.unsubscribe();this.pending=undefined;this.result=null;this.error='';this.busy=false;}
 toggle(){if(!this.available)return;this.invalidate();this.open=!this.open;if(this.open&&!this.measures.length)this.addMeasure();}
 axis(a:Axis){return a==='row'?this.rows:this.cols;}
 label(id:string){return this.fields.find(c=>c.outputGuid===id)?.persianName||'ستون خروجی';}
 addAxis(a:Axis,id:unknown){if(this.busy||!guid(id)||this.axis(a).length>=4||!this.axisOptions.some(c=>c.outputGuid===id))return;this.invalidate();this.axis(a).push(id);}
 removeAxis(a:Axis,index:number){if(this.busy)return;this.invalidate();this.axis(a).splice(index,1);}
 moveAxis(a:Axis,index:number,delta:number){const list=this.axis(a),next=index+delta;if(this.busy||next<0||next>=list.length)return;this.invalidate();[list[index],list[next]]=[list[next],list[index]];}
 addMeasure(){if(this.busy||this.measures.length>=8)return;this.invalidate();this.measures.push({measureGuid:newGuid(),label:'تعداد ردیف',operation:'countRows',valueOutputGuid:null});}
 removeMeasure(i:number){if(this.busy)return;this.invalidate();this.measures.splice(i,1);}
 changeLabel(m:LegacyPivotMeasure,label:string){if(this.busy)return;this.invalidate();m.label=label;}
 changeOperation(m:LegacyPivotMeasure,operation:LegacyPivotOperation){if(this.busy||!this.operations.some(o=>o.value===operation))return;this.invalidate();m.operation=operation;m.valueOutputGuid=null;m.label=this.operations.find(o=>o.value===operation)!.label;}
 valueOptions(m:LegacyPivotMeasure){return this.fields.filter(c=>m.operation==='count'||c.isNumeric===true);}
 changeValue(m:LegacyPivotMeasure,value:unknown){if(this.busy||!guid(value)||!this.valueOptions(m).some(c=>c.outputGuid===value))return;this.invalidate();m.valueOutputGuid=value;}
 changeSubtotals(a:Axis,value:boolean){if(this.busy)return;this.invalidate();if(a==='row')this.rowSubtotals=value;else this.columnSubtotals=value;}
 run(){
  if(!this.canRun)return;
  this.invalidate();this.busy=true;
  const request:LegacyPivotRequest=structuredClone({rowOutputGuids:this.rows,columnOutputGuids:this.cols,measures:this.measures.map(m=>({...m,label:m.label.trim()})),rowSubtotals:this.rowSubtotals,columnSubtotals:this.columnSubtotals});
  this.pending=this.api.pivot(this.reportId,structuredClone(this.filters),request).subscribe({
   next:data=>{this.busy=false;try{if(data.totalCount!==data.pivot?.sourceRows||data.data.length!==0)throw new Error('Invalid result');this.result=verifyLegacyPivot(data.pivot,this.reportId,request);}
    catch{this.error='پاسخ جدول متقاطع معتبر نیست.';}},
   error:()=>{this.busy=false;this.error='محاسبه جدول متقاطع ناموفق بود. فیلترها، نوع ستون‌ها و سقف ۱۰٬۰۰۰ ردیف را بررسی کنید.';}
  });
 }
 cancel(){this.invalidate();}
 key(values:(string|null)[]){return values.map(x=>x===null?'(خالی)':x===''?'(متن خالی)':x).join(' / ');}
}
