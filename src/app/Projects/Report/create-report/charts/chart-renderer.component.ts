import {Component,Input,OnChanges} from '@angular/core';
import {ChartModule} from 'primeng/chart';
import {ChartData} from './report-chart.service';
import {Plugin} from 'chart.js';

const palette=['#168c88','#557fc8','#b678ac','#c58c38','#727bc8','#5e9b62','#d16a67','#8192a4'];
@Component({selector:'app-chart-renderer',standalone:true,imports:[ChartModule],template:`
<section class="chart-card" dir="rtl">
  <header><h3>{{value?.definition?.title}}</h3></header>
  @if(value?.error){<p role="alert" class="error">{{value?.error}}</p>}
  @else if(!value?.labels?.length){<p class="empty">داده‌ای برای نمودار وجود ندارد.</p>}
  @else if(value?.definition?.type==='kpi'){<div class="kpi"><strong>{{kpi}}</strong><small>{{value?.series?.[0]?.label}}</small></div>}
  @else{<div class="canvas" dir="ltr"><div [style.min-width.px]="minWidth"><p-chart [type]="type" [data]="data" [options]="options" [plugins]="plugins" [height]="height"/></div></div>}
</section>
`,styles:[`
:host{display:block;min-width:0}.chart-card{border:1px solid var(--p-content-border-color,var(--surface-border,#d1d5db));border-radius:.75rem;padding:1rem;min-width:0;height:100%}.chart-card h3{font-size:1rem;margin:0 0 1rem;overflow-wrap:anywhere}.canvas{min-width:0;overflow:auto;max-height:600px}.kpi{min-height:160px;display:grid;align-content:center;justify-items:center;gap:.5rem}.kpi strong{font-size:2.6rem;color:var(--p-primary-color,#168c88);font-variant-numeric:tabular-nums}.kpi small,.empty{color:var(--p-text-muted-color,#64748b)}.empty,.error{padding:1rem;line-height:1.8}.error{color:var(--p-red-500,#dc2626)}
`]})
export class ChartRendererComponent implements OnChanges{
    @Input() value:ChartData|null=null;
    type:'bar'|'line'|'pie'|'doughnut'='bar';data:any={};options:any={};plugins:Plugin[]=[];
    minWidth:number|null=null;height='300px';
    get kpi(){const n=this.value?.series[0]?.values[0];return n==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(n);}
    ngOnChanges(){
        const v=this.value;if(!v||v.error)return;
        const kind=v.definition.type,pie=kind==='pie'||kind==='doughnut';
        const pivot=!!v.definition.pivotMeasureGuid;
        this.minWidth=pivot&&kind!=='horizontal'?Math.min(12000,v.labels.length*Math.max(40,v.series.length*12)):null;
        this.height=pivot&&kind==='horizontal'?Math.max(300,Math.min(10000,v.labels.length*Math.max(32,v.series.length*10)))+'px':'300px';
        const seriesColor=(i:number)=>i<palette.length?palette[i]:`hsl(${(i*137.508)%360}, 58%, 48%)`;
        this.type=kind==='line'||kind==='pie'||kind==='doughnut'?kind:'bar';
        const root=getComputedStyle(document.documentElement);
        const color=root.getPropertyValue('--text-color').trim()||root.getPropertyValue('--p-text-color').trim()||'#64748b';
        const grid=root.getPropertyValue('--surface-border').trim()||'rgba(128,128,128,.18)';
        this.data={labels:v.labels,datasets:v.series.map((s,i)=>({label:s.label,data:s.values,backgroundColor:pie?v.labels.map((_,j)=>palette[j%palette.length]):seriesColor(i),borderColor:seriesColor(i),borderWidth:kind==='line'?2:0,tension:0,fill:false,spanGaps:false}))};
        this.options={responsive:true,maintainAspectRatio:false,indexAxis:kind==='horizontal'?'y':'x',
            plugins:{legend:{display:v.definition.showLegend,labels:{color}},tooltip:{enabled:true}},
            ...(pie?{}:{scales:{x:{stacked:kind==='stacked',ticks:{color},grid:{color:grid}},y:{stacked:kind==='stacked',ticks:{color},grid:{color:grid},beginAtZero:kind!=='line'}}})};
        this.plugins=v.definition.showValues?[{id:'reportValues',afterDatasetsDraw(chart){
            const ctx=chart.ctx;ctx.save();ctx.font='11px sans-serif';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillStyle=color;
            chart.data.datasets.forEach((set,i)=>{
                const meta=chart.getDatasetMeta(i);if(meta.hidden||!chart.isDatasetVisible(i))return;
                meta.data.forEach((el,j)=>{const n=set.data[j];if(typeof n!=='number'||!Number.isFinite(n))return;const pos=el.tooltipPosition(true);ctx.fillText(new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(n),pos.x,pos.y-4);});
            });ctx.restore();
        }}]:[];
    }
}
