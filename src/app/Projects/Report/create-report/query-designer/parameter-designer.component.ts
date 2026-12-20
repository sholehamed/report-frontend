import type {IndependentReportStart} from './independent-report.service';
import {Component,Input,Output,EventEmitter,OnInit,OnChanges,SimpleChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Observable,Subscription,forkJoin,switchMap,map} from 'rxjs';
import {saveBlob} from '../export/report-export.service';
import type {PivotExportFormat} from './independent-report.service';
import {SemanticSourceService,SemanticItem,SemanticSourceField} from './semantic-source.service';
import jalaliMoment from 'moment-jalaali';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {ReportTableDesignerComponent} from './report-table-designer.component';
import {reportUiFeatures} from '../../../../../environments/report-ui-features';
import {IndependentPivotComponent} from './independent-pivot.component';
import {IndependentExpressionEditorComponent} from './independent-expression-editor.component';
import {IndependentExportJobComponent} from './independent-export-job.component';
import {IndependentExportHistoryComponent} from './independent-export-history.component';
import {IndependentLayoutWorkspaceComponent} from './independent-layout-workspace.component';
import {IndependentRenderedExpressionComponent} from './independent-rendered-expression.component';
import {IndependentRenderedPivotComponent} from './independent-rendered-pivot.component';
import {IndependentRenderedVisualComponent} from './independent-rendered-visual.component';
import {IndependentRenderedTableComponent} from './independent-rendered-table.component';
import {IndependentLayoutPreview,freezeLayoutPreview,validIndependentPreview} from './independent-layout-preview';
import {ProfileScalarInputComponent} from './profile-scalar-input.component';
import {ParameterProfileService,ProfileDesignKind,ParameterTarget,ParameterDefinition,ParameterDocument,ParameterInput,
 ParameterSource,ParameterVisibility,ParameterProfile,ProfilePreview,ProfileValidationRequest,bindingKey,validTargets,scalarControl,ParameterOption,supportsTableOptions,validTableSource,validQuerySource,QueryLookupInputDeclaration,QueryLookupInput,ParameterQueryBinding,ParameterLookupSuggestion} from './parameter-profile.service';
import {IndependentDraft,IndependentReportService,IndependentDatasetSchema,IndependentSaved,IndependentSavedDefinition,IndependentReportPreview,IndependentQueryPage} from './independent-report.service';
import {cascadeOrder,ancestorIds,descendantIds} from './parameter-cascade';
import {validCompositionColumns} from './composition-author.service';
import {QueryParameterType,queryParameterTypes} from './custom-query-draft';
import {CustomQueryAuthorService,CustomQueryDraftItem,CustomQueryDraftPage,CustomQueryVerifiedColumn} from './custom-query-author.service';

type ValueMode='omit'|'value'|'null';
interface ValueState{mode:ValueMode;value:string|null}
interface LookupState{tableGuid:string|null;fields:SemanticSourceField[];displayFields:SemanticSourceField[];matchFields:SemanticSourceField[];fieldGuid:string|null;displayFieldGuid:string|null;page:number;hasMore:boolean;options:ParameterOption[];loaded:boolean;search:string;selectedLabels:Map<string,string>}
interface QueryLookupState{queryGuid:string;title:string;revisionGuid:string|null;version:number|null;history:CustomQueryDraftItem[];page:number;hasMore:boolean;columns:CustomQueryVerifiedColumn[];valueOrdinal:number|null;displayOrdinal:number|null;declarations?:QueryLookupInputDeclaration[];parents?:Record<string,string>;samples?:Record<string,string|null>}
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
let nextId=0;
function newId(){
 if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
 return '00000000-0000-4000-8000-'+(Date.now().toString(16)+(++nextId).toString(16).padStart(4,'0')).slice(-12).padStart(12,'0');
}
@Component({selector:'app-parameter-designer',standalone:true,imports:[FormsModule,PanelModule,ButtonModule,InputTextModule,DropdownComponent,ProfileScalarInputComponent,ReportTableDesignerComponent,IndependentLayoutWorkspaceComponent,IndependentRenderedTableComponent,IndependentRenderedExpressionComponent,IndependentRenderedVisualComponent,IndependentRenderedPivotComponent,IndependentExportJobComponent,IndependentExportHistoryComponent,IndependentPivotComponent,IndependentExpressionEditorComponent],
 templateUrl:'./parameter-designer.component.html',styleUrl:'./parameter-designer.component.scss'})
export class ParameterDesignerComponent implements OnInit,OnChanges,OnDestroy{
 @Input({required:true}) designKind:ProfileDesignKind='query';
 @Input({required:true}) designGuid='';
 @Input() designName='';
 @Input() guided=false;
 @Input() viewOnly=false;
 @Input() runtimeFilterOnly=false;
 @Output() runtimeApplied=new EventEmitter<ParameterInput[]>();
 private destroyed=false;
 applyRuntimeFilters(){if(this.canPreview)this.runtimeApplied.emit(clone(this.sampleInputs()));}
 queryPageResult:IndependentQueryPage|null=null;
 queryPageSize=50;
 private queryPageInputs:ParameterInput[]=[];
 get pagedQueryView(){return this.viewOnly&&this.directQueryExport;}
 get queryPageCount(){return Math.max(1,Math.ceil((this.queryPageResult?.totalRows??0)/this.queryPageSize));}
 get canDownloadQueryPage(){return !!this.queryPageResult&&this.canPreview&&
  JSON.stringify(this.sampleInputs())===JSON.stringify(this.queryPageInputs);}
 loadQueryPage(page=1){
  const definition=this.independentDefinition;
  if(!definition||!this.pagedQueryView||!this.canPreview||page<1)return;
  const inputs=clone(this.sampleInputs()),epoch=this.lookupEpoch;
  const previous=this.queryPageResult;
  const expected=page===1?undefined:previous?.revisionGuid;
  this.run(this.independentApi.layoutOpen(definition.guid,inputs).pipe(switchMap(state=>{
   if(!state||state.reportGuid!==definition.guid||(expected!==undefined&&state.revisionGuid!==expected))throw new Error('Report changed');
   return this.independentApi.queryPage(definition.guid,state.revisionGuid,inputs,page,this.queryPageSize).pipe(
    map(data=>{if(!data||data.revisionGuid!==state.revisionGuid)throw new Error('Report changed');return data;}));
  })),data=>{
   if(this.independentDefinition!==definition||epoch!==this.lookupEpoch||JSON.stringify(this.sampleInputs())!==JSON.stringify(inputs))return;
   if(!data||data.reportGuid!==definition.guid||data.page!==page||data.pageSize!==this.queryPageSize||
    !Number.isSafeInteger(data.totalRows)||data.totalRows<0||!Array.isArray(data.headers)||!data.headers.length||
    data.headers.some(v=>typeof v!=='string')||!Array.isArray(data.rows)||
    data.rows.length!==Math.max(0,Math.min(data.pageSize,data.totalRows-(page-1)*data.pageSize))||
    data.rows.some(row=>!Array.isArray(row)||row.length!==data.headers.length||row.some(v=>v!==null&&typeof v!=='string'))){
    this.error='ساختار صفحه گزارش معتبر نیست.';return;
   }
   this.queryPageInputs=inputs;this.queryPageResult=data;
  },'دریافت صفحه گزارش ناموفق بود؛ پارامترها و دسترسی‌ها را بررسی کنید.');
 }
 changeQueryPageSize(value:string){
  const size=Number(value);
  if(![25,50,100].includes(size)||this.busy)return;
  this.queryPageSize=size;this.queryPageResult=null;this.loadQueryPage();
 }
 @Input() independentDraft:IndependentDraft|null=null;
 @Input() quickStart:IndependentReportStart|null=null;
 @Input() independentDefinition:IndependentSavedDefinition|null=null;
 independentResult:IndependentReportPreview|null=null;
 readonly independentExportJobsEnabled=reportUiFeatures.independentExportJobsEnabled;
 readonly independentPivotPreviewEnabled=reportUiFeatures.independentPivotPreviewEnabled;
 readonly independentExpressionEditorEnabled=reportUiFeatures.independentExpressionEditorEnabled;
 readonly independentPivotExportEnabled=reportUiFeatures.independentPivotExportEnabled;
 pivotInputs:ParameterInput[]=[];
 exportJobInputs:ParameterInput[]=[];
 renderedLayout:IndependentLayoutPreview|null=null;
 get independentMode(){return !!(this.independentDraft||this.independentDefinition);}
 @Input() independentLookupsEnabled=false;
 @Input() independentTableLayoutsEnabled=false;
 layoutSessionOpen=false;
 layoutInputs:ParameterInput[]=[];
 get canOpenLayout(){return this.independentTableLayoutsEnabled&&!!this.independentDefinition&&!!this.independentResult&&!this.busy&&!this.confirmDiscard&&!this.layoutSessionOpen;}
 openLayout(){if(!this.canOpenLayout)return;this.renderedLayout=null;this.layoutInputs=clone(this.sampleInputs());this.layoutSessionOpen=true;}
 closeLayout(){this.layoutSessionOpen=false;this.layoutInputs=[];this.renderedLayout=null;}
 @Output() independentSaved=new EventEmitter<IndependentSaved>();
 @Output() independentSaveStarted=new EventEmitter<void>();
 independentSaveUncertain=false;
 @Input() catalogGuid='';
 @Input() tableOptionsEnabled=false;
 get tableLookupAvailable(){return this.tableOptionsEnabled&&(!this.independentMode||this.independentLookupsEnabled);}
 @Input() viewOptionsEnabled=false;
 @Input() fkSuggestionsEnabled=false;
 private fkResults:Record<string,{context:string;items:ParameterLookupSuggestion[]}>={};
 private readonly knownSourceKinds=new Map<string,'table'|'view'>();
 @Input() cascadesEnabled=false;
 @Input() queryOptionsEnabled=false;
 @Input() queryInputBindingsEnabled=false;
 get queryLookupAvailable(){return this.queryOptionsEnabled&&(!this.independentMode||this.independentLookupsEnabled);}
 get queryBindingsAvailable(){return this.independentMode?this.queryLookupAvailable&&this.queryInputBindingsEnabled:this.queryInputBindingsEnabled;}
 queryItems:CustomQueryDraftItem[]=[];queryPage=1;queryMore=false;queryListReady=false;
 queryLookups:Record<string,QueryLookupState>={};
 dependencyParent:Record<string,string|null>={};
 dependencyField:Record<string,string|null>={};
 lookupTables:SemanticItem[]=[];lookupTablesReady=false;
 lookups:Record<string,LookupState>={};
 @Output() close=new EventEmitter<void>();
 targets:ParameterTarget[]=[];targetsReady=false;
 parameters:ParameterDefinition[]=[];name='';inputs:Record<string,ValueState>={};
 items:{guid:string;name:string}[]=[];page=1;hasMore=false;listOpen=false;
 active:ParameterProfile|null=null;result:ProfilePreview|null=null;
 busy=false;error='';notice='';dirty=false;confirmDiscard=false;
 private action:(()=>void)|null=null;
 private verified='';private pending?:Subscription;
 private lookupEpoch=0;
 readonly visibilityOptions=[{value:'visible',label:'قابل ورود'},{value:'readonly',label:'فقط‌خواندنی'},{value:'hidden',label:'مخفی'}];
 readonly baseModes=[{value:'omit',label:'بدون مقدار / پیش‌فرض'},{value:'value',label:'مقدار مشخص'}];
 constructor(private api:ParameterProfileService,private sourcesApi:SemanticSourceService,private queryApi:CustomQueryAuthorService,private independentApi:IndependentReportService){}
 ngOnInit(){this.loadTargets();if(this.runtimeFilterOnly)queueMicrotask(()=>{if(!this.destroyed)this.applyRuntimeFilters();});}
 ngOnChanges(changes:SimpleChanges){
  if(changes['independentDefinition']||changes['viewOnly']||changes['designGuid'])this.queryPageResult=null;
  if(changes['independentTableLayoutsEnabled']||changes['independentDefinition']||changes['catalogGuid']||changes['designGuid']){
   if(this.renderedLayout)this.independentResult=null;
   this.renderedLayout=null;this.lookupEpoch++;
  }
  if(this.layoutSessionOpen&&(!this.independentTableLayoutsEnabled||changes['independentDefinition']||changes['catalogGuid']||changes['designGuid'])){this.closeLayout();this.independentResult=null;}
  if(!this.independentMode||!['independentLookupsEnabled','tableOptionsEnabled','viewOptionsEnabled','cascadesEnabled','queryOptionsEnabled','queryInputBindingsEnabled'].some(k=>!!changes[k]))return;
  this.lookupEpoch++;
  if(this.independentDefinition){this.closeLayout();this.inputs={};this.lookups={};this.independentResult=null;return;}
  if(!this.queryLookupAvailable){this.queryItems=[];this.queryListReady=false;}
  for(const p of this.parameters){
   if(p.valueSource==='query'){
    const state=this.queryLookups[p.id];
    if(!this.queryLookupAvailable||!this.queryBindingsAvailable&&(!!p.queryBindings?.length||!!state?.declarations?.length)){
     if(state)this.invalidateQueryOutput(p,state);else this.resetQueryValues(p);
     delete this.queryLookups[p.id];
    }
   }
   if(p.valueSource==='table'&&!this.tableReady(p)){
    const state=this.lookups[p.id];if(state)this.resetLookupPage(state,true);
    delete this.inputs[p.id];this.resetDescendants(p.id);
   }
  }
 }
 ngOnDestroy(){this.destroyed=true;this.pending?.unsubscribe();}
 get locked(){return this.busy||!!this.active||!!this.independentDefinition||this.confirmDiscard||this.independentSaveUncertain;}
 private run<T>(request:Observable<T>,accept:(data:T)=>void,message:string|((error:unknown)=>string)){
  if(this.busy||this.confirmDiscard)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({next:data=>{this.busy=false;accept(data);},error:error=>{this.busy=false;this.error=typeof message==='function'?message(error):message;}});
 }
 cancel(){if(this.independentSaveUncertain&&this.busy)return;this.pending?.unsubscribe();this.pending=undefined;this.busy=false;this.notice='درخواست لغو شد.';}
 private protect(action:()=>void){
  if(this.busy||this.confirmDiscard)return;
  if(this.dirty){this.action=action;this.confirmDiscard=true;return;}action();
 }
 requestClose(){if(this.layoutSessionOpen)return;this.protect(()=>this.close.emit());}
 discard(){const action=this.action;this.action=null;this.confirmDiscard=false;action?.();}
 keepEditing(){this.action=null;this.confirmDiscard=false;}
 newProfile(){if(this.independentDefinition||this.independentSaveUncertain)return;this.protect(()=>{this.parameters=[];this.fkResults={};this.inputs={};this.lookups={};this.queryLookups={};this.dependencyParent={};this.dependencyField={};this.name='';this.active=null;this.result=null;this.verified='';this.dirty=false;this.error='';this.notice='';});}
 loadTargets(){
  if(this.parameters.length||this.active)return;
  this.targetsReady=false;
  if(this.independentDefinition){
   const d=this.independentDefinition;
   if(d.catalogGuid!==this.catalogGuid||d.guid!==this.designGuid||d.metadataVerified!==false||d.executionAllowed!==false||!validTargets(d.targets.map(t=>t.target))){this.error='تعریف گزارش معتبر نیست.';return;}
   this.targets=d.targets.map(t=>clone(t.target));
   if(!this.validDocument(d.parameters)){this.targets=[];this.error='پارامترهای گزارش معتبر نیستند.';return;}
   this.parameters=clone(d.parameters.parameters);this.name=d.name;this.targetsReady=true;return;
  }
  if(this.independentDraft){
   const draft=this.independentDraft;
   if(draft.catalogGuid!==this.catalogGuid||draft.metadataVerified!==false||draft.executionAllowed!==false||
    !validTargets(draft.targets.map(t=>t.target))||draft.targets.some(t=>!draft.manifest.datasets.some(d=>d.datasetGuid===t.datasetGuid))){
    this.error='ساختار پارامترهای پیش‌نویس معتبر نیست.';return;
   }
   this.targets=draft.targets.map(t=>{
    const dataset=draft.manifest.datasets.find(d=>d.datasetGuid===t.datasetGuid)!;
    return {...clone(t.target),sourceLabel:dataset.sourceKind==='composition'?t.target.sourceLabel:dataset.label};
   });
   this.targetsReady=true;
   if(this.guided&&draft.manifest.datasets.length===1)this.name=draft.manifest.datasets[0].label;
   // The server owns the target bindings. Composition sources may share a
   // parameter name/revision, so never guess which sample belongs to which side.
   const start=this.quickStart,source=draft.manifest.datasets[0];
   if(start&&start.catalogGuid===draft.catalogGuid&&draft.manifest.datasets.length===1&&source.designGuid===start.designGuid&&
    (start.sourceKind==='composition'?source.sourceKind==='composition':
     source.sourceKind==='query'&&this.targets.every(t=>t.binding.revisionGuid===start.revisionGuid))){
    this.name=start.name;
    for(const target of this.userTargets){
     const before=this.parameters.length;
     this.add(target);
     if(this.parameters.length===before)continue;
     if(start.sourceKind==='composition'){
      const p=this.parameters[this.parameters.length-1];
      if(this.userTargets.filter(t=>t.label===target.label).length>1)
       p.presentation.label=target.label.slice(0,200)+' · '+target.sourceLabel.slice(-48);
      continue;
     }
     const p=this.parameters[this.parameters.length-1],key=target.binding.sqlParameter;
     if(!p||!key||!Object.prototype.hasOwnProperty.call(start.sampleValues,key))continue;
     const value=start.sampleValues[key];
     if(typeof value==='string')this.inputs[p.id]={mode:'value',value};
     else if(value===null&&!p.required)this.inputs[p.id]={mode:'null',value:null};
    }
   }
   return;
  }
  this.run(this.api.targets(this.designKind,this.designGuid),d=>{
   if(!d||d.designKind!==this.designKind||d.designGuid!==this.designGuid||d.metadataVerified!==false||!validTargets(d.targets)){
    this.error='ساختار پارامترهای منابع معتبر نیست.';return;
   }
   this.targets=d.targets;this.targetsReady=true;
  },'دریافت پارامترهای منابع ناموفق بود.');
 }
 typeLabel(type:QueryParameterType){return ({text:'متن',integer:'عدد صحیح',decimal:'عدد اعشاری',boolean:'بله / خیر',date:'تاریخ',datetime:'تاریخ و ساعت',identifier:'شناسه'})[type];}
 targetKey(t:ParameterTarget){return bindingKey(t.binding);}
 get userTargets(){return this.targets.filter(t=>!t.system);}
 get systemTargets(){return this.targets.filter(t=>t.system);}
 get unbound(){const used=new Set(this.parameters.flatMap(p=>p.bindings.map(bindingKey)));return this.userTargets.filter(t=>!used.has(bindingKey(t.binding)));}
 bound(p:ParameterDefinition,t:ParameterTarget){return p.bindings.some(b=>bindingKey(b)===bindingKey(t.binding));}
 boundTargets(p:ParameterDefinition){return this.userTargets.filter(t=>this.bound(p,t));}
 compatible(p:ParameterDefinition){return this.userTargets.filter(t=>t.type===p.type&&(this.bound(p,t)||this.unbound.some(u=>bindingKey(u.binding)===bindingKey(t.binding))));}
 mustRequire(p:ParameterDefinition){return p.valueSource==='organization'||this.boundTargets(p).some(t=>t.required);}
 get canEdit(){return !this.locked&&this.targetsReady;}
 changed(){this.dirty=true;this.verified='';this.result=null;}
 private runtimeChanged(){this.queryPageResult=null;this.verified='';this.result=null;this.independentResult=null;this.renderedLayout=null;}
 add(t:ParameterTarget){
  if(!this.canEdit||this.parameters.length>=100||!this.unbound.some(u=>bindingKey(u.binding)===bindingKey(t.binding)))return;
  let index=this.parameters.length+1;while(this.parameters.some(p=>p.key.toLowerCase()===('parameter'+index).toLowerCase()))index++;
  this.parameters.push({id:newId(),key:'parameter'+index,type:t.type,cardinality:'single',required:t.required,
   presentation:{label:t.label,control:scalarControl(t.type,'free'),order:this.parameters.length,group:null,help:null,visibility:'visible'},
   valueSource:'free',options:[],default:null,bindings:[clone(t.binding)]});this.changed();
 }
 toggleBinding(p:ParameterDefinition,t:ParameterTarget,checked:boolean){
  if(!this.canEdit||!this.compatible(p).some(x=>bindingKey(x.binding)===bindingKey(t.binding)))return;
  if(checked&&!this.bound(p,t)&&p.bindings.length<32)p.bindings.push(clone(t.binding));
  else if(!checked)p.bindings=p.bindings.filter(b=>bindingKey(b)!==bindingKey(t.binding));
  delete this.fkResults[p.id];
  if(this.mustRequire(p)){p.required=true;this.dropNull(p);}
  this.resetDescendants(p.id);this.changed();
 }
 remove(p:ParameterDefinition){if(!this.canEdit)return;this.resetDescendants(p.id);this.parameters=this.parameters.filter(x=>x.id!==p.id);for(const child of this.parameters){if(child.dependencies?.some(e=>e.parentParameterId===p.id)){child.dependencies=child.dependencies.filter(e=>e.parentParameterId!==p.id);}const state=this.queryLookups[child.id];if(state?.parents&&Object.values(state.parents).includes(p.id)){for(const key of Object.keys(state.parents))if(state.parents[key]===p.id)delete state.parents[key];this.invalidateQueryOutput(child,state);}else if(child.queryBindings?.some(e=>e.parentParameterId===p.id)){delete child.queryBindings;delete child.querySource;}}delete this.fkResults[p.id];delete this.dependencyParent[p.id];delete this.dependencyField[p.id];delete this.inputs[p.id];delete this.lookups[p.id];delete this.queryLookups[p.id];this.reorder();this.changed();}
 move(i:number,delta:number){if(!this.canEdit||i+delta<0||i+delta>=this.parameters.length)return;const a=this.parameters;[a[i],a[i+delta]]=[a[i+delta],a[i]];this.reorder();this.changed();}
 private reorder(){this.parameters.forEach((p,i)=>p.presentation.order=i);}
 sources(p:ParameterDefinition){return [{value:'free',label:'ورودی آزاد'},{value:'manual',label:'گزینه‌های دستی'},...(p.type==='identifier'?[{value:'organization',label:'سازمان جاری (سیستمی)'}]:[]),...(this.tableLookupAvailable&&!!this.catalogGuid&&supportsTableOptions(p.type)?[{value:'table',label:this.viewOptionsEnabled?'دریافت از ستون جدول یا نما':'دریافت از ستون جدول'}]:[]),...(this.queryLookupAvailable&&!!this.catalogGuid&&supportsTableOptions(p.type)?[{value:'query',label:'دریافت از خروجی کوئری'}]:[])];}
 setSource(p:ParameterDefinition,source:ParameterSource){
  if(!this.canEdit||!this.sources(p).some(x=>x.value===source)||source===p.valueSource)return;
  delete this.fkResults[p.id];this.resetDescendants(p.id);this.clearEdges(p);p.valueSource=source;p.presentation.control=scalarControl(p.type,source);p.options=[];p.default=null;delete p.tableSource;delete p.querySource;delete this.inputs[p.id];delete this.lookups[p.id];delete this.queryLookups[p.id];
  if(source==='organization'){p.required=true;p.presentation.visibility='hidden';}
  this.changed();
 }
 private fkContext(p:ParameterDefinition):string|null{
  if(this.independentDraft||!this.fkSuggestionsEnabled||!this.tableLookupAvailable||!this.catalogGuid||this.active||!this.targetsReady||
   !this.parameters.includes(p)||p.bindings.length!==1||!['integer','identifier'].includes(p.type)||
   !['free','table'].includes(p.valueSource)||!this.boundTargets(p).some(t=>t.type===p.type))return null;
  return JSON.stringify([this.designKind,this.designGuid,this.catalogGuid,p.type,p.valueSource,bindingKey(p.bindings[0])]);
 }
 canSuggestFk(p:ParameterDefinition){return this.fkContext(p)!==null;}
 fkSuggestions(p:ParameterDefinition):ParameterLookupSuggestion[]|undefined{
  const result=this.fkResults[p.id];
  return result&&result.context===this.fkContext(p)?result.items:undefined;
 }
 loadFkSuggestions(p:ParameterDefinition){
  const context=this.fkContext(p);
  if(!this.canEdit||context===null)return;
  delete this.fkResults[p.id];
  const binding=clone(p.bindings[0]);
  this.run(this.api.fkSuggestions(this.designKind,this.designGuid,binding),d=>{
   if(this.fkContext(p)!==context)return;
   if(!d||d.designKind!==this.designKind||d.designGuid!==this.designGuid||d.executionAllowed!==false||
    d.binding?.kind!=='sql'||typeof d.binding.sqlParameter!=='string'||d.binding.filterGuid!=null||d.binding.fieldGuid!=null||
    bindingKey(d.binding)!==bindingKey(binding)||!Array.isArray(d.suggestions)||d.suggestions.length>20||
    d.suggestions.some(s=>!s||!validTableSource(s.source,p.type)||s.source.displayFieldGuid!=null||
     typeof s.sourceLabel!=='string'||!s.sourceLabel.trim()||typeof s.valueLabel!=='string'||!s.valueLabel.trim())||
    new Set(d.suggestions.map(s=>JSON.stringify([s.source.tableGuid,s.source.fieldGuid]))).size!==d.suggestions.length){
    this.error='ساختار پیشنهادهای منابع معتبر نیست.';return;
   }
   this.fkResults[p.id]={context,items:d.suggestions.map(s=>({source:{tableGuid:s.source.tableGuid,fieldGuid:s.source.fieldGuid,type:p.type},sourceLabel:s.sourceLabel,valueLabel:s.valueLabel}))};
  },'دریافت پیشنهادهای منابع ناموفق بود.');
 }
 applyFkSuggestion(p:ParameterDefinition,suggestion:ParameterLookupSuggestion){
  const context=this.fkContext(p);
  const selected=this.fkSuggestions(p)?.find(s=>s===suggestion);
  if(!this.canEdit||context===null||!selected)return;
  const {tableGuid,fieldGuid}=selected.source;
  // Refresh authorized semantic descriptors before changing the draft; failed selection is non-destructive.
  this.run(forkJoin({items:this.sourcesApi.sources(this.catalogGuid),descriptor:this.sourcesApi.descriptor(tableGuid)}),({items,descriptor:d})=>{
   if(this.fkContext(p)!==context||!this.fkSuggestions(p)?.includes(selected))return;
   if(!Array.isArray(items)||items.some(x=>!x||typeof x.guid!=='string'||!x.guid||typeof x.name!=='string')||
    new Set(items.map(x=>x.guid)).size!==items.length||!items.some(x=>x.guid===tableGuid)||
    !d||d.guid!==tableGuid||d.contractVersion!==1||d.kind!=='table'||!Array.isArray(d.fields)||
    d.fields.some(f=>!f||typeof f.guid!=='string'||!f.guid||typeof f.name!=='string'||typeof f.fieldType!=='string')||
    new Set(d.fields.map(f=>f.guid)).size!==d.fields.length||!d.fields.some(f=>f.guid===fieldGuid&&this.matchesField(p,f))){
    this.error='منبع پیشنهادی دیگر در دسترس نیست.';return;
   }
   if(p.valueSource!=='table')this.setSource(p,'table');
   this.resetValues(p);
   const state=this.blankLookup();state.tableGuid=tableGuid;state.fieldGuid=fieldGuid;
   state.fields=d.fields.filter(f=>this.matchesField(p,f));
   state.displayFields=d.fields.filter(f=>this.matchesDisplayField(f));
   state.matchFields=d.fields.filter(f=>f.available===true);
   this.lookupTables=items;this.lookupTablesReady=true;this.knownSourceKinds.set(tableGuid,'table');this.lookups[p.id]=state;
   p.tableSource={tableGuid,fieldGuid,type:p.type};delete this.fkResults[p.id];
   this.notice='منبع پیشنهادی انتخاب شد؛ مقادیر و عنوان نمایشی را بررسی کنید.';
  },'بررسی منبع پیشنهادی ناموفق بود؛ تعریف قبلی محفوظ است.');
 }
 lookupState(p:ParameterDefinition):LookupState|undefined{return this.lookups[p.id];}
 lookupSourceKind(p:ParameterDefinition){return this.knownSourceKinds.get(p.tableSource?.tableGuid??this.lookups[p.id]?.tableGuid??'');}
 lookupSourceAvailable(guid:string|null|undefined){return this.knownSourceKinds.get(guid??'')!=='view'||this.viewOptionsEnabled;}
 private blankLookup():LookupState{return {tableGuid:null,fields:[],displayFields:[],matchFields:[],fieldGuid:null,displayFieldGuid:null,page:1,hasMore:false,options:[],loaded:false,search:'',selectedLabels:new Map()};}
 private resetValues(p:ParameterDefinition){
  this.resetDescendants(p.id);this.clearEdges(p);p.default=null;delete this.inputs[p.id];delete p.tableSource;this.changed();
 }
 loadLookupTables(){
  if(!this.tableLookupAvailable||!this.catalogGuid||this.locked)return;
  this.lookupTablesReady=false;this.lookupTables=[];
  this.run(this.sourcesApi.sources(this.catalogGuid),items=>{
   if(!Array.isArray(items)||items.some(x=>!x||typeof x.guid!=='string'||!x.guid||typeof x.name!=='string')||
    new Set(items.map(x=>x.guid)).size!==items.length){this.error='فهرست منابع معتبر نیست.';return;}
   this.lookupTables=items;this.lookupTablesReady=true;
  },'دریافت فهرست منابع مقادیر ناموفق بود.');
 }
 // Old descriptors omit both hints; retain legacy candidates only in that case.
 // Partial or malformed hints must not silently fall back to broad field types.
 private legacyLookupHints(f:SemanticSourceField){
  return !Object.prototype.hasOwnProperty.call(f,'lookupTypes')&&!Object.prototype.hasOwnProperty.call(f,'lookupDisplayAllowed');
 }
 private validLookupHints(f:SemanticSourceField){
  return Array.isArray(f.lookupTypes)&&f.lookupTypes.length<=queryParameterTypes.length&&
   f.lookupTypes.every(t=>queryParameterTypes.includes(t))&&new Set(f.lookupTypes).size===f.lookupTypes.length&&
   typeof f.lookupDisplayAllowed==='boolean';
 }
 private matchesDisplayField(f:SemanticSourceField){
  return f.available===true&&(this.legacyLookupHints(f)?f.fieldType==='text':this.validLookupHints(f)&&f.lookupDisplayAllowed===true);
 }
 private matchesField(p:ParameterDefinition,f:SemanticSourceField){
  if(f.available!==true)return false;
  if(!this.legacyLookupHints(f))return this.validLookupHints(f)&&f.lookupTypes!.includes(p.type);
  return ((p.type==='integer'||p.type==='decimal')?f.fieldType==='number':p.type==='identifier'?f.fieldType==='identifier':p.type==='boolean'?f.fieldType==='boolean':p.type==='text'?f.fieldType==='text':(p.type==='date'||p.type==='datetime')&&f.fieldType==='date');
 }
 chooseLookupTable(p:ParameterDefinition,tableGuid:string|null){
  if(!this.canEdit||!this.tableLookupAvailable||p.valueSource!=='table'||!this.lookupTablesReady)return;
  if(tableGuid!==null&&!this.lookupTables.some(t=>t.guid===tableGuid))return;
  this.resetValues(p);const state=this.blankLookup();this.lookups[p.id]=state;
  if(!tableGuid)return;
  state.tableGuid=tableGuid;
  this.run(this.sourcesApi.descriptor(tableGuid),d=>{
   if(!d||d.guid!==tableGuid||d.contractVersion!==1||(d.kind!=='table'&&d.kind!=='view')||!Array.isArray(d.fields)||
    d.fields.some(f=>!f||typeof f.guid!=='string'||!f.guid||typeof f.name!=='string'||typeof f.fieldType!=='string')||
    new Set(d.fields.map(f=>f.guid)).size!==d.fields.length){
    this.error='منبع باید یک جدول یا نمای ثبت‌شده و مجاز باشد.';return;
   }
   this.knownSourceKinds.set(tableGuid,d.kind);
   if(!this.tableLookupAvailable||!this.lookupSourceAvailable(tableGuid)){
    this.error='دریافت مقادیر از این نما در دسترس نیست؛ یک جدول مجاز انتخاب کنید.';return;
   }
   state.fields=d.fields.filter(f=>this.matchesField(p,f));
   state.displayFields=d.fields.filter(f=>this.matchesDisplayField(f));
   state.matchFields=d.fields.filter(f=>f.available===true);
  },'دریافت ستون‌های منبع ناموفق بود.');
 }
 chooseLookupField(p:ParameterDefinition,fieldGuid:string|null){
  if(!this.canEdit||!this.tableLookupAvailable||p.valueSource!=='table')return;
  const state=this.lookups[p.id];
  if(!state?.tableGuid||!this.lookupSourceAvailable(state.tableGuid)||fieldGuid!==null&&!state.fields.some(f=>f.guid===fieldGuid))return;
  this.resetValues(p);state.fieldGuid=fieldGuid;state.displayFieldGuid=null;this.resetLookupPage(state,true);
  if(fieldGuid)p.tableSource={tableGuid:state.tableGuid,fieldGuid,type:p.type};
 }
 private resetLookupPage(state:LookupState,resetSearch=false){
  state.page=1;state.options=[];state.loaded=false;state.hasMore=false;
  if(resetSearch){state.search='';state.selectedLabels.clear();}
 }
 chooseDisplayField(p:ParameterDefinition,fieldGuid:string|null){
  if(!this.canEdit||!this.tableLookupAvailable||p.valueSource!=='table'||!validTableSource(p.tableSource,p.type))return;
  const state=this.lookups[p.id];
  if(!state?.tableGuid||!this.lookupSourceAvailable(state.tableGuid)||!state.fieldGuid||fieldGuid!==null&&(fieldGuid===state.fieldGuid||!state.displayFields.some(f=>f.guid===fieldGuid)))return;
  if(state.displayFieldGuid===fieldGuid)return;
  this.resetValues(p);state.displayFieldGuid=fieldGuid;this.resetLookupPage(state,true);
  p.tableSource={tableGuid:state.tableGuid,fieldGuid:state.fieldGuid,type:p.type,...(fieldGuid?{displayFieldGuid:fieldGuid}:{})};
 }
 isDynamic(p:ParameterDefinition){return p.valueSource==='table'||p.valueSource==='query';}
 hasDisplay(p:ParameterDefinition){return p.valueSource==='query'?p.querySource?.displayOrdinal!=null:p.tableSource?.displayFieldGuid!=null;}
 queryState(p:ParameterDefinition):QueryLookupState|undefined{return this.queryLookups[p.id];}
 private validQueryPage(data:CustomQueryDraftPage,page:number,queryGuid?:string){
  return !!data&&data.page===page&&typeof data.hasMore==='boolean'&&Array.isArray(data.items)&&data.items.length<=50&&
   data.items.every(i=>i&&typeof i.queryGuid==='string'&&!!i.queryGuid&&typeof i.revisionGuid==='string'&&!!i.revisionGuid&&
    typeof i.title==='string'&&Number.isInteger(i.version)&&i.version>=1&&(!queryGuid||i.queryGuid===queryGuid))&&
   new Set(data.items.map(i=>queryGuid?i.revisionGuid:i.queryGuid)).size===data.items.length;
 }
 loadQueries(page=1){
  if(!this.canEdit||!this.queryLookupAvailable||!this.catalogGuid||!Number.isInteger(page)||page<1||page>100000)return;
  const epoch=this.lookupEpoch;
  this.run(this.queryApi.list(this.catalogGuid,page),data=>{
   if(this.independentDraft&&(!this.queryLookupAvailable||epoch!==this.lookupEpoch))return;
   if(!this.validQueryPage(data,page)){this.error='فهرست کوئری‌ها معتبر نیست.';return;}
   this.queryItems=data.items;this.queryPage=page;this.queryMore=data.hasMore;this.queryListReady=true;
  },'دریافت فهرست کوئری‌ها ناموفق بود.');
 }
 private resetQueryValues(p:ParameterDefinition){
  this.resetDescendants(p.id);this.clearEdges(p);delete p.querySource;p.default=null;delete this.inputs[p.id];
  const state=this.lookups[p.id];if(state)this.resetLookupPage(state,true);
  this.changed();
 }
 chooseQuery(p:ParameterDefinition,queryGuid:string|null){
  if(!this.canEdit||!this.queryLookupAvailable||p.valueSource!=='query')return;
  const item=this.queryItems.find(q=>q.queryGuid===queryGuid);
  if(queryGuid!==null&&!item)return;
  this.resetQueryValues(p);delete this.queryLookups[p.id];
  if(!item)return;
  this.queryLookups[p.id]={queryGuid:item.queryGuid,title:item.title,revisionGuid:null,version:null,
   history:[],page:1,hasMore:false,columns:[],valueOrdinal:null,displayOrdinal:null};
  this.loadQueryHistory(p);
 }
 loadQueryHistory(p:ParameterDefinition,page=1){
  const state=this.queryLookups[p.id];
  if(!this.canEdit||!this.queryLookupAvailable||p.valueSource!=='query'||!state||!Number.isInteger(page)||page<1||page>100000)return;
  const epoch=this.lookupEpoch;
  this.run(this.queryApi.history(state.queryGuid,page),data=>{
   if(this.independentDraft&&(!this.queryLookupAvailable||epoch!==this.lookupEpoch))return;
   if(!this.validQueryPage(data,page,state.queryGuid)){this.error='فهرست نسخه‌های کوئری معتبر نیست.';return;}
   state.history=data.items;state.page=page;state.hasMore=data.hasMore;
  },'دریافت نسخه‌های کوئری ناموفق بود.');
 }
 chooseRevision(p:ParameterDefinition,revisionGuid:string|null){
  const state=this.queryLookups[p.id];
  if(!this.canEdit||!this.queryLookupAvailable||p.valueSource!=='query'||!state)return;
  const item=state.history.find(r=>r.revisionGuid===revisionGuid);
  if(revisionGuid!==null&&!item)return;
  this.resetQueryValues(p);state.revisionGuid=item?.revisionGuid??null;state.version=item?.version??null;
  state.columns=[];state.valueOrdinal=null;state.displayOrdinal=null;delete state.declarations;delete state.parents;delete state.samples;
  if(!item)return;
  if(this.queryBindingsAvailable){
   const epoch=this.lookupEpoch;
   const request=this.independentDraft?this.independentApi.querySourceInputs(this.independentDraft.draftGuid,state.queryGuid,item.revisionGuid):
    this.api.querySourceInputs(this.designKind,this.designGuid,state.queryGuid,item.revisionGuid);
   this.run(request,d=>{
    if(!this.queryLookupAvailable||!this.queryBindingsAvailable||this.independentDraft&&epoch!==this.lookupEpoch)return;
    if(!d||d.queryGuid!==state.queryGuid||d.revisionGuid!==item.revisionGuid||d.metadataVerified!==false||d.executionAllowed!==false||
     !Array.isArray(d.inputs)||d.inputs.length>8||d.inputs.some(i=>!i||typeof i.name!=='string'||!/^@[a-z_][a-z_0-9]{0,63}$/i.test(i.name)||
      i.name.toLowerCase()==='@currentorglocationguid'||typeof i.label!=='string'||!i.label.trim()||!queryParameterTypes.includes(i.type)||typeof i.required!=='boolean')||
     new Set(d.inputs.map(i=>i.name.toLowerCase())).size!==d.inputs.length){
     this.error='ساختار ورودی‌های نسخه کوئری معتبر نیست.';return;
    }
    state.declarations=d.inputs;state.parents={};state.samples={};
    if(!d.inputs.length)this.inspectQueryColumns(state,item.revisionGuid);
   },'دریافت ورودی‌های نسخه کوئری ناموفق بود.');
  }else this.inspectQueryColumns(state,item.revisionGuid);
 }
 private inspectQueryColumns(state:QueryLookupState,revisionGuid:string,samples?:QueryLookupInput[]){
  const epoch=this.lookupEpoch;
  const request=this.independentDraft?
   (samples===undefined?this.independentApi.querySourceColumns(this.independentDraft.draftGuid,state.queryGuid,revisionGuid):
    this.independentApi.boundQuerySourceColumns(this.independentDraft.draftGuid,state.queryGuid,revisionGuid,samples)):
   (samples===undefined?this.api.querySourceColumns(this.designKind,this.designGuid,state.queryGuid,revisionGuid):
    this.api.boundQuerySourceColumns(this.designKind,this.designGuid,state.queryGuid,revisionGuid,samples));
  this.run(request,d=>{
   if(!this.queryLookupAvailable||samples!==undefined&&!this.queryBindingsAvailable||this.independentDraft&&epoch!==this.lookupEpoch)return;
   if(!d||d.queryGuid!==state.queryGuid||d.revisionGuid!==revisionGuid||d.metadataVerified!==true||d.executionAllowed!==false||
    !Array.isArray(d.columns)||!d.columns.length||d.columns.length>256||d.columns.some((col,i)=>!col||col.ordinal!==i+1||
     typeof col.label!=='string'||!col.label.trim()||!Number.isInteger(col.sqlType)||!Number.isInteger(col.maxLength)||
     typeof col.sqlTypeName!=='string'||typeof col.nullable!=='boolean'||!Number.isInteger(col.precision)||!Number.isInteger(col.scale))){
    this.error='ساختار خروجی نسخه کوئری معتبر نیست.';return;
   }
   state.columns=d.columns;
  },'بررسی خروجی کوئری ناموفق بود؛ ورودی‌ها و دسترسی را بررسی کنید.');
 }
 queryParentChoices(p:ParameterDefinition,input:QueryLookupInputDeclaration){
  const excluded=descendantIds(this.parameters,p.id);
  return this.parameters.filter(x=>x.id!==p.id&&!excluded.has(x.id)&&x.type===input.type&&x.cardinality==='single'&&x.bindings.length>0)
   .map(x=>({value:x.id,label:x.presentation.label}));
 }
 private invalidateQueryOutput(p:ParameterDefinition,state:QueryLookupState){
  this.resetQueryValues(p);state.columns=[];state.valueOrdinal=null;state.displayOrdinal=null;
 }
 chooseQueryParent(p:ParameterDefinition,name:string,parentId:string|null){
  const state=this.queryLookups[p.id],input=state?.declarations?.find(i=>i.name===name);
  if(!this.canEdit||!this.queryLookupAvailable||!this.queryBindingsAvailable||!state?.parents||!input||
   parentId!==null&&!this.queryParentChoices(p,input).some(x=>x.value===parentId))return;
  this.invalidateQueryOutput(p,state);
  if(parentId===null)delete state.parents[name];else state.parents[name]=parentId;
 }
 setQuerySample(p:ParameterDefinition,name:string,value:string|null){
  const state=this.queryLookups[p.id],input=state?.declarations?.find(i=>i.name===name);
  if(!this.canEdit||!this.queryLookupAvailable||!this.queryBindingsAvailable||!state?.samples||!input||
   value!==null&&typeof value!=='string')return;
  this.invalidateQueryOutput(p,state);state.samples[name]=value;
 }
 private draftQueryBindings(p:ParameterDefinition,state:QueryLookupState):ParameterQueryBinding[]|null{
  if(!state.declarations?.length)return [];
  if(!this.queryBindingsAvailable||!state.parents||!state.revisionGuid)return null;
  const edges:ParameterQueryBinding[]=[];
  for(const input of state.declarations){
   const parent=state.parents[input.name];
   if(!parent||!this.queryParentChoices(p,input).some(x=>x.value===parent))return null;
   edges.push({parentParameterId:parent,sqlParameter:input.name});
  }
  const candidate:ParameterDefinition={...p,default:null,querySource:{queryGuid:state.queryGuid,revisionGuid:state.revisionGuid,valueOrdinal:1,type:p.type},queryBindings:edges};
  return cascadeOrder(this.parameters.map(x=>x.id===p.id?candidate:x))?edges:null;
 }
 canInspectBoundQuery(p:ParameterDefinition){
  const state=this.queryLookups[p.id];
  return this.canEdit&&this.queryLookupAvailable&&this.queryBindingsAvailable&&!!state?.revisionGuid&&!!state.declarations?.length&&
   !!this.draftQueryBindings(p,state)&&state.declarations.every(i=>!i.required||state.samples?.[i.name]!=null);
 }
 inspectBoundQuery(p:ParameterDefinition){
  const state=this.queryLookups[p.id];
  if(!state?.revisionGuid||!this.canInspectBoundQuery(p))return;
  const samples=state.declarations!.map(i=>({name:i.name,type:i.type,value:state.samples?.[i.name]??null}));
  this.invalidateQueryOutput(p,state);this.inspectQueryColumns(state,state.revisionGuid,samples);
 }
 queryValueChoices(p:ParameterDefinition){
  return (this.queryLookups[p.id]?.columns??[]).filter(col=>p.type==='integer'?[48,52,56,127].includes(col.sqlType):
   p.type==='identifier'?col.sqlType===36:p.type==='boolean'?col.sqlType===104:p.type==='decimal'?
   [106,108].includes(col.sqlType)&&col.precision>=1&&col.precision<=28&&col.scale>=0&&col.scale<=8&&col.scale<=col.precision&&col.precision-col.scale<=20:p.type==='datetime'?col.sqlType===42&&col.scale>=0&&col.scale<=7:p.type==='text'?
   col.maxLength>0&&(col.sqlType===167?col.maxLength<=256:col.sqlType===231&&col.maxLength<=512&&col.maxLength%2===0):p.type==='date'&&col.sqlType===40);
 }
 queryDisplayChoices(p:ParameterDefinition){
  const state=this.queryLookups[p.id];
  return (state?.columns??[]).filter(col=>col.ordinal!==state?.valueOrdinal&&col.maxLength>0&&
   ([167,175].includes(col.sqlType)?col.maxLength<=256:[231,239].includes(col.sqlType)&&col.maxLength<=512&&col.maxLength%2===0));
 }
 chooseQueryValue(p:ParameterDefinition,ordinal:number|null){
  const state=this.queryLookups[p.id];
  if(!this.canEdit||!this.queryLookupAvailable||p.valueSource!=='query'||!state?.revisionGuid||
   ordinal!==null&&!this.queryValueChoices(p).some(col=>col.ordinal===ordinal))return;
  const edges=this.draftQueryBindings(p,state);
  if(ordinal!==null&&edges===null)return;
  this.resetQueryValues(p);state.valueOrdinal=ordinal;state.displayOrdinal=null;
  if(ordinal!==null){
   p.querySource={queryGuid:state.queryGuid,revisionGuid:state.revisionGuid,valueOrdinal:ordinal,type:p.type};
   if(edges?.length)p.queryBindings=edges;
  }
 }
 chooseQueryDisplay(p:ParameterDefinition,ordinal:number|null){
  const state=this.queryLookups[p.id];
  if(!this.canEdit||!this.queryLookupAvailable||p.valueSource!=='query'||!state||!validQuerySource(p.querySource,p.type)||
   ordinal!==null&&!this.queryDisplayChoices(p).some(col=>col.ordinal===ordinal))return;
  const edges=this.draftQueryBindings(p,state);if(edges===null)return;
  const source={...p.querySource};delete source.displayOrdinal;
  this.resetQueryValues(p);state.displayOrdinal=ordinal;
  p.querySource={...source,...(ordinal!==null?{displayOrdinal:ordinal}:{})};
  if(edges.length)p.queryBindings=edges;
 }
 get hasRuntimeVisibleParameters(){return this.runtimeParameters.some(p=>p.presentation.visibility==='visible'&&p.valueSource!=='organization');}
 get runtimeParameters(){return cascadeOrder(this.parameters)??this.parameters;}
 hasDependencies(p:ParameterDefinition){return !!p.dependencies?.length||!!p.queryBindings?.length;}
 private clearEdges(p:ParameterDefinition){delete p.dependencies;delete p.queryBindings;delete this.dependencyParent[p.id];delete this.dependencyField[p.id];}
 private resetDescendants(id:string){
  for(const child of descendantIds(this.parameters,id)){
   delete this.inputs[child];
   const state=this.lookups[child];if(state)this.resetLookupPage(state,true);
  }
  this.runtimeChanged();
 }
 parentLabel(id:string){return this.parameters.find(p=>p.id===id)?.presentation.label??'پارامتر نامعتبر';}
 matchLabel(p:ParameterDefinition,id:string){return this.lookups[p.id]?.matchFields.find(f=>f.guid===id)?.name??'ستون ارتباطی ذخیره‌شده';}
 parentChoices(p:ParameterDefinition){
  const descendants=descendantIds(this.parameters,p.id);
  return this.parameters.filter(x=>x.id!==p.id&&!descendants.has(x.id)&&supportsTableOptions(x.type)&&!p.dependencies?.some(e=>e.parentParameterId===x.id))
   .map(x=>({value:x.id,label:x.presentation.label}));
 }
 matchChoices(p:ParameterDefinition,parentId:string|null|undefined){
  const parent=this.parameters.find(x=>x.id===parentId);
  if(!parent||!p.tableSource||!this.lookupSourceAvailable(p.tableSource.tableGuid))return [];
  return (this.lookups[p.id]?.matchFields??[]).filter(f=>this.matchesField(parent,f)&&f.guid!==p.tableSource?.fieldGuid&&
   f.guid!==p.tableSource?.displayFieldGuid&&!p.dependencies?.some(e=>e.matchFieldGuid===f.guid));
 }
 chooseDependencyParent(p:ParameterDefinition,id:string|null){
  if(!this.canEdit||!this.cascadesEnabled||id!==null&&!this.parentChoices(p).some(x=>x.value===id))return;
  this.dependencyParent[p.id]=id;this.dependencyField[p.id]=null;
 }
 chooseDependencyField(p:ParameterDefinition,id:string|null){
  if(!this.canEdit||!this.cascadesEnabled||id!==null&&!this.matchChoices(p,this.dependencyParent[p.id]).some(f=>f.guid===id))return;
  this.dependencyField[p.id]=id;
 }
 get cascadeAvailable(){return this.tableLookupAvailable&&this.cascadesEnabled;}
 addDependency(p:ParameterDefinition){
  const parentParameterId=this.dependencyParent[p.id],matchFieldGuid=this.dependencyField[p.id];
  if(!this.canEdit||!this.cascadeAvailable||!validTableSource(p.tableSource,p.type)||!parentParameterId||!matchFieldGuid||
   (p.dependencies?.length??0)>=8||!this.parentChoices(p).some(x=>x.value===parentParameterId)||
   !this.matchChoices(p,parentParameterId).some(f=>f.guid===matchFieldGuid))return;
  const candidate={...p,default:null,dependencies:[...(p.dependencies??[]),{parentParameterId,matchFieldGuid}]};
  if(!cascadeOrder(this.parameters.map(x=>x.id===p.id?candidate:x)))return;
  p.dependencies=candidate.dependencies;p.default=null;p.presentation.visibility='visible';
  this.resetDependencyValues(p);delete this.dependencyParent[p.id];delete this.dependencyField[p.id];
 }
 removeDependency(p:ParameterDefinition,parentId:string){
  if(!this.canEdit||!this.cascadeAvailable||!p.dependencies?.some(e=>e.parentParameterId===parentId))return;
  p.dependencies=p.dependencies.filter(e=>e.parentParameterId!==parentId);
  if(!p.dependencies.length)delete p.dependencies;
  this.resetDependencyValues(p);
 }
 private resetDependencyValues(p:ParameterDefinition){
  delete this.inputs[p.id];const state=this.lookups[p.id];if(state)this.resetLookupPage(state,true);
  this.resetDescendants(p.id);this.changed();
 }
 private ancestorInputs(p:ParameterDefinition):ParameterInput[]{
  const ancestors=ancestorIds(this.parameters,p.id);
  return this.sampleInputs().filter(i=>ancestors.has(i.parameterId)&&(i.value.mode==='null'||i.value.values.length===1));
 }
 canLoadOptions(p:ParameterDefinition){
  if(this.layoutSessionOpen||!this.isDynamic(p)||!this.tableReady(p)||this.independentSaveUncertain)return false;
  if(this.independentMode&&(!this.independentLookupsEnabled||!this.parameters.includes(p)||p.presentation.visibility!=='visible'||p.bindings.length===0||!cascadeOrder(this.parameters)))return false;
  if(!this.hasDependencies(p))return true;
  if(!cascadeOrder(this.parameters))return false;
  const ids=ancestorIds(this.parameters,p.id);ids.add(p.id);
  return this.parameters.filter(x=>ids.has(x.id)).every(x=>x.bindings.length>0&&this.tableReady(x)&&
   (x.id===p.id||this.runtimeMode(x)!=='value'||this.inputs[x.id]?.value!=null));
 }
 private lookupFor(p:ParameterDefinition):LookupState{
  return this.lookups[p.id]??(this.lookups[p.id]=this.blankLookup());
 }
 setLookupSearch(p:ParameterDefinition,value:string){
  if(this.busy||this.confirmDiscard||!this.canLoadOptions(p)||
   typeof value!=='string'||value.length>128||value.includes('\0'))return;
  const state=this.lookupFor(p);
  if(state.search===value)return;
  this.rememberSelectedLabels(p,state);
  state.search=value;this.resetLookupPage(state);
  this.runtimeChanged();
 }
 clearLookupSearch(p:ParameterDefinition){
  if(this.busy||this.confirmDiscard)return;
  this.setLookupSearch(p,'');this.loadOptions(p);
 }
 private rememberSelectedLabels(p:ParameterDefinition,state:LookupState){
  // Keep only selected labels, never an unbounded page cache or persisted data.
  const values=[p.default?.values?.[0],this.inputs[p.id]?.value].filter((v):v is string=>typeof v==='string');
  const next=new Map<string,string>();
  for(const value of values){
   const label=state.options.find(o=>o.value===value)?.label??state.selectedLabels.get(value);
   if(label!==undefined)next.set(value,label);
  }
  state.selectedLabels=next;
 }
 loadOptions(p:ParameterDefinition,page=1){
  if(this.busy||this.confirmDiscard||!this.canLoadOptions(p)||!Number.isInteger(page)||page<1||page>10000)return;
  const state=this.lookupFor(p);
  this.rememberSelectedLabels(p,state);
  state.options=[];state.loaded=false;state.hasMore=false;state.page=page;
  this.runtimeChanged();
  const search=state.search.trim();
  const context=this.hasDependencies(p)?this.ancestorInputs(p):undefined;
  const request=this.independentDefinition?this.independentApi.options(this.independentDefinition.guid,p.id,page,search||undefined,context??[]):
    this.independentDraft?this.independentApi.draftOptions(this.independentDraft.draftGuid,this.document(),p.id,page,search||undefined,context??[]):
    this.active?this.api.savedOptions(this.active.guid,p.id,page,search,context):
    context!==undefined?this.api.dependentOptions(this.designKind,this.designGuid,this.document(),p.id,context,page,search):
    p.valueSource==='query'?this.api.queryOptions(this.designKind,this.designGuid,p.querySource!,page,search):
    this.api.options(this.designKind,this.designGuid,p.tableSource!,page,search);
  const epoch=this.lookupEpoch;
  this.run(request,d=>{
   if(!this.canLoadOptions(p)||this.independentMode&&epoch!==this.lookupEpoch)return;
   if(!d||d.page!==page||typeof d.hasMore!=='boolean'||!Array.isArray(d.options)||d.options.length>50||
    d.options.some(o=>!o||typeof o.value!=='string'||typeof o.label!=='string')||
    new Set(d.options.map(o=>o.value)).size!==d.options.length){this.error='ساختار گزینه‌ها معتبر نیست.';return;}
   state.options=d.options.map(o=>({value:o.value,label:(p.type==='date'||p.type==='datetime')&&!this.hasDisplay(p)?this.formatValue(p,o.value):o.label}));state.hasMore=d.hasMore;state.loaded=true;
   this.rememberSelectedLabels(p,state);
  },'دریافت مقادیر ناموفق بود؛ نوع ستون و دسترسی را بررسی کنید.');
 }
 optionLabel(p:ParameterDefinition,value:string){
  const state=this.lookups[p.id];
  return state?.options.find(o=>o.value===value)?.label??state?.selectedLabels.get(value)??this.formatValue(p,value);
 }
 private formatValue(p:ParameterDefinition,value:string){
  if(p.type!=='date'&&p.type!=='datetime')return value;
  // Format the calendar day only; never parse the timestamp through JS Date or lose fractional digits.
  const parts=p.type==='datetime'?/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?)$/.exec(value):null;
  if(p.type==='datetime'&&!parts)return value;
  const date=jalaliMoment.utc(parts?.[1]??value,'YYYY-MM-DD',true);
  return date.isValid()?date.format('jYYYY/jMM/jDD')+(parts?' '+parts[2]:''):value;
 }
 currentOptions(p:ParameterDefinition):ParameterOption[]{
  if(this.independentMode&&p.valueSource==='query'&&!this.tableReady(p))return [];
  return p.valueSource==='table'&&(!this.lookupSourceAvailable(p.tableSource?.tableGuid)||this.independentMode&&!this.tableReady(p))?[]:this.lookups[p.id]?.options??[];
 }
 selectedOutsidePage(p:ParameterDefinition,value:string|null|undefined){
  return value!=null&&!this.currentOptions(p).some(o=>o.value===value);
 }
 private tableReady(p:ParameterDefinition){
  return p.valueSource==='query'?this.queryLookupAvailable&&validQuerySource(p.querySource,p.type)&&(!p.queryBindings?.length||this.queryBindingsAvailable):
   p.valueSource!=='table'||this.tableLookupAvailable&&validTableSource(p.tableSource,p.type)&&this.lookupSourceAvailable(p.tableSource.tableGuid)&&(!this.hasDependencies(p)||this.cascadeAvailable);
 }
 setVisibility(p:ParameterDefinition,value:ParameterVisibility){
  if(!this.canEdit||!this.visibilityOptions.some(x=>x.value===value)||p.valueSource==='organization'&&value==='visible')return;
  p.presentation.visibility=value;delete this.inputs[p.id];this.resetDescendants(p.id);this.changed();
 }
 private dropNull(p:ParameterDefinition){if(p.default?.mode==='null')p.default=null;if(this.inputs[p.id]?.mode==='null')delete this.inputs[p.id];}
 setRequired(p:ParameterDefinition,value:boolean){if(!this.canEdit||!value&&this.mustRequire(p))return;p.required=value;if(value)this.dropNull(p);this.resetDescendants(p.id);this.changed();}
 addOption(p:ParameterDefinition){if(!this.canEdit||p.valueSource!=='manual'||p.options.length>=100)return;p.options.push({value:'',label:''});this.changed();}
 removeOption(p:ParameterDefinition,i:number){if(!this.canEdit)return;p.options.splice(i,1);this.resetDescendants(p.id);this.changed();}
 changeOption(p:ParameterDefinition,i:number,value:string|null){if(!this.canEdit)return;p.options[i].value=value??'';this.resetDescendants(p.id);this.changed();}
 modes(p:ParameterDefinition,defaultMode=false){return [{value:'omit',label:defaultMode?'بدون پیش‌فرض':'استفاده از پیش‌فرض / بدون ورودی'},...(!defaultMode||!this.hasDependencies(p)?[{value:'value',label:'مقدار مشخص'}]:[]),...(!p.required?[{value:'null',label:'مقدار NULL'}]:[])];}
 defaultMode(p:ParameterDefinition):ValueMode{return p.default?.mode??'omit';}
 setDefaultMode(p:ParameterDefinition,mode:ValueMode){
  if(!this.canEdit||p.valueSource==='organization'||!this.modes(p,true).some(m=>m.value===mode))return;
  p.default=mode==='omit'?null:mode==='null'?{mode:'null',values:[]}:{mode:'value',values:p.type==='text'&&p.valueSource==='free'?['']:[]};this.resetDescendants(p.id);this.changed();
 }
 setDefault(p:ParameterDefinition,value:string|null){if(!this.canEdit||p.default?.mode!=='value'||this.isDynamic(p)&&(!this.canLoadOptions(p)||value!==null&&!this.currentOptions(p).some(o=>o.value===value)))return;p.default={mode:'value',values:value===null?[]:[value]};this.resetDescendants(p.id);this.changed();}
 runtimeMode(p:ParameterDefinition):ValueMode{return this.inputs[p.id]?.mode??'omit';}
 setRuntimeMode(p:ParameterDefinition,mode:ValueMode){
  if(this.layoutSessionOpen||this.busy||this.confirmDiscard||this.independentSaveUncertain||this.independentDefinition&&!this.parameters.includes(p)||p.presentation.visibility!=='visible'||p.valueSource==='organization'||!this.modes(p).some(m=>m.value===mode)||this.hasDependencies(p)&&!this.tableReady(p))return;
  if(this.runtimeMode(p)===mode)return;
  if(mode==='omit')delete this.inputs[p.id];else this.inputs[p.id]={mode,value:mode==='value'&&p.type==='text'&&p.valueSource==='free'?'':null};
  this.resetDescendants(p.id);
 }
 setRuntime(p:ParameterDefinition,value:string|null){
  if(this.layoutSessionOpen||this.busy||this.confirmDiscard||this.independentSaveUncertain||this.independentDefinition&&!this.parameters.includes(p)||this.runtimeMode(p)!=='value'||p.presentation.visibility!=='visible'||this.isDynamic(p)&&(!this.canLoadOptions(p)||value!==null&&!this.currentOptions(p).some(o=>o.value===value)))return;
  if(this.inputs[p.id]?.value===value)return;
  this.inputs[p.id]={mode:'value',value};this.resetDescendants(p.id);
 }
 options(p:ParameterDefinition){return p.valueSource==='manual'?p.options:this.isDynamic(p)?this.currentOptions(p):null;}
 private document():ParameterDocument{return {contractVersion:1,parameters:clone(this.parameters)};}
 private sampleInputs():ParameterInput[]{return this.parameters.flatMap(p=>{
  const v=this.inputs[p.id];
  if(!v||v.mode==='omit'||this.independentDefinition&&(p.presentation.visibility!=='visible'||p.valueSource==='organization'))return [];
  return [{parameterId:p.id,value:v.mode==='null'?{mode:'null' as const,values:[]}:{mode:'value' as const,values:v.value===null?[]:[v.value]}}];
 });}
 private request():ProfileValidationRequest{return {designKind:this.designKind,designGuid:this.designGuid,document:this.document(),sampleInputs:this.sampleInputs()};}
 private signature(){return JSON.stringify(this.independentDraft?{draftGuid:this.independentDraft.draftGuid,document:this.document(),sampleInputs:this.sampleInputs()}:this.request());}
 private runtimeReady(){
  return !!cascadeOrder(this.parameters)&&this.parameters.every(p=>{
   if(!this.tableReady(p))return false;
   if(p.valueSource==='organization')return true;
   const mode=this.runtimeMode(p),v=this.inputs[p.id];
   if(mode==='value')return v?.value!==null&&v?.value!==undefined&&(p.valueSource!=='manual'||p.options.some(o=>o.value===v.value));
   if(mode==='null')return !p.required;
   return !p.required||p.default?.mode==='value'&&p.default.values.length===1;
  });
 }
 get canValidate(){return this.canEdit&&(this.parameters.length>0||!!this.independentDraft&&this.userTargets.length===0)&&this.parameters.filter(p=>this.isDynamic(p)).length<=16&&this.unbound.length===0&&this.runtimeReady()&&this.parameters.every(p=>
  !!p.presentation.label.trim()&&/^[a-z_][a-z_0-9]{0,63}$/i.test(p.key)&&p.bindings.length>0&&
  (p.valueSource!=='manual'||p.options.length>0&&p.options.every(o=>!!o.label.trim()))&&
  (p.valueSource==='organization'||p.presentation.visibility==='visible'||p.default!==null)&&
  (p.default?.mode!=='value'||p.default.values.length===1))&&new Set(this.parameters.map(p=>p.key.toLowerCase())).size===this.parameters.length;}
 get validated(){return !!this.verified&&this.verified===this.signature();}
 get canSave(){return this.canValidate&&this.validated&&!!this.name.trim()&&this.name.trim().length<=256;}
 get canFinishGuided(){return !!this.independentDraft&&this.canValidate&&!!this.name.trim()&&this.name.trim().length<=256;}
 finishGuided(){if(!this.canFinishGuided)return;if(this.canSave)this.save();else this.validate(true);}
 validate(saveAfter=false){
  if(!this.canValidate)return;
  this.verified='';const request=this.request(),signature=this.signature();
  if(this.independentDraft){
   this.run(this.independentApi.validate(this.independentDraft.draftGuid,request.document,request.sampleInputs),d=>{
    if(d?.metadataVerified!==true||d.executionAllowed!==false||!this.validIndependentSchemas(d.schemas)||this.signature()!==signature){
     this.error='پاسخ اعتبارسنجی مجموعه‌ها معتبر نیست.';return;
    }
    this.verified=signature;this.notice='تعریف پارامترها و ساختار همه مجموعه‌ها تأیید شد.';
    if(saveAfter&&this.guided&&this.canSave)this.save();
   },'اعتبارسنجی ناموفق بود؛ نوع داده، مقادیر و اتصال‌ها را بررسی کنید.');
   return;
  }
  this.run(this.api.validate(request),d=>{
   if(d?.valid!==true||d.metadataVerified!==true||this.signature()!==signature){this.error='پاسخ اعتبارسنجی معتبر نیست.';return;}
   this.verified=signature;this.notice='تعریف پارامترها و متادیتا تأیید شد.';
  },'اعتبارسنجی ناموفق بود؛ نوع داده، مقادیر و اتصال‌ها را بررسی کنید.');
 }
 private validIndependentSchemas(schemas:IndependentDatasetSchema[]){
  const manifest=this.independentDraft?.manifest;
  return !!manifest&&Array.isArray(schemas)&&schemas.length===manifest.datasets.length&&
   schemas.every((s,i)=>s?.datasetGuid===manifest.datasets[i].datasetGuid&&validCompositionColumns(s.columns));
 }
 private validDocument(d:ParameterDocument){
  if(!d||d.contractVersion!==1||!Array.isArray(d.parameters)||(!this.independentDefinition&&d.parameters.length<1)||d.parameters.length>100)return false;
  const seen=new Set<string>(),ids=new Set<string>();
  for(const p of d.parameters){
   if(!p||typeof p.id!=='string'||!p.id||ids.has(p.id)||typeof p.key!=='string'||typeof p.required!=='boolean'||p.cardinality!=='single'||
    !p.presentation||typeof p.presentation.label!=='string'||!['visible','readonly','hidden'].includes(p.presentation.visibility)||
    !['free','manual','organization','table','query'].includes(p.valueSource)||p.presentation.control!==scalarControl(p.type,p.valueSource)||
    !Array.isArray(p.options)||p.options.some(o=>!o||typeof o.value!=='string'||typeof o.label!=='string')||
    !Array.isArray(p.bindings)||p.bindings.length<1||p.bindings.length>32||
    p.default!=null&&(!['value','null'].includes(p.default.mode)||!Array.isArray(p.default.values)||
     p.default.values.some(v=>typeof v!=='string')||p.default.values.length!==(p.default.mode==='value'?1:0)))return false;
   if(p.valueSource==='table'?(!validTableSource(p.tableSource,p.type)||p.options.length!==0):p.tableSource!=null)return false;
   if(p.queryBindings!=null&&!Array.isArray(p.queryBindings))return false;
   if(p.valueSource==='query'?(!validQuerySource(p.querySource,p.type)||p.options.length!==0||!!p.dependencies?.length):p.querySource!=null)return false;
   ids.add(p.id);
   for(const b of p.bindings){
    if(!b||typeof b.sqlParameter!=='string'||b.kind!=='sql'||b.fieldGuid!=null||b.filterGuid!=null)return false;
    const k=bindingKey(b),target=this.userTargets.find(t=>bindingKey(t.binding)===k);
    if(!target||target.type!==p.type||target.required&&!p.required||seen.has(k))return false;
    seen.add(k);
   }
  }
  return seen.size===this.userTargets.length&&d.parameters.filter(p=>this.isDynamic(p)).length<=16&&!!cascadeOrder(d.parameters);
 }
 private acceptProfile(d:ParameterProfile,id?:string){
  if(!d||typeof d.guid!=='string'||!d.guid||id&&d.guid!==id||typeof d.name!=='string'||d.designKind!==this.designKind||
    d.designGuid!==this.designGuid||d.metadataVerified!==false||!this.validDocument(d.document)){
   this.error='پروفایل دریافتی با طرح جاری سازگار نیست.';return false;
  }
  this.active=clone(d);this.fkResults={};this.parameters=clone(d.document.parameters);this.name=d.name;this.inputs={};this.lookups={};this.queryLookups={};this.dependencyParent={};this.dependencyField={};this.verified='';this.result=null;this.dirty=false;return true;
 }
 save(){
  if(!this.canSave)return;
  const request={...this.request(),name:this.name.trim()};
  if(this.independentDraft){
   // A transport failure can occur after commit. Never automatically repeat a potentially committed write.
   this.independentSaveUncertain=true;
   this.independentSaveStarted.emit();
   this.run(this.independentApi.create(this.independentDraft.draftGuid,request.name,request.document,request.sampleInputs),d=>{
    if(!d||typeof d.guid!=='string'||!d.guid||d.name!==request.name||d.metadataVerified!==true||
     d.executionAllowed!==false||!this.validIndependentSchemas(d.schemas)){
     this.error='پاسخ ذخیره معتبر نیست؛ ممکن است گزارش ثبت شده باشد. از ثبت مجدد خودداری کنید.';return;
    }
    this.dirty=false;this.independentSaved.emit(d);
   },'نتیجه ذخیره قطعی نیست؛ ممکن است گزارش ثبت شده باشد. از ثبت مجدد خودداری کنید.');
   return;
  }
  this.run(this.api.create(request),d=>{
   if(d?.name!==request.name){this.error='عنوان پروفایل دریافتی معتبر نیست.';return;}
   if(this.acceptProfile(d))this.notice='پروفایل ذخیره شد؛ برای پیش‌نمایش، مقادیر اجرایی را انتخاب کنید.';
  },'ذخیره پروفایل ناموفق بود؛ تغییرات محفوظ‌اند.');
 }
 loadProfiles(page=1){
  if(this.independentMode||!this.targetsReady||page<1)return;
  this.run(this.api.list(this.designKind,this.designGuid,page),p=>{
   if(!p||p.page!==page||typeof p.hasMore!=='boolean'||!Array.isArray(p.items)||p.items.length>50||
    p.items.some(i=>!i||typeof i.guid!=='string'||!i.guid||typeof i.name!=='string')||new Set(p.items.map(i=>i.guid)).size!==p.items.length){
    this.error='فهرست پروفایل‌ها معتبر نیست.';return;
   }
   this.items=p.items;this.page=p.page;this.hasMore=p.hasMore;this.listOpen=true;
  },'دریافت پروفایل‌ها ناموفق بود.');
 }
 open(id:string){
  if(this.independentMode||!this.targetsReady||!this.items.some(i=>i.guid===id))return;
  this.protect(()=>this.run(this.api.open(id),d=>{
   if(this.acceptProfile(d,id))this.notice='پروفایل باز شد؛ تعریف ثابت است و مقادیر اجرا قابل تغییرند.';
  },'بازکردن پروفایل ناموفق بود.'));
 }
 get canPreview(){return !this.layoutSessionOpen&&!this.independentDraft&&!!(this.active||this.independentDefinition)&&this.targetsReady&&!this.busy&&!this.confirmDiscard&&this.runtimeReady();}
 preview(){
  if(this.pagedQueryView){this.loadQueryPage();return;}
  if(this.independentDefinition){this.previewIndependent();return;}
  const profile=this.active;if(!profile||!this.canPreview)return;
  this.result=null;
  this.run(this.api.preview(profile.guid,this.sampleInputs()),d=>{
   if(!d||d.profileGuid!==profile.guid||d.metadataVerified!==true||d.previewLimit!==100||typeof d.hasMore!=='boolean'||
    !validCompositionColumns(d.columns)||!Array.isArray(d.rows)||d.rows.length>100||
    d.rows.some(r=>!Array.isArray(r)||r.length!==d.columns.length||r.some(v=>v!==null&&typeof v!=='string'))){
    this.error='ساختار پیش‌نمایش معتبر نیست.';return;
   }
   this.result=d;
  },'پیش‌نمایش ناموفق بود؛ مقادیر، دسترسی‌ها و ساختار منابع را بررسی کنید.');
 }
 private previewIndependent(){
  const definition=this.independentDefinition;
  if(!definition||!this.canPreview)return;
  this.independentResult=null;this.renderedLayout=null;
  const epoch=this.lookupEpoch;
  const appliedInputs=clone(this.sampleInputs());
  this.run(this.independentApi.preview(definition.guid,appliedInputs),d=>{
   if(epoch!==this.lookupEpoch||this.independentDefinition!==definition)return;
   if(!validIndependentPreview(definition,d)){this.error='ساختار پیش‌نمایش مجموعه‌ها معتبر نیست.';return;}
   this.pivotInputs=appliedInputs;this.independentResult=d;
  },'پیش‌نمایش ناموفق بود؛ مقادیر، دسترسی‌ها و ساختار منابع را بررسی کنید.');
 }

 // Guided single-query reports can be downloaded directly, including without a saved layout.
 get directQueryExport(){
  const datasets=this.independentDefinition?.manifest.datasets;
  return this.guided&&this.independentExportJobsEnabled&&this.independentTableLayoutsEnabled&&datasets?.length===1&&datasets[0].sourceKind==='query';
 }
 downloadQuery(format:PivotExportFormat){
  const definition=this.independentDefinition;
  if(!definition||!this.directQueryExport||!this.canPreview||(this.pagedQueryView&&!this.canDownloadQueryPage))return;
  const inputs=clone(this.sampleInputs()),epoch=this.lookupEpoch;
  const expected=this.pagedQueryView?this.queryPageResult?.revisionGuid:this.renderedLayout?.revisionGuid;
  this.run(this.independentApi.layoutOpen(definition.guid,inputs).pipe(switchMap(state=>{
   if(!state||state.reportGuid!==definition.guid||this.independentDefinition!==definition||epoch!==this.lookupEpoch||
    JSON.stringify(this.sampleInputs())!==JSON.stringify(inputs)||
    (expected!==undefined&&state.revisionGuid!==expected))throw new Error('Report changed');
   return this.independentApi.queryDownload(definition.guid,state.revisionGuid,format,inputs);
  })),file=>{
   if(this.independentDefinition!==definition||epoch!==this.lookupEpoch||JSON.stringify(this.sampleInputs())!==JSON.stringify(inputs))return;
   saveBlob(file.blob,file.name);
   this.notice='فایل گزارش دریافت شد.';
  },error=>{
   if(format==='pdf'&&(error as {status?:number}|null)?.status===422)return 'حجم گزارش برای PDF بیش از حد مجاز است؛ فیلترها را محدود کنید یا خروجی Excel بگیرید.';
   if(format==='pdf'&&error instanceof Error&&/^[\u0600-\u06ff]/u.test(error.message))return error.message;
   return 'دریافت فایل گزارش ناموفق بود؛ مقادیر، دسترسی‌ها، نسخه گزارش و سرویس خروجی را بررسی کنید.';
  });
 }

 get canPreviewLayout(){return this.independentTableLayoutsEnabled&&!!this.independentDefinition&&this.canPreview;}
 renderedTable(datasetGuid:string){return this.renderedLayout?.tables.find(t=>t.header.layout.datasetGuid===datasetGuid);}
 renderedRowExpressions(datasetGuid:string){return this.renderedLayout?.expressions?.find(e=>e.datasetGuid===datasetGuid&&e.scope==='row');}
 onExpressionRevision(revision:string|null){
  // Keep the editor mounted, but never offer an outdated layout or export.
  if(!revision||revision!==this.renderedLayout?.revisionGuid)this.renderedLayout=null;
 }
 previewLayout(){
  const definition=this.independentDefinition;
  if(!definition||!this.canPreviewLayout)return;
  this.independentResult=null;this.renderedLayout=null;
  const epoch=this.lookupEpoch;
  const appliedInputs=clone(this.sampleInputs());
  this.run(this.independentApi.layoutPreview(definition.guid,appliedInputs),d=>{
   if(epoch!==this.lookupEpoch||this.independentDefinition!==definition||!this.independentTableLayoutsEnabled||
    JSON.stringify(this.sampleInputs())!==JSON.stringify(appliedInputs))return;
   try{const result=freezeLayoutPreview(definition,d);this.exportJobInputs=appliedInputs;this.pivotInputs=appliedInputs;this.renderedLayout=result;this.independentResult=result.preview;}
   catch{this.error='ساختار پیش‌نمایش طرح گزارش معتبر نیست.';}
  },'اجرای طرح ذخیره‌شده ناموفق بود؛ نسخه، مقادیر، دسترسی‌ها و قابلیت محاسبات را بررسی کنید.');
 }

}
