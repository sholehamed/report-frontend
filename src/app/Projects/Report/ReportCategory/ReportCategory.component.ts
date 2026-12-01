import {Component} from '@angular/core';
import {RouterLink} from '@angular/router';
import {ButtonModule} from 'primeng/button';
import {TooltipModule} from 'primeng/tooltip';
import {BaseComponent,TableConfig} from '../../../Shared/base/base.component';

@Component({
    selector:'app-report-category',standalone:true,
    imports:[BaseComponent,RouterLink,ButtonModule,TooltipModule],
    templateUrl:'./ReportCategory.component.html'
})
export class ReportCategoryComponent {
    readonly tableConfig:TableConfig[] = [
        {Name:'title',PersianName:'عنوان دسته‌بندی',FilterTypeBy:'',FilterType:1},
        {Name:'parentTitle',PersianName:'دسته‌بندی والد',FilterTypeBy:'Parent.Title',FilterType:1},
        {Name:'sortOrder',PersianName:'ترتیب نمایش',FilterTypeBy:'',FilterType:2},
        {Name:'',PersianName:'عملیات',FilterTypeBy:'',FilterType:0}
    ].map(x=>({...new TableConfig(),...x}));
}
