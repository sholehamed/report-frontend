import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {Subscription} from 'rxjs';
import {WidgetViewerComponent} from '../charts/widget-viewer.component';
import {RuntimeFilterPanelComponent} from '../filters/runtime-filter-panel.component';
import {RuntimeValue} from '../filters/report-filter.service';
import {ReportExportService,ExportFormat,attachmentName,safeName,saveBlob,exportError} from '../export/report-export.service';
import {renderReportPdf} from '../export/report-pdf';
import {LegacyPivotComponent} from './legacy-pivot.component';
import {ReportPreviewService,ReportPreview,displayValue} from './report-preview.service';

@Component({selector:'app-report-viewer',standalone:true,imports:[DropdownComponent,PanelModule,FormsModule,ButtonModule,WidgetViewerComponent,RuntimeFilterPanelComponent,LegacyPivotComponent],templateUrl:'./report-viewer.component.html',styleUrl:'./report-viewer.component.scss'})
export class ReportViewerComponent implements OnChanges,OnDestroy {
    @Input() reportGUID:string|null=null;
    @Input() reportId:string|null=null;
    @Input() showCharts=true;
    @Input() showExports=true;
    @Input() allowPivotSave=false;
    exporting:ExportFormat|null=null;
    exportMessage='';
    private exportPending?:Subscription;
    private exportAbort?:AbortController;
    private exportVersion=0;
    cancelExport(){this.exportVersion++;this.exportPending?.unsubscribe();this.exportAbort?.abort();this.exporting=null;this.exportMessage='';}
    download(format:ExportFormat){
        const id=this.effectiveId;if(!id||this.exporting||this.loading||!this.result)return;
        const filters=structuredClone(this.appliedFilters),version=++this.exportVersion;
        this.exporting=format;this.exportMessage='';const abort=new AbortController();this.exportAbort=abort;
        const finish=(blob:Blob,name:string)=>{if(version!==this.exportVersion)return;saveBlob(blob,name);this.exporting=null;this.exportMessage='فایل خروجی آماده شد.';};
        const fail=async(e:unknown)=>{const message=e instanceof Error?e.message:'دریافت فایل ناموفق بود. حجم داده، فیلترها و دسترسی گزارش را بررسی کنید.';if(version!==this.exportVersion)return;this.exporting=null;this.exportMessage=message;};
        if(format==='pdf')this.exportPending=this.exports.pdf(id,filters).subscribe({next:data=>{void renderReportPdf(data,abort.signal).then(blob=>finish(blob,safeName(data.title,'pdf'))).catch(fail);},error:fail});
        else this.exportPending=this.exports.file(id,format,filters).subscribe({next:r=>{try{if(!r.body?.size)throw new Error('فایل خروجی خالی است.');const mime=r.body.type.toLowerCase();if(format==='xlsx'&&!mime.includes('spreadsheetml')||format==='csv'&&!mime.includes('csv'))throw new Error('نوع فایل دریافتی معتبر نیست.');finish(r.body,attachmentName(r.headers.get('Content-Disposition'),'report-'+id,format));}catch(e){void fail(e);}},error:fail});
    }
    chartRefresh=0;
    appliedFilters:RuntimeValue[]=[];
    applyFilters(values:RuntimeValue[]){this.cancelExport();this.appliedFilters=structuredClone(values);this.page=1;this.refresh();}
    get effectiveId(){return this.reportId??this.reportGUID;}
    refresh(){this.chartRefresh++;this.load();}
    result:ReportPreview|null=null;
    loading=false;error='';page=1;pageSize=25;
    readonly display=displayValue;
    private pending?:Subscription;
    constructor(private api:ReportPreviewService,private exports:ReportExportService){}
    ngOnChanges(changes:SimpleChanges){if(changes['reportGUID']||changes['reportId']){this.cancelExport();this.result=null;this.page=1;this.appliedFilters=[];this.load();}}
    ngOnDestroy(){this.pending?.unsubscribe();this.cancelExport();}
    load(){
        this.pending?.unsubscribe();
        this.result=null;this.error='';
        if(!this.effectiveId){this.loading=false;return;}
        this.loading=true;
        this.pending=this.api.read(this.effectiveId,this.page,this.pageSize,this.appliedFilters).subscribe({
            next:data=>{
                if(!Array.isArray(data?.columns)||!Array.isArray(data?.data)){this.loading=false;this.error='ساختار پاسخ گزارش معتبر نیست.';return;}
                if(data.totalPages>0&&this.page>data.totalPages){this.page=data.totalPages;this.load();return;}
                this.result=data;this.loading=false;
            },
            error:e=>{this.loading=false;this.error='اجرای گزارش ناموفق بود. تنظیمات و دسترسی ستون‌ها را بررسی کنید.';}
        });
    }
    changePage(delta:number){const next=this.page+delta;if(this.loading||next<1||next>(this.result?.totalPages??0))return;this.page=next;this.load();}
    changeSize(size:number){this.pageSize=Number(size);this.page=1;this.load();}
    get first(){return this.result?.data.length?(this.page-1)*this.pageSize+1:0;}
    get last(){return this.result?.data.length?this.first+this.result.data.length-1:0;}
}
