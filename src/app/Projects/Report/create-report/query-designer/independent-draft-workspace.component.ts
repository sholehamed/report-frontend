import {Component,Input,Output,EventEmitter,OnChanges,SimpleChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Observable,Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {CustomQueryAuthorService,CustomQueryDraftItem} from './custom-query-author.service';
import {CompositionAuthorService} from './composition-author.service';
import {SemanticSourceService,SemanticItem,SemanticSourceDescriptor} from './semantic-source.service';
import {IndependentReportService,IndependentDatasetManifest,IndependentDatasetReference,IndependentDraft,IndependentSourceKind,IndependentQueryStart,IndependentCompositionStart,IndependentReportStart} from './independent-report.service';
import {ParameterDesignerComponent} from './parameter-designer.component';
import {IndependentSaved,IndependentSavedDefinition,IndependentDraftTarget} from './independent-report.service';
import {bindingKey,ParameterDocument,ParameterDefinition,scalarControl,validTargets,validTableSource,validQuerySource} from './parameter-profile.service';
import {queryParameterTypes} from './custom-query-draft';
import {cascadeOrder} from './parameter-cascade';

type Item={guid:string;name:string};
type PickerKind=IndependentSourceKind|'table';
type Page<T>={page:number;hasMore:boolean;items:T[]};
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const label=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=256&&!/[\x00-\x1f\x7f-\x9f]/.test(v);
function occurrenceId(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
function sameManifest(a:IndependentDatasetManifest,b:IndependentDatasetManifest){
 return a?.contractVersion===1&&Array.isArray(a.datasets)&&a.datasets.length===b.datasets.length&&
 a.datasets.every((d,i)=>d?.datasetGuid===b.datasets[i].datasetGuid&&d.designGuid===b.datasets[i].designGuid&&
 d.sourceKind===b.datasets[i].sourceKind&&d.label===b.datasets[i].label);
}
@Component({selector:'app-independent-draft-workspace',standalone:true,imports:[FormsModule,PanelModule,ButtonModule,InputTextModule,DropdownComponent,ParameterDesignerComponent],
 templateUrl:'./independent-draft-workspace.component.html',styleUrl:'./independent-draft-workspace.component.scss'})
export class IndependentDraftWorkspaceComponent implements OnChanges,OnDestroy{
 @Input({required:true}) catalogGuid='';
 @Input() catalogName='';
 @Input() guided=false;
 @Input() singleQuery=false;
 @Input() viewOnly=false;
 @Input() directReportGuid='';
 @Input() initialQuery:IndependentQueryStart|null=null;
 @Input() initialComposition:IndependentCompositionStart|null=null;
 quickStart:IndependentReportStart|null=null;
 @Input() enabled=false;
 @Input() queryEnabled=false;
 @Input() compositionEnabled=false;
 @Input() independentLookupsEnabled=false;
 @Input() independentTableLayoutsEnabled=false;
 @Input() tableOptionsEnabled=false;
 @Input() viewOptionsEnabled=false;
 @Input() cascadesEnabled=false;
 @Input() queryOptionsEnabled=false;
 @Input() queryInputBindingsEnabled=false;
 @Output() close=new EventEmitter<void>();
 @Output() reportSaved=new EventEmitter<IndependentSaved>();
 @Output() definitionOpened=new EventEmitter<IndependentSavedDefinition>();
 datasets:IndependentDatasetReference[]=[];
 draft:IndependentDraft|null=null;
 parameterOpen=false;
 saveAttempted=false;
 savedReport:IndependentSaved|null=null;
 savedItems:Item[]=[];
 savedPage=1;savedMore=false;savedListReady=false;
 savedDefinition:IndependentSavedDefinition|null=null;
 previewOpen=false;
 kind:PickerKind='query';
 tables:SemanticItem[]=[];tableGuid='';tableDetail:SemanticSourceDescriptor|null=null;tableFields:string[]=[];tableSearch='';tableCreating=false;
 queries:CustomQueryDraftItem[]=[];history:CustomQueryDraftItem[]=[];designs:Item[]=[];
 queryPage=1;queryMore=false;historyPage=1;historyMore=false;designPage=1;designMore=false;
 queryGuid='';revisionGuid='';designGuid='';name='';
 busy=false;error='';notice='';confirmClose=false;
 private pending?:Subscription;
 private cleanup?:Subscription;
 constructor(private queryApi:CustomQueryAuthorService,private compositionApi:CompositionAuthorService,private api:IndependentReportService,private sourceApi:SemanticSourceService){}
 get available(){return this.enabled&&(this.queryEnabled||(!this.singleQuery&&this.compositionEnabled));}
 get locked(){return !this.available||this.busy||!!this.draft||this.confirmClose||this.parameterOpen||this.previewOpen||this.saveAttempted;}
 get kindOptions(){if(this.singleQuery)return this.queryEnabled?[{value:'query',label:'گزارش کوئری'}]:[];return [...(this.queryEnabled?[{value:'table',label:'جدول / نما'},{value:'query',label:'گزارش کوئری'}]:[]),...(this.compositionEnabled?[{value:'composition',label:'گزارش ترکیبی'}]:[])];}
 get queryOptions(){return this.queries.map(q=>({value:q.queryGuid,label:q.title+' · نسخه '+q.version}));}
 get historyOptions(){return this.history.map(q=>({value:q.revisionGuid,label:'نسخه '+q.version+' · '+q.title}));}
 get designOptions(){return this.designs.map(d=>({value:d.guid,label:d.name}));}
 private allows(kind:IndependentSourceKind){return this.available&&(kind==='query'?this.queryEnabled:!this.singleQuery&&this.compositionEnabled);}
 private pickerAllowed(kind:PickerKind){return (!this.singleQuery||kind==='query')&&this.allows(kind==='table'?'query':kind);}
 ngOnChanges(changes:SimpleChanges){
  if(['catalogGuid','enabled','queryEnabled','compositionEnabled','directReportGuid'].some(k=>changes[k]&&!changes[k].firstChange)){
   this.cancel();this.clearSavedInventory();this.savedReport=null;
  }
  if(changes['catalogGuid']&&!changes['catalogGuid'].firstChange){
   this.datasets=[];this.draft=null;this.parameterOpen=false;this.saveAttempted=false;this.confirmClose=false;this.quickStart=null;this.clearPicker();
  }
  if(!this.pickerAllowed(this.kind)){this.cancel();this.clearPicker();this.kind=this.queryEnabled?'query':'composition';}
  if(!this.available||this.datasets.some(d=>!this.allows(d.sourceKind))){
   this.cancel();this.datasets=[];this.draft=null;this.parameterOpen=false;this.savedReport=null;this.clearPicker();this.confirmClose=false;this.quickStart=null;
  }
  if(this.directReportGuid){
   if(changes['directReportGuid']||changes['enabled']||changes['queryEnabled']||changes['compositionEnabled'])this.openDirectReport();
   return;
  }
  if(!this.datasets.length&&!this.draft&&!this.busy){
   if(this.initialQuery&&this.initialComposition){
    this.error='فقط یک طرح اولیه برای ساخت گزارش انتخاب کنید.';return;
   }
   if(changes['initialQuery']&&this.initialQuery)this.beginDirect(this.initialQuery,'query');
   else if(changes['initialComposition']&&this.initialComposition)this.beginDirect(this.initialComposition,'composition');
   else if(!this.singleQuery&&this.guided&&this.queryEnabled&&changes['guided']?.firstChange){this.kind='table';this.loadTables();}
  }
 }
 private beginDirect(start:IndependentReportStart,kind:IndependentSourceKind){
  if(!this.allows(kind))return;
  if(start.catalogGuid!==this.catalogGuid||!guid(start.designGuid)||!label(start.name)||
   (kind==='query'?(start.sourceKind==='composition'||!guid(start.revisionGuid)):start.sourceKind!=='composition')){
   this.error='طرح انتخابی برای ساخت گزارش معتبر نیست.';return;
  }
  this.quickStart=start;
  this.datasets=[{datasetGuid:occurrenceId(),sourceKind:kind,designGuid:start.designGuid,label:start.name.trim()}];
  this.capture();
 }
 ngOnDestroy(){this.pending?.unsubscribe();this.cleanup?.unsubscribe();}
 private run<T>(request:Observable<T>,accept:(data:T)=>void,message:string){
  if(this.busy||!this.available)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({next:data=>{this.busy=false;accept(data);},error:()=>{this.busy=false;this.error=message;}});
 }
 cancel(){this.pending?.unsubscribe();this.pending=undefined;this.busy=false;this.tableCreating=false;}
 private clearPicker(){this.tables=[];this.tableGuid='';this.tableDetail=null;this.tableFields=[];this.tableSearch='';this.queries=[];this.history=[];this.designs=[];this.queryGuid='';this.revisionGuid='';this.designGuid='';this.name='';this.queryPage=1;this.queryMore=false;this.historyPage=1;this.historyMore=false;this.designPage=1;this.designMore=false;}
 private clearDesigns(){this.designs=[];this.designGuid='';this.name='';this.designPage=1;this.designMore=false;}
 changeKind(value:unknown){
  if(this.locked||(value!=='query'&&value!=='composition'&&value!=='table')||!this.pickerAllowed(value))return;
  this.kind=value;this.clearPicker();
  if(value==='table')this.loadTables();
 }
 loadTables(){
  if(this.singleQuery||this.locked||this.kind!=='table'||!this.queryEnabled||!guid(this.catalogGuid))return;
  this.clearPicker();
  this.run(this.sourceApi.sources(this.catalogGuid),items=>{
   if(!Array.isArray(items)||items.some(x=>!guid(x?.guid)||!label(x?.name))||
    new Set(items.map(x=>x.guid)).size!==items.length){this.error='فهرست منابع معتبر نیست.';return;}
   this.tables=items;
  },'دریافت منابع اطلاعاتی ناموفق بود.');
 }
 chooseTable(value:unknown){
  if(this.locked||this.kind!=='table'||!this.queryEnabled)return;
  const item=this.tables.find(x=>x.guid===value);
  this.tableGuid=item?.guid??'';this.tableDetail=null;this.tableFields=[];this.tableSearch='';this.name='';this.error='';
  if(!item)return;
  this.run(this.sourceApi.descriptor(item.guid),d=>{
   if(!d||d.contractVersion!==1||d.guid!==item.guid||!label(d.name)||
    (d.kind!=='table'&&d.kind!=='view')||!Array.isArray(d.fields)||
    d.fields.some(f=>!guid(f?.guid)||!label(f?.name)||typeof f.fieldType!=='string'||typeof f.available!=='boolean'||
    !(f.nullable===null||typeof f.nullable==='boolean'))||new Set(d.fields.map(f=>f.guid)).size!==d.fields.length){
    this.error='جدول یا نمای قابل استفاده یافت نشد؛ منبع دیگری را انتخاب کنید.';return;
   }
   this.tableDetail=d;this.name=d.name.trim();
  },'دریافت فیلدهای منبع ناموفق بود.');
 }
 get tableCandidates(){
  return (this.tableDetail?.fields??[]).filter(f=>f.available&&['number','text','date','boolean','identifier','guid'].includes(f.fieldType));
 }
 get visibleTableFields(){
  const term=this.tableSearch.trim().toLocaleLowerCase();
  return this.tableCandidates.filter(f=>!term||f.name.toLocaleLowerCase().includes(term));
 }
 toggleTableField(id:string,checked:boolean){
  if(this.locked||this.kind!=='table'||!this.tableCandidates.some(f=>f.guid===id))return;
  if(!checked)this.tableFields=this.tableFields.filter(f=>f!==id);
  else if(this.tableFields.length<64&&!this.tableFields.includes(id))this.tableFields=[...this.tableFields,id];
 }
 selectAllTableFields(){
  if(!this.locked&&this.kind==='table'&&this.tableCandidates.length<=64)this.tableFields=this.tableCandidates.map(f=>f.guid);
 }
 private addTable(){
  const catalog=this.catalogGuid,selected=this.tableGuid,name=this.name.trim(),fields=[...this.tableFields];
  // The existing server endpoint generates and verifies the immutable query design;
  // no authored SQL or caller-supplied physical names cross this boundary.
  this.tableCreating=true;this.busy=true;this.error='';this.notice='';
  this.pending=this.queryApi.createTableDesign(name,catalog,selected,fields).subscribe({
   next:d=>{
    this.busy=false;this.tableCreating=false;
    if(!this.available||!this.queryEnabled||this.catalogGuid!==catalog||this.kind!=='table'||this.tableGuid!==selected)return;
    if(!d||!guid(d.guid)||!guid(d.queryGuid)||!guid(d.revisionGuid)||d.name!==name||
     d.sourceKind!=='query'||d.runtimeAvailable!==false||!Array.isArray(d.columns)||d.columns.length!==fields.length||
     d.columns.some((c,i)=>!c||c.ordinal!==i+1)||!Array.isArray(d.selectedOrdinals)||
     d.selectedOrdinals.length!==fields.length||d.selectedOrdinals.some((n,i)=>n!==i+1)){
     this.error='پاسخ ساخت طرح معتبر نیست؛ ممکن است طرح ذخیره شده باشد. پیش از تلاش مجدد فهرست طرح‌ها را بررسی کنید.';return;
    }
    this.quickStart=null;
    this.datasets=[...this.datasets,{datasetGuid:occurrenceId(),sourceKind:'query',designGuid:d.guid,label:name}];
    this.tableGuid='';this.tableDetail=null;this.tableFields=[];this.tableSearch='';this.name='';
    this.notice='منبع به مجموعه‌های داده اضافه شد.';
   },
   error:err=>{
    this.busy=false;this.tableCreating=false;
    this.error=err?.status===400?'ساخت طرح منبع ناموفق بود؛ اتصال، دسترسی و فیلدها را بررسی کنید.':
     'نتیجه ساخت طرح نامشخص است؛ ممکن است طرح ذخیره شده باشد. پیش از تلاش مجدد فهرست طرح‌ها را بررسی کنید.';
   }
  });
 }
 private validPage<T>(p:Page<T>,page:number){return p?.page===page&&typeof p.hasMore==='boolean'&&Array.isArray(p.items)&&p.items.length<=50;}
 private validQueries(items:CustomQueryDraftItem[],history=false){return items.every(q=>guid(q?.queryGuid)&&guid(q?.revisionGuid)&&label(q?.title)&&Number.isInteger(q.version)&&q.version>0)&&new Set(items.map(q=>history?q.revisionGuid:q.queryGuid)).size===items.length;}
 loadQueries(page=1){
  if(this.locked||this.kind!=='query'||!guid(this.catalogGuid)||page<1)return;
  this.clearPicker();
  this.run(this.queryApi.list(this.catalogGuid,page),p=>{
   if(!this.validPage(p,page)||!this.validQueries(p.items)){this.error='فهرست کوئری معتبر نیست.';return;}
   this.queries=p.items;this.queryPage=page;this.queryMore=p.hasMore;
  },'دریافت کوئری‌ها ناموفق بود.');
 }
 chooseQuery(id:unknown){
  if(this.locked||this.kind!=='query')return;
  const q=this.queries.find(x=>x.queryGuid===id);
  this.queryGuid=q?.queryGuid??'';this.revisionGuid=q?.revisionGuid??'';this.history=q?[q]:[];
  this.historyPage=1;this.historyMore=false;this.clearDesigns();
 }
 loadHistory(page=1){
  if(this.locked||!this.queryGuid||this.kind!=='query'||page<1)return;
  const query=this.queryGuid;this.clearDesigns();
  this.run(this.queryApi.history(query,page),p=>{
   if(!this.validPage(p,page)||!this.validQueries(p.items,true)||p.items.some(x=>x.queryGuid!==query)){this.error='نسخه‌های کوئری معتبر نیستند.';return;}
   this.history=p.items;this.historyPage=page;this.historyMore=p.hasMore;
   if(!this.history.some(x=>x.revisionGuid===this.revisionGuid))this.revisionGuid='';
  },'دریافت نسخه‌ها ناموفق بود.');
 }
 chooseRevision(id:unknown){
  if(this.locked||this.kind!=='query')return;
  this.revisionGuid=this.history.find(x=>x.revisionGuid===id)?.revisionGuid??'';this.clearDesigns();
 }
 loadDesigns(page=1){
  if(this.locked||this.kind==='table'||page<1||!this.allows(this.kind)||this.kind==='query'&&(!this.queryGuid||!this.revisionGuid))return;
  const request=this.kind==='query'?this.queryApi.listDesigns(this.queryGuid,this.revisionGuid,page):this.compositionApi.list(page);
  this.clearDesigns();
  this.run<Page<Item>>(request,p=>{
   if(!this.validPage(p,page)||!p.items.every(d=>guid(d?.guid)&&label(d?.name))||new Set(p.items.map(d=>d.guid)).size!==p.items.length){this.error='فهرست طرح‌ها معتبر نیست.';return;}
   this.designs=p.items;this.designPage=page;this.designMore=p.hasMore;
  },'دریافت طرح‌ها ناموفق بود.');
 }
 chooseDesign(id:unknown){
  if(this.locked||this.kind==='table')return;
  const d=this.designs.find(x=>x.guid===id);this.designGuid=d?.guid??'';this.name=d?.name??'';
 }
 private uniqueName(value:string,except?:string){return !this.datasets.some(d=>d.datasetGuid!==except&&d.label.trim().toUpperCase()===value.trim().toUpperCase());}
 get canAdd(){
  if(this.locked||this.datasets.length>=(this.singleQuery?1:8)||!this.pickerAllowed(this.kind)||!label(this.name)||!this.uniqueName(this.name))return false;
  if(this.kind==='table')return this.queryEnabled&&guid(this.catalogGuid)&&guid(this.tableGuid)&&this.tableDetail?.guid===this.tableGuid&&
   this.tableFields.length>0&&this.tableFields.length<=64&&new Set(this.tableFields).size===this.tableFields.length&&
   this.tableFields.every(id=>this.tableCandidates.some(f=>f.guid===id));
  return this.designs.some(d=>d.guid===this.designGuid);
 }
 add(){
  if(!this.canAdd)return;
  if(this.kind==='table'){this.addTable();return;}
  this.quickStart=null;this.datasets=[...this.datasets,{datasetGuid:occurrenceId(),label:this.name.trim(),sourceKind:this.kind,designGuid:this.designGuid}];
  this.name='';this.designGuid='';
 }
 rename(id:string,value:string){if(!this.locked)this.datasets=this.datasets.map(d=>d.datasetGuid===id?{...d,label:value}:d);}
 remove(id:string){if(!this.locked){this.quickStart=null;this.datasets=this.datasets.filter(d=>d.datasetGuid!==id);}}
 move(i:number,delta:number){
  const n=i+delta;if(this.locked||i<0||n<0||i>=this.datasets.length||n>=this.datasets.length)return;
  const ds=[...this.datasets];[ds[i],ds[n]]=[ds[n],ds[i]];this.datasets=ds;
 }
 get canCapture(){return !this.locked&&guid(this.catalogGuid)&&this.datasets.length>=1&&this.datasets.length<=(this.singleQuery?1:8)&&
  this.datasets.every(d=>this.allows(d.sourceKind)&&label(d.label)&&this.uniqueName(d.label,d.datasetGuid));}
 private validDraft(d:IndependentDraft,m:IndependentDatasetManifest){
  if(!guid(d?.draftGuid)||d.catalogGuid!==this.catalogGuid||d.metadataVerified!==false||d.executionAllowed!==false||
   typeof d.expiresAt!=='string'||!Number.isFinite(Date.parse(d.expiresAt))||!sameManifest(d.manifest,m)||
   !Array.isArray(d.targets)||!validTargets(d.targets.map(t=>t?.target)))return false;
  return this.validOccurrenceTargets(d.targets,m);
 }
 private validOccurrenceTargets(targets:IndependentDraftTarget[],m:IndependentDatasetManifest){
  if(!Array.isArray(targets)||!validTargets(targets.map(t=>t?.target)))return false;
  const occurrences=new Map(m.datasets.map(x=>[x.datasetGuid,x]));
  return targets.every(t=>{const occurrence=occurrences.get(t.datasetGuid);
   return !!occurrence&&guid(t.target.binding.datasetGuid)&&guid(t.target.binding.revisionGuid)&&
    (occurrence.sourceKind==='query'?t.target.binding.datasetGuid===t.datasetGuid:!occurrences.has(t.target.binding.datasetGuid));});
 }
 private clearSavedInventory(){this.savedItems=[];this.savedPage=1;this.savedMore=false;this.savedListReady=false;this.savedDefinition=null;this.previewOpen=false;}
 get canBrowseSaved(){return this.available&&!this.busy&&!this.confirmClose&&!this.parameterOpen&&!this.previewOpen&&guid(this.catalogGuid);}
 loadSaved(page=1){
  if(!this.canBrowseSaved||!Number.isInteger(page)||page<1||page>100000)return;
  this.savedItems=[];this.savedMore=false;this.savedListReady=false;this.savedDefinition=null;
  this.run(this.api.list(page),p=>{
   if(!this.validPage(p,page)||!p.items.every(x=>guid(x?.guid)&&label(x?.name))||new Set(p.items.map(x=>x.guid)).size!==p.items.length){
    this.error='فهرست گزارش‌ها معتبر نیست.';return;
   }
   this.savedItems=p.items;this.savedPage=page;this.savedMore=p.hasMore;this.savedListReady=true;
  },'دریافت گزارش‌های ذخیره‌شده ناموفق بود.');
 }
 private validSavedDocument(document:ParameterDocument,targets:IndependentDraftTarget[]){
  if(!document||document.contractVersion!==1||!Array.isArray(document.parameters)||document.parameters.length>100)return false;
  const allowed=new Map(targets.filter(x=>!x.target.system).map(x=>[bindingKey(x.target.binding),x.target]));
  const used=new Set<string>(),ids=new Set<string>(),keys=new Set<string>();
  for(const p of document.parameters){
   if(!p||!guid(p.id)||ids.has(p.id)||typeof p.key!=='string'||!/^[a-z_][a-z_0-9]{0,63}$/i.test(p.key)||keys.has(p.key.toUpperCase())||
    !queryParameterTypes.includes(p.type)||p.cardinality!=='single'||typeof p.required!=='boolean'||
    !p.presentation||!label(p.presentation.label)||!['visible','readonly','hidden'].includes(p.presentation.visibility)||
    !['free','manual','organization','table','query'].includes(p.valueSource)||p.presentation.control!==scalarControl(p.type,p.valueSource)||
    !Number.isInteger(p.presentation.order)||!Array.isArray(p.options)||p.options.length>100||
    p.options.some(o=>!o||typeof o.value!=='string'||!label(o.label))||(p.valueSource==='manual')!==(p.options.length>0)||
    !Array.isArray(p.bindings)||p.bindings.length<1||p.bindings.length>32||
    p.default!=null&&(!['value','null'].includes(p.default.mode)||!Array.isArray(p.default.values)||
     p.default.values.length!==(p.default.mode==='value'?1:0)||p.default.values.some(v=>typeof v!=='string')))return false;
   if(p.valueSource==='table'?(!validTableSource(p.tableSource,p.type)||!guid(p.tableSource.tableGuid)||!guid(p.tableSource.fieldGuid)||
    p.tableSource.displayFieldGuid!=null&&!guid(p.tableSource.displayFieldGuid)):p.tableSource!=null)return false;
   if(p.valueSource==='query'?(!validQuerySource(p.querySource,p.type)||!guid(p.querySource.queryGuid)||!guid(p.querySource.revisionGuid)):p.querySource!=null)return false;
   ids.add(p.id);keys.add(p.key.toUpperCase());
   for(const binding of p.bindings){
    if(!binding||binding.kind!=='sql'||!guid(binding.datasetGuid)||!guid(binding.revisionGuid)||typeof binding.sqlParameter!=='string'||
     binding.fieldGuid!=null||binding.filterGuid!=null)return false;
    const key=bindingKey(binding),target=allowed.get(key);
    if(!target||target.type!==p.type||target.required&&!p.required||used.has(key))return false;
    used.add(key);
   }
  }
  return used.size===allowed.size&&document.parameters.filter(p=>p.valueSource==='query'||p.valueSource==='table').length<=16&&!!cascadeOrder(document.parameters);
 }
 private validSavedDefinition(d:IndependentSavedDefinition,item:Item,expectedCatalog=this.catalogGuid){
  if(!d||d.guid!==item.guid||d.name!==item.name||!label(d.name)||!guid(d.catalogGuid)||d.catalogGuid!==expectedCatalog||d.metadataVerified!==false||d.executionAllowed!==false||
   d.manifest?.contractVersion!==1||!Array.isArray(d.manifest.datasets)||d.manifest.datasets.length<1||d.manifest.datasets.length>8)return false;
  const datasets=d.manifest.datasets;
  if(!datasets.every(x=>x&&guid(x.datasetGuid)&&guid(x.designGuid)&&label(x.label)&&
   (x.sourceKind==='query'||x.sourceKind==='composition')&&this.allows(x.sourceKind))||
   new Set(datasets.map(x=>x.datasetGuid)).size!==datasets.length||
   new Set(datasets.map(x=>x.label.trim().toUpperCase())).size!==datasets.length)return false;
  return this.validOccurrenceTargets(d.targets,d.manifest)&&this.validSavedDocument(d.parameters,d.targets);
 }
 openDirectReport(){
  if(!this.available||this.busy)return;
  const id=this.directReportGuid;if(!guid(id)){this.error='شناسه گزارش معتبر نیست.';return;}
  this.savedDefinition=null;this.previewOpen=false;
  this.run(this.api.definition(id),d=>{
   if(!d||!guid(d.catalogGuid)||!this.validSavedDefinition(d,{guid:id,name:d.name},d.catalogGuid)){this.error='تعریف گزارش معتبر نیست یا به منابع آن دسترسی ندارید.';return;}
   this.savedDefinition=d;this.previewOpen=true;this.definitionOpened.emit(d);
  },'باز کردن گزارش ناموفق بود؛ ممکن است دسترسی یا منابع آن تغییر کرده باشند.');
 }
 openSaved(id:string){
  if(!this.canBrowseSaved)return;
  const item=this.savedItems.find(x=>x.guid===id)??(this.savedReport?.guid===id?this.savedReport:undefined);
  if(!item||!guid(id))return;
  this.savedDefinition=null;
  this.run(this.api.definition(id),d=>{
   if(!this.validSavedDefinition(d,item)){this.error='تعریف گزارش با مجموعه اطلاعات جاری یا منابع مجاز سازگار نیست.';return;}
   this.savedDefinition=d;this.notice='تعریف گزارش باز شد؛ هنوز داده‌ای اجرا نشده است.';
  },'باز کردن گزارش ناموفق بود؛ ممکن است دسترسی یا منابع آن تغییر کرده باشند.');
 }
 closeSaved(){if(!this.busy&&!this.previewOpen)this.savedDefinition=null;}
 get canOpenPreview(){return this.canBrowseSaved&&!!this.savedDefinition;}
 openPreview(){if(this.canOpenPreview)this.previewOpen=true;}
 closePreview(){this.previewOpen=false;if(this.directReportGuid)this.close.emit();}
 parameterSourceLabel(p:ParameterDefinition){
  return ({free:'ورودی آزاد',manual:'گزینه‌های دستی',organization:'سازمان جاری',table:'جدول یا نما',query:'کوئری'})[p.valueSource];
 }
 parameterVisibilityLabel(p:ParameterDefinition){
  return ({visible:'قابل ورود',readonly:'فقط‌خواندنی',hidden:'مخفی'})[p.presentation.visibility];
 }
 capture(){
  if(!this.canCapture)return;
  const manifest:IndependentDatasetManifest={contractVersion:1,datasets:this.datasets.map(d=>({...d,label:d.label.trim()}))};
  this.run(this.api.capture(manifest),d=>{
   if(!this.validDraft(d,manifest)){
    this.error='پیش‌نویس با مجموعه اطلاعات یا منابع انتخابی سازگار نیست.';
    // A server-created but mismatched draft is not adopted; cleanup is best effort.
    if(guid(d?.draftGuid)){this.cleanup?.unsubscribe();this.cleanup=this.api.discard(d.draftGuid).subscribe({error:()=>{}});}
    return;
   }
   this.datasets=manifest.datasets;this.draft=d;this.savedReport=null;this.notice='منابع ثبت شدند. ساختار پیش‌نویس تا زمان لغو ثابت است.';
   if(this.quickStart||this.guided)this.openParameters();
  },'ثبت منابع ناموفق بود؛ دسترسی و یکسان بودن مجموعه اطلاعات را بررسی کنید.');
 }
 get canOpenParameters(){return this.available&&!this.busy&&!!this.draft&&!this.confirmClose&&!this.parameterOpen&&!this.previewOpen&&!this.saveAttempted;}
 openParameters(){if(this.canOpenParameters)this.parameterOpen=true;}
 markSaveStarted(){this.saveAttempted=true;}
 closeParameters(){
  this.parameterOpen=false;
  if(this.saveAttempted)this.error='نتیجه ذخیره نامشخص است؛ این پیش‌نویس دوباره قابل ذخیره نیست. پیش از ساخت گزارش جدید، وجود گزارش را بررسی کنید.';
 }
 acceptSaved(saved:IndependentSaved){
  if(!this.parameterOpen||!this.draft||!this.saveAttempted)return;
  const id=this.draft.draftGuid;
  this.clearSavedInventory();this.savedReport=saved;this.quickStart=null;this.parameterOpen=false;this.saveAttempted=false;this.draft=null;this.datasets=[];this.clearPicker();
  this.notice='گزارش با موفقیت ذخیره شد.';this.error='';
  this.cleanup?.unsubscribe();this.cleanup=this.api.discard(id).subscribe({error:()=>{this.notice='گزارش ذخیره شد؛ پیش‌نویس قبلی خودکار منقضی می‌شود.';}});
  this.reportSaved.emit(saved);
 }
 refresh(){
  if(this.busy||!this.available||!this.draft||this.confirmClose||this.parameterOpen||this.saveAttempted)return;
  const previous=this.draft;
  this.run(this.api.readDraft(previous.draftGuid),d=>{
   if(!this.validDraft(d,previous.manifest)||d.draftGuid!==previous.draftGuid||JSON.stringify(d.targets)!==JSON.stringify(previous.targets)){
    this.draft=null;this.error='هویت پیش‌نویس تغییر کرده است. منابع را دوباره ثبت کنید.';return;
   }
   this.draft=d;this.notice='پیش‌نویس بازخوانی شد.';
  },'بازخوانی پیش‌نویس ناموفق بود؛ ممکن است منقضی شده باشد.');
 }
 editSources(){
  if(this.busy||!this.available||!this.draft||this.confirmClose||this.parameterOpen||this.saveAttempted)return;
  this.run(this.api.discard(this.draft.draftGuid),ok=>{
   if(ok!==true){this.error='لغو پیش‌نویس تأیید نشد.';return;}
   this.draft=null;this.quickStart=null;this.notice='پیش‌نویس لغو شد؛ منابع قابل تغییر هستند.';
  },'لغو پیش‌نویس ناموفق بود.');
 }
 abandonDraft(){
  // Explicit recovery after failed refresh/discard. The old server draft expires automatically.
  if(this.busy||!this.available||!this.draft||!this.error||this.confirmClose||this.parameterOpen||this.saveAttempted)return;
  this.draft=null;this.error='';this.notice='پیش‌نویس محلی کنار گذاشته شد؛ پیش‌نویس قبلی خودکار منقضی می‌شود.';
 }
 requestClose(){if(this.busy||this.parameterOpen||this.previewOpen)return;if(this.datasets.length||this.draft)this.confirmClose=true;else this.close.emit();}
 confirmExit(){
  if(!this.confirmClose||this.busy)return;
  if(!this.draft){this.close.emit();return;}
  this.run(this.api.discard(this.draft.draftGuid),ok=>{
   if(ok===true){this.draft=null;this.close.emit();}else this.error='لغو پیش‌نویس تأیید نشد.';
  },'لغو پیش‌نویس ناموفق بود. می‌توانید بدون لغو خارج شوید؛ پیش‌نویس خودکار منقضی می‌شود.');
 }
 exitWithoutDiscard(){if(this.confirmClose&&!this.busy)this.close.emit();}
}
