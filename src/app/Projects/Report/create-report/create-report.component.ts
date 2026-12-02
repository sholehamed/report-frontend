import {Component,OnInit} from '@angular/core';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {Location} from '@angular/common';
import {ButtonModule} from 'primeng/button';
import {LayoutService} from '../../../Shared/layout/service/layout.service';
import {SelectTablesComponent} from './select-tables/select-tables.component';
import {ConditionGroupComponent} from './condition-group/condition-group.component';
import {OutputDesignComponent} from './output-design/output-design.component';
import {ReportViewerComponent} from './report-viewer/report-viewer.component';
import {ReportClient} from '../../../Services/Report-client';

@Component({selector:'app-create-report',standalone:true,imports:[ButtonModule,RouterLink,SelectTablesComponent,ConditionGroupComponent,OutputDesignComponent,ReportViewerComponent],
providers:[ReportClient],templateUrl:'./create-report.component.html',styleUrl:'./create-report.component.scss'})
export class CreateReportComponent implements OnInit {
    ReportGUID:string|null=null;
    reportName='';
    tab=0;
    outputDirty=false;
    message='';
    readonly tabs=[
        {title:'منابع داده',hint:'جدول مبنا و ارتباط‌ها',icon:'pi pi-database'},
        {title:'ستون‌ها و محاسبات',hint:'ترتیب، Aggregate و CASE',icon:'pi pi-calculator'},
        {title:'شرط‌ها',hint:'فیلترهای گزارش',icon:'pi pi-filter'},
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
        this.message='گزارش ایجاد شد. منابع دیگر را اضافه کنید یا به تنظیم ستون‌ها بروید.';
    }
    go(index:number){
        if(index===this.tab)return;
        if(index>0&&!this.ReportGUID)return;
        if(this.outputDirty){this.message='ابتدا تغییرات ستون‌ها را ذخیره یا لغو کنید.';return;}
        this.message='';this.tab=index;
    }
}
