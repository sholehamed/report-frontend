import {Component,EventEmitter,Input,Output} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {InputTextModule} from 'primeng/inputtext';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {FilterExpressionComponent} from '../filters/filter-expression.component';
import {changeFormulaKindDraft,conditionalFormula,formulaKinds,type FormulaKind,type ReportFormula,type SourceField} from './output-design.service';

// The ordinary and analytical report designers use the same field-based formula controls.
@Component({selector:'app-report-formula-operands',standalone:true,
 imports:[FormsModule,InputTextModule,DropdownComponent,DropdownOptionsPipe,FilterExpressionComponent],
 template:`
 <div class="formula-operands" dir="rtl">
  <label>نوع محاسبه<app-dropdown [ValueMode]="true" [Options]="kinds | dropdownOptions:'value':'{label}'" DataIdName="value" OptionName="label" [Data]="formula.kind" (DataValueChange)="changeKind($event)" [ReadOnly]="!editable" AriaLabel="نوع محاسبه"/></label>
  <small>{{description}}</small>
  <label>فیلد مبنا<app-dropdown [ValueMode]="true" [Options]="fields | dropdownOptions:'guid':'{sourceName} — {name}':[{value:'',label:'انتخاب فیلد'}]" DataIdName="value" OptionName="label" [Data]="primary" (DataValueChange)="changePrimary($event)" [ReadOnly]="!editable" AriaLabel="فیلد مبنا" Placeholder="انتخاب فیلد"/></label>
  @if(allowTransformations){
   <app-filter-expression [type]="field(primary)?.fieldType??'other'" [label]="field(primary)?.name??''" [steps]="formula.primaryTransformations" [disabled]="!editable||!primary" (applied)="update({primaryTransformations:$event})"/>
  }
  @if(!conditional(formula.kind)){
   <label>فیلد دوم<app-dropdown [ValueMode]="true" [Options]="fields | dropdownOptions:'guid':'{sourceName} — {name}':[{value:null,label:'انتخاب فیلد'}]" DataIdName="value" OptionName="label" [Data]="formula.otherFieldGuid" (DataValueChange)="changeOther($event)" [ReadOnly]="!editable" AriaLabel="فیلد دوم" Placeholder="انتخاب فیلد"/></label>
   @if(allowTransformations){
    <app-filter-expression [type]="field(formula.otherFieldGuid??'')?.fieldType??'other'" [label]="field(formula.otherFieldGuid??'')?.name??''" [steps]="formula.otherTransformations" [disabled]="!editable||!formula.otherFieldGuid" (applied)="update({otherTransformations:$event})"/>
   }
   @if(formula.kind==='concat'){
    <label>جداکننده<input pInputText [ngModel]="formula.separator??' '" (ngModelChange)="update({separator:$event})" [readonly]="!editable" maxlength="256" placeholder="یک فاصله"/></label>
    <small>هر دو فیلد باید متنی باشند. اگر یکی NULL باشد، نتیجه NULL است. برای اتصال بدون فاصله جداکننده را خالی بگذارید.</small>
   }@else if(formula.kind==='divide'||formula.kind==='ratio'||formula.kind==='percentRatio'){
    <small>در صورت صفر بودن مخرج، نتیجه بدون مقدار است.</small>
   }
  }
 </div>`,
 styles:[`:host{display:block;min-width:0}.formula-operands{display:grid;gap:.7rem}.formula-operands label{display:grid;gap:.35rem}.formula-operands small{color:var(--p-text-muted-color,#64748b)}input{min-width:0;max-width:100%}`]})
export class FormulaOperandsComponent{
 @Input({required:true}) fields:SourceField[]=[];
 @Input({required:true}) primary='';
 @Input({required:true}) formula!:ReportFormula;
 @Input() editable=true;
 @Input() allowTransformations=true;
 @Input() supportedKinds:readonly FormulaKind[]|null=null;
 @Output() primaryChange=new EventEmitter<string>();
 @Output() formulaChange=new EventEmitter<ReportFormula>();
 readonly conditional=conditionalFormula;
 get kinds(){return this.supportedKinds?formulaKinds.filter(k=>this.supportedKinds!.includes(k.value)):formulaKinds;}
 get description(){return formulaKinds.find(k=>k.value===this.formula.kind)?.description??'';}
 field(id:string){return this.fields.find(f=>f.guid===id);}
 update(patch:Partial<ReportFormula>){if(this.editable)this.formulaChange.emit({...this.formula,...patch});}
 changeKind(kind:FormulaKind){
  if(!this.editable||!this.kinds.some(k=>k.value===kind))return;
  const next=changeFormulaKindDraft(this.formula,kind);
  if(!this.field(this.primary)){
   next.primaryTransformations=null;
   this.primaryChange.emit(this.fields[0]?.guid??'');
  }
  this.formulaChange.emit(next);
 }
 changePrimary(id:string){
  if(!this.editable||id!==''&&!this.field(id))return;
  this.primaryChange.emit(id);this.update({primaryTransformations:null});
 }
 changeOther(id:string|null){
  if(!this.editable||id!==null&&!this.field(id))return;
  this.update({otherFieldGuid:id,otherTransformations:null});
 }
}
