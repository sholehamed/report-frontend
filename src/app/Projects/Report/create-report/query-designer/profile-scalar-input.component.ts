import {Component,Input,Output,EventEmitter} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {InputTextModule} from 'primeng/inputtext';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {DateInputComponent} from '../../../../Shared/Components/date-input/date-input.component';
import {QueryParameterType} from './custom-query-draft';
import {ParameterOption} from './parameter-profile.service';
import jalaliMoment from 'moment-jalaali';

// Use the existing Persian date adapter. Format the selected calendar day without UTC conversion.
export function selectedIsoDate(value:unknown):string|null{
 if(value==null)return null;
 if(jalaliMoment.isMoment(value)){
  const day=value.clone().locale('en');
  return day.isValid()?day.format('YYYY-MM-DD'):null;
 }
 if(value instanceof Date&&!Number.isNaN(value.getTime())){
  return [String(value.getFullYear()).padStart(4,'0'),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-');
 }
 return null;
}
@Component({selector:'app-profile-scalar-input',standalone:true,imports:[FormsModule,InputTextModule,DropdownComponent,DateInputComponent],
 template:`
 @if(options){
  <app-dropdown [ValueMode]="true" [Options]="options" DataIdName="value" OptionName="label" [Data]="value" (DataValueChange)="emit($event)" [ReadOnly]="disabled" [AriaLabel]="label" Placeholder="انتخاب مقدار"/>
 }@else if(type==='boolean'){
  <app-dropdown [ValueMode]="true" [Options]="booleanOptions" DataIdName="value" OptionName="label" [Data]="value" (DataValueChange)="emit($event)" [ReadOnly]="disabled" [AriaLabel]="label" Placeholder="انتخاب مقدار"/>
 }@else if(type==='date'||type==='datetime'){
  <form class="scalar-date-form" (submit)="$event.preventDefault()">
   <app-date-input [Data]="datePart||null" [ReadOnly]="disabled" [Disabled]="disabled" [ShowLable]="false" [Label]="label" (DataValueChange)="dateChanged($event)"/>
   @if(type==='datetime'){
    <input pInputText type="time" step="1" [ngModel]="timePart" [ngModelOptions]="{standalone:true}" (ngModelChange)="timeChanged($event)" [disabled]="disabled||!datePart" aria-label="ساعت" dir="ltr"/>
   }
  </form>
 }@else{
  <input pInputText class="profile-scalar-text" [ngModel]="value??''" (ngModelChange)="emit($event)" [disabled]="disabled" [attr.aria-label]="label" [attr.dir]="type==='text'?'auto':'ltr'" [attr.inputmode]="type==='integer'?'numeric':type==='decimal'?'decimal':'text'" maxlength="4000"/>
 }
 `,styles:[`:host{display:block;min-width:0}.profile-scalar-text{width:100%}.scalar-date-form{display:grid;gap:.5rem}.scalar-date-form input{width:100%}`]})
export class ProfileScalarInputComponent{
 @Input() type:QueryParameterType='text';
 @Input() value:string|null=null;
 @Input() options:ParameterOption[]|null=null;
 @Input() disabled=false;
 @Input() label='مقدار';
 @Output() valueChange=new EventEmitter<string|null>();
 booleanOptions=[{value:'true',label:'بله'},{value:'false',label:'خیر'}];
 get datePart(){return this.value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]??'';}
 get timePart(){return this.value?.match(/T(\d{2}:\d{2}(?::\d{2})?)/)?.[1]??'00:00:00';}
 emit(v:string|null){if(!this.disabled)this.valueChange.emit(v);}
 dateChanged(v:unknown){
  const day=selectedIsoDate(v);
  this.emit(day&&this.type==='datetime'?day+'T'+this.fullTime(this.timePart):day);
 }
 private fullTime(t:string){return t.length===5?t+':00':t;}
 timeChanged(t:string){if(this.datePart&&/^\d{2}:\d{2}(:\d{2})?$/.test(t))this.emit(this.datePart+'T'+this.fullTime(t));}
}
