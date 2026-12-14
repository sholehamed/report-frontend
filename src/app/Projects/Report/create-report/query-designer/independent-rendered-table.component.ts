import {Component,Input} from '@angular/core';
import type {IndependentDatasetPreview} from './independent-report.service';
import type {IndependentRenderedTable,TableFooterValue} from './independent-layout-preview';

@Component({selector:'app-independent-rendered-table',standalone:true,
 templateUrl:'./independent-rendered-table.component.html',styleUrl:'./independent-rendered-table.component.scss'})
export class IndependentRenderedTableComponent{
 @Input({required:true}) dataset!:IndependentDatasetPreview;
 @Input({required:true}) table!:IndependentRenderedTable;
 get columns(){return this.table.header.layout.columns;}
 get width(){return this.columns.reduce((sum,c)=>sum+c.width,0);}
 get headerRows(){return Array.from({length:this.table.header.headerRows},(_,i)=>this.table.header.headerCells.filter(c=>c.row===i));}
 get scopeLabel(){return this.table.footer?.scope==='dataset'?'جمع کل مجموعه داده':this.table.footer?.scope==='visibleRows'?'محاسبات ردیف‌های قابل مشاهده':'جمع هر گروه';}
 get keyLabels(){return (this.table.grouping?.keyColumnGuids??[]).map(id=>this.table.header.headerCells.find(c=>c.columnGuid===id)?.label??'');}
 footerRows(cells:TableFooterValue[]){return Array.from({length:this.table.footer?.rows.length??0},(_,i)=>cells.filter(c=>c.row===i));}
}
