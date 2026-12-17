import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {Observable,Subscription} from 'rxjs';
import {IndependentReportPreview,IndependentReportService} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import type {IndependentLayoutState} from './independent-layout';
import {compileTable,CompiledTableLayout} from './report-table-layout';
import {createVisualBlock,copyVisualBlock,quickVisual,freezeVisual,readVisualState,sameVisual,
 VisualBlock,VisualBlockKind,VisualLayout,VisualState,VisualAlignment,VisualTextStyle,visualLabels} from './independent-visual-layout';

@Component({selector:'app-independent-visual-layout',standalone:true,
 templateUrl:'./independent-visual-layout.component.html',styleUrl:'./independent-visual-layout.component.scss'})
export class IndependentVisualLayoutComponent implements OnInit,OnDestroy{
 @Input({required:true}) preview!:IndependentReportPreview;
 @Input({required:true}) inputs:ParameterInput[]=[];
 @Output() close=new EventEmitter<void>();
 readonly labels=visualLabels;
 readonly palette:VisualBlockKind[]=['text','divider','spacer','pageBreak','signature'];
 baseline:VisualState|null=null;
 remote:VisualState|null=null;
 draft:VisualLayout|null=null;
 selectedId:string|null=null;
 busy=false;uncertain=false;confirmClose=false;confirmQuick=false;error='';notice='';zoom=100;
 private previous:(VisualLayout|null)[]=[];
 private next:(VisualLayout|null)[]=[];
 private sent:VisualLayout|null|undefined;
 private frozenInputs:ParameterInput[]=[];
 private pending?:Subscription;
 private destroyed=false;
 private dragged:string|null=null;
 private samples=new Map<string,CompiledTableLayout>();
 constructor(private api:IndependentReportService){}
 ngOnInit(){this.frozenInputs=structuredClone(this.inputs);this.reload();}
 ngOnDestroy(){this.destroyed=true;this.pending?.unsubscribe();}
 get blocks(){return this.draft?.blocks??[];}
 get selected(){return this.blocks.find(b=>b.blockGuid===this.selectedId);}
 get selectedIndex(){return this.blocks.findIndex(b=>b.blockGuid===this.selectedId);}
 get dirty(){return !!this.baseline&&!sameVisual(this.draft,this.baseline.visual);}
 get editable(){return !!this.baseline&&!this.busy&&!this.uncertain&&!this.remote&&!this.confirmClose&&!this.confirmQuick;}
 get canSave(){return this.editable&&this.dirty&&!this.error;}
 get canUndo(){return this.editable&&this.previous.length>0;}
 get canRedo(){return this.editable&&this.next.length>0;}
 get paperWidth(){
  const p=this.baseline?.print;if(!p)return 297;
  const sizes:Record<string,[number,number]>={A3:[297,420],A4:[210,297],A5:[148,210],Letter:[216,279],Legal:[216,356]};
  const [w,h]=p.paper==='custom'?[p.customWidthMm!,p.customHeightMm!]:sizes[p.paper];
  return p.orientation==='landscape'?Math.max(w,h):Math.min(w,h);
 }
 get canvasWidth(){return Math.round(this.paperWidth*3.1*this.zoom/100);}
 dataset(id:string|null){return this.preview.datasets.find(d=>d.datasetGuid===id);}
 sample(id:string|null){return id?this.samples.get(id):undefined;}
 headerRows(table:CompiledTableLayout){return Array.from({length:table.headerRows},(_,i)=>i);}
 headers(table:CompiledTableLayout,row:number){return table.headerCells.filter(c=>c.row===row);}
 blockLabel(b:VisualBlock){return b.kind==='table'?(this.dataset(b.datasetGuid)?.label??this.labels.table):this.labels[b.kind];}
 private run(request:Observable<IndependentLayoutState>,accept:(state:VisualState)=>void,failed:()=>void){
  if(this.busy||this.destroyed)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({
   next:value=>{if(this.destroyed)return;this.busy=false;try{accept(readVisualState(this.preview,value));}catch{failed();}},
   error:()=>{if(!this.destroyed){this.busy=false;failed();}}
  });
 }
 private setBaseline(s:VisualState){
  this.baseline=s;this.samples=new Map(s.tables.map(d=>[d.table.datasetGuid,compileTable(d.table,this.dataset(d.table.datasetGuid)!)]));
 }
 private adopt(s:VisualState){
  this.setBaseline(s);this.draft=s.visual;this.remote=null;this.uncertain=false;this.sent=undefined;
  this.previous=[];this.next=[];this.selectedId=this.blocks[0]?.blockGuid??null;
 }
 reload(){
  if(this.busy||this.remote||(!this.uncertain&&this.dirty))return;
  this.run(this.api.layoutOpen(this.preview.guid,this.frozenInputs),s=>{
   if(!this.uncertain){this.adopt(s);return;}
   if(this.sent!==undefined&&s.revisionGuid!==null&&sameVisual(s.visual,this.sent)){
    this.adopt(s);this.notice='چیدمان در سرور ذخیره شده است.';return;
   }
   if(this.baseline&&s.revisionGuid===this.baseline.revisionGuid&&sameVisual(s.visual,this.baseline.visual)){
    this.setBaseline(s);this.uncertain=false;this.sent=undefined;this.notice='نسخه سرور تغییر نکرده است.';return;
   }
   this.remote=s;this.error='نسخه سرور تغییر کرده است. پیش‌نویس شما حفظ شده است.';
  },()=>this.error='بازخوانی چیدمان ناموفق بود.');
 }
 private change(value:VisualLayout|null,selected?:string|null){
  if(!this.editable)return;
  try{
   const canonical=freezeVisual(this.preview,value);
   if(sameVisual(canonical,this.draft)){this.error='';return;}
   this.previous=[...this.previous.slice(-29),this.draft];this.next=[];
   this.draft=canonical;this.selectedId=selected??this.selectedId;
   if(!this.selected)this.selectedId=this.blocks[0]?.blockGuid??null;
   this.error='';this.notice='';
  }catch{this.error='مقادیر بلوک یا تعداد اجزا معتبر نیست.';}
 }
 convert(){if(!this.draft&&this.editable)this.change(quickVisual(this.preview));}
 requestQuick(){if(this.editable&&this.draft)this.confirmQuick=true;}
 toQuick(){if(!this.confirmQuick)return;this.confirmQuick=false;this.change(null,null);}
 add(kind:VisualBlockKind,datasetGuid:string|null=null){
  if(!this.editable||!this.draft)return;
  const item=createVisualBlock(kind,datasetGuid);const blocks=[...this.blocks];
  const i=this.selectedIndex;blocks.splice(i<0?blocks.length:i+1,0,item);
  this.change({contractVersion:1,blocks},item.blockGuid);
 }
 select(id:string){if(this.blocks.some(b=>b.blockGuid===id))this.selectedId=id;}
 update(patch:Partial<Pick<VisualBlock,'text'|'textStyle'|'alignment'|'heightMm'|'datasetGuid'>>){
  if(!this.selected)return;
  this.change({contractVersion:1,blocks:this.blocks.map(b=>b.blockGuid===this.selectedId?{...b,...patch}:b)});
 }
 updateText(event:Event){this.update({text:(event.target as HTMLTextAreaElement).value});}
 updateAlignment(event:Event){this.update({alignment:(event.target as HTMLSelectElement).value as VisualAlignment});}
 updateStyle(event:Event){this.update({textStyle:(event.target as HTMLSelectElement).value as VisualTextStyle});}
 updateHeight(event:Event){this.update({heightMm:Number((event.target as HTMLInputElement).value)});}
 updateDataset(event:Event){this.update({datasetGuid:(event.target as HTMLSelectElement).value});}
 move(delta:-1|1){
  const i=this.selectedIndex,j=i+delta;if(i<0||j<0||j>=this.blocks.length)return;
  const blocks=[...this.blocks];[blocks[i],blocks[j]]=[blocks[j],blocks[i]];this.change({contractVersion:1,blocks});
 }
 duplicate(){
  if(!this.selected)return;
  const item=copyVisualBlock(this.selected),blocks=[...this.blocks];blocks.splice(this.selectedIndex+1,0,item);
  this.change({contractVersion:1,blocks},item.blockGuid);
 }
 remove(){
  if(!this.selected||this.blocks.length<=1)return;
  const i=this.selectedIndex,blocks=this.blocks.filter(b=>b.blockGuid!==this.selectedId);
  this.change({contractVersion:1,blocks},blocks[Math.min(i,blocks.length-1)].blockGuid);
 }
 drag(event:DragEvent,id:string){
  if(!this.editable){event.preventDefault();return;}
  this.dragged=id;event.dataTransfer?.setData('text/plain',id);
 }
 allowDrop(event:DragEvent){if(this.editable&&this.dragged)event.preventDefault();}
 drop(event:DragEvent,target:string){
  event.preventDefault();const source=this.dragged;this.dragged=null;
  if(!this.editable||!source||source===target)return;
  const item=this.blocks.find(b=>b.blockGuid===source);
  if(!item||!this.blocks.some(b=>b.blockGuid===target))return;
  const blocks=this.blocks.filter(b=>b.blockGuid!==source);blocks.splice(blocks.findIndex(b=>b.blockGuid===target),0,item);
  this.change({contractVersion:1,blocks},source);
 }
 dragEnd(){this.dragged=null;}
 undo(){
  if(!this.canUndo)return;this.next.push(this.draft);this.draft=this.previous.pop()!;this.error='';
  if(!this.selected)this.selectedId=this.blocks[0]?.blockGuid??null;
 }
 redo(){
  if(!this.canRedo)return;this.previous.push(this.draft);this.draft=this.next.pop()!;this.error='';
  if(!this.selected)this.selectedId=this.blocks[0]?.blockGuid??null;
 }
 setZoom(event:Event){this.zoom=Number((event.target as HTMLSelectElement).value);}
 save(){
  if(!this.canSave||!this.baseline)return;
  const expected=this.baseline.revisionGuid,sent=freezeVisual(this.preview,this.draft);this.sent=sent;
  const fail=()=>{this.uncertain=true;this.error='نتیجه ذخیره قطعی نیست. ابتدا نسخه سرور را بازخوانی کنید.';};
  this.run(this.api.visualLayoutSave(this.preview.guid,expected,sent,this.frozenInputs),s=>{
   if(!s.revisionGuid||s.revisionGuid===expected||!sameVisual(sent,s.visual))throw new Error('invalid visual save');
   this.adopt(s);this.notice='چیدمان ذخیره شد.';
  },fail);
 }
 useRemote(){if(this.remote){this.adopt(this.remote);this.error='';}}
 keepLocal(){if(this.remote){this.setBaseline(this.remote);this.remote=null;this.uncertain=false;this.sent=undefined;this.error='';}}
 requestClose(){if(this.busy)return;if(this.dirty||this.uncertain||this.remote){this.confirmClose=true;return;}this.close.emit();}
 confirmExit(){if(!this.busy&&this.confirmClose)this.close.emit();}
}
