import {Component,Input,Output,EventEmitter,OnChanges,SimpleChanges,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {type ReportPrintTemplate,defaultPrintLayout,printPaper,printHeaderInk} from './report-print-template';
import {type PrintBlockKind,type PrintBand,type ReportPrintBlock,type ReportPrintPlacement,printBand,printBlockLabels,placementConflicts,validPrintPlacement,updatePrintBlock,defaultPrintPlacement} from './report-print-placement';

type DragState={pointerId:number;kind:PrintBlockKind;resize:boolean;clientX:number;clientY:number;width:number;height:number;start:ReportPrintPlacement};
@Component({selector:'app-report-print-placement',standalone:true,imports:[FormsModule],templateUrl:'./report-print-placement.component.html',styleUrl:'./report-print-placement.component.scss'})
export class ReportPrintPlacementComponent implements OnChanges,OnDestroy{
 @Input({required:true}) placement!:ReportPrintPlacement;
 @Input({required:true}) template!:ReportPrintTemplate;
 @Input() reportName='';
 @Input() fontFamily='';
 @Input() disabled=false;
 @Output() placementChange=new EventEmitter<ReportPrintPlacement>();
 selected:PrintBlockKind='title';
 readonly labels=printBlockLabels;
 readonly bands:PrintBand[]=['header','footer'];
 readonly fields:{key:'x'|'y'|'width'|'height';label:string}[]=[{key:'x',label:'از چپ (٪)'},{key:'y',label:'از بالا (٪)'},{key:'width',label:'عرض (٪)'},{key:'height',label:'ارتفاع (٪)'}];
 private working:ReportPrintPlacement|null=null;
 private drag:DragState|null=null;
 get current(){return this.working??this.placement;}
 get selectedBlock(){return this.current.blocks.find(b=>b.kind===this.selected);}
 get layout(){return this.template.layout??defaultPrintLayout();}
 get paper(){return printPaper(this.template,0,false);}
 get aspect(){return this.paper.w+'/'+this.paper.h;}
 get marginX(){return this.template.marginMm*4/this.paper.w*100;}
 get marginY(){return this.template.marginMm*4/this.paper.h*100;}
 private get innerHeight(){return this.paper.h-2*this.template.marginMm*4;}
 get headerPercent(){return this.current.headerHeightMm*4/this.innerHeight*100;}
 get footerPercent(){return this.current.footerHeightMm*4/this.innerHeight*100;}
 get headerInk(){return printHeaderInk(this.template.headerColor);}
 get conflicts(){return placementConflicts(this.current);}
 get valid(){return validPrintPlacement(this.current);}
 blocks(band:PrintBand){return this.current.blocks.filter(b=>printBand(b.kind)===band);}
 content(kind:PrintBlockKind){
  switch(kind){
   case 'title':return this.template.title||this.reportName||'عنوان گزارش';
   case 'header':return this.template.headerText||'متن سربرگ';
   case 'summary':return 'تعداد رکوردها: —';
   case 'footer':return this.template.footerText||'متن پابرگ';
   case 'pageNumber':return 'صفحه ۱';
   case 'logo':return 'لوگو';
  }
 }
 inactive(kind:PrintBlockKind){
  return kind==='header'?!this.template.headerText.trim():kind==='footer'?!this.template.footerText.trim():kind==='logo'?!this.layout.logoPng:kind==='summary'?!this.template.showSummary:kind==='pageNumber'?!this.template.showPageNumbers:false;
 }
 alignment(kind:PrintBlockKind){
  return kind==='title'?this.layout.titleAlignment:kind==='logo'?this.layout.logoAlignment:printBand(kind)==='footer'?this.layout.footerAlignment:this.layout.headerAlignment;
 }
 ngOnChanges(changes:SimpleChanges){if(changes['placement']||changes['disabled']&&this.disabled){this.drag=null;this.working=null;}}
 ngOnDestroy(){this.drag=null;this.working=null;}
 reset(){if(!this.disabled)this.placementChange.emit(defaultPrintPlacement());}
 editHeight(band:PrintBand,value:number){
  if(this.disabled||!Number.isFinite(value))return;
  const height=Math.round(value),bounded=band==='header'?Math.max(35,Math.min(70,height)):Math.max(12,Math.min(35,height));
  this.placementChange.emit({...this.placement,[band==='header'?'headerHeightMm':'footerHeightMm']:bounded});
 }
 editBlock(key:'x'|'y'|'width'|'height',value:number){
  if(!this.disabled&&Number.isFinite(value))this.placementChange.emit(updatePrintBlock(this.placement,this.selected,{[key]:value}));
 }
 select(kind:PrintBlockKind){this.selected=kind;}
 begin(event:PointerEvent,kind:PrintBlockKind,resize=false){
  if(this.disabled||event.button!==0||this.drag)return;
  const target=event.currentTarget as HTMLElement,band=target.closest('.placement-band') as HTMLElement|null;
  if(!band)return;
  const rect=band.getBoundingClientRect();if(!rect.width||!rect.height)return;
  this.selected=kind;this.drag={pointerId:event.pointerId,kind,resize,clientX:event.clientX,clientY:event.clientY,width:rect.width,height:rect.height,start:this.placement};
  event.preventDefault();event.stopPropagation();target.setPointerCapture(event.pointerId);
 }
 move(event:PointerEvent){
  const d=this.drag;if(!d||event.pointerId!==d.pointerId)return;
  const block=d.start.blocks.find(b=>b.kind===d.kind)!;
  const dx=(event.clientX-d.clientX)/d.width*100,dy=(event.clientY-d.clientY)/d.height*100;
  this.working=updatePrintBlock(d.start,d.kind,d.resize?{width:block.width+dx,height:block.height+dy}:{x:block.x+dx,y:block.y+dy});
 }
 end(event:PointerEvent,commit=true){
  if(!this.drag||event.pointerId!==this.drag.pointerId)return;
  const value=this.working;this.drag=null;this.working=null;
  if(commit&&value&&!this.disabled)this.placementChange.emit(value);
 }
 key(event:KeyboardEvent,kind:PrintBlockKind){
  if(this.disabled)return;
  const d:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  const delta=d[event.key];if(!delta)return;
  event.preventDefault();const b=this.placement.blocks.find(x=>x.kind===kind)!;
  const step=event.shiftKey?5:1;this.placementChange.emit(updatePrintBlock(this.placement,kind,{x:b.x+delta[0]*step,y:b.y+delta[1]*step}));
 }
}
