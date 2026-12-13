import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Observable,Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {SemanticSourceService,SemanticItem,SemanticSourceField} from './semantic-source.service';
import {CustomQueryAuthorService,CustomQueryDraftItem,CustomQueryVerifiedColumn} from './custom-query-author.service';
import {CustomQueryParameter} from './custom-query-draft';
import {CompositionAuthorService,CompositionSourceRef,CompositionPreviewRequest,CompositionPreviewResult,DatasetColumnRef,DatasetJoinKey,
 ComposedReportDesign,RuntimeValues,compositionDefinition,compatibleJoinTypes,sameColumn,validCompositionColumns} from './composition-author.service';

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

@Component({selector:'app-composition-designer',standalone:true,imports:[FormsModule,PanelModule,ButtonModule,InputTextModule,DropdownComponent],
 templateUrl:'./composition-designer.component.html',styleUrl:'./composition-designer.component.scss'})
export class CompositionDesignerComponent implements OnInit,OnDestroy{
 @Input({required:true}) catalogGuid='';
 @Input() catalogName='';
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
 private pending?:Subscription;
 constructor(private sourceApi:SemanticSourceService,private queryApi:CustomQueryAuthorService,private api:CompositionAuthorService){}
 ngOnInit(){this.loadTables();}
 ngOnDestroy(){this.pending?.unsubscribe();}
 get tableOptions(){return this.tables.map(t=>({value:t.guid,label:t.name}));}
 get queryOptions(){return this.queries.map(q=>({value:q.queryGuid,label:q.title+' · نسخه '+q.version}));}
 side(s:Side){return this[s];}
 sideTitle(s:Side){return s==='left'?'منبع اول':'منبع دوم';}
 private run<T>(request:Observable<T>,accept:(data:T)=>void,message:string){
  if(this.busy)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({next:data=>{this.busy=false;accept(data);},error:()=>{this.busy=false;this.error=message;}});
 }
 cancel(){this.pending?.unsubscribe();this.pending=undefined;this.busy=false;this.notice='درخواست لغو شد.';}
 requestClose(){
  if(this.busy)return;
  if(this.dirty){this.confirmClose=true;return;}this.close.emit();
 }
 discard(){this.confirmClose=false;this.close.emit();}
 loadTables(){
  this.run(this.sourceApi.sources(this.catalogGuid),data=>{
   if(!Array.isArray(data)||data.some(x=>!x||typeof x.guid!=='string'||typeof x.name!=='string')){this.error='فهرست منابع معتبر نیست.';return;}
   this.tables=data;this.loadQueries();
  },'دریافت منابع ناموفق بود.');
 }
 loadQueries(page=1){
  if(page<1)return;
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
  if(this.busy||!['table','query'].includes(kind)||this.side(s).kind===kind)return;
  this.invalidate(s);this[s]=state(kind);
 }
 chooseTable(s:Side,id:string){
  if(this.busy||this.side(s).kind!=='table'||!this.tables.some(t=>t.guid===id))return;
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
  const a=this.side(s);if(this.busy||!a.fields.some(f=>f.guid===id))return;
  if(checked&&a.fieldGuids.length>=64&&!a.fieldGuids.includes(id))return;
  this.invalidate(s);a.fieldGuids=checked?[...new Set([...a.fieldGuids,id])]:a.fieldGuids.filter(f=>f!==id);
 }
 selectAllFields(s:Side){
  if(this.busy)return;this.invalidate(s);this.side(s).fieldGuids=this.side(s).fields.slice(0,64).map(f=>f.guid);
 }
 clearFields(s:Side){if(this.busy)return;this.invalidate(s);this.side(s).fieldGuids=[];}
 chooseQuery(s:Side,id:string){
  if(this.busy||this.side(s).kind!=='query')return;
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
  const a=this.side(s);if(!a.queryGuid||page<1||this.busy)return;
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
  if(this.busy||p.source!=='user')return;
  this.invalidate(s);this.side(s).values[p.name]=value;
 }
 userParameters(s:Side){return this.side(s).parameters.filter(p=>p.source==='user');}
 parameterHint(p:CustomQueryParameter){return p.type==='date'?'yyyy-MM-dd':p.type==='datetime'?'yyyy-MM-ddTHH:mm:ss':p.type==='identifier'?'GUID':p.type==='decimal'?'12.34':p.type==='integer'?'123':'مقدار';}
 canInspect(s:Side){
  const a=this.side(s);
  return !this.busy&&(a.kind==='table'?!!a.tableGuid&&a.fieldGuids.length>0:!!a.queryGuid&&!!a.revisionGuid&&
   this.userParameters(s).every(p=>!p.required||a.values[p.name]!=null));
 }
 private source(s:Side):CompositionSourceRef{
  const a=this.side(s),values:RuntimeValues={};
  if(a.kind==='query')for(const p of this.userParameters(s))values[p.name]=a.values[p.name]??null;
  return {instanceGuid:a.instanceGuid,kind:a.kind,tableGuid:a.tableGuid,queryGuid:a.queryGuid,revisionGuid:a.revisionGuid,fieldGuids:[...a.fieldGuids],values};
 }
 inspect(s:Side){
  if(!this.canInspect(s))return;this.invalidate(s);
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
  if(this.busy||!this.column(this.ref(s,ordinal)))return;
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
 removeKey(i:number){if(this.busy)return;this.keys=this.keys.filter((_,n)=>n!==i);this.changed();}
 setJoin(kind:'inner'|'left'){if(!this.busy&&['inner','left'].includes(kind)){this.joinKind=kind;this.changed();}}
 selected(s:Side,n:number){return this.projection.some(r=>sameColumn(r,this.ref(s,n)));}
 toggleOutput(s:Side,n:number,checked:boolean){
  const ref=this.ref(s,n);if(this.busy||!this.column(ref))return;
  if(checked&&!this.selected(s,n)&&this.projection.length<64)this.projection=[...this.projection,ref];
  else if(!checked)this.projection=this.projection.filter(r=>!sameColumn(r,ref));
  this.changed();
 }
 selectOutputs(s:Side){
  if(this.busy)return;for(const col of this.side(s).columns)this.toggleOutput(s,col.ordinal,true);
 }
 clearOutputs(){if(!this.busy){this.projection=[];this.changed();}}
 moveOutput(i:number,d:number){
  if(this.busy||i<0||i>=this.projection.length||i+d<0||i+d>=this.projection.length)return;
  const next=[...this.projection];[next[i],next[i+d]]=[next[i+d],next[i]];this.projection=next;this.changed();
 }
 get graphHeight(){return 48+Math.max(this.left.columns.length,this.right.columns.length,1)*40;}
 lineY(ref:DatasetColumnRef){return 48+(ref.ordinal-1)*40+20;}
 get canPreview(){return !this.busy&&this.left.columns.length>0&&this.right.columns.length>0&&
  (this.left.kind==='query'||this.right.kind==='query')&&this.keys.length>0&&this.projection.length>0;}
 private request():CompositionPreviewRequest{
  return {left:this.source('left'),right:this.source('right'),joinKind:this.joinKind,
   keys:this.keys.map(k=>({left:{...k.left},right:{...k.right}})),projection:this.projection.map(c=>({...c}))};
 }
 preview(){
  if(!this.canPreview)return;this.previewResult=null;
  this.run(this.api.preview(this.request()),d=>{
   if(!d||d.metadataVerified!==true||d.previewLimit!==100||typeof d.hasMore!=='boolean'||!validCompositionColumns(d.columns)||
    d.columns.length!==this.projection.length||!Array.isArray(d.rows)||d.rows.length>100||
    d.rows.some(r=>!Array.isArray(r)||r.length!==d.columns.length||r.some(v=>v!==null&&typeof v!=='string'))){
    this.error='ساختار پیش‌نمایش معتبر نیست.';return;
   }
   this.previewResult=d;
  },'پیش‌نمایش ناموفق بود؛ رابطه، پارامترها و مجوزها را بررسی کنید.');
 }
 get canSave(){return this.canPreview&&!!this.previewResult&&!!this.name.trim()&&this.name.trim().length<=256&&!this.saved;}
 nameChanged(){this.dirty=true;this.saved=null;}
 save(){
  if(!this.canSave)return;
  const request=this.request(),definition=compositionDefinition(request),name=this.name.trim();
  this.run(this.api.create(name,definition,{left:request.left.values,right:request.right.values}),d=>{
   if(!d||!d.guid||d.name!==name||d.sourceKind!=='composition'||d.runtimeAvailable!==false||!validCompositionColumns(d.columns)||
    d.columns.length!==this.projection.length||d.definition?.contractVersion!==1||
    d.definition.left.instanceGuid!==definition.left.instanceGuid||d.definition.right.instanceGuid!==definition.right.instanceGuid||
    d.definition.left.revisionGuid!==definition.left.revisionGuid||d.definition.right.revisionGuid!==definition.right.revisionGuid){
    this.error='ساختار طرح ذخیره‌شده معتبر نیست.';return;
   }
   this.saved=d;this.dirty=false;this.notice='طرح ترکیبی ذخیره شد.';
  },'ذخیره طرح ناموفق بود؛ انتخاب‌ها محفوظ هستند.');
 }
}
