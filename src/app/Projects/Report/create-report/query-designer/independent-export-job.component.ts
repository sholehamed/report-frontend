import {Component,Input,OnDestroy,OnInit} from '@angular/core';
import {Observable,Subscription} from 'rxjs';
import {ButtonModule} from 'primeng/button';
import {saveBlob} from '../export/report-export.service';
import type {ParameterInput} from './parameter-profile.service';
import {IndependentExportJobService,ExportJobRequest,ExportJobView,JobFormat,JobStatus,jobActive} from './independent-export-job.service';

@Component({selector:'app-independent-export-job',standalone:true,imports:[ButtonModule],
 template:`
 <section dir="rtl" aria-label="خروجی غیرهم‌زمان" class="job-panel">
  <h3>دریافت خروجی کامل گزارش</h3>
  <p>پردازش در سرور انجام می‌شود؛ تمام ردیف‌های منطبق با مقادیر اجرا، نه فقط نمونه پیش‌نمایش.</p>
  @if(!job&&!request){
   <div class="job-actions">
    <p-button label="Excel" icon="pi pi-file-excel" [outlined]="true" [disabled]="busy" (onClick)="start('xlsx')"/>
    <p-button label="CSV (ZIP)" icon="pi pi-file" [outlined]="true" [disabled]="busy" (onClick)="start('csv')"/>
    <p-button label="PDF" icon="pi pi-file-pdf" [outlined]="true" [disabled]="busy" (onClick)="start('pdf')"/>
   </div>
  }
  @if(job;as current){
   <p role="status"><strong>{{labels[current.status]}}</strong> · {{current.format.toUpperCase()}}</p>
   <div class="job-actions">
    <p-button label="بازخوانی وضعیت" icon="pi pi-refresh" [disabled]="busy" (onClick)="refresh()"/>
    @if(active){<p-button label="لغو درخواست" severity="secondary" [disabled]="busy" (onClick)="cancel()"/>}
    @if(current.canDownload){<p-button label="دانلود فایل" icon="pi pi-download" [disabled]="busy" (onClick)="download()"/>}
    @if(!active){<p-button label="خروجی جدید" severity="secondary" [disabled]="busy" (onClick)="reset()"/>}
   </div>
  }
  @if(request&&!job&&!busy){<p-button label="بررسی مجدد همان درخواست" (onClick)="retry()"/>}
  @if(busy){<p role="status">در حال ارتباط با سرور…</p>}
  @if(error){<p role="alert">{{error}}</p>}
  @if(request||job){<small>خروج از پیش‌نمایش پردازش سرور را لغو نمی‌کند. برای مشاهده وضعیت و دریافت فایل در همین صفحه بمانید.</small>}
 </section>`,
 styles:[`.job-panel{border:1px solid var(--surface-border,#d1d5db);border-radius:.5rem;padding:1rem;margin:1rem 0}.job-actions{display:flex;flex-wrap:wrap;gap:.5rem}.job-panel p{margin:.5rem 0}.job-panel h3{margin:0}.job-panel small{display:block;margin-top:.75rem}`]})
export class IndependentExportJobComponent implements OnInit,OnDestroy{
 @Input({required:true}) reportGuid!:string;
 @Input({required:true}) revision!:string|null;
 @Input({required:true}) inputs:ParameterInput[]=[];
 readonly labels:Record<JobStatus,string>={Queued:'در صف پردازش',Running:'در حال پردازش',Succeeded:'خروجی آماده است',Failed:'پردازش ناموفق',Cancelled:'لغو شده',Expired:'منقضی شده'};
 job:ExportJobView|null=null;
 request:ExportJobRequest|null=null;
 busy=false;error='';
 private frozenInputs:ParameterInput[]=[];
 private pending?:Subscription;
 private timer?:ReturnType<typeof setTimeout>;
 private destroyed=false;
 private frozenReport='';private frozenRevision:string|null=null;
 constructor(private api:IndependentExportJobService){}
 ngOnInit(){this.frozenReport=this.reportGuid;this.frozenRevision=this.revision;this.frozenInputs=structuredClone(this.inputs);}
 ngOnDestroy(){this.destroyed=true;this.stopTimer();this.pending?.unsubscribe();}
 get active(){return !!this.job&&jobActive(this.job);}
 private stopTimer(){if(this.timer!==undefined){clearTimeout(this.timer);this.timer=undefined;}}
 private schedule(){this.stopTimer();if(!this.destroyed&&this.active)this.timer=setTimeout(()=>this.refresh(),2500);}
 private run<T>(operation:()=>Observable<T>,accept:(value:T)=>void,message:string,autoPoll=true){
  if(this.busy||this.destroyed)return;
  this.stopTimer();this.busy=true;this.error='';
  const fail=(reason?:unknown)=>{if(!this.destroyed){this.busy=false;
   this.error=(reason as {status?:number}|null)?.status===503?'سرویس پردازش خروجی هنوز به زیرساخت و Identity سرور متصل نیست.':message;}};
  try{
   this.pending=operation().subscribe({next:value=>{
    if(this.destroyed)return;this.busy=false;
    try{accept(value);if(autoPoll)this.schedule();}catch{fail();}
   },error:fail});
  }catch{fail();}
 }
 private adopt(value:ExportJobView){
  if(this.job&&(value.id!==this.job.id||value.format!==this.job.format||value.revision<this.job.revision))
   throw new Error('Invalid job transition');
  this.job=value;this.request=null;
 }
 start(format:JobFormat){
  if(this.busy||this.job||this.request||this.destroyed)return;
  // getRandomValues also supports internal HTTP deployments; no weak fallback.
  if(typeof globalThis.crypto?.getRandomValues!=='function'){this.error='ایجاد شناسه امن درخواست در این مرورگر ممکن نیست.';return;}
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const key=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  this.request={reportGuid:this.frozenReport,expectedRevision:this.frozenRevision,format,
   idempotencyKey:key,inputs:structuredClone(this.frozenInputs)};
  this.retry();
 }
 retry(){
  const request=this.request;if(!request||this.job)return;
  this.run(()=>this.api.enqueue(request),v=>this.adopt(v),'نتیجه ثبت قطعی نیست یا درخواست پذیرفته نشد؛ فقط همان درخواست را دوباره بررسی کنید.');
 }
 refresh(){
  const job=this.job;if(!job)return;
  this.run(()=>this.api.status(job.id),v=>this.adopt(v),'دریافت وضعیت ناموفق بود. برای بررسی مجدد بازخوانی کنید.');
 }
 cancel(){
  const job=this.job;if(!job||!this.active)return;
  this.run(()=>this.api.cancel(job),v=>this.adopt(v),'لغو تأیید نشد؛ ابتدا وضعیت جدید را بازخوانی کنید.',false);
 }
 download(){
  const job=this.job;if(!job?.canDownload)return;
  this.run(()=>this.api.download(job),file=>saveBlob(file.blob,file.name),'دریافت فایل ناموفق بود؛ وضعیت و دسترسی را بازخوانی کنید.',false);
 }
 reset(){if(!this.busy&&this.job&&!this.active){this.stopTimer();this.job=null;this.request=null;this.error='';}}
}
