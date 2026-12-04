import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {DynamicLookupComponent} from './dynamic-lookup.component';
import {Subscription} from 'rxjs';
import {ReportFilterService,RuntimeFilterDto,RuntimeValue,filterPayload,validRuntime} from './report-filter.service';
@Component({selector:'app-runtime-filter-panel',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,InputTextModule,DynamicLookupComponent],templateUrl:'./runtime-filter-panel.component.html',styleUrl:'./runtime-filter-panel.component.scss'})
export class RuntimeFilterPanelComponent implements OnChanges,OnDestroy{
 @Input() reportId:string|null=null;
 @Output() applied=new EventEmitter<RuntimeValue[]>();
 definitions:RuntimeFilterDto[]=[];draft:Record<string,string[]>={};loading=false;error='';
 private pending?:Subscription;
 constructor(private api:ReportFilterService){}
 ngOnChanges(){this.load();}
 ngOnDestroy(){this.pending?.unsubscribe();}
 load(){this.pending?.unsubscribe();this.definitions=[];this.draft={};this.error='';this.loading=false;if(!this.reportId)return;this.loading=true;
 this.pending=this.api.runtime(this.reportId).subscribe({next:data=>{this.definitions=data;this.loading=false;},error:e=>{this.error='دریافت فیلترهای گزارش ناموفق بود.';this.loading=false;}});}
 get valid(){return validRuntime(this.definitions,this.draft);}
 get(id:string,i=0){return this.draft[id]?.[i]??'';}
 set(id:string,i:number,value:unknown){const values=[...(this.draft[id]??[])];while(values.length<=i)values.push('');values[i]=value==null?'':String(value);this.draft[id]=values;}
 setLookup(id:string,values:string[]){this.draft[id]=[...values];}
 toggle(id:string,value:string,checked:boolean){const values=this.draft[id]??[];this.draft[id]=checked?[...new Set([...values,value])]:values.filter(v=>v!==value);}
 apply(){if(this.valid)this.applied.emit(filterPayload(this.definitions,this.draft));}
 reset(){this.draft={};this.applied.emit([]);}
}
