import {Component,Input,Output,EventEmitter,OnChanges,OnDestroy,SimpleChanges,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {FormsModule} from '@angular/forms';
import {DomSanitizer,SafeResourceUrl} from '@angular/platform-browser';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Subscription,switchMap} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import type {RuntimeValue} from '../filters/report-filter.service';
import {ReportPreviewService} from '../report-viewer/report-preview.service';
import {ReportExportService,saveBlob,safeName} from './report-export.service';
import {renderReportPdf} from './report-pdf';
import {ReportPrintTemplate,ReportPrintLayout,PrintAlignment,ChartPlacement,defaultPrintLayout,defaultPrintTemplate,validPrintTemplate,printHeaderInk,printPaper,normalizePrintLogo} from './report-print-template';

type PrintDraft=ReportPrintTemplate&{layout:ReportPrintLayout;chartPlacement:ChartPlacement};
function toDraft(template?:ReportPrintTemplate|null):PrintDraft {
 return {...structuredClone(template??defaultPrintTemplate()),layout:{...defaultPrintLayout(),...template?.layout},chartPlacement:template?.chartPlacement??'none'};
}
interface PrintSettingsResponse {revision:string;settings:{printTemplate?:ReportPrintTemplate|null}}
@Component({
 selector:'app-report-print-designer',standalone:true,imports:[FormsModule,ButtonModule,InputTextModule],
 templateUrl:'./report-print-designer.component.html',styleUrl:'./report-print-designer.component.scss'
})
export class ReportPrintDesignerComponent implements OnChanges,OnDestroy {
 @Input({required:true}) reportGuid='';
 @Input() reportName='';
 @Input() filters:RuntimeValue[]=[];
 @Output() dirtyChange=new EventEmitter<boolean>();
 draft=toDraft();
 baseline:PrintDraft|null=null;
 readonly alignments:{value:PrintAlignment;label:string}[]=[{value:'right',label:'راست'},{value:'center',label:'وسط'},{value:'left',label:'چپ'}];
 readonly alignFields:{key:'titleAlignment'|'headerAlignment'|'footerAlignment'|'logoAlignment';label:string}[]=[{key:'titleAlignment',label:'عنوان'},{key:'headerAlignment',label:'متن سربرگ'},{key:'footerAlignment',label:'پابرگ و شماره صفحه'},{key:'logoAlignment',label:'لوگو'}];
 logoLoading=false;logoError='';private logoVersion=0;
 revision='';loading=false;saving=false;previewing=false;resetRequested=false;
 message='';error='';previewError='';
 previewUrl:SafeResourceUrl|null=null;
 private blob:Blob|null=null;
 private objectUrl:string|null=null;
 private pending?:Subscription;
 private previewRequest?:Subscription;
 private abort?:AbortController;
 private previewVersion=0;
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string,
  private preview:ReportPreviewService,private exports:ReportExportService,private sanitizer:DomSanitizer){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/Settings';}
 get dirty(){return this.resetRequested?!!this.baseline:JSON.stringify(this.draft)!==JSON.stringify(this.baseline??toDraft());}
 get valid(){return validPrintTemplate(this.draft);}
 get canSave(){return !!this.revision&&this.valid&&this.dirty&&!this.loading&&!this.saving&&!this.logoLoading;}
 get pageRatio(){const p=printPaper(this.draft,0,false);return p.w+'/'+p.h;}
 get headerInk(){return printHeaderInk(this.draft.headerColor);}
 ngOnChanges(changes:SimpleChanges){if(changes['reportGuid'])this.load();else if(changes['filters'])this.clearPreview();}
 ngOnDestroy(){this.pending?.unsubscribe();this.cancelLogo();this.clearPreview();}
 private emit(){this.dirtyChange.emit(this.dirty||this.saving||this.logoLoading);}
 load(){
  this.pending?.unsubscribe();this.cancelLogo();this.clearPreview();this.loading=true;this.error='';this.message='';this.revision='';this.baseline=null;this.draft=toDraft();this.resetRequested=false;
  this.pending=this.http.get<PrintSettingsResponse>(this.url+'/'+encodeURIComponent(this.reportGuid)).subscribe({
   next:r=>{this.loading=false;this.accept(r);this.emit();},error:()=>{this.loading=false;this.error='تنظیمات قالب دریافت نشد؛ دوباره تلاش کنید.';this.emit();}
  });
 }
 private accept(r:PrintSettingsResponse){
  const template=r?.settings?.printTemplate??null;
  if(!r?.revision||!r.settings||(template&&!validPrintTemplate(template))){this.error='ساختار تنظیمات قالب معتبر نیست.';this.revision='';return;}
  this.revision=r.revision;this.baseline=template?toDraft(template):null;
  this.draft=toDraft(this.baseline);this.resetRequested=false;
 }
 change(){this.resetRequested=false;if(this.draft.paper==='auto')this.draft.orientation='landscape';this.error='';this.message='';this.clearPreview();this.emit();}
 cancel(){this.cancelLogo();this.draft=toDraft(this.baseline);this.resetRequested=false;this.error='';this.message='';this.clearPreview();this.emit();}
 restoreDefault(){this.cancelLogo();this.draft=toDraft();this.resetRequested=!!this.baseline;this.error='';this.message='';this.clearPreview();this.emit();}
 setAlignment(key:'titleAlignment'|'headerAlignment'|'footerAlignment'|'logoAlignment',value:PrintAlignment){this.draft.layout[key]=value;this.change();}
 private cancelLogo(){this.logoVersion++;this.logoLoading=false;this.logoError='';}
 removeLogo(){this.cancelLogo();this.draft.layout.logoPng=null;this.change();}
 async uploadLogo(event:Event){
  const input=event.target as HTMLInputElement,file=input.files?.[0];input.value='';
  if(!file||this.saving||this.logoLoading)return;
  this.cancelLogo();this.logoLoading=true;const version=this.logoVersion;this.emit();
  try{
   const url=await normalizePrintLogo(file);if(version!==this.logoVersion)return;
   this.draft.layout.logoPng=url;this.logoLoading=false;this.change();
  }catch{if(version!==this.logoVersion)return;this.logoLoading=false;this.logoError='لوگو باید تصویر PNG یا JPEG معتبر و حداکثر ۲ مگابایت باشد.';this.emit();}
 }
 save(){
  if(!this.canSave)return;
  this.saving=true;this.message='';this.error='';this.emit();
  const definition={...this.draft,title:this.draft.title.trim(),headerText:this.draft.headerText.trim(),footerText:this.draft.footerText.trim(),headerColor:this.draft.headerColor.toLowerCase(),layout:{...this.draft.layout,titleColor:this.draft.layout.titleColor.toLowerCase()}};
  this.pending=this.http.put<PrintSettingsResponse>(this.url,{reportGuid:this.reportGuid,revision:this.revision,printTemplateUpdate:this.resetRequested?{remove:true}:{remove:false,definition}}).subscribe({
   next:r=>{this.saving=false;this.accept(r);if(!this.error)this.message='قالب چاپ ذخیره شد.';this.emit();},
   error:()=>{this.saving=false;this.error='ذخیره قالب ناموفق بود؛ دسترسی یا تغییر هم‌زمان تنظیمات را بررسی کنید. برای بازخوانی، ابتدا تغییرات را لغو کنید.';this.emit();}
  });
 }
 private clearPreview(){
  this.previewVersion++;this.previewRequest?.unsubscribe();this.abort?.abort();this.previewing=false;
  if(this.objectUrl)URL.revokeObjectURL(this.objectUrl);
  this.objectUrl=null;this.previewUrl=null;this.blob=null;this.previewError='';
 }
 previewPdf(){
  if(!this.valid||this.loading||!this.revision||this.saving||this.logoLoading)return;
  this.clearPreview();this.previewing=true;
  const version=this.previewVersion,filters=structuredClone(this.filters),id=this.reportGuid,template=structuredClone(this.draft);
  const abort=new AbortController();this.abort=abort;
  const original=!this.baseline&&!this.dirty||this.resetRequested;
  const fail=()=>{if(version!==this.previewVersion)return;this.previewing=false;this.previewError='پیش‌نمایش PDF ناموفق بود. ابتدا فیلترها، حجم نتیجه و تنظیمات صفحه را بررسی کنید.';};
  this.previewRequest=this.preview.read(id,1,1,filters,true).pipe(switchMap(r=>{
   const pivot=!!(r.pivotConfigured||r.savedPivot||r.pivot);
   if(pivot&&(!r.pivot||!r.savedPivot||!r.pivotRevision))throw new Error('Invalid pivot');
   return this.exports.pdf(id,filters,pivot?r.pivotRevision:undefined,!original&&template.chartPlacement!=='none');
  })).subscribe({next:data=>{
   void renderReportPdf({...data,printTemplate:original?null:template},abort.signal).then(blob=>{
    if(version!==this.previewVersion)return;
    this.blob=blob;this.objectUrl=URL.createObjectURL(blob);this.previewUrl=this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);this.previewing=false;
   }).catch(fail);
  },error:fail});
 }
 downloadPreview(){if(this.blob)saveBlob(this.blob,safeName(this.reportName||'report','pdf'));}
}
