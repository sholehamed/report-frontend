import {ChangeDetectionStrategy,Component,Input} from '@angular/core';
import type {IndependentRenderedPivot} from './independent-layout-preview';
import {pivotAxisLabel} from './independent-visual-chart';

@Component({
 selector:'app-independent-rendered-pivot',standalone:true,changeDetection:ChangeDetectionStrategy.OnPush,
 template:`
 <section dir="rtl" aria-label="جدول متقاطع ذخیره‌شده">
  <h3>{{label}} · جدول متقاطع</h3>
  <p>{{pivot.result.sourceRows}} ردیف مبنای محاسبه @if(pivot.result.rows.length>50||pivot.result.columns.length>12){ · نمایش حداکثر ۵۰ سطر و ۱۲ گروه ستون؛ جمع‌ها مربوط به کل داده است.}</p>
  <div class="scroll"><table class="runtime-pivot">
   <thead><tr><th rowspan="2">گروه</th>@for(k of pivot.result.columns.slice(0,12);track $index){<th [attr.colspan]="pivot.result.measures.length">{{axis(k,pivot.definition.columnDimensions.length)}}</th>}<th [attr.colspan]="pivot.result.measures.length">جمع سطر</th></tr>
   <tr>@for(k of pivot.result.columns.slice(0,12);track $index){@for(m of pivot.result.measures;track m.measureGuid){<th>{{m.label}}</th>}}@for(m of pivot.result.measures;track m.measureGuid){<th>{{m.label}}</th>}</tr></thead>
   <tbody>@for(row of pivot.result.rows.slice(0,50);track $index){<tr><th>{{axis(row.key,pivot.definition.rowDimensions.length)}}</th>@for(c of row.cells.slice(0,12);track $index){@for(v of c;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}}@for(v of row.totals;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}</tr>}</tbody>
   <tfoot><tr><th>جمع کل</th>@for(c of pivot.result.columnTotals.slice(0,12);track $index){@for(v of c;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}}@for(v of pivot.result.grandTotals;track $index){<td><bdi>{{v??'NULL'}}</bdi></td>}</tr></tfoot>
  </table></div>
 </section>`,
 styles:[`:host{display:block;margin:1rem 0}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;min-width:max-content}th,td{border:1px solid var(--p-content-border-color,#ddd);padding:.52rem;white-space:nowrap;text-align:center}thead,tfoot{background:var(--p-content-hover-background,#f0f1f2);font-weight:600}h3{font-size:1rem}p{color:var(--p-text-muted-color,#64748b)}`]
})
export class IndependentRenderedPivotComponent{
 @Input({required:true}) pivot!:IndependentRenderedPivot;
 @Input() label='';
 readonly axis=pivotAxisLabel;
}
