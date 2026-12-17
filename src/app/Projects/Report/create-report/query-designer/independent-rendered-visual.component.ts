import {ChangeDetectionStrategy,Component,Input} from '@angular/core';
import type {IndependentLayoutPreview} from './independent-layout-preview';
import type {VisualBlock} from './independent-visual-layout';
import {IndependentRenderedTableComponent} from './independent-rendered-table.component';
import {IndependentRenderedExpressionComponent} from './independent-rendered-expression.component';
import {IndependentVisualChartComponent} from './independent-visual-chart.component';
import {pivotAxisLabel} from './independent-visual-chart';

@Component({selector:'app-independent-rendered-visual',standalone:true,changeDetection:ChangeDetectionStrategy.OnPush,
 imports:[IndependentRenderedTableComponent,IndependentRenderedExpressionComponent,IndependentVisualChartComponent],
 template:`
 <section dir="rtl" class="rendered-visual" aria-label="چیدمان ذخیره‌شده گزارش">
  @for(b of result.visualLayout?.blocks??[];track b.blockGuid){
   <div class="visual-output-block" [attr.data-kind]="b.kind">
    @switch(b.kind){
     @case('text'){<div class="visual-text" [class.report-title]="b.textStyle==='title'" [style.text-align]="b.alignment">{{b.text}}</div>}
     @case('signature'){<div class="visual-text" [style.text-align]="b.alignment"><span class="signature">{{b.text}}</span></div>}
     @case('divider'){<hr/>}
     @case('spacer'){<div [style.height.mm]="b.heightMm"></div>}
     @case('pageBreak'){<div class="page-break">شکست صفحه</div>}
     @case('table'){
      @if(dataset(b);as d){
       <h3>{{d.label}}</h3><p class="coverage">{{d.rows.length}} ردیف نمونه @if(d.hasMore){ · ردیف‌های بیشتری وجود دارد}</p>
       @if(table(b);as t){<app-independent-rendered-table [dataset]="d" [table]="t"/>}
       @else{
        <div class="scroll"><table><thead><tr>@for(c of d.columns;track c.ordinal){<th>{{c.label}}</th>}</tr></thead>
         <tbody>@for(row of d.rows;track $index){<tr>@for(cell of row;track $index){<td><bdi>{{cell===null?'NULL':cell===''?'متن خالی':cell}}</bdi></td>}</tr>}</tbody>
        </table></div>
       }
      }
     }
     @case('pivot'){
      @if(pivot(b);as p){
       <h3>{{dataset(b)?.label}} · جدول متقاطع</h3><p class="coverage">{{p.result.sourceRows}} ردیف مبنای محاسبه @if(p.result.rows.length>50||p.result.columns.length>12){ · نمایش حداکثر ۵۰ سطر و ۱۲ گروه ستون؛ جمع‌ها مربوط به کل داده هستند.}</p>
       <div class="scroll"><table class="runtime-pivot">
        <thead><tr><th rowspan="2">گروه</th>@for(k of p.result.columns.slice(0,12);track $index){<th [attr.colspan]="p.result.measures.length">{{axis(k,p.definition.columnDimensions.length)}}</th>}<th [attr.colspan]="p.result.measures.length">جمع سطر</th></tr>
        <tr>@for(k of p.result.columns.slice(0,12);track $index){@for(m of p.result.measures;track m.measureGuid){<th>{{m.label}}</th>}}@for(m of p.result.measures;track m.measureGuid){<th>{{m.label}}</th>}</tr></thead>
        <tbody>@for(r of p.result.rows.slice(0,50);track $index){<tr><th>{{axis(r.key,p.definition.rowDimensions.length)}}</th>@for(c of r.cells.slice(0,12);track $index){@for(v of c;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}}@for(v of r.totals;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}</tr>}</tbody>
        <tfoot><tr><th>جمع کل</th>@for(c of p.result.columnTotals.slice(0,12);track $index){@for(v of c;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}}@for(v of p.result.grandTotals;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}</tr></tfoot>
       </table></div>
      }
     }
     @case('pivotChart'){
      @if(pivot(b);as p){<app-independent-visual-chart [matrix]="p.result" [definition]="p.definition" [measureGuid]="b.measureGuid!" [mode]="b.chartMode!"/>}
     }
     @default{
      @if(expression(b);as e){<app-independent-rendered-expression [result]="e"/>}
     }
    }
   </div>
  }
 </section>`,
 styles:[`
 .rendered-visual{margin:1rem auto;padding:1.5rem;background:var(--p-content-background,#fff);border:1px solid var(--p-content-border-color,#d7e1e6);max-width:100%;min-width:0}
 .visual-output-block{min-width:0;margin-block:.6rem}.visual-text{white-space:pre-wrap;overflow-wrap:anywhere}.report-title{font-size:1.4rem;font-weight:700}
 .signature{display:inline-block;min-width:9rem;border-bottom:1px solid currentColor;padding-bottom:1.5rem}
 .page-break{border-block-start:1px dashed #8396a3;color:#64748b;font-size:.75rem;text-align:center;padding:.5rem}.coverage{font-size:.8rem;color:var(--p-text-muted-color,#64748b)}
 .scroll{overflow:auto;max-height:30rem}table{border-collapse:collapse;min-width:100%;font-size:.85rem}td,th{border:1px solid var(--p-content-border-color,#d7e1e6);padding:.4rem;white-space:pre-wrap;overflow-wrap:anywhere;min-width:5rem}th,tfoot{background:var(--p-content-hover-background,#f1f5f9)}h3{margin:.5rem 0}
 `]})
export class IndependentRenderedVisualComponent{
 @Input({required:true}) result!:IndependentLayoutPreview;
 readonly axis=pivotAxisLabel;
 dataset(b:VisualBlock){return this.result.preview.datasets.find(d=>d.datasetGuid===b.datasetGuid);}
 table(b:VisualBlock){return this.result.tables.find(t=>t.header.layout.datasetGuid===b.datasetGuid);}
 pivot(b:VisualBlock){return this.result.visualPivots?.find(p=>p.definition.datasetGuid===b.datasetGuid);}
 expression(b:VisualBlock){return this.result.expressions?.find(e=>e.datasetGuid===b.datasetGuid&&e.scope===(b.kind==='rowExpressions'?'row':'dataset'));}
}
