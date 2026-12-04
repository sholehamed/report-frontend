import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {FieldTransformation,expressionFunction,allowedFunctions,newTransformation,transformedType,normalizeTransformations,transformationLabel,expressionTypeLabel} from '../output-design/field-expression';

// A draft is independent of the saved rule or filter until the user applies it.
@Component({selector:'app-filter-expression',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,FormsModule,ButtonModule,DialogModule,InputTextModule],
 template:`
 <p-button size="small" icon="pi pi-sliders-h" [text]="!steps?.length" [label]="steps?.length?(steps?.length||0)+' تبدیل':'تبدیل مقدار'" [disabled]="disabled||(!steps?.length&&!available)" (onClick)="open()"/>
 @if(steps?.length){<small class="summary">@for(t of steps;track $index){<span>{{transformationLabel(t)}} @if(!$last){ · }</span>}</small>}
 <p-dialog header="تبدیل مقدار فیلتر" [(visible)]="visible" [modal]="true" [baseZIndex]="1400" appendTo="body" [style]="{width:'min(48rem,96vw)'}">
  <div class="editor" dir="rtl">
   <strong>{{label}}</strong>
   <p class="hint">تبدیل‌ها پیش از مقایسه اجرا می‌شوند. برای سال تاریخ شمسی متنی، استخراج ۴ کاراکتر اول و سپس تبدیل به عدد را انتخاب کنید. تغییر تبدیل ممکن است نیاز به تنظیم مجدد مقدار شرط یا گزینه‌های فیلتر داشته باشد.</p>
   @for(t of draft;track $index;let i=$index){
    <div class="step"><strong>مرحله {{i+1}}</strong>
     <app-dropdown [ValueMode]="true" [Options]="functionsAt(i) | dropdownOptions:'id':'{label}'" DataIdName="value" OptionName="label" [Data]="t.function" (DataValueChange)="change(i,$event)" AriaLabel="نوع تبدیل" [ReadOnly]="disabled"/>
     @if(expressionFunction(t.function);as f){@for(a of f.args;track a.key){<label>{{a.label}}<input pInputText [(ngModel)]="t.arguments[a.key]" [attr.inputmode]="a.kind==='position'?'numeric':'text'" maxlength="256"/></label>}}
     <div class="actions"><p-button icon="pi pi-arrow-up" size="small" [text]="true" ariaLabel="انتقال تبدیل به بالا" [disabled]="i===0" (onClick)="move(i,-1)"/><p-button icon="pi pi-arrow-down" size="small" [text]="true" ariaLabel="انتقال تبدیل به پایین" [disabled]="i===draft.length-1" (onClick)="move(i,1)"/><p-button icon="pi pi-trash" size="small" [text]="true" severity="danger" ariaLabel="حذف تبدیل" (onClick)="draft.splice(i,1)"/></div>
    </div>
   }
   <p-button label="افزودن تبدیل" icon="pi pi-plus" [outlined]="true" size="small" [disabled]="draft.length>=8||!functionsAt(draft.length).length" (onClick)="add()"/>
   <div class="result">نوع نتیجه: <strong>{{expressionTypeLabel(result)}}</strong></div>
   @if(result===null){<p class="error" role="alert">ترتیب یا پارامترهای تبدیل معتبر نیست.</p>}
   <div class="actions"><p-button label="اعمال تبدیل" icon="pi pi-check" [disabled]="result===null||disabled" (onClick)="apply()"/><p-button label="لغو" severity="secondary" [text]="true" (onClick)="visible=false"/></div>
  </div>
 </p-dialog>
 `,styles:[`
 :host{display:block;min-width:0}.summary{display:block;font-size:.73rem;color:var(--p-text-muted-color,#64748b);line-height:1.55;overflow-wrap:anywhere}.editor{display:grid;gap:.8rem}.step{display:flex;flex-wrap:wrap;align-items:end;gap:.55rem;border:1px solid var(--p-content-border-color,#d1d5db);border-radius:.5rem;padding:.7rem}.step>strong{flex:0 0 100%;font-size:.85rem;color:var(--p-primary-color,#0d9488)}.step app-dropdown{flex:1 1 190px;min-width:0}.step label{display:grid;gap:.3rem;flex:1 1 125px;min-width:0;font-size:.8rem}.step input{width:100%;min-width:0}.actions{display:flex;justify-content:flex-end;gap:.35rem;flex-wrap:wrap}.hint{font-size:.83rem;color:var(--p-text-muted-color,#64748b);line-height:1.8;margin:0}.result{border-inline-start:3px solid var(--p-primary-color,#0d9488);padding:.6rem;background:var(--p-content-hover-background,rgba(128,128,128,.08))}.error{color:var(--p-red-500,#dc2626)}
 `]})
export class FilterExpressionComponent{
 @Input() type='other';@Input() label='';@Input() steps:FieldTransformation[]|null|undefined;@Input() disabled=false;
 @Output() applied=new EventEmitter<FieldTransformation[]|null>();
 visible=false;draft:FieldTransformation[]=[];
 readonly expressionFunction=expressionFunction;readonly transformationLabel=transformationLabel;readonly expressionTypeLabel=expressionTypeLabel;
 get result(){return transformedType(this.type,this.draft);}
 get available(){return this.functionsAt(0).length>0;}
 functionsAt(i:number){const type=transformedType(this.type,this.draft.slice(0,i));return type?allowedFunctions(type):[];}
 open(){if(this.disabled)return;this.draft=structuredClone(this.steps??[]);this.visible=true;}
 add(){const first=this.functionsAt(this.draft.length)[0];if(first&&this.draft.length<8)this.draft.push(newTransformation(first.id));}
 change(i:number,id:string){if(this.functionsAt(i).some(f=>f.id===id))this.draft[i]=newTransformation(id);}
 move(i:number,delta:number){const j=i+delta;if(j<0||j>=this.draft.length)return;[this.draft[i],this.draft[j]]=[this.draft[j],this.draft[i]];}
 apply(){if(this.disabled||this.result===null)return;const next=this.draft.length?normalizeTransformations(this.draft):null;this.visible=false;if(JSON.stringify(next??[])!==JSON.stringify(this.steps??[]))this.applied.emit(next);}
}
