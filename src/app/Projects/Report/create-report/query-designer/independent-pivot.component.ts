import {Component,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {IndependentReportService,IndependentReportPreview} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import {PivotDefinition,PivotMeasure,PivotOperation,PivotKey,PivotResult,pivotOperations,pivotField,numericPivotField,validatePivotDefinition,verifiedPivotResult} from './independent-pivot';

import {PivotFormula,PivotFormulaKind,formulaKinds,formulaBinary,newFormula,formulaSize,formulaLabel,freezeFormula} from './pivot-formula';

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
 open=false;datasetGuid:string|null=null;rows:number[]=[];columns:number[]=[];
 measures:PivotMeasure[]=[];rowSubtotals=false;columnSubtotals=false;
 result:PivotResult|null=null;busy=false;error='';
 readonly operations=pivotOperations;
 readonly formulaKinds=formulaKinds;
 private request?:Subscription;private epoch=0;
 constructor(private api:IndependentReportService){}
 get datasets(){return this.preview?.datasets.filter(d=>d.columns.length>=2)??[];}
 get dataset(){return this.datasets.find(d=>d.datasetGuid===this.datasetGuid);}
 ngOnChanges(changes:SimpleChanges){
  if(changes['preview']||changes['inputs']){this.invalidate();this.open=false;this.datasetGuid=null;this.reset();}
  else if(changes['disabled']&&this.disabled)this.invalidate();
 }
 ngOnDestroy(){this.invalidate();}
 private invalidate(){this.epoch++;this.request?.unsubscribe();this.request=undefined;this.result=null;this.error='';this.busy=false;}
 private reset(){this.rows=[];this.columns=[];this.measures=[];this.rowSubtotals=false;this.columnSubtotals=false;}
 toggle(){if(this.disabled)return;this.invalidate();this.open=!this.open;}
 chooseDataset(id:unknown){if(this.disabled||typeof id!=='string'||!this.datasets.some(d=>d.datasetGuid===id)||id===this.datasetGuid)return;
  this.invalidate();this.datasetGuid=id;this.reset();}
 axis(a:Axis){return a==='row'?this.rows:this.columns;}
 get axisOptions(){return (this.dataset?.columns??[]).filter(c=>!this.rows.includes(c.ordinal)&&!this.columns.includes(c.ordinal));}
 label(ordinal:number){return this.dataset?.columns.find(c=>c.ordinal===ordinal)?.label??'';}
 addAxis(a:Axis,ordinal:unknown){const list=this.axis(a);if(this.disabled||list.length>=4||!this.axisOptions.some(c=>c.ordinal===ordinal))return;this.invalidate();list.push(ordinal as number);}
 removeAxis(a:Axis,i:number){const list=this.axis(a);if(this.disabled||i<0||i>=list.length)return;this.invalidate();list.splice(i,1);}
 moveAxis(a:Axis,i:number,delta:number){const list=this.axis(a),j=i+delta;if(this.disabled||i<0||i>=list.length||j<0||j>=list.length)return;this.invalidate();[list[i],list[j]]=[list[j],list[i]];}
 setSubtotal(a:Axis,value:boolean){if(this.disabled)return;this.invalidate();if(a==='row')this.rowSubtotals=value;else this.columnSubtotals=value;}
 addMeasure(){if(this.disabled||!this.dataset||this.measures.length>=8)return;this.invalidate();this.measures.push({measureGuid:newGuid(),label:'تعداد ردیف',operation:'countRows',value:null});}
 updateLabel(m:PivotMeasure,value:string){if(this.disabled||!this.measures.includes(m))return;this.invalidate();m.label=value;}
 setOperation(m:PivotMeasure,op:PivotOperation){if(this.disabled||!this.measures.includes(m)||m.operation===op||!this.operations.some(o=>o.value===op))return;this.invalidate();m.operation=op;m.value=null;if(op==='formula')m.formula=newFormula('measure');else delete m.formula;}
 valueOptions(m:PivotMeasure){return (this.dataset?.columns??[]).filter(c=>m.operation==='count'||numericPivotField(pivotField(c)));}
 setValue(m:PivotMeasure,ordinal:unknown){if(this.disabled||!this.measures.includes(m)||(m.operation==='countRows'||m.operation==='formula'))return;const c=this.valueOptions(m).find(f=>f.ordinal===ordinal);if(!c)return;this.invalidate();m.value=pivotField(c);}
 get baseMeasures(){return this.measures.filter(m=>m.operation!=='formula');}
 formulaText(m:PivotMeasure){return formulaLabel(m.formula,id=>this.baseMeasures.find(b=>b.measureGuid===id)?.label??'');}
 formulaValid(m:PivotMeasure){try{freezeFormula(m.formula,new Set(this.baseMeasures.map(b=>b.measureGuid)));return true;}catch{return false;}}
 binary(node:PivotFormula){return formulaBinary(node.kind);}
 kindOptions(m:PivotMeasure,node:PivotFormula,depth:number){
  const canBranch=depth<8&&formulaSize(m.formula)-formulaSize(node)+3<=32;
  return this.formulaKinds.filter(k=>!formulaBinary(k.value)||canBranch||k.value===node.kind);
 }
 changeKind(m:PivotMeasure,node:PivotFormula,kind:PivotFormulaKind,depth:number){
  if(this.disabled||m.operation!=='formula'||node.kind===kind||!this.kindOptions(m,node,depth).some(k=>k.value===kind))return;
  const replacement=formulaBinary(node.kind)&&formulaBinary(kind)?{...node,kind}:newFormula(kind);
  this.replaceNode(m,node,replacement);
 }
 changeReference(m:PivotMeasure,node:PivotFormula,id:unknown){
  if(this.disabled||node.kind!=='measure'||typeof id!=='string'||!this.baseMeasures.some(b=>b.measureGuid===id))return;
  this.replaceNode(m,node,{kind:'measure',measureGuid:id});
 }
 changeConstant(m:PivotMeasure,node:PivotFormula,value:string){
  if(this.disabled||node.kind!=='constant'||typeof value!=='string'||value.length>30)return;
  this.replaceNode(m,node,{kind:'constant',constant:value});
 }
 private replaceNode(m:PivotMeasure,target:PivotFormula,replacement:PivotFormula){
  if(this.disabled||!this.measures.includes(m)||m.operation!=='formula'||!m.formula)return;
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
 removeMeasure(i:number){if(this.disabled||i<0||i>=this.measures.length)return;this.invalidate();this.measures.splice(i,1);}
 moveMeasure(i:number,delta:number){const j=i+delta;if(this.disabled||i<0||i>=this.measures.length||j<0||j>=this.measures.length)return;this.invalidate();[this.measures[i],this.measures[j]]=[this.measures[j],this.measures[i]];}
 private definition():PivotDefinition{
  const d=this.dataset;if(!d)throw new Error('مجموعه داده انتخاب نشده است.');
  const fields=(ordinals:number[])=>ordinals.map(n=>pivotField(d.columns.find(c=>c.ordinal===n)!));
  return validatePivotDefinition({contractVersion:2,datasetGuid:d.datasetGuid,rowDimensions:fields(this.rows),columnDimensions:fields(this.columns),
   measures:this.measures,rowSubtotals:this.rowSubtotals,columnSubtotals:this.columnSubtotals},d.columns);
 }
 get canPreview(){if(this.disabled||this.busy)return false;try{this.definition();return true;}catch{return false;}}
 generate(){
  if(!this.canPreview)return;
  this.invalidate();const epoch=this.epoch,definition=this.definition();this.busy=true;
  this.request=this.api.advancedPivotPreview(this.preview.guid,definition,structuredClone(this.inputs)).subscribe({
   next:value=>{if(epoch!==this.epoch)return;try{this.result=verifiedPivotResult(value,definition);}catch{this.error='ساختار پاسخ جدول متقاطع معتبر نیست.';}},
   error:()=>{if(epoch!==this.epoch)return;this.busy=false;this.error='پیش‌نمایش جدول متقاطع ناموفق بود؛ دسترسی، مقادیر و حجم داده را بررسی کنید.';},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 display(value:string|null){return value===null?'NULL':value===''?'متن خالی':value;}
 keyLabel(key:PivotKey,depth:number){return (key.length<depth?'جمع میانی: ':'')+key.map(v=>this.display(v)).join(' / ');}
}
