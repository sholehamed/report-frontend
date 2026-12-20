import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnInit,OnDestroy,HostListener} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom,Subscription} from 'rxjs';
import {ReportChartService,ChartDefinition,ChartColumn,ChartData,ChartDesign,ChartKind,chartKinds,pivotChartKinds,validChart,normalizeChart,newChartId} from './report-chart.service';
import {ChartRendererComponent} from './chart-renderer.component';
import type {LegacyPivotRequest} from '../report-viewer/report-preview.service';
import type {RuntimeValue} from '../filters/report-filter.service';
@Component({selector:'app-chart-designer',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,InputTextModule,ChartRendererComponent],templateUrl:'./chart-designer.component.html',styleUrl:'./chart-designer.component.scss'})
export class ChartDesignerComponent implements OnInit,OnDestroy{
    @Input({required:true}) reportGuid!:string;
    @Input() filters:RuntimeValue[]=[];
    savedPivot:LegacyPivotRequest|null=null;
    @Output() dirtyChange=new EventEmitter<boolean>();
    columns:ChartColumn[]=[];charts:ChartDefinition[]=[];baseline:ChartDefinition[]=[];revision='';selected='';
    hiddenColumnCount=0;
    loading=true;saving=false;previewLoading=false;error='';message='';previewError='';preview:ChartData|null=null;
    private request?:Subscription;
    get kinds(){return this.isPivotChart?chartKinds.filter(k=>pivotChartKinds.includes(k.value)):chartKinds;}
    get isPivotChart(){return !!this.current?.pivotMeasureGuid;}
    get pivotMeasures(){return this.savedPivot?.measures??[];}
    private axisLabels(ids:string[]|undefined){return ids?.map(id=>this.columns.find(c=>c.outputGuid===id)?.persianName??'ستون خروجی').join(' / ')??'—';}
    get categoryTitle(){return this.axisLabels(this.current?.pivotTranspose?this.savedPivot?.columnOutputGuids:this.savedPivot?.rowOutputGuids);}
    get seriesTitle(){return this.axisLabels(this.current?.pivotTranspose?this.savedPivot?.rowOutputGuids:this.savedPivot?.columnOutputGuids);}
    constructor(private api:ReportChartService){}
    ngOnInit(){void this.load();}
    ngOnDestroy(){this.request?.unsubscribe();}
    @HostListener('window:beforeunload',['$event']) beforeUnload(e:BeforeUnloadEvent){if(this.dirty){e.preventDefault();e.returnValue='';}}
    get dirty(){return JSON.stringify(this.charts)!==JSON.stringify(this.baseline);}
    get current(){return this.charts.find(c=>c.guid===this.selected);}
    get valid(){return this.charts.every(c=>validChart(c,this.columns,this.savedPivot));}
    get canEdit(){return !!this.revision&&!this.loading&&!this.saving&&!this.hiddenColumnCount;}
    get canPreview(){return !!this.current&&validChart(this.current,this.columns,this.savedPivot)&&!this.previewLoading&&!this.saving;}
    get measures(){return this.columns.filter(c=>c.isNumeric&&c.outputGuid!==this.current?.dimensionGuid);}
    get single(){return ['pie','doughnut','kpi'].includes(this.current?.type??'');}
    private accept(d:ChartDesign){this.hiddenColumnCount=d.hiddenColumnCount??0;this.columns=d.columns;this.savedPivot=d.savedPivot??null;this.charts=structuredClone(d.charts);this.baseline=structuredClone(d.charts);this.revision=d.revision;if(!this.current)this.selected=this.charts[0]?.guid??'';this.dirtyChange.emit(false);}
    async load(){this.loading=true;this.error='';try{this.accept(await firstValueFrom(this.api.design(this.reportGuid)));}catch{this.error='تنظیمات نمودار دریافت نشد. ابتدا ستون‌های گزارش را ذخیره کنید.';}finally{this.loading=false;}}
    select(id:string){this.selected=id;this.clearPreview();}
    clearPreview(){this.request?.unsubscribe();this.preview=null;this.previewLoading=false;this.previewError='';}
    changed(){this.message='';this.clearPreview();this.dirtyChange.emit(this.dirty);}
    add(){if(!this.canEdit||this.charts.length>=20)return;const dim=this.columns.find(c=>!c.isNumeric)??this.columns[0];const measure=this.columns.find(c=>c.isNumeric&&c.outputGuid!==dim?.outputGuid);
        const c:ChartDefinition={guid:newChartId(),title:'نمودار '+(this.charts.length+1),type:'bar',dimensionGuid:dim?.outputGuid??null,measureGuids:measure?[measure.outputGuid]:[],showLegend:true,showValues:false};if(this.pivotMeasures.length)this.usePivot(c);this.charts.push(c);this.selected=c.guid;this.changed();}
    remove(){if(!this.canEdit||!this.current)return;this.charts=this.charts.filter(c=>c.guid!==this.selected);this.selected=this.charts[0]?.guid??'';this.changed();}
    private usePivot(c:ChartDefinition){
        const first=this.pivotMeasures[0];if(!first)return;
        c.pivotMeasureGuid=first.measureGuid;c.pivotTranspose=false;c.dimensionGuid=null;c.measureGuids=[];
        if(!pivotChartKinds.includes(c.type))c.type='bar';
    }
    changeSource(pivot:boolean){const c=this.current;if(!c||!this.canEdit)return;
        if(pivot){if(!this.pivotMeasures.length)return;this.usePivot(c);}
        else{delete c.pivotMeasureGuid;delete c.pivotTranspose;
            const dim=this.columns.find(x=>!x.isNumeric)??this.columns[0];c.dimensionGuid=c.type==='kpi'?null:dim?.outputGuid??null;
            const measure=this.columns.find(x=>x.isNumeric&&x.outputGuid!==c.dimensionGuid);c.measureGuids=measure?[measure.outputGuid]:[];
        }
        this.changed();
    }
    changePivotMeasure(id:string){const c=this.current;if(!c||!this.canEdit||!this.pivotMeasures.some(m=>m.measureGuid===id))return;c.pivotMeasureGuid=id;this.changed();}
    changeType(kind:ChartKind){const c=this.current;if(!c||this.isPivotChart&&!pivotChartKinds.includes(kind))return;normalizeChart(c,kind);if(!this.isPivotChart&&kind!=='kpi'&&!c.dimensionGuid)c.dimensionGuid=this.columns.find(x=>!c.measureGuids.includes(x.outputGuid))?.outputGuid??null;this.changed();}
    dimension(id:string|null){const c=this.current;if(!c)return;c.dimensionGuid=id||null;c.measureGuids=c.measureGuids.filter(x=>x!==id);this.changed();}
    toggle(id:string,checked:boolean){const c=this.current;if(!c)return;if(checked){if(this.single)c.measureGuids=[id];else if(c.measureGuids.length<8&&!c.measureGuids.includes(id))c.measureGuids.push(id);}else c.measureGuids=c.measureGuids.filter(x=>x!==id);this.changed();}
    reset(){this.charts=structuredClone(this.baseline);this.selected=this.charts[0]?.guid??'';this.changed();this.error='';}
    run(){const c=this.current;if(!c||!this.canPreview)return;this.clearPreview();this.previewLoading=true;this.request=this.api.preview(this.reportGuid,structuredClone(c),structuredClone(this.filters)).subscribe({next:v=>{this.preview=v;this.previewLoading=false;},error:e=>{this.previewError='اجرای پیش‌نمایش نمودار ناموفق بود.';this.previewLoading=false;}});}
    async save(){if(!this.canEdit||!this.valid||!this.dirty)return;this.saving=true;this.error='';try{this.accept(await firstValueFrom(this.api.save(this.reportGuid,this.revision,structuredClone(this.charts))));this.message='تنظیمات نمودارها ذخیره شد.';}catch(e:any){this.error='ذخیره ناموفق بود؛ تغییرات حفظ شدند.';}finally{this.saving=false;}}
}
