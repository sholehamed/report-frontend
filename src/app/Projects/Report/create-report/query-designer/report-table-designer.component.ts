import {Component,Input,OnChanges,OnDestroy} from '@angular/core';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import type {IndependentDatasetPreview} from './independent-report.service';
import {ReportTableLayout,CompiledTableLayout,TableAlignment,compileTable,createTable,findHeader,groupHeaders,splitHeader,moveHeader,renameHeader,addColumn,removeColumn,updateColumn,headerSiblings,moveHeaderTo,clampColumnWidth} from './report-table-layout';

import type {IndependentTableDesign} from './independent-layout';
import {FooterDesign,FooterScope,FooterKind,FooterOperation,TableFooterCell,operations,numericField,groupingField,compileFooter,createFooter,appendFooterRow,removeFooterRow,updateFooterCell,mergeFooterCells,splitFooterCell,setFooterScope} from './report-table-footer';

@Component({selector:'app-report-table-designer',standalone:true,imports:[DropdownComponent],
 templateUrl:'./report-table-designer.component.html',styleUrl:'./report-table-designer.component.scss'})
export class ReportTableDesignerComponent implements OnChanges,OnDestroy{
 @Input({required:true}) dataset!:IndependentDatasetPreview;
 @Input() initialDesign:IndependentTableDesign|null=null;
 compiled:CompiledTableLayout|null=null;
 private drag:{source:string;layout:ReportTableLayout}|null=null;
 dropTarget:{id:string;side:'before'|'after'}|null=null;
 private resizing:{columnGuid:string;pointerId:number;startX:number;startWidth:number;width:number;layout:ReportTableLayout;handle:HTMLElement}|null=null;
 footerDesign:FooterDesign|null=null;
 footerSelected:string[]=[];footerError='';
 footerKind:FooterKind='blank';footerLabel='';footerOperation:FooterOperation='countRows';
 footerValue:string|null=null;footerDenominator:string|null=null;
 readonly footerOperations=operations;
 readonly footerKinds=[{value:'blank',label:'خالی'},{value:'label',label:'عنوان'},{value:'aggregate',label:'محاسبه'}];
 readonly footerScopes=[{value:'dataset',label:'کل مجموعه داده'},{value:'visibleRows',label:'ردیف‌های قابل مشاهده'},{value:'group',label:'گروه'}];
 selected:string[]=[];title='';fieldOrdinal:number|null=null;error='';
 readonly alignments:{value:TableAlignment;label:string}[]=[{value:'start',label:'ابتدا'},{value:'center',label:'وسط'},{value:'end',label:'انتها'}];
 ngOnChanges(){this.close();if(this.initialDesign)this.open();}
 ngOnDestroy(){this.cancelInteractions();}
 get layout(){return this.compiled?.layout;}
 get tableWidth(){return this.layout?.columns.reduce((sum,c)=>sum+this.displayWidth(c.columnGuid,c.width),0)??0;}
 get headerRows(){const c=this.compiled;return c?Array.from({length:c.headerRows},(_,i)=>c.headerCells.filter(h=>h.row===i)):[];}
 get fieldOptions(){return this.dataset?.columns.map(c=>({value:c.ordinal,label:c.label}))??[];}
 get activeHeader(){return this.layout&&this.selected.length===1?findHeader(this.layout.headers,this.selected[0]):undefined;}
 get activeColumn(){return this.layout?.columns.find(c=>c.columnGuid===this.activeHeader?.columnGuid);}
 open(){
  try{
   const next=compileTable(this.initialDesign?.table??createTable(this.dataset),this.dataset);
   const footer=this.initialDesign?.footer?compileFooter(next.layout,this.dataset,{footer:this.initialDesign.footer,grouping:this.initialDesign.grouping}):null;
   this.compiled=next;this.footerDesign=footer;this.error='';
  }catch{this.compiled=null;this.footerDesign=null;this.error='ساختار مجموعه داده معتبر نیست.';}
 }
 get designSnapshot():IndependentTableDesign|null{
  return this.layout?{table:this.layout,footer:this.footerDesign?.footer??null,grouping:this.footerDesign?.grouping??null}:null;
 }
 close(){this.cancelInteractions();this.discardFooter();this.compiled=null;this.selected=[];this.title='';this.fieldOrdinal=null;this.error='';}
 toggle(headerGuid:string){
  if(!this.layout||!findHeader(this.layout.headers,headerGuid))return;
  this.selected=this.selected.includes(headerGuid)?this.selected.filter(x=>x!==headerGuid):[...this.selected,headerGuid];
  this.title=this.activeHeader?.label??'';this.error='';
 }
 clearSelection(){this.selected=[];this.title='';}
 private edit(fn:(layout:ReportTableLayout)=>ReportTableLayout,clear=false){
  if(!this.layout)return;
  this.cancelInteractions();
  try{
   const next=compileTable(fn(this.layout),this.dataset);
   if(this.footerDesign){
    const previous=this.layout.columns.map(c=>c.columnGuid),current=next.layout.columns.map(c=>c.columnGuid);
    if(previous.length!==current.length||previous.some((id,i)=>id!==current[i])){
     this.error='برای تغییر تعداد یا ترتیب ستون‌ها ابتدا پابرگ را حذف کنید.';return;
    }
    this.footerDesign=compileFooter(next.layout,this.dataset,this.footerDesign);
   }
   this.compiled=next;this.error='';
   if(clear)this.clearSelection();
   else{this.selected=this.selected.filter(id=>!!findHeader(next.layout.headers,id));this.title=this.activeHeader?.label??'';}
  }catch{this.error='این تغییر با ساختار جدول سازگار نیست. انتخاب و محدوده مجاز را بررسی کنید.';}
 }
 group(){this.edit(l=>groupHeaders(l,this.dataset,this.selected,this.title),true);}
 split(){const n=this.activeHeader;if(n?.children.length)this.edit(l=>splitHeader(l,this.dataset,n.headerGuid),true);}
 move(delta:-1|1){const n=this.activeHeader;if(n)this.edit(l=>moveHeader(l,this.dataset,n.headerGuid,delta));}
 rename(){const n=this.activeHeader;if(n)this.edit(l=>renameHeader(l,this.dataset,n.headerGuid,this.title));}
 selectField(value:unknown){this.fieldOrdinal=typeof value==='number'&&this.dataset.columns.some(c=>c.ordinal===value)?value:null;}
 add(){const n=this.fieldOrdinal;if(n!==null)this.edit(l=>addColumn(l,this.dataset,n),true);}
 remove(){const c=this.activeColumn;if(c)this.edit(l=>removeColumn(l,this.dataset,c.columnGuid),true);}
 resize(value:string){const c=this.activeColumn;if(c)this.edit(l=>updateColumn(l,this.dataset,c.columnGuid,Number(value),c.alignment));}
 align(value:TableAlignment){const c=this.activeColumn;if(c)this.edit(l=>updateColumn(l,this.dataset,c.columnGuid,c.width,value));}
 repeat(value:boolean){this.edit(l=>({...l,repeatHeader:value}));}
 get activeFooterCell(){return this.footerSelected.length===1?this.footerDesign?.footer.rows.flatMap(r=>r.cells).find(c=>c.cellGuid===this.footerSelected[0]):undefined;}
 get activeFooterRow(){const id=this.activeFooterCell?.cellGuid;return id?this.footerDesign?.footer.rows.findIndex(r=>r.cells.some(c=>c.cellGuid===id))??-1:-1;}
 columnLabel(id:string|null){
  const column=this.layout?.columns.find(c=>c.columnGuid===id);
  if(!column||!this.compiled)return '';
  const position=this.layout!.columns.indexOf(column)+1;
  return (this.compiled.headerCells.find(c=>c.columnGuid===id)?.label??'ستون')+' · '+position;
 }
 get footerFieldOptions(){return (this.layout?.columns??[]).filter(c=>this.footerOperation==='count'||numericField(c.field)).map(c=>({value:c.columnGuid,label:this.columnLabel(c.columnGuid)}));}
 get groupingOptions(){return (this.layout?.columns??[]).filter(c=>groupingField(c.field)).map(c=>({value:c.columnGuid,label:this.columnLabel(c.columnGuid)}));}
 footerText(c:TableFooterCell){
  if(c.kind==='blank')return 'سلول خالی';
  if(c.kind==='label')return c.label??'';
  const op=operations.find(o=>o.value===c.operation)?.label??'';
  if(c.operation==='countRows')return op;
  const value=this.columnLabel(c.valueColumnGuid);
  return c.operation==='percent'?op+' ('+value+' / '+this.columnLabel(c.denominatorColumnGuid)+')':op+' ('+value+')';
 }
 addFooter(){if(!this.layout||this.footerDesign)return;this.cancelInteractions();try{this.footerDesign=createFooter(this.layout,this.dataset);this.footerError='';}catch{this.footerError='ساخت پابرگ ناموفق بود.';}}
 discardFooter(){this.footerDesign=null;this.clearFooterSelection();this.footerError='';}
 clearFooterSelection(){this.footerSelected=[];this.footerKind='blank';this.footerLabel='';this.footerOperation='countRows';this.footerValue=null;this.footerDenominator=null;}
 selectFooter(id:string){
  if(!this.footerDesign?.footer.rows.some(r=>r.cells.some(c=>c.cellGuid===id)))return;
  this.footerSelected=this.footerSelected.includes(id)?this.footerSelected.filter(x=>x!==id):[...this.footerSelected,id];
  const c=this.activeFooterCell;
  this.footerKind=c?.kind??'blank';this.footerLabel=c?.label??'';this.footerOperation=c?.operation??'countRows';
  this.footerValue=c?.valueColumnGuid??null;this.footerDenominator=c?.denominatorColumnGuid??null;this.footerError='';
 }
 private editFooter(fn:(t:ReportTableLayout,d:FooterDesign)=>FooterDesign,clear=false){
  if(!this.layout||!this.footerDesign)return;
  try{const next=fn(this.layout,this.footerDesign);this.footerDesign=next;this.footerError='';if(clear)this.clearFooterSelection();}
  catch{this.footerError='این تغییر با ساختار پابرگ سازگار نیست؛ انتخاب، نوع ستون و محدوده را بررسی کنید.';}
 }
 chooseFooterKind(value:unknown){if(value==='blank'||value==='label'||value==='aggregate')this.footerKind=value;}
 chooseFooterOperation(value:unknown){
  const op=operations.find(o=>o.value===value);if(!op)return;
  this.footerOperation=op.value;this.footerValue=null;this.footerDenominator=null;
 }
 chooseFooterValue(value:unknown,denominator=false){
  const id=this.footerFieldOptions.find(o=>o.value===value)?.value??null;
  if(denominator)this.footerDenominator=id;else this.footerValue=id;
 }
 applyFooterCell(){
  const cell=this.activeFooterCell;if(!cell)return;
  this.editFooter((t,d)=>updateFooterCell(t,this.dataset,d,{...cell,kind:this.footerKind,
   label:this.footerKind==='label'?this.footerLabel:null,
   operation:this.footerKind==='aggregate'?this.footerOperation:null,
   valueColumnGuid:this.footerKind==='aggregate'&&this.footerOperation!=='countRows'?this.footerValue:null,
   denominatorColumnGuid:this.footerKind==='aggregate'&&this.footerOperation==='percent'?this.footerDenominator:null}));
 }
 addFooterRow(){this.editFooter((t,d)=>appendFooterRow(t,this.dataset,d),true);}
 deleteFooterRow(){const row=this.activeFooterRow;this.editFooter((t,d)=>removeFooterRow(t,this.dataset,d,row),true);}
 mergeFooter(){this.editFooter((t,d)=>mergeFooterCells(t,this.dataset,d,this.footerSelected),true);}
 splitFooter(){const c=this.activeFooterCell;if(c)this.editFooter((t,d)=>splitFooterCell(t,this.dataset,d,c.cellGuid),true);}
 chooseFooterScope(value:unknown){
  if(value!=='dataset'&&value!=='visibleRows'&&value!=='group')return;
  if(value==='group'&&!this.groupingOptions.length){this.footerError='ستون مجاز برای گروه‌بندی وجود ندارد.';return;}
  this.editFooter((t,d)=>setFooterScope(t,this.dataset,d,value as FooterScope,
   value==='group'?(d.grouping?.keyColumnGuids??[this.groupingOptions[0].value]):[]));
 }
 toggleGroupKey(id:string){
  const keys=this.footerDesign?.grouping?.keyColumnGuids;if(!keys||!this.groupingOptions.some(o=>o.value===id))return;
  const next=keys.includes(id)?keys.filter(x=>x!==id):[...keys,id];
  this.editFooter((t,d)=>setFooterScope(t,this.dataset,d,'group',next));
 }

 canMove(headerGuid:string,delta:-1|1){
  if(!this.layout||this.footerDesign)return false;
  const siblings=headerSiblings(this.layout.headers,headerGuid);
  if(!siblings)return false;
  const i=siblings.findIndex(n=>n.headerGuid===headerGuid);
  return i+delta>=0&&i+delta<siblings.length;
 }
 canDrag(headerGuid:string){return this.canMove(headerGuid,-1)||this.canMove(headerGuid,1);}
 startDrag(event:DragEvent,headerGuid:string){
  this.cancelInteractions();
  if(!this.layout||!this.canDrag(headerGuid)||!event.dataTransfer){event.preventDefault();return;}
  this.drag={source:headerGuid,layout:this.layout};
  event.dataTransfer.effectAllowed='move';
  // Payload enables native drag; never trust external payloads as an edit request.
  event.dataTransfer.setData('text/plain','report-table-header');
 }
 private dropSide(event:DragEvent,target:string):'before'|'after'|null{
  if(!this.layout||this.footerDesign||!this.drag||this.drag.layout!==this.layout||this.drag.source===target)return null;
  const siblings=headerSiblings(this.layout.headers,this.drag.source);
  if(!siblings?.some(n=>n.headerGuid===target))return null;
  const rect=(event.currentTarget as HTMLElement).getBoundingClientRect();
  return event.clientX>=rect.left+rect.width/2?'before':'after';
 }
 dragOver(event:DragEvent,target:string){
  const side=this.dropSide(event,target);
  if(!side){this.dropTarget=null;return;}
  event.preventDefault();
  if(event.dataTransfer)event.dataTransfer.dropEffect='move';
  this.dropTarget={id:target,side};
 }
 dragLeave(event:DragEvent,target:string){
  const next=event.relatedTarget;
  if(next instanceof Node&&(event.currentTarget as HTMLElement).contains(next))return;
  if(this.dropTarget?.id===target)this.dropTarget=null;
 }
 dropHeader(event:DragEvent,target:string){
  const side=this.dropSide(event,target),source=this.drag?.source;
  this.endDrag();
  if(!side||!source)return;
  event.preventDefault();this.edit(l=>moveHeaderTo(l,this.dataset,source,target,side));
 }
 endDrag(){this.drag=null;this.dropTarget=null;}
 displayWidth(columnGuid:string,width:number){return this.resizing?.columnGuid===columnGuid?this.resizing.width:width;}
 columnWidth(columnGuid:string){const c=this.layout?.columns.find(x=>x.columnGuid===columnGuid);return c?this.displayWidth(columnGuid,c.width):0;}
 startResize(event:PointerEvent,columnGuid:string){
  if(!this.layout||event.button!==0||!event.isPrimary)return;
  const col=this.layout.columns.find(c=>c.columnGuid===columnGuid);
  if(!col)return;
  this.cancelInteractions();event.preventDefault();event.stopPropagation();
  const handle=event.currentTarget as HTMLElement;
  try{handle.setPointerCapture(event.pointerId);}catch{return;}
  handle.focus();
  this.resizing={columnGuid,pointerId:event.pointerId,startX:event.clientX,startWidth:col.width,width:col.width,layout:this.layout,handle};
 }
 moveResize(event:PointerEvent){
  const s=this.resizing;if(!s||event.pointerId!==s.pointerId)return;
  if(this.layout!==s.layout){this.cancelResize();return;}
  s.width=clampColumnWidth(s.startWidth+s.startX-event.clientX);
  event.preventDefault();
 }
 finishResize(event:PointerEvent){
  const s=this.resizing;if(!s||event.pointerId!==s.pointerId)return;
  this.moveResize(event);
  if(this.resizing!==s)return;
  this.cancelResize();
  const col=this.layout?.columns.find(c=>c.columnGuid===s.columnGuid);
  if(col&&this.layout===s.layout&&col.width!==s.width)this.edit(l=>updateColumn(l,this.dataset,col.columnGuid,s.width,col.alignment));
 }
 cancelResize(event?:PointerEvent){
  const s=this.resizing;if(!s||event&&event.pointerId!==s.pointerId)return;
  this.resizing=null;
  try{if(s.handle.hasPointerCapture(s.pointerId))s.handle.releasePointerCapture(s.pointerId);}catch{/* detached handle */}
 }
 resizeKey(event:KeyboardEvent,columnGuid:string){
  if(event.key==='Escape'){this.cancelResize();this.endDrag();event.preventDefault();return;}
  const col=this.layout?.columns.find(c=>c.columnGuid===columnGuid);if(!col)return;
  const step=event.shiftKey?1:10;
  const width=event.key==='Home'?24:event.key==='End'?1200:event.key==='ArrowLeft'?col.width+step:event.key==='ArrowRight'?col.width-step:null;
  if(width===null)return;
  event.preventDefault();event.stopPropagation();this.edit(l=>updateColumn(l,this.dataset,columnGuid,clampColumnWidth(width),col.alignment));
 }
 cancelInteractions(){this.endDrag();this.cancelResize();}

}
