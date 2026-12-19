import {ChangeDetectionStrategy,Component,Input} from '@angular/core';
import {expressionFormatTone,expressionRowTone,type ExpressionValue} from './independent-expression';
import type {IndependentDatasetPreview} from './independent-report.service';
import type {IndependentRenderedExpression} from './independent-layout-preview';

@Component({
 selector:'app-independent-rendered-expression',standalone:true,changeDetection:ChangeDetectionStrategy.OnPush,
 template:`
  @let perRow = result.scope==='row';
  @let source = combinedDataset;
  <section class="layout-formulas" dir="rtl" [attr.data-scope]="result.scope">
   <h4>{{source?'داده‌ها و ستون‌های محاسباتی':perRow?'فرمول‌های ردیفی':'فرمول‌های مجموعه داده'}}</h4>
   <p class="formula-coverage">
    @if(result.complete){محاسبه با همهٔ {{result.rowsRead}} ردیف}
    @else{محاسبه با نمونهٔ {{result.rowsRead}} ردیفی}
    @if(perRow && result.hasMore){ · نمایش {{result.rows.length}} ردیف اول}
   </p>
   @if(perRow && !result.rows.length){
    <p>ردیفی برای نمایش نتیجهٔ فرمول وجود ندارد.</p>
   }@else{
    <div tabindex="0" role="region" [attr.aria-label]="perRow?'نتیجهٔ فرمول‌های ردیفی':'نتیجهٔ فرمول‌های مجموعه داده'">
     <table>
      <thead><tr>
       @if(source){@for(col of source.columns;track col.ordinal){<th scope="col"><bdi>{{col.label}}</bdi></th>}}@else if(perRow){<th scope="col">ردیف</th>}
       @for(col of result.columns;track col.cellGuid){<th scope="col"><bdi>{{col.label}}</bdi></th>}
      </tr></thead>
      <tbody>
       @for(row of (perRow ? result.rows : [result.values]);track $index){
        <tr [attr.data-tone]="rowTone(row)">
         @if(source){
          @for(value of source.rows[$index];track $index){
           <td>@if(value===null){<span>NULL</span>}@else if(value===''){<span>متن خالی</span>}@else{<bdi>{{value}}</bdi>}</td>
          }
         }@else if(perRow){<th scope="row">{{$index+1}}</th>}
         @for(cell of row;track cell.cellGuid){
          <td [attr.data-tone]="cellTone(row,cell.cellGuid)">@if(cell.value===null){<span>NULL</span>}@else if(cell.value===''){<span>متن خالی</span>}@else{<bdi>{{cell.value}}</bdi>}</td>
         }
        </tr>
       }
      </tbody>
     </table>
    </div>
   }
  </section>
 `,
 styleUrls:['./expression-format.css'],
 styles:[`
  :host{display:block;min-width:0;margin-block:1rem}
  h4,p{margin:0 0 .45rem}p,span{color:var(--p-text-muted-color,#64748b)}
  div{max-height:24rem;overflow:auto;border:1px solid var(--p-content-border-color,#cbd5e1);border-radius:.5rem}
  table{width:100%;border-spacing:0;font-variant-numeric:tabular-nums}
  th,td{padding:.5rem .75rem;text-align:start;border-bottom:1px solid var(--p-content-border-color,#cbd5e1)}
  thead th{position:sticky;top:0;background:var(--p-content-hover-background,#f1f5f9)}
  tbody tr:last-child>*{border-bottom:0}
  bdi{display:block;white-space:pre-wrap;overflow-wrap:anywhere;min-width:7rem;max-width:36rem}
 `]
})
export class IndependentRenderedExpressionComponent{
 @Input({required:true}) result!:IndependentRenderedExpression;
 // Only combine row results with their verified dataset from the same layout response.
 @Input() dataset:IndependentDatasetPreview|null=null;
 get combinedDataset(){return this.result.scope==='row'&&this.dataset?.datasetGuid===this.result.datasetGuid&&
  this.dataset.rows.length===this.result.rows.length?this.dataset:null;}
 rowTone(row:ExpressionValue[]){return expressionRowTone(row,this.result.columns);}
 cellTone(row:ExpressionValue[],id:string){return expressionFormatTone(row,this.result.columns.find(c=>c.cellGuid===id));}
}
