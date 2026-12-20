import {Component,Input,Output,EventEmitter,OnChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Subscription} from 'rxjs';
import {ReportExportService,ExportFormat,attachmentName,safeName,saveBlob} from '../export/report-export.service';
import {renderReportPdf} from '../export/report-pdf';
import {pivotAxisSpans,pivotHeaderRows} from '../query-designer/pivot-presentation';
import {RuntimeValue} from '../filters/report-filter.service';
import {numericPivotField,pivotOperations,PivotDefinition,PivotResult,verifiedPivotResult} from '../query-designer/independent-pivot';
import type {TableLayoutField} from '../query-designer/report-table-layout';
import {LegacyPivotMeasure,LegacyPivotOperation,LegacyPivotRequest,PreviewColumn,ReportPreviewService} from './report-preview.service';

type Axis='row'|'column';
const revisionValid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/i.test(v);
const canonical=(p:LegacyPivotRequest|null)=>p&&({
 rowOutputGuids:p.rowOutputGuids,columnOutputGuids:p.columnOutputGuids,
 measures:p.measures.map(m=>({measureGuid:m.measureGuid,label:m.label.trim(),operation:m.operation,valueOutputGuid:m.valueOutputGuid??null})),
 rowSubtotals:p.rowSubtotals,columnSubtotals:p.columnSubtotals});
const same=(a:LegacyPivotRequest|null,b:LegacyPivotRequest|null)=>{try{return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}catch{return false;}};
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
 return verifiedPivotResult(result,definition,2_147_483_647);
}

@Component({selector:'app-legacy-pivot',standalone:true,imports:[FormsModule,ButtonModule,DropdownComponent],
 templateUrl:'./legacy-pivot.component.html',styleUrl:'./legacy-pivot.component.scss'})
export class LegacyPivotComponent implements OnChanges,OnDestroy{
 @Input({required:true}) reportId='';
 @Input({required:true}) columns:PreviewColumn[]=[];
 @Input() filters:RuntimeValue[]=[];
 @Input() savedPivot:LegacyPivotRequest|null=null;
 @Input() pivotRevision:string|null=null;
 @Input() allowSave=false;
 @Input() showExports=true;
 @Input() primaryResult:PivotResult|null=null;
 @Input() startEditing=false;
 @Input() configured=false;
 @Output() savedChange=new EventEmitter<void>();
 @Output() editingChange=new EventEmitter<boolean>();
 open=false;busy=false;error='';result:PivotResult|null=null;
 rows:string[]=[];cols:string[]=[];measures:LegacyPivotMeasure[]=[];
 rowSubtotals=false;columnSubtotals=false;
 readonly operations=pivotOperations.filter(o=>o.value!=='formula');
 private pending?:Subscription;
 private abort?:AbortController;
 private epoch=0;
 baseline:LegacyPivotRequest|null=null;revision:string|null=null;notice='';confirmRemove=false;
 constructor(private api:ReportPreviewService,private exports?:ReportExportService){}
 ngOnChanges(){
  this.invalidate();this.open=false;this.notice='';this.confirmRemove=false;
  this.revision=revisionValid(this.pivotRevision)?this.pivotRevision:null;
  this.baseline=this.validSaved(this.savedPivot)?structuredClone(canonical(this.savedPivot)):null;
  this.restore();
  if(this.primaryResult&&this.baseline){
   try{this.result=verifyLegacyPivot(this.primaryResult,this.reportId,this.baseline);}
   catch{this.error='پاسخ جدول متقاطع معتبر نیست.';}
  }
  if(this.startEditing){this.open=true;if(!this.measures.length)this.addMeasure();}
 }
 ngOnDestroy(){this.invalidate();}
 get fields(){const counts=new Map<string,number>();for(const c of this.columns)if(guid(c.outputGuid))counts.set(c.outputGuid,(counts.get(c.outputGuid)??0)+1);return this.columns.filter(c=>guid(c.outputGuid)&&counts.get(c.outputGuid)===1);}
 get axisOptions(){return this.fields.filter(c=>!this.rows.includes(c.outputGuid!)&&!this.cols.includes(c.outputGuid!));}
 get available(){return guid(this.reportId)&&this.fields.length>=2;}
 get canRun(){return this.available&&!this.busy&&this.rows.length>0&&this.cols.length>0&&this.measures.length>0&&
  this.measures.every(m=>m.label.trim()&&m.label.length<=256&&(m.operation==='countRows'?m.valueOutputGuid===null:
  this.valueOptions(m).some(c=>c.outputGuid===m.valueOutputGuid)));}
 private invalidate(){this.epoch++;this.pending?.unsubscribe();this.pending=undefined;this.abort?.abort();this.abort=undefined;this.result=null;this.error='';this.notice='';this.confirmRemove=false;this.busy=false;}
 private definition():LegacyPivotRequest{return structuredClone({rowOutputGuids:this.rows,columnOutputGuids:this.cols,measures:this.measures.map(m=>({...m,label:m.label.trim()})),rowSubtotals:this.rowSubtotals,columnSubtotals:this.columnSubtotals});}
 private validSaved(p:LegacyPivotRequest|null):p is LegacyPivotRequest{
  if(!p||!Array.isArray(p.rowOutputGuids)||!Array.isArray(p.columnOutputGuids)||!Array.isArray(p.measures)||
   p.rowOutputGuids.length<1||p.rowOutputGuids.length>4||p.columnOutputGuids.length<1||p.columnOutputGuids.length>4||
   p.measures.length<1||p.measures.length>8||typeof p.rowSubtotals!=='boolean'||typeof p.columnSubtotals!=='boolean')return false;
  const axes=[...p.rowOutputGuids,...p.columnOutputGuids];
  return new Set(axes).size===axes.length&&axes.every(id=>this.fields.some(c=>c.outputGuid===id))&&
   new Set(p.measures.map(m=>m?.measureGuid)).size===p.measures.length&&p.measures.every(m=>m&&guid(m.measureGuid)&&
    typeof m.label==='string'&&!!m.label.trim()&&m.label.length<=256&&this.operations.some(o=>o.value===m.operation)&&
    (m.operation==='countRows'?m.valueOutputGuid==null:this.valueOptions(m).some(c=>c.outputGuid===m.valueOutputGuid)));
 }
 private restore(){
  const p=this.baseline;
  this.rows=p?[...p.rowOutputGuids]:[];this.cols=p?[...p.columnOutputGuids]:[];
  this.measures=p?structuredClone(p.measures):[];this.rowSubtotals=p?.rowSubtotals??false;this.columnSubtotals=p?.columnSubtotals??false;
 }
 get savedCurrent(){return !!this.baseline&&same(this.baseline,this.definition());}
 get canSave(){return this.allowSave&&revisionValid(this.revision)&&this.canRun&&!!this.result&&!this.savedCurrent;}
 get canDownload(){return this.showExports&&!!this.exports&&!this.busy&&!!this.result&&this.savedCurrent&&revisionValid(this.revision);}
 resetSaved(){if(this.busy||!this.baseline)return;this.invalidate();this.restore();}
 saveDefinition(remove=false){
  if(this.busy||!revisionValid(this.revision)||!this.allowSave||
     (remove?(!(this.baseline||this.configured)||!this.confirmRemove):!this.canSave))return;
  const definition=remove?null:this.definition(),revision=this.revision;
  this.invalidate();this.busy=true;
  this.pending=this.api.savePivot(this.reportId,revision,definition,structuredClone(this.filters)).subscribe({
   next:data=>{
    this.busy=false;
    if(!revisionValid(data?.revision)||!same(data.savedPivot??null,definition)){this.revision=null;this.error='پاسخ ذخیره معتبر نیست؛ گزارش را بازخوانی کنید.';return;}
    this.revision=data.revision;this.baseline=definition;this.restore();
    this.notice=remove?'خروجی گزارش جدولی شد.':'خروجی Pivot گزارش ذخیره شد.';this.savedChange.emit();
   },
   error:()=>{this.busy=false;this.revision=null;this.error='ذخیره طرح ناموفق بود؛ برای بازخوانی نسخه جاری گزارش را دوباره اجرا کنید.';}
  });
 }
 download(format:ExportFormat){
  const revision=this.revision,exports=this.exports;
  if(!this.canDownload||!revisionValid(revision)||!exports)return;
  // Do not clear the currently displayed matrix during download.
  const snapshot=structuredClone(this.filters),epoch=++this.epoch,abort=new AbortController();
  this.abort=abort;this.busy=true;this.error='';this.notice='';
  const finish=(blob:Blob,name:string)=>{if(epoch!==this.epoch)return;saveBlob(blob,name);this.busy=false;this.notice='فایل جدول متقاطع آماده شد.';};
  const fail=()=>{if(epoch!==this.epoch)return;this.busy=false;this.error='دریافت خروجی جدول متقاطع ناموفق بود؛ گزارش را بازخوانی یا فیلترها را محدود کنید.';};
  if(format==='pdf')this.pending=exports.pdf(this.reportId,snapshot,revision).subscribe({
   next:data=>{void renderReportPdf(data,abort.signal).then(blob=>finish(blob,safeName(data.title,'pdf'))).catch(fail);},error:fail});
  else this.pending=exports.file(this.reportId,format,snapshot,revision).subscribe({
   next:r=>{try{if(!r.body?.size||!(format==='csv'?r.body.type.includes('csv'):r.body.type.includes('spreadsheetml')))throw new Error('Invalid file');
    finish(r.body,attachmentName(r.headers.get('Content-Disposition'),'pivot-'+this.reportId,format));}catch{fail();}},error:fail});
 }
 toggle(){if(!this.available||this.busy)return;
  const opening=!this.open;this.invalidate();this.open=opening;
  if(opening&&!this.measures.length)this.addMeasure();
  if(!opening&&this.primaryResult&&this.baseline){this.restore();try{this.result=verifyLegacyPivot(this.primaryResult,this.reportId,this.baseline);}catch{this.error='پاسخ جدول متقاطع معتبر نیست.';}}
  this.editingChange.emit(this.open);
 }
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
  const request=this.definition(),filters=structuredClone(this.filters),revision=this.revision;
  const saved=this.savedCurrent&&revisionValid(revision);
  this.pending=(saved?this.api.runSavedPivot(this.reportId,filters,revision!):this.api.pivot(this.reportId,filters,request)).subscribe({
   next:data=>{this.busy=false;try{if(data.totalCount!==data.pivot?.sourceRows||data.data.length!==0||(saved&&data.pivotRevision!==revision))throw new Error('Invalid result');this.result=verifyLegacyPivot(data.pivot,this.reportId,request);}
    catch{this.error='پاسخ جدول متقاطع معتبر نیست.';}},
   error:err=>{this.busy=false;const detail=err?.error?.detail;this.error=[
    'زمان محاسبه جدول متقاطع بیش از حد مجاز بود؛ فیلتر گزارش را محدود کنید.',
    'ساختار یا حجم جدول متقاطع چندمحوره معتبر نیست.',
    'تعداد ردیف‌ها از ظرفیت نمایش گزارش بیشتر است.'
   ].includes(detail)?detail:'محاسبه جدول متقاطع ناموفق بود. فیلترها، نوع ستون‌ها و تعداد مقادیر متمایز محورهای گزارش را بررسی کنید.';}
  });
 }
 cancel(){this.invalidate();}
 get groupedRows(){
  const rows=this.result?.rows??[],spans=pivotAxisSpans(rows.map(r=>r.key),this.rows.length);
  return rows.map((row,i)=>({row,spans:spans[i]}));
 }
 get groupedHeaders(){
  return this.result?pivotHeaderRows([...this.result.columns,null],this.cols.length,this.result.measures.map(m=>m.label)):[];
 }
 key(values:(string|null)[]){return values.map(x=>this.keyValue(x)).join(' / ');}
 keyValue(value:string|null){return value===null?'بدون مقدار':value===''?'(متن خالی)':value;}
}
