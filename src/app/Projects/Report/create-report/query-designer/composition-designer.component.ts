import {ParameterDesignerComponent} from './parameter-designer.component';
import type {IndependentCompositionStart} from './independent-report.service';
import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Observable,Subscription,forkJoin,map,switchMap} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {SemanticSourceService,SemanticItem,SemanticSourceField} from './semantic-source.service';
import {CustomQueryAuthorService,CustomQueryDraftItem,CustomQueryVerifiedColumn} from './custom-query-author.service';
import {CustomQueryParameter} from './custom-query-draft';
import {CompositionAuthorService,CompositionSourceRef,CompositionPreviewRequest,CompositionPreviewResult,DatasetColumnRef,DatasetJoinKey,
 ComposedReportDesign,ComposedDesignOpen,CompositionDefinition,CompositionSourceDefinition,RuntimeValues,compositionDefinition,compatibleJoinTypes,sameColumn,validCompositionColumns} from './composition-author.service';

type Side='left'|'right';
interface SourceState {
 instanceGuid:string;kind:'table'|'query';tableGuid:string|null;queryGuid:string|null;revisionGuid:string|null;
 title:string;version:number|null;fields:SemanticSourceField[];fieldGuids:string[];parameters:CustomQueryParameter[];
 values:RuntimeValues;columns:CustomQueryVerifiedColumn[];history:CustomQueryDraftItem[];historyPage:number;historyMore:boolean;search:string;
}
let instanceCounter=0;
function instanceGuid(){
 // UUIDs are local identifiers, not credentials. The fallback supports HTTP development hosts.
 if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const n=(Date.now().toString(16)+(++instanceCounter).toString(16).padStart(4,'0')).slice(-12).padStart(12,'0');
 return '00000000-0000-4000-8000-'+n;
}
function state(kind:'table'|'query'):SourceState{
 return {instanceGuid:instanceGuid(),kind,tableGuid:null,queryGuid:null,revisionGuid:null,title:'',version:null,
  fields:[],fieldGuids:[],parameters:[],values:{},columns:[],history:[],historyPage:1,historyMore:false,search:''};
}

@Component({selector:'app-composition-designer',standalone:true,imports:[FormsModule,PanelModule,ButtonModule,InputTextModule,DropdownComponent,ParameterDesignerComponent],
 templateUrl:'./composition-designer.component.html',styleUrl:'./composition-designer.component.scss'})
export class CompositionDesignerComponent implements OnInit,OnDestroy{
 @Input({required:true}) catalogGuid='';
 @Input() catalogName='';
 @Input() parametersEnabled=false;
 @Input() independentStartEnabled=false;
 @Output() startIndependent=new EventEmitter<IndependentCompositionStart>();
 get canStartIndependent(){
  const d=this.opened??this.saved;
  const guid=(v:string)=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
  return this.independentStartEnabled&&!this.busy&&!this.confirmClose&&!this.dirty&&!this.parameterDesign&&
   !!d&&guid(d.guid)&&guid(this.catalogGuid)&&!!d.name.trim()&&d.name.trim().length<=256&&!/[\x00-\x1f\x7f-\x9f]/.test(d.name);
 }
 startReport(){
  if(!this.canStartIndependent)return;
  const d=this.opened??this.saved!;
  this.startIndependent.emit({sourceKind:'composition',catalogGuid:this.catalogGuid,designGuid:d.guid,name:d.name.trim()});
 }
 @Input() tableOptionsEnabled=false;
 @Input() viewOptionsEnabled=false;
 @Input() fkSuggestionsEnabled=false;
 @Input() cascadesEnabled=false;
 @Input() queryOptionsEnabled=false;
 @Input() queryInputBindingsEnabled=false;
 parameterDesign:{guid:string;name:string}|null=null;
 get canOpenParameters(){return this.parametersEnabled&&!this.busy&&!this.confirmClose&&!!(this.opened||this.saved)&&!this.dirty;}
 openParameters(){if(this.canOpenParameters){const d=this.opened??this.saved!;this.parameterDesign={guid:d.guid,name:d.name};}}
 closeParameters(){this.parameterDesign=null;}
 @Output() close=new EventEmitter<void>();
 readonly sides:Side[]=['left','right'];
 readonly kindOptions=[{value:'table',label:'جدول'},{value:'query',label:'کوئری ذخیره‌شده'}];
 readonly joinOptions=[{value:'left',label:'حفظ همه رکوردهای منبع اول (LEFT)'},{value:'inner',label:'فقط رکوردهای مرتبط (INNER)'}];
 readonly boolOptions=[{value:'true',label:'بله'},{value:'false',label:'خیر'}];
 left=state('table');right=state('query');
 tables:SemanticItem[]=[];queries:CustomQueryDraftItem[]=[];queryPage=1;queryMore=false;
 joinKind:'inner'|'left'='left';keys:DatasetJoinKey[]=[];projection:DatasetColumnRef[]=[];
 pendingColumn:DatasetColumnRef|null=null;
 name='';busy=false;error='';notice='';confirmClose=false;dirty=false;
 previewResult:CompositionPreviewResult|null=null;saved:ComposedReportDesign|null=null;
 opened:ComposedDesignOpen|null=null;
 designItems:{guid:string;name:string}[]=[];designPage=1;designMore=false;designListOpen=false;
 private discardAction:(()=>void)|null=null;
 readonly nodeWidth=256;readonly canvasWidth=940;
 positions:Record<Side,{x:number;y:number}>={left:{x:24,y:24},right:{x:610,y:24}};
 private drag:{side:Side;pointerId:number;clientX:number;clientY:number;x:number;y:number}|null=null;
 private pending?:Subscription;
 constructor(private sourceApi:SemanticSourceService,private queryApi:CustomQueryAuthorService,private api:CompositionAuthorService){}
 ngOnInit(){this.loadTables();}
 ngOnDestroy(){this.pending?.unsubscribe();}
 get tableOptions(){return this.tables.map(t=>({value:t.guid,label:t.name}));}
 queryOptionsFor(s:Side){
  const a=this.side(s),options=this.queries.map(q=>({value:q.queryGuid,label:q.queryGuid===a.queryGuid&&a.revisionGuid?a.title+' · نسخه '+a.version:q.title+' · نسخه '+q.version}));
  if(a.queryGuid&&!options.some(o=>o.value===a.queryGuid))options.unshift({value:a.queryGuid,label:a.title+' · نسخه '+(a.version??'—')});
  return options;
 }
 get queryOptions(){return this.queryOptionsFor('right');}
 get structureLocked(){return !!this.opened||this.confirmClose;}
 side(s:Side){return this[s];}
 sideTitle(s:Side){return s==='left'?'منبع اول':'منبع دوم';}
 private run<T>(request:Observable<T>,accept:(data:T)=>void,message:string){
  if(this.busy)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({next:data=>{this.busy=false;accept(data);},error:()=>{this.busy=false;this.error=message;}});
 }
 cancel(){this.pending?.unsubscribe();this.pending=undefined;this.busy=false;this.notice='درخواست لغو شد.';}
 private protect(action:()=>void){
  if(this.busy||this.confirmClose)return;
  if(this.dirty){this.discardAction=action;this.confirmClose=true;return;}
  action();
 }
 requestClose(){this.protect(()=>this.close.emit());}
 discard(){const action=this.discardAction;this.confirmClose=false;this.discardAction=null;action?.();}
 cancelDiscard(){this.confirmClose=false;this.discardAction=null;}
 newDesign(){this.protect(()=>{
  this.opened=null;this.left=state('table');this.right=state('query');
  this.keys=[];this.projection=[];this.pendingColumn=null;this.joinKind='left';
  this.name='';this.previewResult=null;this.saved=null;this.dirty=false;this.error='';this.notice='';
  this.resetLayout();
 });}
 loadDesigns(page=1){
  if(this.busy||this.confirmClose||page<1)return;
  this.run(this.api.list(page),p=>{
   if(!p||p.page!==page||typeof p.hasMore!=='boolean'||!Array.isArray(p.items)||p.items.length>50||
    p.items.some(i=>!i||typeof i.guid!=='string'||!i.guid||typeof i.name!=='string')||
    new Set(p.items.map(i=>i.guid)).size!==p.items.length){this.error='فهرست طرح‌ها معتبر نیست.';return;}
   this.designItems=p.items;this.designPage=p.page;this.designMore=p.hasMore;this.designListOpen=true;
  },'دریافت طرح‌های ذخیره‌شده ناموفق بود.');
 }
 private definitionValid(d:CompositionDefinition):boolean{
  const validSource=(s:CompositionSourceDefinition)=>!!s&&typeof s.instanceGuid==='string'&&!!s.instanceGuid&&
   Array.isArray(s.fieldGuids)&&s.fieldGuids.length<=64&&s.fieldGuids.every(x=>typeof x==='string'&&!!x)&&
   new Set(s.fieldGuids).size===s.fieldGuids.length&&
   (s.kind==='table'?typeof s.tableGuid==='string'&&!!s.tableGuid&&s.queryGuid===null&&s.revisionGuid===null&&s.fieldGuids.length>0:
    s.kind==='query'&&s.tableGuid===null&&typeof s.queryGuid==='string'&&!!s.queryGuid&&typeof s.revisionGuid==='string'&&!!s.revisionGuid&&s.fieldGuids.length===0);
  if(!d||d.contractVersion!==1||!validSource(d.left)||!validSource(d.right)||d.left.instanceGuid===d.right.instanceGuid||
    (d.left.kind!=='query'&&d.right.kind!=='query')||!['inner','left'].includes(d.joinKind)||
    !Array.isArray(d.keys)||d.keys.length<1||d.keys.length>8||!Array.isArray(d.projection)||d.projection.length<1||d.projection.length>64)return false;
  const validRef=(r:DatasetColumnRef,s:CompositionSourceDefinition)=>!!r&&r.instanceGuid===s.instanceGuid&&Number.isInteger(r.ordinal)&&r.ordinal>=1&&
   r.ordinal<=(s.kind==='table'?s.fieldGuids.length:64);
  if(!d.keys.every(k=>k&&validRef(k.left,d.left)&&validRef(k.right,d.right))||
    !d.projection.every(r=>validRef(r,d.left)||validRef(r,d.right)))return false;
  return new Set(d.keys.map(k=>k.left.ordinal+':'+k.right.ordinal)).size===d.keys.length&&
   new Set(d.projection.map(r=>r.instanceGuid+':'+r.ordinal)).size===d.projection.length;
 }
 private normalizedDefinition(d:CompositionDefinition):CompositionDefinition{
  const source=(s:CompositionSourceDefinition):CompositionSourceRef=>({...s,values:{}});
  const ref=(r:DatasetColumnRef)=>({instanceGuid:r.instanceGuid,ordinal:r.ordinal});
  return compositionDefinition({left:source(d.left),right:source(d.right),joinKind:d.joinKind,
   keys:d.keys.map(k=>({left:ref(k.left),right:ref(k.right)})),projection:d.projection.map(ref)});
 }
 private sameDefinition(a:CompositionDefinition,b:CompositionDefinition){
  return this.definitionValid(a)&&this.definitionValid(b)&&JSON.stringify(this.normalizedDefinition(a))===JSON.stringify(this.normalizedDefinition(b));
 }
 private hydrateSource(s:CompositionSourceDefinition):Observable<SourceState>{
  const next=state(s.kind);
  Object.assign(next,{instanceGuid:s.instanceGuid,tableGuid:s.tableGuid,queryGuid:s.queryGuid,revisionGuid:s.revisionGuid,fieldGuids:[...s.fieldGuids]});
  if(s.kind==='table'){
   if(!this.tables.some(t=>t.guid===s.tableGuid))throw new Error('unavailable catalog source');
   return this.sourceApi.descriptor(s.tableGuid!).pipe(map(d=>{
    if(!d||d.guid!==s.tableGuid||d.kind!=='table'||d.contractVersion!==1||typeof d.name!=='string'||!Array.isArray(d.fields)||
     d.fields.some(f=>!f||typeof f.guid!=='string'||typeof f.name!=='string'||typeof f.available!=='boolean')||
     !s.fieldGuids.every(id=>d.fields.some(f=>f.guid===id&&f.available)))throw new Error('unavailable fields');
    next.title=d.name;next.fields=d.fields.filter(f=>f.available);return next;
   }));
  }
  return this.queryApi.read(s.queryGuid!,s.revisionGuid!).pipe(map(d=>{
   if(!d||d.queryGuid!==s.queryGuid||d.revisionGuid!==s.revisionGuid||d.executionAllowed!==false||
    d.draft?.catalogGuid!==this.catalogGuid||typeof d.draft.title!=='string'||!Number.isInteger(d.version)||d.version<1||
    !Array.isArray(d.draft.parameters)||d.draft.parameters.some(p=>!p||typeof p.name!=='string'||typeof p.label!=='string'||!['user','system'].includes(p.source)))
    throw new Error('unavailable revision');
   next.title=d.draft.title;next.version=d.version;next.parameters=d.draft.parameters.map(p=>({...p}));return next;
  }));
 }
 openDesign(item:{guid:string;name:string}){
  if(!this.designItems.some(i=>i.guid===item.guid))return;
  this.protect(()=>this.run(this.api.open(item.guid).pipe(switchMap(d=>{
   if(!d||d.guid!==item.guid||typeof d.name!=='string'||d.metadataVerified!==false||!this.definitionValid(d.definition))
    throw new Error('invalid definition');
   return forkJoin({left:this.hydrateSource(d.definition.left),right:this.hydrateSource(d.definition.right)}).pipe(map(sources=>({d,...sources})));
  })),({d,left,right})=>{
   this.opened={...d,definition:this.normalizedDefinition(d.definition)};
   this.left=left;this.right=right;this.name=d.name;this.joinKind=d.definition.joinKind;
   this.keys=this.opened.definition.keys.map(k=>({left:{...k.left},right:{...k.right}}));
   this.projection=this.opened.definition.projection.map(r=>({...r}));
   this.pendingColumn=null;this.previewResult=null;this.saved=null;this.dirty=false;this.resetLayout();
   this.notice='طرح باز شد؛ مقادیر پارامترها را وارد و منابع را دوباره تأیید کنید.';
  },'بازکردن طرح ناموفق بود؛ مجموعه اطلاعات، نسخه منابع و دسترسی‌ها را بررسی کنید.'));
 }

 loadTables(){
  if(this.confirmClose)return;
  this.run(this.sourceApi.sources(this.catalogGuid),data=>{
   if(!Array.isArray(data)||data.some(x=>!x||typeof x.guid!=='string'||typeof x.name!=='string')){this.error='فهرست منابع معتبر نیست.';return;}
   this.tables=data;this.loadQueries();
  },'دریافت منابع ناموفق بود.');
 }
 loadQueries(page=1){
  if(page<1||this.confirmClose)return;
  this.run(this.queryApi.list(this.catalogGuid,page),data=>{
   if(!data||data.page!==page||!Array.isArray(data.items)||typeof data.hasMore!=='boolean'||data.items.some(x=>!x||!x.queryGuid||!x.revisionGuid||typeof x.title!=='string')){
    this.error='فهرست کوئری‌ها معتبر نیست.';return;}
   this.queries=data.items;this.queryPage=page;this.queryMore=data.hasMore;
  },'دریافت کوئری‌ها ناموفق بود.');
 }
 private changed(){this.dirty=true;this.previewResult=null;this.saved=null;}
 private invalidate(s:Side){
  const source=this.side(s);source.columns=[];
  this.keys=this.keys.filter(k=>k.left.instanceGuid!==source.instanceGuid&&k.right.instanceGuid!==source.instanceGuid);
  this.projection=this.projection.filter(c=>c.instanceGuid!==source.instanceGuid);
  this.pendingColumn=null;this.changed();
 }
 changeKind(s:Side,kind:'table'|'query'){
  if(this.structureLocked||this.busy||!['table','query'].includes(kind)||this.side(s).kind===kind)return;
  this.invalidate(s);this[s]=state(kind);
 }
 chooseTable(s:Side,id:string){
  if(this.structureLocked||this.busy||this.side(s).kind!=='table'||!this.tables.some(t=>t.guid===id))return;
  this.invalidate(s);const next=state('table');next.tableGuid=id;next.title=this.tables.find(t=>t.guid===id)!.name;this[s]=next;
  this.run(this.sourceApi.descriptor(id),d=>{
   if(!d||d.guid!==id||d.kind!=='table'||d.contractVersion!==1||!Array.isArray(d.fields)||
    d.fields.some(f=>!f||typeof f.guid!=='string'||typeof f.name!=='string'||typeof f.available!=='boolean')){
    this.error='این منبع جدول معتبر نیست؛ نمای اطلاعاتی فعلاً پشتیبانی نمی‌شود.';return;
   }
   next.fields=d.fields.filter(f=>f.available);next.title=d.name;
  },'دریافت فیلدهای منبع ناموفق بود.');
 }
 visibleFields(s:Side){const a=this.side(s),term=a.search.trim().toLocaleLowerCase();return a.fields.filter(f=>f.name.toLocaleLowerCase().includes(term));}
 toggleField(s:Side,id:string,checked:boolean){
  const a=this.side(s);if(this.structureLocked||this.busy||!a.fields.some(f=>f.guid===id))return;
  if(checked&&a.fieldGuids.length>=64&&!a.fieldGuids.includes(id))return;
  this.invalidate(s);a.fieldGuids=checked?[...new Set([...a.fieldGuids,id])]:a.fieldGuids.filter(f=>f!==id);
 }
 selectAllFields(s:Side){
  if(this.structureLocked||this.busy)return;this.invalidate(s);this.side(s).fieldGuids=this.side(s).fields.slice(0,64).map(f=>f.guid);
 }
 clearFields(s:Side){if(this.busy)return;this.invalidate(s);this.side(s).fieldGuids=[];}
 chooseQuery(s:Side,id:string){
  if(this.structureLocked||this.busy||this.side(s).kind!=='query')return;
  const item=this.queries.find(q=>q.queryGuid===id);if(!item)return;
  this.openRevision(s,item);
 }
 openRevision(s:Side,item:CustomQueryDraftItem){
  if(this.busy||this.side(s).kind!=='query')return;
  this.invalidate(s);
  const old=this.side(s),next=state('query');next.queryGuid=item.queryGuid;next.title=item.title;
  if(old.queryGuid===item.queryGuid){next.history=old.history;next.historyPage=old.historyPage;next.historyMore=old.historyMore;}
  this[s]=next;
  this.run(this.queryApi.read(item.queryGuid,item.revisionGuid),d=>{
   if(!d||d.queryGuid!==item.queryGuid||d.revisionGuid!==item.revisionGuid||d.executionAllowed!==false||
    d.draft?.catalogGuid!==this.catalogGuid||!Array.isArray(d.draft.parameters)||
    d.draft.parameters.some(p=>!p||typeof p.name!=='string'||typeof p.label!=='string'||!['user','system'].includes(p.source))){
    this.error='نسخه کوئری معتبر نیست.';return;
   }
   next.revisionGuid=d.revisionGuid;next.version=d.version;next.title=d.draft.title;
   next.parameters=d.draft.parameters.map(p=>({...p}));
  },'دریافت نسخه کوئری ناموفق بود.');
 }
 loadHistory(s:Side,page=1){
  const a=this.side(s);if(this.structureLocked||!a.queryGuid||page<1||this.busy)return;
  this.run(this.queryApi.history(a.queryGuid,page),p=>{
   if(!p||p.page!==page||!Array.isArray(p.items)||p.items.some(i=>i.queryGuid!==a.queryGuid)||typeof p.hasMore!=='boolean'){
    this.error='فهرست نسخه‌ها معتبر نیست.';return;
   }
   a.history=p.items;a.historyPage=page;a.historyMore=p.hasMore;
  },'دریافت نسخه‌ها ناموفق بود.');
 }
 historyOptions(s:Side){return this.side(s).history.map(i=>({value:i.revisionGuid,label:'نسخه '+i.version}));}
 chooseHistory(s:Side,id:string){const item=this.side(s).history.find(i=>i.revisionGuid===id);if(item)this.openRevision(s,item);}
 setValue(s:Side,p:CustomQueryParameter,value:string|null){
  if(this.busy||this.confirmClose||p.source!=='user')return;
  if(this.opened){this.side(s).columns=[];this.previewResult=null;this.saved=null;this.pendingColumn=null;}
  else this.invalidate(s);
  this.side(s).values[p.name]=value;
 }
 userParameters(s:Side){return this.side(s).parameters.filter(p=>p.source==='user');}
 parameterHint(p:CustomQueryParameter){return p.type==='date'?'yyyy-MM-dd':p.type==='datetime'?'yyyy-MM-ddTHH:mm:ss':p.type==='identifier'?'GUID':p.type==='decimal'?'12.34':p.type==='integer'?'123':'مقدار';}
 canInspect(s:Side){
  const a=this.side(s);
  return !this.busy&&!this.confirmClose&&(a.kind==='table'?!!a.tableGuid&&a.fieldGuids.length>0:!!a.queryGuid&&!!a.revisionGuid&&
   this.userParameters(s).every(p=>!p.required||a.values[p.name]!=null));
 }
 private source(s:Side):CompositionSourceRef{
  const a=this.side(s),values:RuntimeValues={};
  if(a.kind==='query')for(const p of this.userParameters(s))values[p.name]=a.values[p.name]??null;
  return {instanceGuid:a.instanceGuid,kind:a.kind,tableGuid:a.tableGuid,queryGuid:a.queryGuid,revisionGuid:a.revisionGuid,fieldGuids:[...a.fieldGuids],values};
 }
 inspect(s:Side){
  if(!this.canInspect(s))return;
  if(this.opened){this.side(s).columns=[];this.previewResult=null;this.saved=null;this.pendingColumn=null;}
  else this.invalidate(s);
  const a=this.side(s),source=this.source(s);
  this.run(this.api.inspect(source),d=>{
   if(!d||d.instanceGuid!==source.instanceGuid||d.metadataVerified!==true||!validCompositionColumns(d.columns)||
    (source.kind==='table'&&d.columns.length!==source.fieldGuids.length)){this.error='ساختار تأییدشده منبع معتبر نیست.';return;}
   a.columns=d.columns;
  },'تأیید منبع ناموفق بود؛ تنظیمات و مجوزها را بررسی کنید.');
 }
 ref(s:Side,ordinal:number):DatasetColumnRef{return {instanceGuid:this.side(s).instanceGuid,ordinal};}
 column(ref:DatasetColumnRef){return [this.left,this.right].find(a=>a.instanceGuid===ref.instanceGuid)?.columns.find(c=>c.ordinal===ref.ordinal);}
 label(ref:DatasetColumnRef){const s=ref.instanceGuid===this.left.instanceGuid?'left':'right';return this.sideTitle(s)+' · '+(this.column(ref)?.label??'ستون');}
 isPending(s:Side,ordinal:number){return !!this.pendingColumn&&sameColumn(this.pendingColumn,this.ref(s,ordinal));}
 connect(s:Side,ordinal:number){
  if(this.structureLocked||this.busy||!this.column(this.ref(s,ordinal)))return;
  const ref=this.ref(s,ordinal);
  if(!this.pendingColumn||this.pendingColumn.instanceGuid===ref.instanceGuid){
   this.pendingColumn=this.isPending(s,ordinal)?null:ref;return;
  }
  const left=s==='left'?ref:this.pendingColumn,right=s==='right'?ref:this.pendingColumn;
  this.pendingColumn=null;
  if(!compatibleJoinTypes(this.column(left)!.sqlType,this.column(right)!.sqlType)){this.error='نوع ستون‌های رابطه سازگار نیست.';return;}
  if(this.keys.length>=8||this.keys.some(k=>sameColumn(k.left,left)&&sameColumn(k.right,right)))return;
  this.keys=[...this.keys,{left,right}];this.error='';this.changed();
 }
 removeKey(i:number){if(this.structureLocked||this.busy)return;this.keys=this.keys.filter((_,n)=>n!==i);this.changed();}
 setJoin(kind:'inner'|'left'){if(!this.structureLocked&&!this.busy&&['inner','left'].includes(kind)){this.joinKind=kind;this.changed();}}
 selected(s:Side,n:number){return this.projection.some(r=>sameColumn(r,this.ref(s,n)));}
 toggleOutput(s:Side,n:number,checked:boolean){
  const ref=this.ref(s,n);if(this.structureLocked||this.busy||!this.column(ref))return;
  if(checked&&!this.selected(s,n)&&this.projection.length<64)this.projection=[...this.projection,ref];
  else if(!checked)this.projection=this.projection.filter(r=>!sameColumn(r,ref));
  this.changed();
 }
 selectOutputs(s:Side){
  if(this.structureLocked||this.busy)return;for(const col of this.side(s).columns)this.toggleOutput(s,col.ordinal,true);
 }
 clearOutputs(){if(!this.structureLocked&&!this.busy){this.projection=[];this.changed();}}
 moveOutput(i:number,d:number){
  if(this.structureLocked||this.busy||i<0||i>=this.projection.length||i+d<0||i+d>=this.projection.length)return;
  const next=[...this.projection];[next[i],next[i+d]]=[next[i+d],next[i]];this.projection=next;this.changed();
 }
 resetLayout(){this.drag=null;this.positions={left:{x:24,y:24},right:{x:610,y:24}};}
 nodeHeight(s:Side){return 48+Math.max(this.side(s).columns.length,1)*40;}
 get graphHeight(){return Math.max(300,...this.sides.map(s=>this.positions[s].y+this.nodeHeight(s)+24));}
 lineY(ref:DatasetColumnRef){const s=ref.instanceGuid===this.left.instanceGuid?'left':'right';return this.positions[s].y+48+(ref.ordinal-1)*40+20;}
 get visibleKeys(){return this.keys.filter(k=>!!this.column(k.left)&&!!this.column(k.right));}
 linePath(k:DatasetJoinKey){
  const x1=this.positions.left.x+this.nodeWidth,x2=this.positions.right.x,y1=this.lineY(k.left),y2=this.lineY(k.right),mid=(x1+x2)/2;
  return 'M'+x1+' '+y1+' C'+mid+' '+y1+' '+mid+' '+y2+' '+x2+' '+y2;
 }
 moveCard(s:Side,x:number,y:number){
  if(!Number.isFinite(x)||!Number.isFinite(y))return;
  const min=s==='left'?12:this.positions.left.x+this.nodeWidth+40;
  const max=s==='left'?this.positions.right.x-this.nodeWidth-40:this.canvasWidth-this.nodeWidth-12;
  this.positions={...this.positions,[s]:{x:Math.round(Math.max(min,Math.min(max,x))),y:Math.round(Math.max(12,Math.min(600,y)))}};
 }
 startDrag(s:Side,e:PointerEvent){
  if(e.button!==0||this.drag)return;
  const p=this.positions[s];this.drag={side:s,pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY,x:p.x,y:p.y};
  const target=e.currentTarget as HTMLElement;target.focus();try{target.setPointerCapture(e.pointerId);}catch{}
  e.preventDefault();
 }
 moveDrag(e:PointerEvent){
  const d=this.drag;if(!d||d.pointerId!==e.pointerId)return;
  this.moveCard(d.side,d.x+e.clientX-d.clientX,d.y+e.clientY-d.clientY);
 }
 endDrag(e:PointerEvent){if(this.drag?.pointerId===e.pointerId)this.drag=null;}
 moveByKey(s:Side,e:KeyboardEvent){
  const offset:Record<string,[number,number]>={ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]};
  const delta=offset[e.key];if(!delta)return;e.preventDefault();
  this.moveCard(s,this.positions[s].x+delta[0],this.positions[s].y+delta[1]);
 }
 get canPreview(){return !this.busy&&!this.confirmClose&&this.left.columns.length>0&&this.right.columns.length>0&&
  (this.left.kind==='query'||this.right.kind==='query')&&this.keys.length>0&&this.projection.length>0&&
  this.keys.every(k=>{const a=this.column(k.left),b=this.column(k.right);return !!a&&!!b&&compatibleJoinTypes(a.sqlType,b.sqlType);})&&
  this.projection.every(r=>!!this.column(r));}
 private request():CompositionPreviewRequest{
  return {left:this.source('left'),right:this.source('right'),joinKind:this.joinKind,
   keys:this.keys.map(k=>({left:{...k.left},right:{...k.right}})),projection:this.projection.map(c=>({...c}))};
 }
 preview(){
  if(!this.canPreview)return;this.previewResult=null;if(this.opened)this.saved=null;
  if(this.opened){
   const opened=this.opened,values={left:this.source('left').values,right:this.source('right').values};
   this.run(this.api.savedPreview(opened.guid,values),d=>{
    if(!d||d.design?.guid!==opened.guid||d.design.sourceKind!=='composition'||d.design.runtimeAvailable!==false||
     !this.sameDefinition(d.design.definition,opened.definition)||d.previewLimit!==100||
     !this.validResult(d.design.columns,d.rows,d.hasMore)){this.error='ساختار پیش‌نمایش طرح ذخیره‌شده معتبر نیست.';return;}
    this.saved=d.design;this.previewResult={columns:d.design.columns,rows:d.rows,hasMore:d.hasMore,previewLimit:100,metadataVerified:true};
   },'پیش‌نمایش طرح ذخیره‌شده ناموفق بود؛ دسترسی‌ها یا ساختار خروجی را بررسی کنید.');
   return;
  }
  this.run(this.api.preview(this.request()),d=>{
   if(!d||d.metadataVerified!==true||d.previewLimit!==100||typeof d.hasMore!=='boolean'||!validCompositionColumns(d.columns)||
    d.columns.length!==this.projection.length||!Array.isArray(d.rows)||d.rows.length>100||
    d.rows.some(r=>!Array.isArray(r)||r.length!==d.columns.length||r.some(v=>v!==null&&typeof v!=='string'))){
    this.error='ساختار پیش‌نمایش معتبر نیست.';return;
   }
   this.previewResult=d;
  },'پیش‌نمایش ناموفق بود؛ رابطه، پارامترها و مجوزها را بررسی کنید.');
 }
 private validResult(columns:unknown,rows:unknown,hasMore:unknown){
  return typeof hasMore==='boolean'&&validCompositionColumns(columns)&&columns.length===this.projection.length&&
   Array.isArray(rows)&&rows.length<=100&&rows.every(r=>Array.isArray(r)&&r.length===columns.length&&r.every(v=>v===null||typeof v==='string'));
 }
 get canSave(){return !this.structureLocked&&this.canPreview&&!!this.previewResult&&!!this.name.trim()&&this.name.trim().length<=256&&!this.saved;}
 nameChanged(){if(!this.structureLocked){this.dirty=true;this.saved=null;}}
 save(){
  if(!this.canSave)return;
  const request=this.request(),definition=compositionDefinition(request),name=this.name.trim();
  this.run(this.api.create(name,definition,{left:request.left.values,right:request.right.values}),d=>{
   if(!d||!d.guid||d.name!==name||d.sourceKind!=='composition'||d.runtimeAvailable!==false||!validCompositionColumns(d.columns)||
    d.columns.length!==this.projection.length||!this.sameDefinition(d.definition,definition)){
    this.error='ساختار طرح ذخیره‌شده معتبر نیست.';return;
   }
   this.saved=d;this.dirty=false;this.notice='طرح ترکیبی ذخیره شد.';
  },'ذخیره طرح ناموفق بود؛ انتخاب‌ها محفوظ هستند.');
 }
}
