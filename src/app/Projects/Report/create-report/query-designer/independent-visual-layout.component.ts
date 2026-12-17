import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {Observable,Subscription} from 'rxjs';
import {IndependentReportPreview,IndependentReportService} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import type {IndependentLayoutState} from './independent-layout';
import {compileTable,CompiledTableLayout} from './report-table-layout';
import {IndependentRenderedExpressionComponent} from './independent-rendered-expression.component';
import {IndependentVisualChartComponent} from './independent-visual-chart.component';
import type {IndependentRenderedExpression} from './independent-layout-preview';
import {verifiedSavedPivot,type PivotResult} from './independent-pivot';
import {verifiedSavedExpression,verifiedExpressionFormats,orderedExpressionCells} from './independent-expression';
import {pivotAxisLabel} from './independent-visual-chart';
import {createVisualBlock,copyVisualBlock,quickVisual,freezeVisual,readVisualState,sameVisual,
 VisualBlock,VisualBlockKind,VisualLayout,VisualState,VisualAlignment,VisualTextStyle,VisualChartMode,visualLabels,
 isVisualData,expressionScope,stackable,visualSourceAvailable,visualSourceKey,visualDataKinds} from './independent-visual-layout';

@Component({selector:'app-independent-visual-layout',standalone:true,
 imports:[IndependentRenderedExpressionComponent,IndependentVisualChartComponent],
 templateUrl:'./independent-visual-layout.component.html',styleUrl:'./independent-visual-layout.component.scss'})
export class IndependentVisualLayoutComponent implements OnInit,OnDestroy{
 @Input({required:true}) preview!:IndependentReportPreview;
 @Input({required:true}) inputs:ParameterInput[]=[];
 @Output() close=new EventEmitter<void>();
 readonly labels=visualLabels;
 readonly palette:VisualBlockKind[]=['text','divider','spacer','pageBreak','signature'];
 readonly dataKinds=visualDataKinds;
 readonly isData=isVisualData;
 readonly axisLabel=pivotAxisLabel;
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
 private pivotResults=new Map<string,PivotResult>();
 private expressionResults=new Map<string,IndependentRenderedExpression>();
 private resultErrors=new Map<string,string>();
 private dataPending?:Subscription;
 dataBusy:string|null=null;
 constructor(private api:IndependentReportService){}
 ngOnInit(){this.frozenInputs=structuredClone(this.inputs);this.reload();}
 ngOnDestroy(){this.destroyed=true;this.pending?.unsubscribe();this.dataPending?.unsubscribe();}
 get blocks(){return this.draft?.blocks??[];}
 get selected(){return this.blocks.find(b=>b.blockGuid===this.selectedId);}
 get selectedIndex(){return this.blocks.findIndex(b=>b.blockGuid===this.selectedId);}
 get dirty(){return !!this.baseline&&!sameVisual(this.draft,this.baseline.visual);}
 get editable(){return !!this.baseline&&!this.busy&&!this.uncertain&&!this.remote&&!this.confirmClose&&!this.confirmQuick;}
 get missingSources(){return this.blocks.filter(b=>!this.sourceAvailable(b)).length;}
 get canSave(){return this.editable&&this.dirty&&!this.error&&!this.missingSources;}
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
 blockLabel(b:VisualBlock){
  const name=this.dataset(b.datasetGuid)?.label;
  return b.kind==='table'?(name??this.labels.table):isVisualData(b.kind)&&name?this.labels[b.kind]+' · '+name:this.labels[b.kind];
 }
 pivotDefinition(b:VisualBlock){return this.baseline?.pivots.find(p=>p.datasetGuid===b.datasetGuid);}
 expressionDefinition(b:VisualBlock){return this.baseline?.expressions.find(p=>p.datasetGuid===b.datasetGuid&&p.scope===expressionScope(b.kind));}
 sourceAvailable(b:VisualBlock){return !!this.baseline&&visualSourceAvailable(this.baseline,b);}
 datasetsFor(kind:VisualBlockKind){
  if(kind==='pivot'||kind==='pivotChart')return this.preview.datasets.filter(d=>this.baseline?.pivots.some(p=>p.datasetGuid===d.datasetGuid));
  if(kind==='rowExpressions'||kind==='datasetExpressions')return this.preview.datasets.filter(d=>this.baseline?.expressions.some(p=>p.datasetGuid===d.datasetGuid&&p.scope===expressionScope(kind)));
  return this.preview.datasets;
 }
 canAddData(kind:VisualBlockKind,id:string){return this.datasetsFor(kind).some(d=>d.datasetGuid===id);}
 chartStackable(b:VisualBlock){return stackable(this.pivotDefinition(b)?.measures.find(m=>m.measureGuid===b.measureGuid));}
 pivotResult(b:VisualBlock){return this.pivotResults.get(visualSourceKey(b));}
 expressionResult(b:VisualBlock){return this.expressionResults.get(visualSourceKey(b));}
 previewError(b:VisualBlock){return this.resultErrors.get(visualSourceKey(b));}
 isLoading(b:VisualBlock){return this.dataBusy===visualSourceKey(b);}
 private clearData(){
  this.dataPending?.unsubscribe();this.dataBusy=null;this.pivotResults.clear();this.expressionResults.clear();this.resultErrors.clear();
 }
 loadData(b:VisualBlock){
  const revision=this.baseline?.revisionGuid;
  if(!revision||!this.editable||this.dataBusy||!isVisualData(b.kind)||!this.sourceAvailable(b)||!b.datasetGuid)return;
  const key=visualSourceKey(b),datasetGuid=b.datasetGuid;
  this.dataBusy=key;this.resultErrors.delete(key);this.pivotResults.delete(key);this.expressionResults.delete(key);
  const current=()=>!this.destroyed&&this.baseline?.revisionGuid===revision&&this.dataBusy===key;
  const failed=()=>{if(current()){this.dataBusy=null;this.resultErrors.set(key,'اجرای نسخه ذخیره‌شده ناموفق بود. دسترسی یا نسخه گزارش را بررسی کنید.');}};
  if(b.kind==='pivot'||b.kind==='pivotChart'){
   const definition=this.pivotDefinition(b)!;
   this.dataPending=this.api.savedPivotPreview(this.preview.guid,revision,datasetGuid,this.frozenInputs).subscribe({
    next:value=>{if(!current())return;try{
     this.pivotResults.set(key,verifiedSavedPivot(value,this.preview.guid,revision,definition));this.dataBusy=null;
    }catch{failed();}},error:failed
   });
  }else{
   const program=this.expressionDefinition(b)!;
   this.dataPending=this.api.savedExpressionPreview(this.preview.guid,revision,datasetGuid,program.scope,this.frozenInputs).subscribe({
    next:value=>{if(!current())return;try{
     const result=verifiedSavedExpression(value,this.preview.guid,revision,program);
     const columns=verifiedExpressionFormats(program.definitions);
     this.expressionResults.set(key,{datasetGuid,scope:program.scope,complete:result.complete,rowsRead:result.rowsRead,
      hasMore:result.hasMore,columns,rows:result.rows.slice(0,5).map(row=>orderedExpressionCells(row,columns)),
      values:program.scope==='dataset'?orderedExpressionCells(result.values,columns):[]});
     this.dataBusy=null;
    }catch{failed();}},error:failed
   });
  }
 }
 private run(request:Observable<IndependentLayoutState>,accept:(state:VisualState)=>void,failed:()=>void){
  if(this.busy||this.destroyed)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({
   next:value=>{if(this.destroyed)return;this.busy=false;try{accept(readVisualState(this.preview,value));}catch{failed();}},
   error:()=>{if(!this.destroyed){this.busy=false;failed();}}
  });
 }
 private setBaseline(s:VisualState){
  this.clearData();this.baseline=s;this.samples=new Map(s.tables.map(d=>[d.table.datasetGuid,compileTable(d.table,this.dataset(d.table.datasetGuid)!)]));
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
 convert(){if(!this.draft&&this.editable)this.change(quickVisual(this.preview,this.baseline??undefined));}
 requestQuick(){if(this.editable&&this.draft)this.confirmQuick=true;}
 toQuick(){if(!this.confirmQuick)return;this.confirmQuick=false;this.change(null,null);}
 add(kind:VisualBlockKind,datasetGuid:string|null=null){
  if(!this.editable||!this.draft)return;
  if(isVisualData(kind)&&(!datasetGuid||!this.canAddData(kind,datasetGuid)))return;
  const measure=kind==='pivotChart'?this.baseline?.pivots.find(p=>p.datasetGuid===datasetGuid)?.measures[0]?.measureGuid??null:null;
  const item=createVisualBlock(kind,datasetGuid,measure);const blocks=[...this.blocks];
  const i=this.selectedIndex;blocks.splice(i<0?blocks.length:i+1,0,item);
  this.change({contractVersion:1,blocks},item.blockGuid);
 }
 select(id:string){if(this.blocks.some(b=>b.blockGuid===id))this.selectedId=id;}
 update(patch:Partial<Pick<VisualBlock,'text'|'textStyle'|'alignment'|'heightMm'|'datasetGuid'|'measureGuid'|'chartMode'>>){
  if(!this.selected)return;
  this.change({contractVersion:1,blocks:this.blocks.map(b=>b.blockGuid===this.selectedId?{...b,...patch}:b)});
 }
 updateText(event:Event){this.update({text:(event.target as HTMLTextAreaElement).value});}
 updateAlignment(event:Event){this.update({alignment:(event.target as HTMLSelectElement).value as VisualAlignment});}
 updateStyle(event:Event){this.update({textStyle:(event.target as HTMLSelectElement).value as VisualTextStyle});}
 updateHeight(event:Event){this.update({heightMm:Number((event.target as HTMLInputElement).value)});}
 updateDataset(event:Event){
  const datasetGuid=(event.target as HTMLSelectElement).value,b=this.selected;
  if(!b||!this.canAddData(b.kind,datasetGuid))return;
  if(b.kind==='pivotChart'){
   const measureGuid=this.baseline?.pivots.find(p=>p.datasetGuid===datasetGuid)?.measures[0]?.measureGuid;
   if(measureGuid)this.update({datasetGuid,measureGuid,chartMode:'grouped'});
  }else this.update({datasetGuid});
 }
 updateMeasure(event:Event){
  const b=this.selected,measureGuid=(event.target as HTMLSelectElement).value;
  if(!b||b.kind!=='pivotChart')return;
  const m=this.pivotDefinition(b)?.measures.find(m=>m.measureGuid===measureGuid);
  if(m)this.update({measureGuid,chartMode:b.chartMode==='stacked'&&!stackable(m)?'grouped':b.chartMode});
 }
 updateChartMode(event:Event){
  const b=this.selected,chartMode=(event.target as HTMLSelectElement).value as VisualChartMode;
  if(b?.kind==='pivotChart'&&(chartMode==='grouped'||chartMode==='stacked'&&this.chartStackable(b)))this.update({chartMode});
 }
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
  const fail=()=>{this.clearData();this.uncertain=true;this.error='نتیجه ذخیره قطعی نیست. ابتدا نسخه سرور را بازخوانی کنید.';};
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
