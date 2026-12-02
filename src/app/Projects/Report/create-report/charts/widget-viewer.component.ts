import {Component,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {Subscription} from 'rxjs';
import {ButtonModule} from 'primeng/button';
import {ReportChartService,ChartData} from './report-chart.service';
import {RuntimeFilterPanelComponent} from '../filters/runtime-filter-panel.component';
import {RuntimeValue} from '../filters/report-filter.service';
import {ChartRendererComponent} from './chart-renderer.component';

@Component({selector:'app-widget-viewer',standalone:true,imports:[ButtonModule,ChartRendererComponent,RuntimeFilterPanelComponent],template:`
<section dir="rtl">
 @if(showFilters&&reportId){<app-runtime-filter-panel [reportId]="reportId" (applied)="applyFilters($event)"/>}
 @if(loading){<p class="state"><i class="pi pi-spin pi-spinner"></i> دریافت نمودارها...</p>}
 @else if(error){<p class="state error" role="alert">{{error}} <p-button label="تلاش مجدد" size="small" [text]="true" (onClick)="load()"/></p>}
 @else if(charts.length){<div class="charts-grid">@for(c of charts;track c.definition.guid){<app-chart-renderer [value]="c"/>}</div>}
 @else if(!hideEmpty){<p class="state">نموداری برای این گزارش تعریف نشده است.</p>}
</section>
`,styles:[`.charts-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:1rem}.state{font-size:.85rem;color:var(--p-text-muted-color,#64748b)}.error{color:var(--p-red-500,#dc2626)}`]})
export class WidgetViewerComponent implements OnChanges,OnDestroy {
    @Input() reportId:string|null=null;
    @Input() chartId:string|null=null;
    @Input() refreshKey=0;
    @Input() hideEmpty=false;
    @Input() showFilters=true;
    @Input() filters:RuntimeValue[]|undefined;
    private localFilters:RuntimeValue[]=[];
    applyFilters(values:RuntimeValue[]){this.localFilters=structuredClone(values);this.load();}
    charts:ChartData[]=[];loading=false;error='';
    private pending?:Subscription;
    constructor(private api:ReportChartService){}
    ngOnChanges(changes:SimpleChanges){if(changes['reportId'])this.localFilters=[];this.load();}
    ngOnDestroy(){this.pending?.unsubscribe();}
    load(){this.pending?.unsubscribe();this.charts=[];this.error='';this.loading=false;if(!this.reportId)return;this.loading=true;
        this.pending=this.api.read(this.reportId,this.chartId,this.filters??this.localFilters).subscribe({next:data=>{this.charts=data;this.loading=false;},error:e=>{this.error=e?.error?.detail||'دریافت نمودارها ناموفق بود.';this.loading=false;}});}
}
