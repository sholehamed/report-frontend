import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {Subscription,switchMap,map} from 'rxjs';
import {RouterLink} from '@angular/router';
import {ParameterDesignerComponent} from '../query-designer/parameter-designer.component';
import {IndependentReportService,IndependentSavedDefinition} from '../query-designer/independent-report.service';
import {CustomQueryAuthorService,CustomQueryAuthorAccess} from '../query-designer/custom-query-author.service';
import type {ParameterInput} from '../query-designer/parameter-profile.service';
import {ChartRendererComponent} from '../charts/chart-renderer.component';
import {WidgetViewerComponent} from '../charts/widget-viewer.component';
import {RuntimeFilterPanelComponent} from '../filters/runtime-filter-panel.component';
import {RuntimeValue} from '../filters/report-filter.service';
import {ReportExportService,ExportFormat,attachmentName,safeName,saveBlob,exportError} from '../export/report-export.service';
import {renderReportPdf} from '../export/report-pdf';
import {LegacyPivotComponent,verifyLegacyPivot} from './legacy-pivot.component';
import {ReportPreviewService,ReportPreview,displayValue} from './report-preview.service';

@Component({selector:'app-report-viewer',standalone:true,imports:[RouterLink,ParameterDesignerComponent,DropdownComponent,PanelModule,FormsModule,ButtonModule,WidgetViewerComponent,RuntimeFilterPanelComponent,LegacyPivotComponent,ChartRendererComponent],templateUrl:'./report-viewer.component.html',styleUrl:'./report-viewer.component.scss'})
export class ReportViewerComponent implements OnChanges,OnDestroy {
    @Input() queryMode=false;
    queryDefinition:IndependentSavedDefinition|null=null;
    queryAccess:CustomQueryAuthorAccess|null=null;
    queryComposite=false;
    queryApplied=false;
    private queryInputs:ParameterInput[]=[];
    private queryRevision:string|null|undefined;
    private definitionPending?:Subscription;
    private loadQueryDefinition(){
        const id=this.effectiveId;
        if(!id||!this.independent||!this.author)return;
        this.loading=true;this.error='';
        this.definitionPending=this.author.access().pipe(switchMap(access=>{
            if(!access?.canUseIndependentReports||!access.canAuthor||access.executionAllowed!==false||!access.canPreview)throw new Error('Access denied');
            this.queryAccess=access;
            return this.independent!.definition(id);
        })).subscribe({
            next:definition=>{
                if(definition?.guid!==id||!Array.isArray(definition.manifest?.datasets)||!definition.manifest.datasets.length){this.loading=false;this.error='تعریف گزارش معتبر نیست.';return;}
                this.queryComposite=definition.manifest.datasets.length!==1||definition.manifest.datasets[0].sourceKind!=='query';
                if(!this.queryComposite&&(!this.queryAccess?.canDesign||!this.queryAccess.canUseIndependentTableLayouts)){this.loading=false;this.error='دسترسی اجرای گزارش در دسترس نیست.';return;}
                this.queryDefinition=definition;this.loading=false;
            },error:()=>{this.loading=false;this.error='دریافت تعریف گزارش ناموفق بود.';}
        });
    }
    applyQueryFilters(values:ParameterInput[]){
        this.cancelExport();this.queryInputs=structuredClone(values);this.queryApplied=true;this.queryRevision=undefined;this.page=1;this.load();
    }
    private loadQuery(){
        if(!this.queryDefinition||!this.queryApplied||!this.independent){this.loading=false;return;}
        const id=this.queryDefinition.guid,inputs=structuredClone(this.queryInputs),page=this.page,size=this.pageSize;
        this.loading=true;
        this.pending=this.independent.layoutOpen(id,inputs).pipe(switchMap(state=>{
            if(state.reportGuid!==id||(this.queryRevision!==undefined&&state.revisionGuid!==this.queryRevision))throw new Error('Report changed');
            return this.independent!.queryPage(id,state.revisionGuid,inputs,page,size).pipe(map(data=>{
                if(data?.reportGuid!==id||data.revisionGuid!==state.revisionGuid||data.page!==page||data.pageSize!==size||
                    !Number.isSafeInteger(data.totalRows)||data.totalRows<0||!Array.isArray(data.headers)||!data.headers.length||
                    data.headers.some(h=>typeof h!=='string')||!Array.isArray(data.rows)||
                    data.rows.length!==Math.max(0,Math.min(size,data.totalRows-(page-1)*size))||
                    data.rows.some(row=>!Array.isArray(row)||row.length!==data.headers.length||row.some(value=>value!==null&&typeof value!=='string')))throw new Error('Invalid query page');
                return data;
            }));
        })).subscribe({next:data=>{
            this.queryRevision=data.revisionGuid;
            const totalPages=Math.ceil(data.totalRows/size);
            if(totalPages>0&&this.page>totalPages){this.page=totalPages;this.load();return;}
            const columns=data.headers.map((persianName,i)=>({name:'c'+i,persianName}));
            this.result={columns,data:data.rows.map(row=>Object.fromEntries(row.map((value,i)=>['c'+i,value]))),
                totalCount:data.totalRows,pageNumber:page,pageSize:size,totalPages};this.loading=false;
        },error:()=>{this.loading=false;this.error='اجرای گزارش ناموفق بود؛ فیلترها، دسترسی‌ها یا نسخه گزارش را بررسی کنید.';}});
    }
    @Input() reportGUID:string|null=null;
    @Input() reportId:string|null=null;
    @Input() showCharts=true;
    @Input() showExports=true;
    @Input() allowPivotSave=false;
    @Output() pivotWorkspaceChange=new EventEmitter<boolean>();
    authorPivot=false;
    pivotEditing=false;
    get isPivot(){return !!this.result?.pivot&&!!this.result?.savedPivot;}
    startPivot(){if(!this.allowPivotSave||this.loading||this.isPivot||!this.result)return;this.cancelExport();this.authorPivot=true;this.pivotWorkspaceChange.emit(true);}
    recoverPivot(){if(!this.allowPivotSave)return;this.cancelExport();this.authorPivot=true;this.pivotWorkspaceChange.emit(true);this.page=1;this.load();}
    cancelPivot(){this.authorPivot=false;this.pivotEditing=false;this.pivotWorkspaceChange.emit(false);this.page=1;this.load();}
    pivotSaved(){this.cancelExport();this.authorPivot=false;this.pivotEditing=false;this.pivotWorkspaceChange.emit(false);this.page=1;this.load();}
    setPivotEditing(editing:boolean){this.pivotEditing=editing;this.pivotWorkspaceChange.emit(editing||this.authorPivot);if(editing)this.cancelExport();}
    exporting:ExportFormat|null=null;
    exportMessage='';
    private exportPending?:Subscription;
    private exportAbort?:AbortController;
    private exportVersion=0;
    cancelExport(){this.exportVersion++;this.exportPending?.unsubscribe();this.exportAbort?.abort();this.exporting=null;this.exportMessage='';}
    download(format:ExportFormat){
        const id=this.effectiveId;if(!id||this.exporting||this.loading||!this.result||this.authorPivot||this.pivotEditing)return;
        const revision=this.isPivot?this.result.pivotRevision:undefined;
        if(this.isPivot&&!revision)return;
        const filters=structuredClone(this.appliedFilters),version=++this.exportVersion;
        this.exporting=format;this.exportMessage='';const abort=new AbortController();this.exportAbort=abort;
        const finish=(blob:Blob,name:string)=>{if(version!==this.exportVersion)return;saveBlob(blob,name);this.exporting=null;this.exportMessage='فایل خروجی آماده شد.';};
        const fail=async(e:unknown)=>{const message=e instanceof Error?e.message:'دریافت فایل ناموفق بود. حجم داده، فیلترها و دسترسی گزارش را بررسی کنید.';if(version!==this.exportVersion)return;this.exporting=null;this.exportMessage=message;};
        if(this.queryMode){
            if(!this.independent||this.queryRevision===undefined){this.exporting=null;return;}
            this.exportPending=this.independent.queryDownload(id,this.queryRevision,format,structuredClone(this.queryInputs)).subscribe({
                next:file=>finish(file.blob,file.name),error:async e=>{const message=(e as {status?:number})?.status===422?'حجم داده از ظرفیت ایمن PDF مرورگر بیشتر است.':await exportError(e);await fail(new Error(message));}
            });return;
        }
        if(format==='pdf')this.exportPending=this.exports.pdf(id,filters,revision).subscribe({next:data=>{void renderReportPdf(data,abort.signal).then(blob=>finish(blob,safeName(data.title,'pdf'))).catch(fail);},error:fail});
        else this.exportPending=this.exports.file(id,format,filters,revision).subscribe({next:r=>{try{if(!r.body?.size)throw new Error('فایل خروجی خالی است.');const mime=r.body.type.toLowerCase();if(format==='xlsx'&&!mime.includes('spreadsheetml')||format==='csv'&&!mime.includes('csv'))throw new Error('نوع فایل دریافتی معتبر نیست.');finish(r.body,attachmentName(r.headers.get('Content-Disposition'),'report-'+id,format));}catch(e){void fail(e);}},error:fail});
    }
    chartRefresh=0;
    @Output() filtersChange=new EventEmitter<RuntimeValue[]>();
    appliedFilters:RuntimeValue[]=[];
    applyFilters(values:RuntimeValue[]){this.cancelExport();this.appliedFilters=structuredClone(values);this.filtersChange.emit(structuredClone(values));this.page=1;this.refresh();}
    get effectiveId(){return this.reportId??this.reportGUID;}
    refresh(){this.chartRefresh++;if(this.queryMode){this.queryRevision=undefined;if(!this.queryDefinition){this.loadQueryDefinition();return;}if(!this.queryApplied)return;}this.load();}
    result:ReportPreview|null=null;
    loading=false;error='';page=1;pageSize=25;
    readonly display=displayValue;
    private pending?:Subscription;
    constructor(private api:ReportPreviewService,private exports:ReportExportService,private independent?:IndependentReportService,private author?:CustomQueryAuthorService){}
    ngOnChanges(changes:SimpleChanges){if(changes['reportGUID']||changes['reportId']||changes['queryMode']){
        this.pending?.unsubscribe();this.definitionPending?.unsubscribe();this.cancelExport();this.result=null;this.page=1;this.authorPivot=false;this.pivotEditing=false;this.appliedFilters=[];
        this.queryDefinition=null;this.queryAccess=null;this.queryComposite=false;this.queryApplied=false;this.queryInputs=[];this.queryRevision=undefined;
        if(this.queryMode){if(this.pageSize===10)this.pageSize=25;this.loadQueryDefinition();}else this.load();
    }}
    ngOnDestroy(){this.pending?.unsubscribe();this.definitionPending?.unsubscribe();this.cancelExport();}
    load(){
        this.pending?.unsubscribe();
        this.result=null;this.error='';
        if(this.queryMode){this.loadQuery();return;}
        const id=this.effectiveId;if(!id){this.loading=false;return;}
        this.loading=true;
        const useSavedPivot=!this.authorPivot;
        this.pivotEditing=false;this.pivotWorkspaceChange.emit(this.authorPivot);
        this.pending=this.api.read(id,this.page,this.pageSize,this.appliedFilters,useSavedPivot).subscribe({
            next:data=>{
                if(!Array.isArray(data?.columns)||!Array.isArray(data?.data)){this.loading=false;this.error='ساختار پاسخ گزارش معتبر نیست.';return;}
                if(useSavedPivot&&(data.pivotConfigured||data.savedPivot||data.pivot)){
                    try{
                        if(!data.savedPivot||!data.pivot||!data.pivotRevision||!/^[0-9a-f]{64}$/i.test(data.pivotRevision)||
                           data.data.length!==0||data.totalCount!==data.pivot.sourceRows)throw new Error('Invalid saved pivot');
                        verifyLegacyPivot(data.pivot,id,data.savedPivot);
                    }catch{this.loading=false;this.error='طرح ذخیره‌شده جدول متقاطع معتبر نیست؛ گزارش را بازخوانی کنید.';return;}
                }
                if(data.totalPages>0&&this.page>data.totalPages){this.page=data.totalPages;this.load();return;}
                this.result=data;this.loading=false;
            },
            error:e=>{this.loading=false;const detail=e?.error?.detail;this.error=detail==='طرح جدول متقاطع در دسترس نیست؛ طرح گزارش را بازبینی کنید.'?detail:'اجرای گزارش ناموفق بود. تنظیمات و دسترسی ستون‌ها را بررسی کنید.';}
        });
    }
    changePage(delta:number){const next=this.page+delta;if(this.loading||next<1||next>(this.result?.totalPages??0))return;this.page=next;this.load();}
    changeSize(size:number){this.pageSize=Number(size);this.page=1;this.load();}
    get first(){return this.result?.data.length?(this.page-1)*this.pageSize+1:0;}
    get last(){return this.result?.data.length?this.first+this.result.data.length-1:0;}
}
