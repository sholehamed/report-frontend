import {Component,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {IndependentReportService,IndependentReportPreview,type PivotExportFormat} from './independent-report.service';
import {saveBlob} from '../export/report-export.service';
import type {ParameterInput} from './parameter-profile.service';
import {PivotDefinition,PivotMeasure,PivotOperation,PivotKey,PivotResult,pivotOperations,pivotField,numericPivotField,validatePivotDefinition,verifiedPivotResult,verifiedSavedPivot} from './independent-pivot';

import {PivotFormula,PivotFormulaKind,formulaKinds,formulaBinary,newFormula,formulaSize,formulaLabel,freezeFormula} from './pivot-formula';

import {PivotBaseline,normalizePivots,readPivotBaseline,samePivots} from './pivot-persistence';

function newGuid(){
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
type Axis='row'|'column';
@Component({selector:'app-independent-pivot',standalone:true,imports:[FormsModule,PanelModule,ButtonModule,InputTextModule,DropdownComponent,NgTemplateOutlet],
 templateUrl:'./independent-pivot.component.html',styleUrls:['./independent-pivot.component.scss']})
export class IndependentPivotComponent implements OnChanges,OnDestroy{
 @Input({required:true}) preview!:IndependentReportPreview;
 @Input({required:true}) inputs:ParameterInput[]=[];
 @Input() disabled=false;
 @Input() persistenceEnabled=false;
 @Input() exportEnabled=false;
 downloadBusy=false;downloadError='';downloadNotice='';
 private downloadRequest?:Subscription;private downloadEpoch=0;
 baseline:PivotBaseline|null=null;storageBusy=false;uncertain=false;storageError='';storageNotice='';confirmDelete=false;
 private storageRequest?:Subscription;private storageEpoch=0;
 get editLocked(){return this.disabled||this.storageBusy||this.uncertain;}
 open=false;datasetGuid:string|null=null;rows:number[]=[];columns:number[]=[];
 measures:PivotMeasure[]=[];rowSubtotals=false;columnSubtotals=false;
 result:PivotResult|null=null;resultMode:'draft'|'saved'|null=null;busy=false;error='';
 readonly operations=pivotOperations;
 readonly formulaKinds=formulaKinds;
 private request?:Subscription;private epoch=0;
 constructor(private api:IndependentReportService){}
 get datasets(){return this.preview?.datasets.filter(d=>d.columns.length>=2)??[];}
 get dataset(){return this.datasets.find(d=>d.datasetGuid===this.datasetGuid);}
 ngOnChanges(changes:SimpleChanges){
  if(changes['preview']||changes['inputs']||changes['persistenceEnabled']){this.invalidate();this.resetStorage();this.open=false;this.datasetGuid=null;this.reset();}
  else if(changes['disabled']&&this.disabled)this.invalidate();
  else if(changes['exportEnabled']&&!this.exportEnabled)this.cancelDownload();
 }
 ngOnDestroy(){this.invalidate();this.resetStorage();}
 private invalidate(){this.cancelDownload();this.epoch++;this.request?.unsubscribe();this.request=undefined;this.result=null;this.resultMode=null;this.error='';this.busy=false;}
 private reset(){this.rows=[];this.columns=[];this.measures=[];this.rowSubtotals=false;this.columnSubtotals=false;}
 toggle(){if(this.editLocked)return;this.invalidate();this.open=!this.open;}
 chooseDataset(id:unknown){if(this.editLocked||this.dirty||typeof id!=='string'||!this.datasets.some(d=>d.datasetGuid===id)||id===this.datasetGuid)return;
  this.invalidate();this.datasetGuid=id;this.restoreSelected();}
 axis(a:Axis){return a==='row'?this.rows:this.columns;}
 get axisOptions(){return (this.dataset?.columns??[]).filter(c=>!this.rows.includes(c.ordinal)&&!this.columns.includes(c.ordinal));}
 label(ordinal:number){return this.dataset?.columns.find(c=>c.ordinal===ordinal)?.label??'';}
 addAxis(a:Axis,ordinal:unknown){const list=this.axis(a);if(this.editLocked||list.length>=4||!this.axisOptions.some(c=>c.ordinal===ordinal))return;this.invalidate();list.push(ordinal as number);}
 removeAxis(a:Axis,i:number){const list=this.axis(a);if(this.editLocked||i<0||i>=list.length)return;this.invalidate();list.splice(i,1);}
 moveAxis(a:Axis,i:number,delta:number){const list=this.axis(a),j=i+delta;if(this.editLocked||i<0||i>=list.length||j<0||j>=list.length)return;this.invalidate();[list[i],list[j]]=[list[j],list[i]];}
 setSubtotal(a:Axis,value:boolean){if(this.editLocked)return;this.invalidate();if(a==='row')this.rowSubtotals=value;else this.columnSubtotals=value;}
 addMeasure(){if(this.editLocked||!this.dataset||this.measures.length>=8)return;this.invalidate();this.measures.push({measureGuid:newGuid(),label:'تعداد ردیف',operation:'countRows',value:null});}
 updateLabel(m:PivotMeasure,value:string){if(this.editLocked||!this.measures.includes(m))return;this.invalidate();m.label=value;}
 setOperation(m:PivotMeasure,op:PivotOperation){if(this.editLocked||!this.measures.includes(m)||m.operation===op||!this.operations.some(o=>o.value===op))return;this.invalidate();m.operation=op;m.value=null;if(op==='formula')m.formula=newFormula('measure');else delete m.formula;}
 valueOptions(m:PivotMeasure){return (this.dataset?.columns??[]).filter(c=>m.operation==='count'||numericPivotField(pivotField(c)));}
 setValue(m:PivotMeasure,ordinal:unknown){if(this.editLocked||!this.measures.includes(m)||(m.operation==='countRows'||m.operation==='formula'))return;const c=this.valueOptions(m).find(f=>f.ordinal===ordinal);if(!c)return;this.invalidate();m.value=pivotField(c);}
 get baseMeasures(){return this.measures.filter(m=>m.operation!=='formula');}
 formulaText(m:PivotMeasure){return formulaLabel(m.formula,id=>this.baseMeasures.find(b=>b.measureGuid===id)?.label??'');}
 formulaValid(m:PivotMeasure){try{freezeFormula(m.formula,new Set(this.baseMeasures.map(b=>b.measureGuid)));return true;}catch{return false;}}
 binary(node:PivotFormula){return formulaBinary(node.kind);}
 kindOptions(m:PivotMeasure,node:PivotFormula,depth:number){
  const canBranch=depth<8&&formulaSize(m.formula)-formulaSize(node)+3<=32;
  return this.formulaKinds.filter(k=>!formulaBinary(k.value)||canBranch||k.value===node.kind);
 }
 changeKind(m:PivotMeasure,node:PivotFormula,kind:PivotFormulaKind,depth:number){
  if(this.editLocked||m.operation!=='formula'||node.kind===kind||!this.kindOptions(m,node,depth).some(k=>k.value===kind))return;
  const replacement=formulaBinary(node.kind)&&formulaBinary(kind)?{...node,kind}:newFormula(kind);
  this.replaceNode(m,node,replacement);
 }
 changeReference(m:PivotMeasure,node:PivotFormula,id:unknown){
  if(this.editLocked||node.kind!=='measure'||typeof id!=='string'||!this.baseMeasures.some(b=>b.measureGuid===id))return;
  this.replaceNode(m,node,{kind:'measure',measureGuid:id});
 }
 changeConstant(m:PivotMeasure,node:PivotFormula,value:string){
  if(this.editLocked||node.kind!=='constant'||typeof value!=='string'||value.length>30)return;
  this.replaceNode(m,node,{kind:'constant',constant:value});
 }
 private replaceNode(m:PivotMeasure,target:PivotFormula,replacement:PivotFormula){
  if(this.editLocked||!this.measures.includes(m)||m.operation!=='formula'||!m.formula)return;
  let found=false;
  const visit=(node:PivotFormula):PivotFormula=>{
   if(node===target){found=true;return replacement;}
   if(!formulaBinary(node.kind))return node;
   return {...node,left:node.left?visit(node.left):null,right:node.right?visit(node.right):null};
  };
  const next=visit(m.formula);
  if(!found||formulaSize(next)>32)return;
  this.invalidate();m.formula=next;
 }
 removeMeasure(i:number){if(this.editLocked||i<0||i>=this.measures.length)return;this.invalidate();this.measures.splice(i,1);}
 moveMeasure(i:number,delta:number){const j=i+delta;if(this.editLocked||i<0||i>=this.measures.length||j<0||j>=this.measures.length)return;this.invalidate();[this.measures[i],this.measures[j]]=[this.measures[j],this.measures[i]];}
 private resetStorage(){
  this.storageEpoch++;this.storageRequest?.unsubscribe();this.storageRequest=undefined;
  this.baseline=null;this.storageBusy=false;this.uncertain=false;this.storageError='';this.storageNotice='';this.confirmDelete=false;
 }
 get savedPivot(){return this.baseline?.pivots.find(p=>p.datasetGuid===this.datasetGuid);}
 private restoreSelected(){
  this.reset();this.confirmDelete=false;const p=this.savedPivot;
  if(!p)return;
  this.rows=p.rowDimensions.map(f=>f.ordinal);this.columns=p.columnDimensions.map(f=>f.ordinal);
  this.measures=structuredClone(p.measures);this.rowSubtotals=p.rowSubtotals;this.columnSubtotals=p.columnSubtotals;
 }
 get dirty(){
  if(!this.persistenceEnabled||!this.baseline||!this.dataset)return false;
  const saved=this.savedPivot;
  if(!saved&&!this.rows.length&&!this.columns.length&&!this.measures.length&&!this.rowSubtotals&&!this.columnSubtotals)return false;
  try{return !saved||!samePivots([saved],normalizePivots(this.preview,[this.definition()]));}catch{return true;}
 }
 discardDraft(){if(this.editLocked||!this.baseline)return;this.invalidate();this.storageError='';this.storageNotice='';this.restoreSelected();}
 get canReload(){return this.persistenceEnabled&&!this.disabled&&!this.storageBusy;}
 reloadSaved(){
  if(!this.canReload)return;
  this.invalidate();this.storageEpoch++;this.storageRequest?.unsubscribe();
  const epoch=this.storageEpoch;this.storageBusy=true;this.storageError='';this.storageNotice='';this.confirmDelete=false;
  this.storageRequest=this.api.layoutOpen(this.preview.guid,structuredClone(this.inputs)).subscribe({
   next:value=>{
    if(epoch!==this.storageEpoch)return;
    try{
     this.baseline=readPivotBaseline(this.preview,value);
     if(!this.datasetGuid)this.datasetGuid=this.baseline.pivots[0]?.datasetGuid??null;
     this.restoreSelected();this.uncertain=false;this.storageNotice='طرح ذخیره‌شده بازخوانی شد.';
    }catch{this.storageError='ساختار طرح ذخیره‌شده معتبر نیست.';this.uncertain=true;}
   },
   error:()=>{if(epoch!==this.storageEpoch)return;this.storageBusy=false;this.storageError='بازخوانی طرح ناموفق بود.';this.uncertain=true;},
   complete:()=>{if(epoch===this.storageEpoch)this.storageBusy=false;}
  });
 }
 get canSave(){return this.persistenceEnabled&&!!this.baseline&&!this.editLocked&&this.dirty&&this.canPreview;}
 savePivot(){
  if(!this.canSave)return;
  const definition=normalizePivots(this.preview,[this.definition()])[0];
  const next=this.baseline!.pivots.map(p=>p.datasetGuid===definition.datasetGuid?definition:p);
  if(!next.some(p=>p.datasetGuid===definition.datasetGuid))next.push(definition);
  this.persist(next);
 }
 get canDelete(){return this.persistenceEnabled&&!this.editLocked&&!!this.savedPivot;}
 deletePivot(){if(!this.canDelete||!this.confirmDelete)return;this.persist(this.baseline!.pivots.filter(p=>p.datasetGuid!==this.datasetGuid));}
 private persist(pivots:PivotDefinition[]){
  const previous=this.baseline!.revisionGuid,expected=normalizePivots(this.preview,pivots);
  this.invalidate();this.storageEpoch++;this.storageRequest?.unsubscribe();
  const epoch=this.storageEpoch;this.storageBusy=true;this.uncertain=true;this.storageError='';this.storageNotice='';this.confirmDelete=false;
  this.storageRequest=this.api.pivotSave(this.preview.guid,previous,expected,structuredClone(this.inputs)).subscribe({
   next:value=>{
    if(epoch!==this.storageEpoch)return;
    try{
     const state=readPivotBaseline(this.preview,value);
     if(!state.revisionGuid||state.revisionGuid===previous||!samePivots(state.pivots,expected))throw new Error('Invalid save response');
     this.baseline=state;this.restoreSelected();this.uncertain=false;this.storageNotice='طرح جدول متقاطع ذخیره شد.';
    }catch{this.storageError='نتیجه ذخیره قطعی نیست؛ پیش از ارسال مجدد طرح را بازخوانی کنید.';}
   },
   error:()=>{if(epoch!==this.storageEpoch)return;this.storageBusy=false;this.storageError='ذخیره ناموفق یا نامشخص است؛ پیش از ارسال مجدد طرح را بازخوانی کنید.';},
   complete:()=>{if(epoch===this.storageEpoch)this.storageBusy=false;}
  });
 }
 private definition():PivotDefinition{
  const d=this.dataset;if(!d)throw new Error('مجموعه داده انتخاب نشده است.');
  const fields=(ordinals:number[])=>ordinals.map(n=>pivotField(d.columns.find(c=>c.ordinal===n)!));
  return validatePivotDefinition({contractVersion:2,datasetGuid:d.datasetGuid,rowDimensions:fields(this.rows),columnDimensions:fields(this.columns),
   measures:this.measures,rowSubtotals:this.rowSubtotals,columnSubtotals:this.columnSubtotals},d.columns);
 }
 get canPreview(){if(this.editLocked||this.busy)return false;try{this.definition();return true;}catch{return false;}}
 generate(){
  if(!this.canPreview)return;
  this.invalidate();const epoch=this.epoch,definition=this.definition();this.busy=true;
  this.request=this.api.advancedPivotPreview(this.preview.guid,definition,structuredClone(this.inputs)).subscribe({
   next:value=>{if(epoch!==this.epoch)return;try{this.result=verifiedPivotResult(value,definition);this.resultMode='draft';}catch{this.error='ساختار پاسخ جدول متقاطع معتبر نیست.';}},
   error:()=>{if(epoch!==this.epoch)return;this.busy=false;this.error='پیش‌نمایش جدول متقاطع ناموفق بود؛ دسترسی، مقادیر و حجم داده را بررسی کنید.';},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 get canExecuteSaved(){return this.persistenceEnabled&&!this.editLocked&&!this.busy&&!this.dirty&&!!this.savedPivot&&!!this.baseline?.revisionGuid;}
 executeSaved(){
  if(!this.canExecuteSaved)return;
  const reportGuid=this.preview.guid,revision=this.baseline!.revisionGuid!,definition=structuredClone(this.savedPivot!);
  this.invalidate();const epoch=this.epoch;this.busy=true;
  this.request=this.api.savedPivotPreview(reportGuid,revision,definition.datasetGuid,structuredClone(this.inputs)).subscribe({
   next:value=>{if(epoch!==this.epoch)return;try{this.result=verifiedSavedPivot(value,reportGuid,revision,definition);this.resultMode='saved';}
    catch{this.error='پاسخ اجرای نسخه ذخیره‌شده معتبر نیست؛ طرح را بازخوانی کنید.';}},
   error:()=>{if(epoch!==this.epoch)return;this.busy=false;this.error='اجرای طرح ذخیره‌شده ناموفق بود؛ نسخه، دسترسی و مقادیر را بررسی و طرح را بازخوانی کنید.';},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 get canDownload(){return this.exportEnabled&&this.open&&this.canExecuteSaved&&!this.downloadBusy&&
  this.resultMode==='saved'&&this.result?.datasetGuid===this.datasetGuid;}
 private cancelDownload(){
  this.downloadEpoch++;this.downloadRequest?.unsubscribe();this.downloadRequest=undefined;
  this.downloadBusy=false;this.downloadError='';this.downloadNotice='';
 }
 download(format:PivotExportFormat){
  if(!this.canDownload||!['csv','xlsx','pdf'].includes(format))return;
  this.cancelDownload();const epoch=this.downloadEpoch,report=this.preview.guid,revision=this.baseline!.revisionGuid!,
   dataset=this.datasetGuid!,inputs=structuredClone(this.inputs);
  this.downloadBusy=true;
  const fail=(reason?:unknown)=>{if(epoch!==this.downloadEpoch)return;this.downloadBusy=false;
   this.downloadError=(reason as {status?:number}|null)?.status===503?'سرویس خروجی Pivot هنوز به Identity معتبر سرور متصل نیست.':'دریافت خروجی ناموفق بود؛ نسخه ذخیره‌شده، دسترسی و تنظیمات چاپ را بررسی کنید.';};
  try{
   this.downloadRequest=this.api.pivotDownload(report,revision,dataset,format,inputs).subscribe({
    next:file=>{
     if(epoch!==this.downloadEpoch)return;
     // Even a late response must not trigger a download for a changed context.
     if(!this.exportEnabled||!this.open||this.disabled||this.dirty||this.uncertain||this.storageBusy||
      this.resultMode!=='saved'||this.preview.guid!==report||this.baseline?.revisionGuid!==revision||
      this.datasetGuid!==dataset||JSON.stringify(this.inputs)!==JSON.stringify(inputs)){this.cancelDownload();return;}
     try{saveBlob(file.blob,file.name);this.downloadNotice='فایل خروجی برای دریافت آماده شد.';}catch{fail();}
    },
    error:fail,complete:()=>{if(epoch===this.downloadEpoch)this.downloadBusy=false;}
   });
  }catch{fail();}
 }
 display(value:string|null){return value===null?'NULL':value===''?'متن خالی':value;}
 keyLabel(key:PivotKey,depth:number){return (key.length<depth?'جمع میانی: ':'')+key.map(v=>this.display(v)).join(' / ');}
}
