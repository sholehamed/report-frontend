import {Component,OnInit,ViewChild} from '@angular/core';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {Location} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom} from 'rxjs';
import {ButtonModule} from 'primeng/button';
import {LayoutService} from '../../../Shared/layout/service/layout.service';
import {SelectTablesComponent} from './select-tables/select-tables.component';
import {FilterDesignerComponent} from './filters/filter-designer.component';
import {OutputDesignComponent} from './output-design/output-design.component';
import {ChartDesignerComponent} from './charts/chart-designer.component';
import {ReportViewerComponent} from './report-viewer/report-viewer.component';
import {SemanticItem} from './query-designer/semantic-source.service';
import {ReportClient,UpdateReportCommand} from '../../../Services/Report-client';

@Component({selector:'app-create-report',standalone:true,imports:[PanelModule,DialogModule,InputTextModule,FormsModule,ButtonModule,RouterLink,SelectTablesComponent,FilterDesignerComponent,OutputDesignComponent,ChartDesignerComponent,ReportViewerComponent],
providers:[ReportClient],templateUrl:'./create-report.component.html',styleUrl:'./create-report.component.scss'})
export class CreateReportComponent implements OnInit {
    ReportGUID:string|null=null;
    reportName='';
    renameVisible=false;renameSaving=false;renameDraft='';renameError='';
    get workspaceBusy(){return this.sourceBusy||this.outputDirty||this.chartDirty||this.filterDirty||this.renameVisible||this.renameSaving;}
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
    @ViewChild(OutputDesignComponent) outputDesigner?:OutputDesignComponent;
    sourceBusy=false;
    browserOpen=true;
    manualSource:SemanticItem|null=null;
    sourcesChanged(){void this.outputDesigner?.load();}
    outputDirty=false;
    chartDirty=false;
    filterDirty=false;
    message='';
    readonly tabs=[
        {title:'طراحی گزارش',hint:'منابع، ارتباط‌ها و محاسبات',icon:'pi pi-sitemap'},
        {title:'شرط‌ها',hint:'فیلترهای گزارش',icon:'pi pi-filter'},
        {title:'نمودارها',hint:'طراحی نمایش تصویری',icon:'pi pi-chart-pie'},
        {title:'پیش‌نمایش',hint:'مشاهده خروجی واقعی',icon:'pi pi-chart-bar'}
    ];
    constructor(layout:LayoutService,private route:ActivatedRoute,private location:Location,private report:ReportClient){layout.closeMenuIfOpen();}
    ngOnInit(){
        this.ReportGUID=this.route.snapshot.paramMap.get('ReportGUID');
        if(this.ReportGUID)this.report.getReportById(this.ReportGUID).subscribe({next:r=>this.reportName=r.name??'',error:()=>this.message='عنوان گزارش دریافت نشد.'});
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
        this.message='';this.manualSource=null;this.tab=index;
    }
}
