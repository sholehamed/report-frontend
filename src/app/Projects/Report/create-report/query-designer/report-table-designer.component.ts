import {Component,Input,OnChanges} from '@angular/core';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import type {IndependentDatasetPreview} from './independent-report.service';
import {ReportTableLayout,CompiledTableLayout,TableAlignment,compileTable,createTable,findHeader,groupHeaders,splitHeader,moveHeader,renameHeader,addColumn,removeColumn,updateColumn} from './report-table-layout';

@Component({selector:'app-report-table-designer',standalone:true,imports:[DropdownComponent],
 templateUrl:'./report-table-designer.component.html',styleUrl:'./report-table-designer.component.scss'})
export class ReportTableDesignerComponent implements OnChanges{
 @Input({required:true}) dataset!:IndependentDatasetPreview;
 compiled:CompiledTableLayout|null=null;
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
 close(){this.compiled=null;this.selected=[];this.title='';this.fieldOrdinal=null;this.error='';}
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
}
