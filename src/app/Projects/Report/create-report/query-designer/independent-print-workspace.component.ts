import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {DomSanitizer,SafeResourceUrl} from '@angular/platform-browser';
import {forkJoin,Observable,Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {IndependentReportPreview,IndependentReportService} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import {IndependentLayoutState,freezeLayoutState} from './independent-layout';
import {IndependentPrintSettings,PrintFontDescriptor,PrintFontReference,PrintPaper,PrintOrientation,
 defaultPrintSettings,freezePrintSettings,samePrintSettings,fontKey,validFontReference,decodePrintBytes} from './independent-print-settings';

@Component({selector:'app-independent-print-workspace',standalone:true,imports:[FormsModule,PanelModule,DropdownComponent],
 templateUrl:'./independent-print-workspace.component.html',styleUrl:'./independent-print-workspace.component.scss'})
export class IndependentPrintWorkspaceComponent implements OnInit,OnDestroy{
 @Input({required:true}) preview!:IndependentReportPreview;
 @Input({required:true}) inputs:ParameterInput[]=[];
 @Output() close=new EventEmitter<void>();
 baseline:IndependentLayoutState|null=null;
 savedSettings:IndependentPrintSettings|null=null;
 settings=defaultPrintSettings();
 useDefaults=true;
 catalog:PrintFontDescriptor[]=[];
 busy=false;uncertain=false;confirmClose=false;error='';notice='';
 pdfUrl:string|null=null;pdfResource:SafeResourceUrl|null=null;
 fontFamily:string|null=null;
 private faces:FontFace[]=[];
 private frozenInputs:ParameterInput[]=[];
 private pending?:Subscription;
 private destroyed=false;
 private sent:IndependentPrintSettings|null|undefined;
 readonly papers=[...['A3','A4','A5','Letter','Legal'].map(value=>({value,label:value})),{value:'custom',label:'اندازه سفارشی'}];
 readonly orientations=[{value:'portrait',label:'عمودی'},{value:'landscape',label:'افقی'}];
 readonly marginFields=[{key:'topMm',label:'بالا'},{key:'rightMm',label:'راست'},{key:'bottomMm',label:'پایین'},{key:'leftMm',label:'چپ'}] as const;
 readonly sizeFields=[{key:'bodySizePt',label:'بدنه'},{key:'titleSizePt',label:'عنوان گزارش'},{key:'headerSizePt',label:'سربرگ جدول'},{key:'footerSizePt',label:'پابرگ جدول'}] as const;

 constructor(private api:IndependentReportService,private safe:DomSanitizer){}
 ngOnInit(){this.frozenInputs=JSON.parse(JSON.stringify(this.inputs));this.reload();}
 ngOnDestroy(){this.destroyed=true;this.pending?.unsubscribe();this.clearPdf();this.clearFont();}
 get selectedKey(){return fontKey(this.settings.font);}
 get fontOptions(){
  const options=[{value:'default',label:'فونت پیش‌فرض سرور'},...this.catalog.map(f=>({value:fontKey(f.reference),label:f.displayName}))];
  const r=this.settings.font;
  if(r&&!options.some(o=>o.value===fontKey(r)))options.push({value:fontKey(r),label:'نسخه ذخیره‌شده فونت'});
  return options;
 }
 get draft():IndependentPrintSettings|null{return this.useDefaults?null:freezePrintSettings(this.settings);}
 get valid(){try{void this.draft;return true;}catch{return false;}}
 get dirty(){if(!this.baseline)return false;try{return !samePrintSettings(this.draft,this.savedSettings);}catch{return true;}}
 get editable(){return !!this.baseline&&!this.busy&&!this.uncertain&&!this.confirmClose;}
 get canPreview(){return this.editable&&this.valid;}
 get canSave(){return this.canPreview&&this.dirty;}
 private clearPdf(){if(this.pdfUrl)URL.revokeObjectURL(this.pdfUrl);this.pdfUrl=null;this.pdfResource=null;}
 private clearFont(){for(const face of this.faces)document.fonts.delete(face);this.faces=[];this.fontFamily=null;}
 private run<T>(request:Observable<T>,accept:(value:T)=>void|Promise<void>,failure:()=>void){
  if(this.busy||this.destroyed)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({
   next:value=>{void (async()=>{try{if(!this.destroyed)await accept(value);}catch{if(!this.destroyed)failure();}
    finally{if(!this.destroyed)this.busy=false;}})();},
   error:()=>{if(!this.destroyed){this.busy=false;failure();}}
  });
 }
 private read(state:IndependentLayoutState){
  const checked=freezeLayoutState(this.preview,state);
  return {state:checked,settings:freezePrintSettings(state.document?.printSettings)};
 }
 private adopt(state:IndependentLayoutState,settings:IndependentPrintSettings|null){
  this.baseline=state;this.savedSettings=freezePrintSettings(settings);this.useDefaults=settings===null;
  this.settings=freezePrintSettings(settings)??defaultPrintSettings();this.uncertain=false;this.sent=undefined;
  this.clearPdf();this.clearFont();
 }
 reload(discard=false){
  if(this.busy||(!discard&&this.dirty&&!this.uncertain))return;
  this.run(forkJoin({layout:this.api.layoutOpen(this.preview.guid,this.frozenInputs),catalog:this.api.printFonts(this.preview.guid,this.frozenInputs)}),result=>{
   const read=this.read(result.layout);
   if(!Array.isArray(result.catalog?.fonts)||result.catalog.fonts.some(f=>!f||!f.builtIn||
     !validFontReference(f.reference)||typeof f.displayName!=='string'))throw new Error('invalid catalog');
   this.catalog=result.catalog.fonts;
   if(this.uncertain&&!discard){
    if(this.sent!==undefined&&read.state.revisionGuid!==null&&read.state.revisionGuid!==this.baseline?.revisionGuid&&samePrintSettings(read.settings,this.sent)){
     this.adopt(read.state,read.settings);this.notice='تنظیمات در سرور ذخیره شده‌اند.';return;
    }
    if(this.baseline&&read.state.revisionGuid===this.baseline.revisionGuid&&samePrintSettings(read.settings,this.savedSettings)){
     this.uncertain=false;this.sent=undefined;this.notice='نسخه سرور تغییر نکرده است؛ می‌توانید مجدداً ذخیره کنید.';return;
    }
    this.error='نسخه سرور تغییر کرده است. پیش‌نویس شما حفظ شده؛ برای ادامه نسخه سرور را بازخوانی کنید.';return;
   }
   this.adopt(read.state,read.settings);
  },()=>{this.error='طراحی چاپ در دسترس نیست یا دریافت اطلاعات ناموفق بود. تنظیمات محلی حفظ شده‌اند.';});
 }
 changed(){if(!this.editable)return;this.useDefaults=false;this.clearPdf();this.error='';this.notice='';}
 paper(value:PrintPaper){
  if(!this.editable||!this.papers.some(p=>p.value===value))return;
  this.settings={...this.settings,paper:value,customWidthMm:value==='custom'?this.settings.customWidthMm??210:null,
   customHeightMm:value==='custom'?this.settings.customHeightMm??297:null};this.changed();
 }
 orientation(value:PrintOrientation){
  if(!this.editable||!this.orientations.some(p=>p.value===value))return;
  this.settings={...this.settings,orientation:value};this.changed();
 }
 selectFont(value:string){
  if(!this.editable)return;
  const found=this.catalog.find(f=>fontKey(f.reference)===value);
  if(value!=='default'&&!found)return;
  this.settings={...this.settings,font:found?{...found.reference}:null};this.clearFont();this.changed();
 }
 reset(){if(!this.editable)return;this.settings=defaultPrintSettings();this.useDefaults=true;this.clearPdf();this.clearFont();this.error='';}
 loadFont(){
  const ref=this.settings.font;if(!this.editable||!ref)return;
  this.clearFont();
  this.run(this.api.printFontPreview(this.preview.guid,ref,this.frozenInputs),async response=>{
   if(!validFontReference(response.reference)||fontKey(response.reference)!==fontKey(ref)||
      response.regularFormat!=='woff2'||(response.hasBold&&response.boldFormat!=='woff2'))throw new Error('invalid font');
   const family='ReportPrintPreview_'+ref.versionId.slice(0,20);
   const regular=new FontFace(family,decodePrintBytes(response.regularBase64,32_000_000).buffer,{weight:'400'});
   const bold=response.hasBold?new FontFace(family,decodePrintBytes(response.boldBase64!,32_000_000).buffer,{weight:'700'}):null;
   const loaded=await Promise.all(bold?[regular.load(),bold.load()]:[regular.load()]);
   if(this.destroyed||fontKey(this.settings.font)!==fontKey(ref))return;
   this.faces=loaded;for(const face of loaded)document.fonts.add(face);
   this.fontFamily=family;
  },()=>{this.clearFont();this.error='دریافت یا نمایش نسخه فونت ناموفق بود.';});
 }
 generate(){
  if(!this.canPreview||!this.baseline)return;
  const expected=this.baseline.revisionGuid,settings=this.draft;
  this.clearPdf();
  this.run(this.api.printPdfPreview(this.preview.guid,expected,settings,this.frozenInputs),response=>{
   if(response.reportGuid!==this.preview.guid||response.revisionGuid!==expected||response.sampleOnly!==true)throw new Error('invalid preview');
   const bytes=decodePrintBytes(response.pdfBase64,43_000_000);
   if(String.fromCharCode(...bytes.slice(0,5))!=='%PDF-')throw new Error('invalid PDF');
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   this.pdfUrl=url;this.pdfResource=this.safe.bypassSecurityTrustResourceUrl(url);
  },()=>{this.error='تولید پیش‌نمایش PDF ناموفق بود؛ نسخه گزارش یا دسترسی را بررسی کنید.';});
 }
 save(){
  if(!this.canSave||!this.baseline)return;
  const expected=this.baseline.revisionGuid,settings=this.draft;this.sent=settings;
  this.run(this.api.printSave(this.preview.guid,expected,settings,this.frozenInputs),response=>{
   const read=this.read(response);
   if(!read.state.revisionGuid||read.state.revisionGuid===expected||!samePrintSettings(read.settings,settings))throw new Error('invalid save');
   this.adopt(read.state,read.settings);this.notice='تنظیمات چاپ ذخیره شدند.';
  },()=>{this.uncertain=true;this.error='نتیجه ذخیره قطعی نیست یا نسخه تغییر کرده است. پیش‌نویس حفظ شده؛ ابتدا بازخوانی کنید.';});
 }
 requestClose(){if(this.busy)return;if(this.dirty||this.uncertain){this.confirmClose=true;return;}this.close.emit();}
}
