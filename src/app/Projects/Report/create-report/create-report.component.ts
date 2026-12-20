import {Component,OnInit,OnDestroy,ViewChild} from '@angular/core';
import {ActivatedRoute,Router,RouterLink,NavigationEnd} from '@angular/router';
import {Location} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom,filter,Subscription} from 'rxjs';
import {ButtonModule} from 'primeng/button';
import {LayoutService} from '../../../Shared/layout/service/layout.service';
import {SelectTablesComponent} from './select-tables/select-tables.component';
import type {RuntimeValue} from './filters/report-filter.service';
import {FilterDesignerComponent} from './filters/filter-designer.component';
import {OutputDesignComponent} from './output-design/output-design.component';
import {ChartDesignerComponent} from './charts/chart-designer.component';
import {ReportViewerComponent} from './report-viewer/report-viewer.component';
import {ReportPrintDesignerComponent} from './export/report-print-designer.component';
import {SemanticItem} from './query-designer/semantic-source.service';
import {ReportClient,UpdateReportCommand} from '../../../Services/Report-client';

@Component({selector:'app-create-report',standalone:true,imports:[PanelModule,DialogModule,InputTextModule,FormsModule,ButtonModule,RouterLink,SelectTablesComponent,FilterDesignerComponent,OutputDesignComponent,ChartDesignerComponent,ReportViewerComponent,ReportPrintDesignerComponent],
providers:[ReportClient],templateUrl:'./create-report.component.html',styleUrl:'./create-report.component.scss'})
export class CreateReportComponent implements OnInit,OnDestroy {
    private routeKey:string|null=null;
    private navigation?:Subscription;
    private titleRequest?:Subscription;
    ReportGUID:string|null=null;
    reportName='';
    renameVisible=false;renameSaving=false;renameDraft='';renameError='';
    get workspaceBusy(){return this.sourceBusy||this.outputDirty||this.chartDirty||this.filterDirty||this.pivotBusy||this.printDirty||this.renameVisible||this.renameSaving;}
    get canRename(){return !!this.ReportGUID&&!this.workspaceBusy;}
    get validRename(){const name=this.renameDraft.trim();return !!name&&name.length<=256&&name!==this.reportName;}
    openRename(){if(!this.canRename)return;this.renameDraft=this.reportName;this.renameError='';this.renameVisible=true;}
    cancelRename(){if(!this.renameSaving){this.renameVisible=false;this.renameError='';}}
    async saveRename(){
      const guid=this.ReportGUID,name=this.renameDraft.trim();if(!guid||!this.renameVisible||!this.validRename||this.renameSaving)return;
      this.renameSaving=true;this.renameError='';
      try{await firstValueFrom(this.report.updateReport(new UpdateReportCommand({guid,name})));if(this.ReportGUID===guid){this.reportName=name;this.renameVisible=false;this.message='عنوان گزارش ذخیره شد.';}}
      catch{this.renameError='ذخیره عنوان گزارش ناموفق بود. دوباره تلاش کنید.';}
      finally{this.renameSaving=false;}
    }
    tab=0;
    previewFilters:RuntimeValue[]=[];
    @ViewChild(OutputDesignComponent) outputDesigner?:OutputDesignComponent;
    sourceBusy=false;
    browserOpen=true;
    manualSource:SemanticItem|null=null;
    sourcesChanged(){void this.outputDesigner?.load();}
    outputDirty=false;
    chartDirty=false;
    pivotBusy=false;
    printDirty=false;
    filterDirty=false;
    message='';
    readonly tabs=[
        {title:'طراحی گزارش',hint:'منابع، ارتباط‌ها و محاسبات',icon:'pi pi-sitemap'},
        {title:'شرط‌ها',hint:'فیلترهای گزارش',icon:'pi pi-filter'},
        {title:'پیش‌نمایش',hint:'مشاهده خروجی و تعریف Pivot',icon:'pi pi-chart-bar'},
        {title:'نمودارها',hint:'طراحی نمایش تصویری خروجی',icon:'pi pi-chart-pie'},
        {title:'قالب خروجی',hint:'طراحی صفحه و چاپ PDF',icon:'pi pi-print'}
    ];
    constructor(layout:LayoutService,private route:ActivatedRoute,private location:Location,private report:ReportClient,private router:Router){layout.closeMenuIfOpen();}
    ngOnInit(){
        this.loadRoute();
        // Angular may reuse CreateReport/:ReportGUID when opening another report.
        this.navigation=this.router.events.pipe(filter(e=>e instanceof NavigationEnd)).subscribe(()=>this.loadRoute());
    }
    ngOnDestroy(){this.navigation?.unsubscribe();this.titleRequest?.unsubscribe();}
    private loadRoute(){
        const id=this.route.snapshot.paramMap.get('ReportGUID');
        if(id&&this.route.snapshot.queryParamMap.get('kind')==='independent'){
            // Keep old links working, but no SQL/analytical authoring inside CreateReport.
            void this.router.navigate(['/Report/Reports'],{queryParams:{kind:'query',report:id},replaceUrl:true});
            return;
        }
        const key='standard:'+(id??'');
        if(this.routeKey===key)return;
        this.routeKey=key;this.titleRequest?.unsubscribe();this.reportName='';this.message='';this.tab=0;this.previewFilters=[];
        this.sourceBusy=false;this.outputDirty=false;this.chartDirty=false;this.filterDirty=false;this.pivotBusy=false;this.printDirty=false;this.manualSource=null;
        this.renameVisible=false;this.renameSaving=false;
        this.ReportGUID=id;
        if(this.ReportGUID){
            const guid=this.ReportGUID;
            this.titleRequest=this.report.getReportById(guid).subscribe({next:r=>{if(this.ReportGUID===guid)this.reportName=r.name??'';},
                error:()=>{if(this.ReportGUID===guid)this.message='عنوان گزارش دریافت نشد.';}});
        }
    }
    created(event:{guid:string;name:string}){
        this.ReportGUID=event.guid;this.reportName=event.name;
        this.location.replaceState('/Report/CreateReport/'+event.guid);
        this.message='گزارش ایجاد شد. منابع و فیلدهای مورد نیاز را انتخاب کنید.';
    }
    go(index:number){
        if(index===this.tab)return;
        if(index>0&&!this.ReportGUID)return;
        if(this.workspaceBusy){this.message='ابتدا تغییرات را ذخیره یا لغو کنید.';return;}
        this.message='';this.manualSource=null;if(index===2)this.previewFilters=[];this.tab=index;
    }
}
