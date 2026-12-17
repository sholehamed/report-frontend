import {Component,Input,OnChanges} from '@angular/core';
import {ChartModule} from 'primeng/chart';
import type {ChartData,ChartOptions} from 'chart.js';
import type {PivotDefinition,PivotResult} from './independent-pivot';
import type {VisualChartMode} from './independent-visual-layout';
import {visualChartModel,VisualChartModel} from './independent-visual-chart';

const colors=['#168c88','#557fc8','#b678ac','#c58c38','#727bc8','#5e9b62'];
@Component({selector:'app-independent-visual-chart',standalone:true,imports:[ChartModule],
 template:`
  @if(model;as m){
   <div class="visual-chart" dir="rtl">
    <strong>{{m.title}}</strong>
    <p>{{m.sourceRows}} ردیف مبنای محاسبه @if(m.partial){ · نمایش بخشی از دسته‌ها (حداکثر ۸×۶)}</p>
    @if(m.labels.length&&m.series.length){
     <div dir="ltr"><p-chart type="bar" [data]="data" [options]="options" height="250px"/></div>
    }@else{<p>داده‌ای برای نمودار وجود ندارد.</p>}
   </div>
  }
 `,
 styles:[`.visual-chart{min-width:0;padding:.4rem}.visual-chart p{font-size:.75rem;color:#536976;margin:.2rem 0}.visual-chart strong{font-size:.85rem}`]})
export class IndependentVisualChartComponent implements OnChanges{
 @Input({required:true}) matrix!:PivotResult;
 @Input({required:true}) definition!:PivotDefinition;
 @Input({required:true}) measureGuid!:string;
 @Input({required:true}) mode!:VisualChartMode;
 model:VisualChartModel|null=null;
 data:ChartData<'bar'>={labels:[],datasets:[]};
 options:ChartOptions<'bar'>={};
 ngOnChanges(){
  const m=visualChartModel(this.matrix,this.definition,this.measureGuid,this.mode);this.model=m;
  // Floating point is only for drawing; the tooltip keeps the exact server string.
  this.data={labels:m.labels,datasets:m.series.map((s,i)=>({label:s.label,backgroundColor:colors[i],
   data:s.values.map(v=>v===null?null:Number(v))}))};
  const stacked=m.mode==='stacked';
  this.options={responsive:true,maintainAspectRatio:false,animation:false,
   plugins:{legend:{display:true},tooltip:{callbacks:{label:c=>m.series[c.datasetIndex].label+': '+(m.series[c.datasetIndex].values[c.dataIndex]??'NULL')}}},
   scales:{x:{stacked},y:{stacked,beginAtZero:true}}};
 }
}
