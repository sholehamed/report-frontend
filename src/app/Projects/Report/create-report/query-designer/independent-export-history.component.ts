import {Component,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {Observable,Subscription} from 'rxjs';
import {ButtonModule} from 'primeng/button';
import {saveBlob} from '../export/report-export.service';
import {IndependentExportJobService,ExportJobView,JobStatus,jobActive,jobGuid} from './independent-export-job.service';

@Component({selector:'app-independent-export-history',standalone:true,imports:[ButtonModule],
 template:`
 <section dir="rtl" aria-label="تاریخچه خروجی گزارش" class="history-panel">
  <div class="history-actions">
   <p-button label="تاریخچه خروجی‌ها" icon="pi pi-history" [outlined]="true" (onClick)="toggle()"/>
   @if(open){<p-button label="بازخوانی تاریخچه" icon="pi pi-refresh" [disabled]="busy" (onClick)="load(1)"/>}
  </div>
  @if(open){
   <p>درخواست‌های قابل دسترسی همین گزارش، با نقش و سازمان فعلی شما.</p>
   @if(busy){<p role="status">در حال ارتباط با سرور…</p>}
   @if(error){<p role="alert">{{error}}</p>}
   @if(loaded){
    @if(!items.length){<p>در این صفحه خروجی قابل دسترسی وجود ندارد.</p>}
    @for(item of items;track item.id){
     <div class="history-item">
      <span>{{item.format==='csv'?'CSV (ZIP)':item.format.toUpperCase()}} · {{labels[item.status]}}</span>
      <small>{{dateLabel(item.created)}}</small>
      <p-button label="پیگیری" size="small" [outlined]="true" [disabled]="busy" (onClick)="select(item)"/>
     </div>
    }
    <div class="history-actions">
     <p-button label="صفحه قبل" [disabled]="busy||page<=1" (onClick)="load(page-1)"/>
     <span>صفحه {{page}}</span>
     <p-button label="صفحه بعد" [disabled]="busy||!hasMore" (onClick)="load(page+1)"/>
    </div>
   }
   @if(selected;as current){
    <div class="history-selection" aria-label="درخواست انتخاب‌شده">
     <p role="status"><strong>{{labels[current.status]}}</strong> · {{current.format.toUpperCase()}}</p>
     <div class="history-actions">
      <p-button label="بازخوانی وضعیت" [disabled]="busy" (onClick)="refresh()"/>
      @if(active){<p-button label="لغو درخواست" severity="secondary" [disabled]="busy" (onClick)="cancel()"/>}
      @if(current.canDownload){<p-button label="دانلود فایل" icon="pi pi-download" [disabled]="busy" (onClick)="download()"/>}
      <p-button label="بستن پیگیری" severity="secondary" (onClick)="clearSelection()"/>
     </div>
    </div>
   }
   @if(retryId&&!selected){<p-button label="تلاش مجدد برای پیگیری" [disabled]="busy" (onClick)="refresh()"/>}
  }
 </section>`,
 styles:[`.history-panel{border:1px solid var(--surface-border,#d1d5db);border-radius:.5rem;padding:1rem;margin:1rem 0}.history-actions{display:flex;align-items:center;flex-wrap:wrap;gap:.5rem}.history-item{display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;border-bottom:1px solid var(--surface-border,#d1d5db);padding:.5rem 0}.history-selection{margin-top:1rem;padding:.75rem;border:1px solid var(--surface-border,#d1d5db);border-radius:.5rem}.history-panel p{margin:.5rem 0}`]})
export class IndependentExportHistoryComponent implements OnChanges,OnDestroy{
 @Input({required:true}) reportGuid!:string;
 readonly labels:Record<JobStatus,string>={Queued:'در صف پردازش',Running:'در حال پردازش',Succeeded:'خروجی آماده است',Failed:'پردازش ناموفق',Cancelled:'لغو شده',Expired:'منقضی شده'};
 open=false;loaded=false;busy=false;error='';page=1;hasMore=false;items:ExportJobView[]=[];
 selected:ExportJobView|null=null;retryId:string|null=null;
 private pending?:Subscription;
 private timer?:ReturnType<typeof setTimeout>;
 private generation=0;private destroyed=false;
 constructor(private api:IndependentExportJobService){}
 ngOnChanges(changes:SimpleChanges){if(changes['reportGuid'])this.close();}
 ngOnDestroy(){this.destroyed=true;this.close();}
 get active(){return !!this.selected&&jobActive(this.selected);}
 dateLabel(value:string){return new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));}
 private stopTimer(){if(this.timer!==undefined){clearTimeout(this.timer);this.timer=undefined;}}
 private abort(){this.generation++;this.stopTimer();this.pending?.unsubscribe();this.pending=undefined;this.busy=false;}
 private close(){this.abort();this.open=false;this.loaded=false;this.items=[];this.page=1;this.hasMore=false;this.selected=null;this.retryId=null;this.error='';}
 toggle(){if(this.destroyed)return;if(this.open){this.close();return;}this.open=true;this.load(1);}
 private run<T>(operation:()=>Observable<T>,accept:(value:T)=>void,failed:()=>void){
  if(this.busy||!this.open||this.destroyed)return;
  this.stopTimer();this.busy=true;this.error='';
  const generation=++this.generation;
  const fail=()=>{if(generation===this.generation&&!this.destroyed){this.busy=false;failed();}};
  try{this.pending=operation().subscribe({next:value=>{
   if(generation!==this.generation||this.destroyed)return;
   this.busy=false;try{accept(value);}catch{fail();}
  },error:fail});}catch{fail();}
 }
 load(page:number){
  if(this.busy||!this.open||!jobGuid(this.reportGuid)||!Number.isInteger(page)||page<1||page>100)return;
  this.selected=null;this.retryId=null;this.items=[];this.loaded=false;this.hasMore=false;
  this.run(()=>this.api.history(this.reportGuid,page),value=>{
   this.page=value.page;this.items=value.items;this.hasMore=value.hasMore;this.loaded=true;
  },()=>{this.error='دریافت تاریخچه ناموفق بود. دوباره تاریخچه را بازخوانی کنید.';});
 }
 select(item:ExportJobView){
  if(this.busy||!this.items.some(value=>value.id===item.id))return;
  this.selected=null;this.retryId=item.id;this.refresh();
 }
 private adopt(value:ExportJobView){
  if(this.selected&&(value.id!==this.selected.id||value.format!==this.selected.format||value.revision<this.selected.revision))
   throw new Error('Invalid job transition');
  this.selected=value;this.retryId=value.id;
  this.items=this.items.map(item=>item.id===value.id?value:item);
  if(this.active)this.timer=setTimeout(()=>this.refresh(),2500);
 }
 private selectionFailed(message:string){
  const id=this.retryId;
  this.selected=null;this.items=this.items.filter(item=>item.id!==id);this.error=message;
 }
 refresh(){
  const id=this.retryId;if(!id)return;
  this.run(()=>this.api.status(id),value=>this.adopt(value),
   ()=>this.selectionFailed('دریافت وضعیت ناموفق بود یا درخواست دیگر در دسترس نیست.'));
 }
 cancel(){
  const job=this.selected;if(!job||!this.active)return;
  this.run(()=>this.api.cancel(job),value=>this.adopt(value),
   ()=>this.selectionFailed('لغو تأیید نشد؛ وضعیت را دوباره بررسی کنید.'));
 }
 download(){
  const job=this.selected;if(!job?.canDownload)return;
  this.run(()=>this.api.download(job),file=>saveBlob(file.blob,file.name),
   ()=>this.selectionFailed('دریافت فایل ناموفق بود؛ وضعیت و دسترسی را دوباره بررسی کنید.'));
 }
 clearSelection(){this.abort();this.selected=null;this.retryId=null;this.error='';}
}
