import type {IndependentQueryStart} from './independent-report.service';
import {ParameterDesignerComponent} from './parameter-designer.component';
import {Component,Input,Output,EventEmitter,OnInit,OnDestroy,ViewChild,ElementRef} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Observable,Subscription} from 'rxjs';
import {CustomQueryAuthorService,CustomQueryDraftItem,CustomQueryDraftPage,CustomQueryPreviewResult,QueryReportDesign,QueryReportDesignItem,QueryReportDesignPreview} from './custom-query-author.service';
import {CustomQueryDraft,CustomQueryDraftSnapshot,CustomQueryParameter,QueryParameterType,QueryDraftAnalysis,QueryDraftDiagnostic,CustomQueryOutputColumn,CustomQueryOutputInspection,newQueryDraft,queryDraftErrors,saveQueryDraftRequest} from './custom-query-draft';

@Component({selector:'app-custom-query-editor',standalone:true,imports:[FormsModule,PanelModule,ButtonModule,InputTextModule,DropdownComponent,ParameterDesignerComponent],
 templateUrl:'./custom-query-editor.component.html',styleUrl:'./custom-query-editor.component.scss'})
export class CustomQueryEditorComponent implements OnInit,OnDestroy {
 @Input({required:true}) catalogGuid='';
 @Input() catalogName='';
 @Input() previewEnabled=false;
 @Input() designEnabled=false;
 @Input() independentStartEnabled=false;
 @Output() startIndependent=new EventEmitter<IndependentQueryStart>();
 @Input() parametersEnabled=false;
 @Input() tableOptionsEnabled=false;
 @Input() viewOptionsEnabled=false;
 @Input() fkSuggestionsEnabled=false;
 @Input() cascadesEnabled=false;
 @Input() queryOptionsEnabled=false;
 @Input() queryInputBindingsEnabled=false;
 parameterDesign:QueryReportDesign|null=null;
 openParameters(){if(this.parametersEnabled&&this.canUseDesign&&this.activeDesign)this.parameterDesign=this.activeDesign;}
 closeParameters(){this.parameterDesign=null;}
 @Output() close=new EventEmitter<void>();
 @ViewChild('sqlInput') sqlInput?:ElementRef<HTMLTextAreaElement>;
 @ViewChild('lineGutter') lineGutter?:ElementRef<HTMLDivElement>;
 draft:CustomQueryDraft|null=null;
 snapshot:CustomQueryDraftSnapshot|null=null;
 historical=false;
 items:CustomQueryDraftItem[]=[];
 page=1;hasMore=false;
 revisions:CustomQueryDraftItem[]=[];
 historyPage=1;historyMore=false;historyOpen=false;
 busy=false;error='';notice='';
 analysis:QueryDraftAnalysis|null=null;
 outputInspection:CustomQueryOutputInspection|null=null;
 previewResult:CustomQueryPreviewResult|null=null;
 previewValues:Record<string,string|null>={};
 previewRunning=false;
 designName='';
 designSelection:number[]=[];
 designItems:QueryReportDesignItem[]=[];
 designPage=1;designMore=false;designListOpen=false;
 activeDesign:QueryReportDesign|null=null;
 designPreview:QueryReportDesignPreview|null=null;
 private previewPending?:Subscription;
 readonly previewBooleanOptions=[{value:'true',label:'بله'},{value:'false',label:'خیر'}];
 private analyzedDocument='';
 private savedDocument='';
 private pending?:Subscription;
 discardAction:(()=>void)|null=null;
 readonly typeOptions:{value:QueryParameterType;label:string}[]=[
  {value:'text',label:'متن'},{value:'integer',label:'عدد صحیح'},{value:'decimal',label:'عدد اعشاری'},
  {value:'boolean',label:'بله / خیر'},{value:'date',label:'تاریخ'},{value:'datetime',label:'تاریخ و زمان'},{value:'identifier',label:'شناسه'}];
 readonly sourceOptions=[{value:'user',label:'کاربر'},{value:'system',label:'سیستم'}];
 constructor(private api:CustomQueryAuthorService){}
 ngOnInit(){this.loadList();}
 ngOnDestroy(){this.pending?.unsubscribe();this.previewPending?.unsubscribe();}
 get dirty(){return !!this.draft&&JSON.stringify(this.draft)!==this.savedDocument&&!this.historical;}
 get errors(){return this.draft?queryDraftErrors(this.draft):[];}
 get canSave(){return !this.busy&&!this.historical&&!!this.draft&&this.errors.length===0&&
  this.analysis?.structurallyValid===true&&this.analyzedDocument===JSON.stringify(this.draft);}
 get lines(){return Array.from({length:(this.draft?.sql??'').split('\n').length},(_,i)=>i+1);}
 get missingParameters(){const names=new Set((this.draft?.parameters??[]).map(p=>p.name.toLowerCase()));
  return (this.analysis?.usedParameters??[]).filter(n=>!names.has(n.toLowerCase())&&/^@[a-z_][a-z_0-9]{0,63}$/i.test(n));}
 private run<T>(request:Observable<T>,accept:(value:T)=>void,message:string){
  if(this.busy)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({
   next:value=>{this.busy=false;accept(value);},
   error:()=>{this.busy=false;this.error=message;}
  });
 }
 private confirmDiscard(action:()=>void){
  if(this.busy)return;
  if(this.dirty){this.discardAction=action;return;}
  action();
 }
 discard(){const action=this.discardAction;this.discardAction=null;action?.();}
 cancelDiscard(){this.discardAction=null;}
 requestClose(){this.confirmDiscard(()=>this.close.emit());}
 loadList(page=1){
  if(page<1)return;
  this.run(this.api.list(this.catalogGuid,page),value=>{this.items=value.items;this.page=value.page;this.hasMore=value.hasMore;},'دریافت فهرست کوئری‌ها ناموفق بود.');
 }
 private resetHistory(){this.historyOpen=false;this.revisions=[];this.historyPage=1;this.historyMore=false;}
 private copy(draft:CustomQueryDraft){return {...draft,parameters:draft.parameters.map(p=>({...p})),...(draft.outputLabels?{outputLabels:draft.outputLabels.map(c=>({...c}))}:{})};}
 private useSnapshot(value:CustomQueryDraftSnapshot,historical:boolean){
  if(value.draft.catalogGuid!==this.catalogGuid||value.executionAllowed!==false||value.draft.contractVersion!==1){
   this.error='ساختار نسخه دریافتی معتبر نیست.';return;
  }
  this.snapshot=value;this.draft=this.copy(value.draft);this.historical=historical;this.outputInspection=null;
  this.savedDocument=JSON.stringify(this.draft);this.resetPreview();this.resetDesign();this.changed();
 }
 createNew(){this.confirmDiscard(()=>{
  this.snapshot=null;this.draft=newQueryDraft(this.catalogGuid);this.historical=false;this.outputInspection=null;
  this.savedDocument=JSON.stringify(this.draft);this.resetPreview();this.resetDesign();this.changed();this.resetHistory();this.error='';this.notice='';
 });}
 open(item:CustomQueryDraftItem){this.confirmDiscard(()=>{
  this.run(this.api.read(item.queryGuid),value=>{this.useSnapshot(value,false);this.resetHistory();},'دریافت کوئری ناموفق بود.');
 });}
 latest(){const id=this.snapshot?.queryGuid;if(!id)return;
  this.confirmDiscard(()=>this.run(this.api.read(id),value=>this.useSnapshot(value,false),'بازخوانی نسخه جاری ناموفق بود.'));
 }
 loadHistory(page=1){
  const id=this.snapshot?.queryGuid;if(!id||page<1)return;
  this.run(this.api.history(id,page),value=>{this.historyOpen=true;this.revisions=value.items;this.historyPage=value.page;this.historyMore=value.hasMore;},'دریافت تاریخچه ناموفق بود.');
 }
 openRevision(item:CustomQueryDraftItem){this.confirmDiscard(()=>{
  this.run(this.api.read(item.queryGuid,item.revisionGuid),value=>this.useSnapshot(value,true),'دریافت نسخه ناموفق بود.');
 });}
 changed(){this.analysis=null;this.analyzedDocument='';this.notice='';this.previewResult=null;this.designPreview=null;this.designSelection=[];}
 private resetPreview(){this.previewValues={};this.previewResult=null;}
 get previewParameters(){return (this.draft?.parameters??[]).filter(p=>p.source==='user');}
 get canPreview(){return this.previewEnabled&&!!this.snapshot&&!this.dirty&&!this.busy&&!this.discardAction&&
  this.previewParameters.every(p=>!p.required||this.previewValues[p.name]!=null);}
 previewValue(p:CustomQueryParameter){return this.previewValues[p.name]??'';}
 isPreviewNull(p:CustomQueryParameter){return this.previewValues[p.name]==null;}
 setPreviewValue(p:CustomQueryParameter,value:string|null){
  if(this.busy||!this.previewEnabled)return;
  this.previewValues[p.name]=value;this.previewResult=null;this.designPreview=null;this.designSelection=[];
 }
 previewPlaceholder(p:CustomQueryParameter){
  switch(p.type){case 'date':return 'yyyy-MM-dd';case 'datetime':return 'yyyy-MM-ddTHH:mm:ss';
   case 'integer':return '123';case 'decimal':return '12.34';case 'identifier':return 'GUID';default:return 'مقدار پارامتر';}
 }
 preview(){
  const snapshot=this.snapshot;
  if(!this.canPreview||!snapshot)return;
  this.previewResult=null;this.designPreview=null;this.designSelection=[];this.error='';this.notice='';this.busy=true;this.previewRunning=true;
  const values:Record<string,string|null>={};
  for(const p of this.previewParameters)values[p.name]=this.previewValues[p.name]??null;
  this.previewPending=this.api.preview({queryGuid:snapshot.queryGuid,revisionGuid:snapshot.revisionGuid,values}).subscribe({
   next:result=>{
    this.busy=false;this.previewRunning=false;
    if(!result||result.queryGuid!==snapshot.queryGuid||result.revisionGuid!==snapshot.revisionGuid||
     result.metadataVerified!==true||result.previewLimit!==100||typeof result.hasMore!=='boolean'||
     !Array.isArray(result.columns)||!result.columns.length||result.columns.length>64||
     result.columns.some((col,i)=>!col||col.ordinal!==i+1||typeof col.label!=='string'||typeof col.sqlTypeName!=='string'||typeof col.nullable!=='boolean')||
     !Array.isArray(result.rows)||result.rows.length>100||
     result.rows.some(row=>!Array.isArray(row)||row.length!==result.columns.length||row.some(cell=>cell!==null&&typeof cell!=='string'))){
     this.error='ساختار نتیجه پیش‌نمایش معتبر نیست.';return;
    }
    this.previewResult=result;
   },
   error:()=>{this.busy=false;this.previewRunning=false;this.error='پیش‌نمایش ناموفق بود. مقادیر، دسترسی‌ها و ساختار کوئری را بررسی کنید.';}
  });
 }
 cancelPreview(){
  if(!this.previewRunning)return;
  this.previewPending?.unsubscribe();this.previewPending=undefined;
  this.previewRunning=false;this.busy=false;this.previewResult=null;this.notice='پیش‌نمایش لغو شد.';
 }
 private resetDesign(){
  this.designName='';this.designSelection=[];this.designItems=[];this.designPage=1;this.designMore=false;this.designListOpen=false;
  this.activeDesign=null;this.designPreview=null;
 }
 get canUseDesign(){return this.designEnabled&&this.canPreview;}
 get canCreateDesign(){return this.canUseDesign&&!!this.previewResult&&this.designName.trim().length>0&&this.designName.trim().length<=256&&
  this.designSelection.length>0&&this.designSelection.every(n=>this.previewResult!.columns.some(c=>c.ordinal===n));}
 get selectedDesignColumns(){return this.designSelection.map(n=>this.previewResult?.columns.find(c=>c.ordinal===n)).filter(c=>c!==undefined);}
 get activeDesignColumns(){return (this.activeDesign?.selectedOrdinals??[]).map(n=>this.activeDesign!.columns[n-1]);}
 private designValues():Record<string,string|null>{
  const values:Record<string,string|null>={};for(const p of this.previewParameters)values[p.name]=this.previewValues[p.name]??null;
  return values;
 }
 toggleDesignColumn(ordinal:number,checked:boolean){
  if(!this.canUseDesign||!this.previewResult?.columns.some(c=>c.ordinal===ordinal))return;
  this.designSelection=checked?[...new Set([...this.designSelection,ordinal])]:this.designSelection.filter(n=>n!==ordinal);
 }
 selectAllDesignColumns(){
  if(this.canUseDesign&&this.previewResult)this.designSelection=this.previewResult.columns.map(c=>c.ordinal);
 }
 clearDesignColumns(){if(this.canUseDesign)this.designSelection=[];}
 moveDesignColumn(index:number,delta:number){
  if(!this.canUseDesign)return;
  const target=index+delta;
  if(index<0||index>=this.designSelection.length||target<0||target>=this.designSelection.length)return;
  const next=[...this.designSelection];[next[index],next[target]]=[next[target],next[index]];this.designSelection=next;
 }
 private validDesign(d:QueryReportDesign,expectedId?:string){
  return !!d&&typeof d.guid==='string'&&!!d.guid&&(!expectedId||d.guid===expectedId)&&typeof d.name==='string'&&
   d.queryGuid===this.snapshot?.queryGuid&&d.revisionGuid===this.snapshot?.revisionGuid&&d.sourceKind==='query'&&d.runtimeAvailable===false&&
   Array.isArray(d.columns)&&d.columns.length>0&&d.columns.length<=64&&d.columns.every((c,i)=>c&&c.ordinal===i+1&&typeof c.label==='string'&&typeof c.sqlTypeName==='string')&&
   Array.isArray(d.selectedOrdinals)&&d.selectedOrdinals.length>0&&new Set(d.selectedOrdinals).size===d.selectedOrdinals.length&&
   d.selectedOrdinals.every(n=>Number.isInteger(n)&&n>=1&&n<=d.columns.length);
 }
 loadDesigns(page=1){
  const s=this.snapshot;if(!this.designEnabled||!s||this.dirty||this.busy||this.discardAction||page<1)return;
  this.run(this.api.listDesigns(s.queryGuid,s.revisionGuid,page),p=>{
   if(!p||p.page!==page||typeof p.hasMore!=='boolean'||!Array.isArray(p.items)||p.items.some(x=>!x||typeof x.guid!=='string'||typeof x.name!=='string')){
    this.error='ساختار فهرست طرح‌ها معتبر نیست.';return;
   }
   this.designItems=p.items;this.designPage=p.page;this.designMore=p.hasMore;this.designListOpen=true;
  },'دریافت طرح‌های گزارش ناموفق بود.');
 }
 get canStartIndependent(){return this.independentStartEnabled&&this.canUseDesign&&!!this.previewResult;}
 get canStartFromDesign(){return this.independentStartEnabled&&this.canUseDesign&&!!this.activeDesign&&this.validDesign(this.activeDesign);}
 startReport(){
  if(!this.canStartIndependent||!this.snapshot||!this.previewResult)return;
  const name=this.designName.trim()||this.snapshot.draft.title.trim();
  const selected=this.designSelection.length?[...this.designSelection]:this.previewResult.columns.map(c=>c.ordinal);
  if(!name||name.length>256||!selected.length||selected.some(n=>!this.previewResult!.columns.some(c=>c.ordinal===n)))return;
  this.saveDesign(name,selected,true);
 }
 startFromDesign(){
  if(!this.canStartFromDesign||!this.activeDesign)return;
  this.emitIndependent(this.activeDesign);
 }
 private emitIndependent(design:QueryReportDesign){
  if(!this.independentStartEnabled||!this.canUseDesign||!this.validDesign(design))return;
  this.startIndependent.emit({catalogGuid:this.catalogGuid,designGuid:design.guid,name:design.name,
   revisionGuid:design.revisionGuid,sampleValues:this.designValues()});
 }
 createDesign(){
  if(!this.canCreateDesign)return;
  this.saveDesign(this.designName.trim(),[...this.designSelection],false);
 }
 private saveDesign(name:string,selected:number[],start:boolean){
  const s=this.snapshot;if(!s)return;
  this.run(this.api.createDesign({name,queryGuid:s.queryGuid,revisionGuid:s.revisionGuid,
   selectedOrdinals:selected,values:this.designValues()}),d=>{
   if(!this.validDesign(d)||JSON.stringify(d.selectedOrdinals)!==JSON.stringify(selected)){this.error='ساختار طرح دریافتی معتبر نیست.';return;}
   this.activeDesign=d;this.designPreview=null;this.designName='';this.designSelection=[];
   this.designListOpen=false;this.notice='طرح گزارش ذخیره شد.';
   if(start)this.emitIndependent(d);
  },'ذخیره طرح گزارش ناموفق بود؛ انتخاب ستون‌ها محفوظ است.');
 }
 openDesign(item:QueryReportDesignItem){
  if(!this.canUseDesign)return;
  this.activeDesign=null;this.designPreview=null;
  this.run(this.api.readDesign(item.guid,this.designValues()),d=>{
   if(!this.validDesign(d,item.guid)){this.error='ساختار طرح دریافتی معتبر نیست.';return;}
   this.activeDesign=d;
  },'بازخوانی طرح گزارش ناموفق بود.');
 }
 runDesignPreview(){
  const d=this.activeDesign;if(!this.canUseDesign||!d||!this.validDesign(d))return;
  this.designPreview=null;
  this.run(this.api.previewDesign(d.guid,this.designValues()),p=>{
   if(!p||!this.validDesign(p.design,d.guid)||JSON.stringify(p.design.selectedOrdinals)!==JSON.stringify(d.selectedOrdinals)||
    p.previewLimit!==100||typeof p.hasMore!=='boolean'||!Array.isArray(p.rows)||p.rows.length>100||
    p.rows.some(r=>!Array.isArray(r)||r.length!==d.selectedOrdinals.length||r.some(v=>v!==null&&typeof v!=='string'))){
    this.error='ساختار پیش‌نمایش طرح معتبر نیست.';return;
   }
   this.activeDesign=p.design;this.designPreview=p;
  },'پیش‌نمایش طرح گزارش ناموفق بود.');
 }
 sqlChanged(){this.outputInspection=null;this.changed();}
 outputLabel(column:CustomQueryOutputColumn){
  return this.draft?.outputLabels?.find(c=>c.ordinal===column.ordinal&&c.name===column.name)?.label??'';
 }
 get staleOutputLabels(){
  if(!this.outputInspection)return [];
  const columns=this.outputInspection.columns;
  return (this.draft?.outputLabels??[]).filter(label=>!columns.some(c=>c.ordinal===label.ordinal&&c.name===label.name));
 }
 setOutputLabel(column:CustomQueryOutputColumn,label:string){
  if(!this.draft||this.historical||this.busy||!this.outputInspection?.complete||
   !this.outputInspection.columns.some(c=>c.ordinal===column.ordinal&&c.name===column.name))return;
  const labels=(this.draft.outputLabels??[]).filter(c=>c.ordinal!==column.ordinal||c.name!==column.name);
  if(label.trim())labels.push({ordinal:column.ordinal,name:column.name,label});
  this.draft.outputLabels=labels.sort((a,b)=>a.ordinal-b.ordinal);this.changed();
 }
 removeOutputLabel(ordinal:number,name:string){
  if(!this.draft||this.historical||this.busy)return;
  this.draft.outputLabels=(this.draft.outputLabels??[]).filter(c=>c.ordinal!==ordinal||c.name!==name);this.changed();
 }
 outputType(hint:string){
  const types:Record<string,string>={number:'عددی',text:'متنی',date:'تاریخ و زمان',boolean:'بله / خیر',identifier:'شناسه'};
  return types[hint]??'نامشخص';
 }
 addParameter(name=''){
  if(!this.draft||this.historical||this.busy||this.draft.parameters.length>=100)return;
  this.draft.parameters.push({name,label:name.replace(/^@/,''),type:'text',required:true,source:'user'});this.changed();
 }
 addMissing(){
  const names=this.missingParameters;
  for(const name of names)this.addParameter(name);
 }
 removeParameter(index:number){if(this.draft&&!this.historical&&!this.busy){this.draft.parameters.splice(index,1);this.changed();}}
 setType(p:CustomQueryParameter,value:QueryParameterType){p.type=value;this.changed();}
 setSource(p:CustomQueryParameter,value:'user'|'system'){p.source=value;this.changed();}
 analyze(){
  if(!this.draft||this.historical||this.busy)return;
  const submitted=this.copy(this.draft);
  // Allow incomplete declarations so the AST can suggest missing parameter names.
  this.changed();
  this.run(this.api.analyze(submitted),value=>{
   if(JSON.stringify(this.draft)!==JSON.stringify(submitted))return;
   if(value.executionAllowed!==false){this.error='پاسخ تحلیل معتبر نیست.';return;}
   this.outputInspection=value.outputInspection?.metadataVerified===false?value.outputInspection:null;
   this.analysis=value;this.analyzedDocument=JSON.stringify(submitted);
  },'تحلیل ساختار کوئری ناموفق بود.');
 }
 save(){
  if(!this.canSave||!this.draft)return;
  const draft=this.copy(this.draft);
  const request=this.snapshot?this.api.save(saveQueryDraftRequest(this.snapshot,draft)):this.api.create(draft);
  this.run(request,value=>{
   this.useSnapshot(value,false);this.resetHistory();
   if(this.error)return;
   this.notice='نسخه '+value.version+' ذخیره شد.';
   // Refresh list separately; do not overwrite the saved snapshot if listing fails.
   const notice=this.notice;
   this.run(this.api.list(this.catalogGuid,1),p=>{this.items=p.items;this.page=p.page;this.hasMore=p.hasMore;this.notice=notice;},'نسخه ذخیره شد؛ بازخوانی فهرست ناموفق بود.');
  },'ذخیره ناموفق بود؛ ممکن است نسخه تغییر کرده باشد. تغییرات شما محفوظ است.');
 }
 syncScroll(){if(this.sqlInput&&this.lineGutter)this.lineGutter.nativeElement.scrollTop=this.sqlInput.nativeElement.scrollTop;}
 jump(diagnostic:QueryDraftDiagnostic){
  const input=this.sqlInput?.nativeElement;if(!input||!diagnostic.line||!this.draft)return;
  const lines=this.draft.sql.split('\n'),line=Math.min(Math.max(1,diagnostic.line),lines.length);
  const start=lines.slice(0,line-1).reduce((n,s)=>n+s.length+1,0)+Math.min(lines[line-1].length,Math.max(0,(diagnostic.column??1)-1));
  input.focus();input.setSelectionRange(start,Math.min(start+1,input.value.length));
 }
 diagnosticLabel(code:string){
  const labels:Record<string,string>={sql_syntax:'خطای ساختار SQL',single_select_required:'فقط یک دستور SELECT مجاز است',select_into:'SELECT INTO مجاز نیست',
   variable_assignment:'مقداردهی متغیر مجاز نیست',undeclared_parameter:'پارامتر تعریف نشده',unused_parameter:'پارامتر بدون استفاده',duplicate_parameter:'نام پارامتر تکراری است',
   invalid_parameter:'تعریف پارامتر معتبر نیست',invalid_parameters:'تعداد پارامترها معتبر نیست',invalid_title:'عنوان معتبر نیست',invalid_sql_length:'متن SQL خالی یا بیش از حد طولانی است',
   catalog_required:'مجموعه اطلاعات مشخص نیست',cross_catalog_reference:'ارجاع به دیتابیس دیگر مجاز نیست',temporary_source:'جدول موقت مجاز نیست',
   global_variable:'متغیر عمومی مجاز نیست',external_source:'منبع خارجی مجاز نیست',unresolved_table_function:'تابع جدولی پشتیبانی نمی‌شود',
   variable_table_source:'متغیر جدولی مجاز نیست',invalid_parameter_reference:'ارجاع پارامتر معتبر نیست',unsupported_version:'نسخه قرارداد پشتیبانی نمی‌شود',draft_required:'پیش‌نویس لازم است',
   output_wildcard:'به جای * ستون‌ها را مشخص کنید',output_name_required:'برای عبارت خروجی نام یکتا (Alias) تعیین کنید',
   output_duplicate_name:'نام ستون خروجی تکراری است',output_width_mismatch:'تعداد ستون‌های بخش‌های ترکیبی برابر نیست',
   output_non_tabular:'خروجی غیرجدولی قابل شناسایی نیست',output_too_wide:'تعداد ستون‌های خروجی بیش از حد مجاز است',
   output_unresolved:'ساختار خروجی قابل شناسایی نیست',invalid_output_labels:'عنوان‌های خروجی با ستون‌های فعلی منطبق نیستند؛ عنوان‌های قدیمی را بررسی کنید'};
  return labels[code]??'ساختار پیش‌نویس معتبر نیست';
 }
}
