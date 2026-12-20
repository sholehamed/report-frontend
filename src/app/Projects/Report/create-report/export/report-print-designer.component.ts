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
import {ReportExportService,saveBlob,safeName,attachmentName} from './report-export.service';
import {renderReportPdf} from './report-pdf';
import {type PrintFontReference,type PrintFontDescriptor,fontKey,freezePrintFontCatalog} from '../query-designer/independent-print-settings';
import {type ReportPrintFontPayload,type LoadedReportPrintFont,loadReportPrintFont,defaultReportFontFamily} from './report-print-font';
import {ReportPrintTemplate,ReportPrintLayout,PrintAlignment,ChartPlacement,defaultPrintLayout,defaultPrintTemplate,validPrintTemplate,printHeaderInk,printPaper,normalizePrintLogo} from './report-print-template';

import {ReportPrintPlacementComponent} from './report-print-placement.component';
import {type ReportPrintPlacement,defaultPrintPlacement} from './report-print-placement';

import {type ReportExcelTemplate,defaultExcelTemplate} from './report-excel-template';

type PrintDraft=ReportPrintTemplate&{layout:ReportPrintLayout;chartPlacement:ChartPlacement;font:PrintFontReference|null;elementPlacement:ReportPrintPlacement|null;excel:ReportExcelTemplate|null};
function toDraft(template?:ReportPrintTemplate|null):PrintDraft {
 return {...structuredClone(template??defaultPrintTemplate()),layout:{...defaultPrintLayout(),...template?.layout},chartPlacement:template?.chartPlacement??'none',font:template?.font?{...template.font}:null,elementPlacement:template?.elementPlacement?structuredClone(template.elementPlacement):null,excel:template?.excel?{...template.excel}:null};
}
interface PrintSettingsResponse {revision:string;settings:{printTemplate?:ReportPrintTemplate|null};printFonts?:PrintFontDescriptor[];printFont?:ReportPrintFontPayload}
@Component({
 selector:'app-report-print-designer',standalone:true,imports:[FormsModule,ButtonModule,InputTextModule,ReportPrintPlacementComponent],
 templateUrl:'./report-print-designer.component.html',styleUrl:'./report-print-designer.component.scss'
})
export class ReportPrintDesignerComponent implements OnChanges,OnDestroy {
 @Input({required:true}) reportGuid='';
 @Input() reportName='';
 @Input() filters:RuntimeValue[]=[];
 @Output() dirtyChange=new EventEmitter<boolean>();
 outputMode:'pdf'|'excel'='pdf';
 excelSample:'normal'|'pivot'='normal';
 excelDownloading=false;excelError='';private excelRequest?:Subscription;
 draft=toDraft();
 baseline:PrintDraft|null=null;
 readonly alignments:{value:PrintAlignment;label:string}[]=[{value:'right',label:'راست'},{value:'center',label:'وسط'},{value:'left',label:'چپ'}];
 readonly alignFields:{key:'titleAlignment'|'headerAlignment'|'footerAlignment'|'logoAlignment';label:string}[]=[{key:'titleAlignment',label:'عنوان'},{key:'headerAlignment',label:'متن سربرگ'},{key:'footerAlignment',label:'پابرگ و شماره صفحه'},{key:'logoAlignment',label:'لوگو'}];
 logoLoading=false;logoError='';private logoVersion=0;
 fontCatalog:PrintFontDescriptor[]=[];catalogLoading=false;catalogError='';fontLoading=false;fontError='';
 private catalogRequest?:Subscription;private fontRequest?:Subscription;private fontVersion=0;
 private fontAsset:ReportPrintFontPayload|null=null;private sampleFont:LoadedReportPrintFont|null=null;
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
 get canSave(){return !!this.revision&&this.valid&&this.dirty&&!this.loading&&!this.saving&&!this.logoLoading&&this.fontReady;}
 get fontReady(){return !this.draft.font||!this.fontLoading&&!!this.sampleFont&&!!this.fontAsset&&fontKey(this.fontAsset.descriptor.reference)===fontKey(this.draft.font);}
 get fontFamily(){return this.sampleFont?.family??defaultReportFontFamily;}
 get selectedFontKey(){return fontKey(this.draft.font);}
 get fontOptions(){return this.fontCatalog.map(f=>({key:fontKey(f.reference),label:f.displayName+' ('+f.reference.versionId.slice(0,8)+')'}));}
 get fontMissing(){return !!this.draft.font&&!this.fontCatalog.some(f=>fontKey(f.reference)===this.selectedFontKey);}
 get pageRatio(){const p=printPaper(this.draft,0,false);return p.w+'/'+p.h;}
 get headerInk(){return printHeaderInk(this.draft.headerColor);}
 excelInk(color:string){return printHeaderInk(color);}
 get canDownloadExcel(){return !!this.revision&&!this.dirty&&!this.loading&&!this.saving&&!this.logoLoading&&!this.excelDownloading;}
 toggleExcel(enabled:boolean){if(this.saving)return;this.draft.excel=enabled?defaultExcelTemplate():null;this.change();}
 ngOnChanges(changes:SimpleChanges){if(changes['reportGuid'])this.load();else if(changes['filters'])this.clearPreview();}
 ngOnDestroy(){this.pending?.unsubscribe();this.catalogRequest?.unsubscribe();this.clearFont();this.cancelLogo();this.clearPreview();}
 private emit(){this.dirtyChange.emit(this.dirty||this.saving||this.logoLoading);}
 load(){
  this.pending?.unsubscribe();this.catalogRequest?.unsubscribe();this.fontCatalog=[];this.catalogLoading=false;this.catalogError='';this.clearFont();this.cancelLogo();this.clearPreview();this.loading=true;this.error='';this.message='';this.revision='';this.baseline=null;this.draft=toDraft();this.resetRequested=false;
  this.pending=this.http.get<PrintSettingsResponse>(this.url+'/'+encodeURIComponent(this.reportGuid)).subscribe({
   next:r=>{this.loading=false;this.accept(r);if(this.revision)this.loadCatalog();this.emit();},error:()=>{this.loading=false;this.error='تنظیمات قالب دریافت نشد؛ دوباره تلاش کنید.';this.emit();}
  });
 }
 private accept(r:PrintSettingsResponse){
  const template=r?.settings?.printTemplate??null;
  if(!r?.revision||!r.settings||(template&&!validPrintTemplate(template))){this.error='ساختار تنظیمات قالب معتبر نیست.';this.revision='';return;}
  this.revision=r.revision;this.baseline=template?toDraft(template):null;
  this.draft=toDraft(this.baseline);this.resetRequested=false;this.refreshFont();
 }
 change(){this.resetRequested=false;if(this.draft.paper==='auto')this.draft.orientation='landscape';this.error='';this.message='';this.clearPreview();this.emit();}
 cancel(){this.cancelLogo();this.draft=toDraft(this.baseline);this.refreshFont();this.resetRequested=false;this.error='';this.message='';this.clearPreview();this.emit();}
 restoreDefault(){this.cancelLogo();this.draft=toDraft();this.refreshFont();this.resetRequested=!!this.baseline;this.error='';this.message='';this.clearPreview();this.emit();}
 private clearFont(){
  this.fontVersion++;this.fontRequest?.unsubscribe();this.sampleFont?.release();
  this.sampleFont=null;this.fontAsset=null;this.fontLoading=false;this.fontError='';
 }
 loadCatalog(){
  if(!this.revision)return;
  this.catalogRequest?.unsubscribe();this.catalogLoading=true;this.catalogError='';
  this.catalogRequest=this.http.get<PrintSettingsResponse>(this.url+'/'+encodeURIComponent(this.reportGuid),{params:{includePrintFonts:'true'}}).subscribe({
   next:r=>{this.catalogLoading=false;try{this.fontCatalog=freezePrintFontCatalog({fonts:r.printFonts!});}catch{this.catalogError='فهرست فونت‌های چاپ معتبر نیست.';}},
   error:()=>{this.catalogLoading=false;this.catalogError='فهرست فونت‌های چاپ در دسترس نیست. فونت پیش‌فرض همچنان قابل استفاده است.';}
  });
 }
 selectFont(key:string){
  if(this.saving)return;
  const found=this.fontCatalog.find(f=>fontKey(f.reference)===key);
  if(key!=='default'&&!found)return;
  this.draft.font=found?{...found.reference}:null;this.change();this.refreshFont();
 }
 refreshFont(){
  const reference=this.draft.font;
  if(reference&&this.fontAsset&&this.sampleFont&&fontKey(this.fontAsset.descriptor.reference)===fontKey(reference))return;
  this.clearFont();
  if(!reference)return;
  const version=this.fontVersion;this.fontLoading=true;
  const fail=()=>{if(version!==this.fontVersion)return;this.fontLoading=false;this.fontError='نسخه فونت در دسترس نیست یا قابل بارگیری نیست؛ فونت دیگری انتخاب کنید.';};
  this.fontRequest=this.http.get<PrintSettingsResponse>(this.url+'/'+encodeURIComponent(this.reportGuid),{params:{fontFamilyId:reference.familyId,fontVersionId:reference.versionId}}).subscribe({
   next:r=>{const payload=r.printFont;if(!payload){fail();return;}
    void loadReportPrintFont(payload,reference).then(sample=>{
     if(version!==this.fontVersion){sample.release();return;}
     this.fontLoading=false;this.fontAsset=payload;this.sampleFont=sample;
    }).catch(fail);
   },error:fail
  });
 }
 togglePlacement(enabled:boolean){if(this.saving)return;this.draft.elementPlacement=enabled?defaultPrintPlacement():null;this.change();}
 updatePlacement(value:ReportPrintPlacement){if(this.saving)return;this.draft.elementPlacement=structuredClone(value);this.change();}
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
  const definition={...this.draft,title:this.draft.title.trim(),headerText:this.draft.headerText.trim(),footerText:this.draft.footerText.trim(),headerColor:this.draft.headerColor.toLowerCase(),layout:{...this.draft.layout,titleColor:this.draft.layout.titleColor.toLowerCase()},excel:this.draft.excel?{...this.draft.excel,headerColor:this.draft.excel.headerColor.toLowerCase(),alternateColor:this.draft.excel.alternateColor.toLowerCase(),title:this.draft.excel.title.trim()}:null};
  this.pending=this.http.put<PrintSettingsResponse>(this.url,{reportGuid:this.reportGuid,revision:this.revision,printTemplateUpdate:this.resetRequested?{remove:true}:{remove:false,definition}}).subscribe({
   next:r=>{this.saving=false;this.accept(r);if(!this.error)this.message='قالب خروجی ذخیره شد.';this.emit();},
   error:()=>{this.saving=false;this.error='ذخیره قالب ناموفق بود؛ دسترسی یا تغییر هم‌زمان تنظیمات را بررسی کنید. برای بازخوانی، ابتدا تغییرات را لغو کنید.';this.emit();}
  });
 }
 private clearPreview(){
  this.excelRequest?.unsubscribe();this.excelDownloading=false;this.excelError='';
  this.previewVersion++;this.previewRequest?.unsubscribe();this.abort?.abort();this.previewing=false;
  if(this.objectUrl)URL.revokeObjectURL(this.objectUrl);
  this.objectUrl=null;this.previewUrl=null;this.blob=null;this.previewError='';
 }
 previewPdf(){
  if(!this.valid||this.loading||!this.revision||this.saving||this.logoLoading||!this.fontReady)return;
  this.clearPreview();this.previewing=true;
  const version=this.previewVersion,filters=structuredClone(this.filters),id=this.reportGuid,template=structuredClone(this.draft),font=this.fontAsset;
  const abort=new AbortController();this.abort=abort;
  const original=!this.baseline&&!this.dirty||this.resetRequested;
  const fail=(reason?:unknown)=>{if(version!==this.previewVersion)return;this.previewing=false;this.previewError=reason instanceof Error&&reason.message.startsWith('فضای عنصر')?reason.message:'پیش‌نمایش PDF ناموفق بود. ابتدا فیلترها، حجم نتیجه و تنظیمات صفحه را بررسی کنید.';};
  this.previewRequest=this.preview.read(id,1,1,filters,true).pipe(switchMap(r=>{
   const pivot=!!(r.pivotConfigured||r.savedPivot||r.pivot);
   if(pivot&&(!r.pivot||!r.savedPivot||!r.pivotRevision))throw new Error('Invalid pivot');
   return this.exports.pdf(id,filters,pivot?r.pivotRevision:undefined,!original&&template.chartPlacement!=='none',false);
  })).subscribe({next:data=>{
   void renderReportPdf({...data,printTemplate:original?null:template,printFont:original?null:font},abort.signal).then(blob=>{
    if(version!==this.previewVersion)return;
    this.blob=blob;this.objectUrl=URL.createObjectURL(blob);this.previewUrl=this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);this.previewing=false;
   }).catch(fail);
  },error:fail});
 }
 downloadExcel(){
  if(!this.canDownloadExcel)return;
  this.excelError='';this.excelDownloading=true;
  const id=this.reportGuid,filters=structuredClone(this.filters),name=this.reportName||'report';
  this.excelRequest=this.preview.read(id,1,1,filters,true).pipe(switchMap(r=>{
   const pivot=!!(r.pivotConfigured||r.savedPivot||r.pivot);
   if(pivot&&(!r.pivot||!r.savedPivot||!r.pivotRevision))throw new Error('Invalid pivot');
   return this.exports.file(id,'xlsx',filters,pivot?r.pivotRevision:undefined);
  })).subscribe({next:response=>{
   this.excelDownloading=false;
   try{
    if(!response.body?.size||!response.body.type.toLowerCase().includes('spreadsheetml'))throw new Error('Invalid Excel file');
    saveBlob(response.body,attachmentName(response.headers.get('Content-Disposition'),name,'xlsx'));
   }catch{this.excelError='فایل Excel خالی یا نامعتبر است؛ دوباره تلاش کنید.';}
  },error:()=>{this.excelDownloading=false;this.excelError='دریافت Excel ناموفق بود؛ فیلترها و دسترسی گزارش را بررسی کنید.';}});
 }
 downloadPreview(){if(this.blob)saveBlob(this.blob,safeName(this.reportName||'report','pdf'));}
}
