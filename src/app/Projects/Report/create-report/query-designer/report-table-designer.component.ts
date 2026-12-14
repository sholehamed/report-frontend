import {Component,Input,OnChanges} from '@angular/core';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import type {IndependentDatasetPreview} from './independent-report.service';
import {ReportTableLayout,CompiledTableLayout,TableAlignment,compileTable,createTable,findHeader,groupHeaders,splitHeader,moveHeader,renameHeader,addColumn,removeColumn,updateColumn} from './report-table-layout';

import {FooterDesign,FooterScope,FooterKind,FooterOperation,TableFooterCell,operations,numericField,groupingField,compileFooter,createFooter,appendFooterRow,removeFooterRow,updateFooterCell,mergeFooterCells,splitFooterCell,setFooterScope} from './report-table-footer';

@Component({selector:'app-report-table-designer',standalone:true,imports:[DropdownComponent],
 templateUrl:'./report-table-designer.component.html',styleUrl:'./report-table-designer.component.scss'})
export class ReportTableDesignerComponent implements OnChanges{
 @Input({required:true}) dataset!:IndependentDatasetPreview;
 compiled:CompiledTableLayout|null=null;
 footerDesign:FooterDesign|null=null;
 footerSelected:string[]=[];footerError='';
 footerKind:FooterKind='blank';footerLabel='';footerOperation:FooterOperation='countRows';
 footerValue:string|null=null;footerDenominator:string|null=null;
 readonly footerOperations=operations;
 readonly footerKinds=[{value:'blank',label:'خالی'},{value:'label',label:'عنوان'},{value:'aggregate',label:'محاسبه'}];
 readonly footerScopes=[{value:'dataset',label:'کل مجموعه داده'},{value:'visibleRows',label:'ردیف‌های قابل مشاهده'},{value:'group',label:'گروه'}];
 selected:string[]=[];title='';fieldOrdinal:number|null=null;error='';
 readonly alignments:{value:TableAlignment;label:string}[]=[{value:'start',label:'ابتدا'},{value:'center',label:'وسط'},{value:'end',label:'انتها'}];
 ngOnChanges(){this.close();}
 get layout(){return this.compiled?.layout;}
 get tableWidth(){return this.layout?.columns.reduce((sum,c)=>sum+c.width,0)??0;}
 get headerRows(){const c=this.compiled;return c?Array.from({length:c.headerRows},(_,i)=>c.headerCells.filter(h=>h.row===i)):[];}
 get fieldOptions(){return this.dataset?.columns.map(c=>({value:c.ordinal,label:c.label}))??[];}
 get activeHeader(){return this.layout&&this.selected.length===1?findHeader(this.layout.headers,this.selected[0]):undefined;}
 get activeColumn(){return this.layout?.columns.find(c=>c.columnGuid===this.activeHeader?.columnGuid);}
 open(){try{this.compiled=compileTable(createTable(this.dataset),this.dataset);this.error='';}catch{this.error='ساختار مجموعه داده معتبر نیست.';}}
 close(){this.discardFooter();this.compiled=null;this.selected=[];this.title='';this.fieldOrdinal=null;this.error='';}
 toggle(headerGuid:string){
  if(!this.layout||!findHeader(this.layout.headers,headerGuid))return;
  this.selected=this.selected.includes(headerGuid)?this.selected.filter(x=>x!==headerGuid):[...this.selected,headerGuid];
  this.title=this.activeHeader?.label??'';this.error='';
 }
 clearSelection(){this.selected=[];this.title='';}
 private edit(fn:(layout:ReportTableLayout)=>ReportTableLayout,clear=false){
  if(!this.layout)return;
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
 addFooter(){if(!this.layout||this.footerDesign)return;try{this.footerDesign=createFooter(this.layout,this.dataset);this.footerError='';}catch{this.footerError='ساخت پابرگ ناموفق بود.';}}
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

}
