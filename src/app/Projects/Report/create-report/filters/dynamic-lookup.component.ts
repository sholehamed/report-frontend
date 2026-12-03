import {Component,Input,Output,EventEmitter,OnChanges,SimpleChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Subscription} from 'rxjs';
import {ReportFilterService,FilterOption} from './report-filter.service';

@Component({selector:'app-dynamic-lookup',standalone:true,imports:[FormsModule,ButtonModule,InputTextModule],templateUrl:'./dynamic-lookup.component.html',styleUrl:'./dynamic-lookup.component.scss'})
export class DynamicLookupComponent implements OnChanges,OnDestroy{
 @Input({required:true}) reportId='';
 @Input({required:true}) filterId='';
 @Input() multiple=false;
 @Input() values:string[]=[];
 @Output() valuesChange=new EventEmitter<string[]>();
 options:FilterOption[]=[];labels=new Map<string,string>();
 search='';appliedSearch='';page=1;hasMore=false;loading=false;error='';opened=false;loaded=false;
 private pending?:Subscription;
 constructor(private api:ReportFilterService){}
 ngOnChanges(changes:SimpleChanges){
  if(changes['reportId']||changes['filterId']){
   this.pending?.unsubscribe();this.options=[];this.labels.clear();this.search='';this.appliedSearch='';this.page=1;this.hasMore=false;this.loading=false;this.error='';this.opened=false;this.loaded=false;
  }
 }
 ngOnDestroy(){this.pending?.unsubscribe();}
 toggleOpen(){this.opened=!this.opened;if(this.opened&&!this.loaded&&!this.loading)this.read(1);}
 read(page:number){
  if(!this.reportId||!this.filterId||page<1||page>100000)return;
  this.pending?.unsubscribe();this.loading=true;this.error='';
  this.pending=this.api.lookup(this.reportId,this.filterId,this.appliedSearch,page).subscribe({
   next:data=>{this.options=data.options;this.page=data.page;this.hasMore=data.hasMore;this.loading=false;this.loaded=true;for(const o of data.options){if(this.values.includes(o.value))this.labels.set(o.value,o.label);}},
   error:()=>{this.options=[];this.hasMore=false;this.loading=false;this.error='دریافت گزینه‌ها ناموفق بود. دوباره تلاش کنید.';}
  });
 }
 find(){this.appliedSearch=this.search.trim();this.page=1;this.read(1);}
 label(value:string){return this.labels.get(value)??this.options.find(o=>o.value===value)?.label??'گزینه انتخاب‌شده';}
 selected(value:string){return this.values.includes(value);}
 choose(o:FilterOption){
  if(this.selected(o.value)){this.remove(o.value);return;}
  if(this.multiple&&this.values.length>=100)return;
  this.labels.set(o.value,o.label);
  this.valuesChange.emit(this.multiple?[...this.values,o.value]:[o.value]);
  if(!this.multiple)this.opened=false;
 }
 remove(value:string){this.labels.delete(value);this.valuesChange.emit(this.values.filter(v=>v!==value));}
 clear(){this.labels.clear();this.valuesChange.emit([]);}
}
