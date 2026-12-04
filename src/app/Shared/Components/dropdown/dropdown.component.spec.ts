/// <reference types="jasmine" />
import {Component,ViewChild} from '@angular/core';
import {TestBed,ComponentFixture} from '@angular/core/testing';
import {FormsModule,NgForm,NgModel} from '@angular/forms';
import {By} from '@angular/platform-browser';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {DropdownComponent} from './dropdown.component';
import {DropdownOptionsPipe} from './dropdown-options.pipe';

@Component({standalone:true,imports:[DropdownComponent],template:
 '<app-dropdown [ValueMode]="true" [Data]="value" [Options]="options" DataIdName="value" OptionName="label" [ReadOnly]="disabled" [Loading]="loading" [ShowClear]="clear" (DataValueChange)="accept($event)" (DataChange)="items.push($event)"/>'})
class Host{
 value:any=null;options:any[]=[];disabled=false;loading=false;clear=false;
 events:any[]=[];items:any[]=[];
 accept(value:any){this.events.push(value);this.value=value;}
}
@Component({standalone:true,imports:[FormsModule,DropdownComponent],template:
 '<form #form="ngForm"><app-dropdown [ValueMode]="true" [Standalone]="false" ControlName="category" [Required]="true" [Options]="options" [Data]="value" (DataValueChange)="value=$event"/></form>'})
class FormHost{
 @ViewChild('form') form!:NgForm;
 value:any=null;options=[{guid:'a',name:'A'}];
}
@Component({standalone:true,imports:[FormsModule,DropdownComponent],template:
 '<form #form="ngForm"><app-dropdown [OptionsUrl]="\'https://example.test/options\'" [Data]="value" [Required]="true" (DataValueChange)="value=$event"/></form>'})
class LegacyHost{
 @ViewChild('form') form!:NgForm;
 value='a';
}
describe('RPT-26 shared dropdown controlled mode',()=>{
 beforeEach(()=>TestBed.configureTestingModule({imports:[Host,FormHost,LegacyHost],providers:[provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations()]}));
 async function render<T>(f:ComponentFixture<T>){f.detectChanges(false);await f.whenStable();f.detectChanges(false);}
 function dropdown(f:ComponentFixture<any>):DropdownComponent{return f.debugElement.query(By.directive(DropdownComponent)).componentInstance;}
 function model(f:ComponentFixture<any>):NgModel{return f.debugElement.query(By.directive(NgModel)).injector.get(NgModel);}
 it('retains typed values and emits the associated object without requiring a parent form',async()=>{
  const f=TestBed.createComponent(Host),h=f.componentInstance;
  h.options=[{value:false,label:'False'},{value:true,label:'True'},{value:0,label:'Zero'},{value:'0',label:'Text zero'},{value:'',label:'All'},{value:null,label:'None'}];
  await render(f);
  for(const v of [false,true,0,'0','',null]){model(f).control.setValue(v);await render(f);expect(h.value).toBe(v);expect(model(f).control.value).toBe(v);}
  expect(h.events).toEqual([false,true,0,'0','',null]);
  expect(h.items.map(x=>x.value)).toEqual(h.events);
 });
 it('opens the actual PrimeNG overlay and selects a typed value',async()=>{
  const f=TestBed.createComponent(Host),h=f.componentInstance;
  h.options=[{value:false,label:'False option'},{value:true,label:'True option'}];await render(f);
  const trigger=f.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
  expect(trigger).not.toBeNull();trigger.click();await render(f);
  const option=Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(el=>el.textContent?.includes('False option'));
  expect(option).toBeDefined();option?.click();await render(f);
  expect(h.value).toBeFalse();expect(h.events).toEqual([false]);
 });
 it('keeps the selected label and arrow in one horizontal row in a narrow RTL grid',async()=>{
  const f=TestBed.createComponent(Host),h=f.componentInstance;
  h.options=[{value:'a',label:'پرسنل — نام خانوادگی'},{value:'b',label:'مقدار اصلی'}];
  h.value='a';
  (f.nativeElement as HTMLElement).style.cssText='display:block;width:180px;direction:rtl';
  await render(f);
  const control=f.nativeElement.querySelector('p-dropdown') as HTMLElement;
  const label=control.querySelector('.p-select-label, .p-dropdown-label') as HTMLElement;
  const arrow=control.querySelector('.p-select-dropdown, .p-dropdown-trigger') as HTMLElement;
  expect(label).not.toBeNull();expect(arrow).not.toBeNull();
  expect(getComputedStyle(control).display).toBe('flex');
  expect(getComputedStyle(label).whiteSpace).toBe('nowrap');
  expect(getComputedStyle(label).textOverflow).toBe('ellipsis');
  const bounds=control.getBoundingClientRect(), l=label.getBoundingClientRect(), a=arrow.getBoundingClientRect();
  expect(l.width).toBeGreaterThan(40);
  expect(Math.abs((l.top+l.bottom)/2-(a.top+a.bottom)/2)).toBeLessThan(3);
  expect(l.left).toBeGreaterThanOrEqual(bounds.left-1);
  expect(a.left).toBeGreaterThanOrEqual(bounds.left-1);
  expect(l.right).toBeLessThanOrEqual(bounds.right+1);
  expect(a.right).toBeLessThanOrEqual(bounds.right+1);
  expect(h.value).toBe('a');expect(h.events).toEqual([]);
 });
 it('does not emit on asynchronous option refresh or external model reset',async()=>{
  const f=TestBed.createComponent(Host),h=f.componentInstance;
  h.value='a';await render(f);
  h.options=[{value:'a',label:'A'},{value:'b',label:'B'}];await render(f);
  expect(model(f).control.value).toBe('a');
  h.value='b';await render(f);expect(model(f).control.value).toBe('b');
  h.options=[];await render(f);expect(h.value).toBe('b');expect(h.events).toEqual([]);
  h.value=null;await render(f);expect(h.events).toEqual([]);
 });
 it('rejects disabled and unknown options, loading and readonly changes; supports clear',async()=>{
  const f=TestBed.createComponent(Host),h=f.componentInstance;
  h.options=[{value:'a',label:'A'},{value:'b',label:'B',disabled:true}];await render(f);
  dropdown(f).valueChanged('b');dropdown(f).valueChanged('unknown');expect(h.events).toEqual([]);
  h.disabled=true;await render(f);dropdown(f).valueChanged('a');expect(h.events).toEqual([]);
  h.disabled=false;h.loading=true;await render(f);dropdown(f).valueChanged('a');expect(h.events).toEqual([]);
  h.loading=false;h.clear=true;await render(f);dropdown(f).valueChanged('a');dropdown(f).valueChanged(null);
  expect(h.events).toEqual(['a',null]);
 });
 it('keeps required controls registered in existing template-driven forms',async()=>{
  const f=TestBed.createComponent(FormHost);await render(f);
  expect(f.componentInstance.form.controls['category']).toBeDefined();
  expect(f.componentInstance.form.valid).toBeFalse();
  model(f).control.setValue('a');await render(f);
  expect(f.componentInstance.value).toBe('a');expect(f.componentInstance.form.valid).toBeTrue();
 });
 it('retains the existing API-backed object selection behavior in legacy forms',async()=>{
  const f=TestBed.createComponent(LegacyHost);f.detectChanges(false);
  TestBed.inject(HttpTestingController).expectOne('https://example.test/options').flush([{guid:'a',name:'A'},{guid:'b',name:'B'}]);
  await render(f);expect(dropdown(f).SelectedData.guid).toBe('a');
  dropdown(f).ngModelChange({guid:'b',name:'B'});expect(f.componentInstance.value).toBe('b');
  expect(Object.keys(f.componentInstance.form.controls).length).toBe(1);
  TestBed.inject(HttpTestingController).verify();
 });
 it('maps semantic options and null prefixes without mutating values or dropping disabled flags',()=>{
  const pipe=new DropdownOptionsPipe();
  const options=pipe.transform([{guid:0,source:'پرسنل',name:'عنوان',disabled:true},{guid:false,sourceLabel:'منبع',name:'نام'}],'guid','{sourceLabel|source} — {name}',[{value:null,label:'انتخاب'}]);
  expect(options).toEqual([{value:null,label:'انتخاب'},{value:0,label:'پرسنل — عنوان',disabled:true},{value:false,label:'منبع — نام'}]);
 });
});
