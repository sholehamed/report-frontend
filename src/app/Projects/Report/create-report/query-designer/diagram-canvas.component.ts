import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnChanges,SimpleChanges,ViewChild,ElementRef,OnDestroy,HostListener} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {DragDropModule,CdkDragMove,CdkDragEnd} from '@angular/cdk/drag-drop';
import {ButtonModule} from 'primeng/button';
import {DiagramNode,DiagramSettingsDto,SemanticSourceService,SemanticItem,RelationMutation} from './semantic-source.service';
import {RelatedSelectionEditorComponent} from './related-selection-editor.component';
import {selectionLabel} from './related-selection';
import {firstValueFrom} from 'rxjs';
import {SourceField,OutputColumn,isPlainColumn} from '../output-design/output-design.service';
import {Layout,Point,autoLayout,mergeLayout,edgePath,NODE_WIDTH,NODE_HEIGHT,CLOSED_HEIGHT,filterNodeFields} from './diagram-layout';

@Component({selector:'app-diagram-canvas',standalone:true,imports:[DropdownComponent,FormsModule,DragDropModule,ButtonModule,RelatedSelectionEditorComponent],templateUrl:'./diagram-canvas.component.html',styleUrl:'./diagram-canvas.component.scss'})
export class DiagramCanvasComponent implements OnChanges,OnDestroy{
 @Input() reportId='';@Input() nodes:DiagramNode[]=[];@Input() fields:SourceField[]=[];@Input() columns:OutputColumn[]=[];@Input() disabled=false;
 @Input() relationDisabled=false;
 @Input() manualSource:SemanticItem|null=null;
 @Output() manualCancelled=new EventEmitter<void>();
 @Output() manualDetached=new EventEmitter<SemanticItem>();
 @Output() relationChanged=new EventEmitter<void>();
 manualFields:SemanticItem[]=[];manualLoading=false;manualError='';
 private manualVersion=0;
 fromField='';editingJoin='';relationDraft?:{change:RelationMutation;fromLabel:string;toLabel:string};
 @Output() settingsBusy=new EventEmitter<boolean>();
 @Output() toggleAll=new EventEmitter<{ids:string[];checked:boolean}>();
 @Output() toggleField=new EventEmitter<string>();@Output() addField=new EventEmitter<string>();
 @ViewChild('viewport') viewport?:ElementRef<HTMLDivElement>;
 positions:Layout={};live:Layout={};closed=new Set<string>();zoom=1;nodeSearch:Record<string,string>={};manualSearch='';expanded=false;selectedEdge='';panStart?:{id:number;x:number;y:number;left:number;top:number};
 settings?:DiagramSettingsDto;
 advancedNode?:DiagramNode;
 get rootId(){return this.nodes.find(n=>n.isRoot)?.guid??'';}
 selectionSummary(n:DiagramNode){return this.settings?.relatedSummary?.[n.guid];}
 edgeLabel(n:DiagramNode){return selectionLabel(this.mode(n),this.selectionSummary(n));}
 openAdvanced(n:DiagramNode){if(!this.canSaveSettings||n.isRoot)return;this.cancelRelation();this.advancedNode=n;this.settingsBusy.emit(true);}
 closeAdvanced(saved:boolean){this.advancedNode=undefined;this.settingsBusy.emit(false);if(saved){this.settingsMessage='تنظیمات انتخاب رکوردهای مرتبط ذخیره شد.';void this.loadSettings();}}
 edgeMid(n:DiagramNode){const a=this.visiblePoint(n.parentGuid!),b=this.visiblePoint(n.guid),right=b.x>=a.x;const ax=a.x+(right?this.nodeWidth(n.parentGuid!):0),bx=b.x+(right?0:this.nodeWidth(n.guid));const ay=a.y+((this.closed.has(n.parentGuid!)?undefined:this.anchorOffsets[n.parentFieldGuid??''])??Math.min(this.height(n.parentGuid!)/2,80));const by=b.y+((this.closed.has(n.guid)?undefined:this.anchorOffsets[n.childFieldGuid??''])??Math.min(this.height(n.guid)/2,80));return {x:(ax+bx)/2,y:(ay+by)/2-8};}
 settingsLoading=false;settingsSaving=false;settingsError='';settingsMessage='';
 private version=0;private layoutTouched=false;
 private resizing?:{id:string;pointer:number;x:number;y:number;width:number;height:number};
 private anchorOffsets:Record<string,number>={};private frame=0;
 constructor(private semantic:SemanticSourceService){}
 ngOnDestroy(){this.version++;this.manualVersion++;if(this.frame)cancelAnimationFrame(this.frame);}
 @HostListener('window:resize') resize(){this.measureSoon();}
 private fieldGroups=new Map<string,SourceField[]>();
 get key(){return 'report.semantic.layout.v1.'+this.reportId;}
 ngOnChanges(c:SimpleChanges){
  if(c['reportId']||c['nodes']){
   let previous=this.positions;
   if(c['reportId']){this.closed=new Set();this.nodeSearch={};this.selectedEdge='';this.zoom=1;this.settings=undefined;this.layoutTouched=false;previous={};try{previous=JSON.parse(localStorage.getItem(this.key)??'{}')??{};}catch{}void this.loadSettings();}
   this.positions=mergeLayout(this.nodes,previous);this.live={};
   this.nodeSearch=Object.fromEntries(Object.entries(this.nodeSearch).filter(([id])=>this.nodes.some(n=>n.guid===id)));
   if(!this.nodes.some(n=>n.guid===this.selectedEdge))this.selectedEdge='';
  }
  if(c['fields']||c['nodes']){
   this.fieldGroups=new Map();
   const root=this.nodes.find(n=>n.isRoot)?.guid??'';
   for(const f of this.fields){const id=f.reportTableGuid??root;const group=this.fieldGroups.get(id)??[];group.push(f);this.fieldGroups.set(id,group);}
  }
  if(c['manualSource']||c['reportId'])void this.loadManual();
  this.measureSoon();
 }
 async loadManual(){
  const v=++this.manualVersion;this.cancelRelation();this.manualFields=[];this.manualSearch='';this.manualError='';this.manualLoading=false;
  if(!this.manualSource||!this.reportId)return;
  this.manualLoading=true;
  try{const fields=await firstValueFrom(this.semantic.relationFields(this.reportId,this.manualSource.guid));if(v===this.manualVersion){this.manualFields=fields;this.fit();}}
  catch{if(v===this.manualVersion)this.manualError='فیلدهای مجاز منبع جدید دریافت نشدند.';}
  finally{if(v===this.manualVersion)this.manualLoading=false;}
 }
 get draftX(){return Math.max(32,...this.nodes.map(n=>this.visiblePoint(n.guid).x+this.nodeWidth(n.guid)+70));}
 get relationOrigin(){return this.fields.find(f=>f.guid===this.fromField);}
 cancelRelation(){this.fromField='';this.editingJoin='';this.relationDraft=undefined;}
 cancelManual(){this.cancelRelation();this.manualCancelled.emit();}
 portClick(f:SourceField){
  if(!this.canSaveSettings)return;
  if(this.fromField&&this.fromField!==f.guid){this.chooseExisting(f);return;}
  this.fromField=this.fromField===f.guid?'':f.guid;this.relationDraft=undefined;
 }
 dragPort(f:SourceField,e:DragEvent){
  if(!this.canSaveSettings){e.preventDefault();return;}
  this.fromField=f.guid;this.relationDraft=undefined;
  e.dataTransfer?.setData('text/plain',f.guid);if(e.dataTransfer)e.dataTransfer.effectAllowed='link';
 }
 overPort(e:DragEvent){if(this.fromField&&this.canSaveSettings){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='link';}}
 dropExisting(f:SourceField,e:DragEvent){e.preventDefault();e.stopPropagation();if(this.fromField)this.chooseExisting(f);}
 dropManual(f:SemanticItem,e:DragEvent){e.preventDefault();e.stopPropagation();if(this.fromField)this.chooseManual(f);}
 chooseExisting(f:SourceField){
  if(!this.canSaveSettings)return;
  const from=this.relationOrigin,target=this.nodes.find(n=>n.guid===f.reportTableGuid);
  if(!from||!target||target.isRoot||(this.editingJoin&&this.editingJoin!==target.guid)||(from.reportTableGuid??'')===(f.reportTableGuid??'')){
   this.settingsError='مقصد باید فیلدی از یک منبع مرتبط دیگر باشد.';return;
  }
  this.settingsError='';
  this.relationDraft={change:{operation:'connect',joinGuid:target.guid,fromFieldGuid:from.guid,toFieldGuid:f.guid,joinMode:this.mode(target)},fromLabel:from.sourceName+' — '+from.name,toLabel:f.sourceName+' — '+f.name};
  this.fromField='';
 }
 chooseManual(f:SemanticItem){
  const from=this.relationOrigin;
  if(!this.canSaveSettings||!from||!this.manualSource||this.editingJoin)return;
  this.settingsError='';
  this.relationDraft={change:{operation:'connect',fromFieldGuid:from.guid,toFieldGuid:f.guid,targetTableGuid:this.manualSource.guid,joinMode:'inner'},fromLabel:from.sourceName+' — '+from.name,toLabel:this.manualSource.name+' — '+f.name};
  this.fromField='';
 }
 editRelation(n:DiagramNode){
  if(!this.canSaveSettings)return;
  this.cancelRelation();this.selectedEdge=n.guid;this.editingJoin=n.guid;
  if(n.parentFieldGuid&&this.fields.some(f=>f.guid===n.parentFieldGuid))this.fromField=n.parentFieldGuid;
  this.settingsMessage='فیلد مبدا و سپس فیلد مقصد را با علامت اتصال انتخاب کنید یا روی هم بکشید.';
 }
 removeRelation(n:DiagramNode,detach=false){
  if(!this.canSaveSettings||n.isRoot||(detach&&this.manualSource))return;
  const question=detach?'ارتباط «'+n.title+'» قطع شود و منبع به صورت پیش‌نویس برای اتصال مجدد باقی بماند؟':'منبع «'+n.title+'» و ارتباط آن از این گزارش حذف شود؟';
  if(!window.confirm(question+' این عملیات فقط در صورت نداشتن وابستگی انجام می‌شود.'))return;
  void this.mutateRelation({operation:detach?'detach':'delete',joinGuid:n.guid});
 }
 applyRelation(){if(this.relationDraft)void this.mutateRelation(this.relationDraft.change);}
 async mutateRelation(change:RelationMutation){
  if(!this.canSaveSettings||!this.settings)return;
  this.settingsSaving=true;this.settingsBusy.emit(true);this.settingsError='';this.settingsMessage='';
  let success=false;
  try{
   const result=await firstValueFrom(this.semantic.mutateRelation(this.reportId,this.settings.revision,change));success=true;
   this.cancelRelation();this.selectedEdge='';
   if(change.targetTableGuid)this.manualCancelled.emit();
   if(result.detachedSource)this.manualDetached.emit(result.detachedSource);
  }catch{this.settingsError=change.operation!=='connect'?'حذف یا قطع ارتباط انجام نشد. ابتدا ستون‌ها، شروط و منابع وابسته را حذف کنید یا دسترسی و نسخه نقشه را بررسی کنید.':'ارتباط ذخیره نشد. سازگاری نوع فیلدها، مسیر بدون حلقه، دسترسی و شروط ثابت را بررسی کنید.';}
  finally{this.settingsSaving=false;this.settingsBusy.emit(false);}
  if(success)this.relationChanged.emit();
 }
 async loadSettings(){
  const version=++this.version;this.settingsLoading=true;this.settingsError='';
  try{
   const data=await firstValueFrom(this.semantic.settings(this.reportId));
   if(version!==this.version)return;
   this.settings=data;
   if(!this.layoutTouched&&Object.keys(data.settings.positions).length){this.positions=mergeLayout(this.nodes,data.settings.positions);this.live={};this.persist();}
  }catch{if(version===this.version)this.settingsError='تنظیمات ذخیره‌شده دریافت نشد؛ برای ویرایش ارتباط یا ذخیره نقشه بازخوانی کنید.';}
  finally{if(version===this.version){this.settingsLoading=false;this.measureSoon();}}
 }
 mode(n:DiagramNode):'inner'|'left'{return this.settings?.settings.joinModes[n.guid]??'inner';}
 get canSaveSettings(){return !this.disabled&&!this.relationDisabled&&!this.settingsLoading&&!this.settingsSaving&&!this.advancedNode&&!!this.settings;}
 async saveSettings(change:{positions?:Layout;joinGuid?:string;joinMode?:'inner'|'left'}){
  if(!this.canSaveSettings||!this.settings)return;
  const version=this.version;this.settingsSaving=true;this.settingsBusy.emit(true);this.settingsError='';this.settingsMessage='';
  try{
   const data=await firstValueFrom(this.semantic.saveSettings(this.reportId,this.settings.revision,change));
   if(version!==this.version)return;
   this.settings=data;
   if(change.positions){this.layoutTouched=false;this.persist();}
   this.settingsMessage=change.positions?'چیدمان همراه گزارش ذخیره شد.':'نوع ارتباط ذخیره شد.';
  }catch{if(version===this.version)this.settingsError='ذخیره تنظیمات ناموفق بود. دسترسی را بررسی کنید یا تنظیمات را بازخوانی کنید.';}
  finally{if(version===this.version){this.settingsSaving=false;this.settingsBusy.emit(false);}}
 }
 saveLayout(){void this.saveSettings({positions:structuredClone(this.positions)});}
 changeMode(n:DiagramNode,mode:'inner'|'left'){if(mode!==this.mode(n))void this.saveSettings({joinGuid:n.guid,joinMode:mode});}
 // Read actual rendered row geometry; no physical identifiers are involved.
 measureSoon(){
  if(this.frame)cancelAnimationFrame(this.frame);
  this.frame=requestAnimationFrame(()=>{this.frame=0;const host=this.viewport?.nativeElement;if(!host)return;const next:Record<string,number>={};
   host.querySelectorAll<HTMLElement>('.diagram-node').forEach(node=>{
    const list=node.querySelector<HTMLElement>('.node-fields');if(!list)return;
    const rect=node.getBoundingClientRect(),clip=list.getBoundingClientRect();
    list.querySelectorAll<HTMLElement>('[data-field-id]').forEach(row=>{
     const r=row.getBoundingClientRect(),center=(r.top+r.bottom)/2;
     if(center>=clip.top&&center<=clip.bottom&&row.dataset['fieldId'])next[row.dataset['fieldId']!]=(center-rect.top)/this.zoom;
    });
   });
   this.anchorOffsets=next;
  });
 }
 isAnchor(id:string){return this.edges.some(n=>n.parentFieldGuid===id||n.childFieldGuid===id);}
 allFields(id:string){return this.fieldGroups.get(id)??[];}
 allChecked(id:string){const fields=this.allFields(id);return fields.length>0&&fields.every(f=>this.plain(f.guid));}
 someChecked(id:string){return !this.allChecked(id)&&this.allFields(id).some(f=>this.plain(f.guid));}
 selectAll(id:string,checked:boolean){this.toggleAll.emit({ids:this.allFields(id).map(f=>f.guid),checked});}
 setNodeSearch(id:string,value:string){this.nodeSearch={...this.nodeSearch,[id]:value};this.measureSoon();}
 nodeFields(id:string){return filterNodeFields(this.allFields(id),this.nodeSearch[id]??'');}
 get visibleManualFields(){return filterNodeFields(this.manualFields,this.manualSearch);}
 sourceTitle(n:DiagramNode){return n.sourceTitle||n.title;}
 displayNode(n:DiagramNode){return this.sourceTitle(n)===n.title?n.title:this.sourceTitle(n)+' — '+n.title;}
 parentDisplay(n:DiagramNode){const parent=this.parent(n);return parent?this.displayNode(parent):'منبع مبدا';}
 plain(id:string){return this.columns.some(c=>c.reportFieldGuid===id&&isPlainColumn(c));}
 count(id:string){return this.columns.filter(c=>c.reportFieldGuid===id).length;}
 kind(f:SourceField){return ({number:'عدد',text:'متن',date:'تاریخ',boolean:'بله / خیر',identifier:'شناسه',other:'سایر'} as Record<string,string>)[f.fieldType]??'سایر';}
 point(id:string):Point{return this.positions[id]??{x:32,y:32};}
 visiblePoint(id:string):Point{return this.live[id]??this.point(id);}
 nodeWidth(id:string){return this.point(id).width??NODE_WIDTH;}
 height(id:string){return this.closed.has(id)?CLOSED_HEIGHT:this.point(id).height??NODE_HEIGHT;}
 resizeDown(id:string,e:PointerEvent){if(e.button!==0)return;e.preventDefault();e.stopPropagation();(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);this.resizing={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,width:this.nodeWidth(id),height:this.height(id)};}
 resizeMove(e:PointerEvent){const r=this.resizing;if(!r||r.pointer!==e.pointerId)return;e.stopPropagation();const width=Math.max(300,Math.min(1200,r.width+(e.clientX-r.x)/this.zoom)),height=Math.max(220,Math.min(1000,r.height+(e.clientY-r.y)/this.zoom));this.positions={...this.positions,[r.id]:{...this.point(r.id),width,height}};this.measureSoon();}
 resizeEnd(e:PointerEvent){if(this.resizing?.pointer!==e.pointerId)return;this.resizing=undefined;this.layoutTouched=true;this.persist();this.measureSoon();}
 get width(){return Math.max(720,this.manualSource?this.draftX+NODE_WIDTH+64:0,...this.nodes.map(n=>this.visiblePoint(n.guid).x+this.nodeWidth(n.guid)+64));}
 get heightAll(){return Math.max(400,...this.nodes.map(n=>this.visiblePoint(n.guid).y+this.height(n.guid)+64));}
 get edges(){return this.nodes.filter(n=>!!n.parentGuid&&this.nodes.some(p=>p.guid===n.parentGuid));}
 get selected(){return this.nodes.find(n=>n.guid===this.selectedEdge);}
 parent(n:DiagramNode){return this.nodes.find(p=>p.guid===n.parentGuid);}
 path(n:DiagramNode){return edgePath(this.visiblePoint(n.parentGuid!),this.visiblePoint(n.guid),this.height(n.parentGuid!),this.height(n.guid),this.closed.has(n.parentGuid!)?undefined:this.anchorOffsets[n.parentFieldGuid??''],this.closed.has(n.guid)?undefined:this.anchorOffsets[n.childFieldGuid??'']);}
 moved(id:string,event:CdkDragMove){const p=event.source.getFreeDragPosition();this.live={...this.live,[id]:{...this.point(id),x:Math.max(0,p.x),y:Math.max(0,p.y)}};}
 ended(id:string,event:CdkDragEnd){const p=event.source.getFreeDragPosition();const next={...this.point(id),x:Math.max(0,p.x),y:Math.max(0,p.y)};event.source.setFreeDragPosition(next);this.positions={...this.positions,[id]:next};this.live={};this.layoutTouched=true;this.persist();this.measureSoon();}
 persist(){if(!this.reportId)return;try{localStorage.setItem(this.key,JSON.stringify(this.positions));}catch{}}
 arrange(){this.positions=autoLayout(this.nodes,this.positions);this.live={};this.layoutTouched=true;this.persist();this.measureSoon();this.zoom=1;this.viewport?.nativeElement.scrollTo(0,0);}
 changeZoom(delta:number){this.zoom=Math.round(Math.max(.35,Math.min(1.75,this.zoom+delta))*100)/100;this.measureSoon();}
 fit(){const v=this.viewport?.nativeElement;if(!v)return;this.zoom=Math.max(.35,Math.min(1,(v.clientWidth-12)/this.width,(v.clientHeight-12)/this.heightAll));v.scrollTo(0,0);this.measureSoon();}
 toggleClosed(id:string){const next=new Set(this.closed);if(next.has(id))next.delete(id);else next.add(id);this.closed=next;this.measureSoon();}
 panDown(e:PointerEvent){if(e.button!==0||!(e.target instanceof Element)||e.target.closest('.diagram-node,.edge-hit'))return;const el=this.viewport?.nativeElement;if(!el)return;this.panStart={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};el.setPointerCapture(e.pointerId);}
 panMove(e:PointerEvent){const p=this.panStart,el=this.viewport?.nativeElement;if(!p||!el||p.id!==e.pointerId)return;el.scrollLeft=p.left-(e.clientX-p.x);el.scrollTop=p.top-(e.clientY-p.y);}
 panEnd(e:PointerEvent){const el=this.viewport?.nativeElement;if(this.panStart?.id===e.pointerId){this.panStart=undefined;if(el?.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);}}
}
