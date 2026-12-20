
import {Component,ViewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {TooltipModule} from 'primeng/tooltip';
import {ConfirmationService,MessageService} from 'primeng/api';
import {BaseComponent,TableConfig} from '../../../Shared/base/base.component';
import {ReportClient} from '../../../Services/Report-client';
import {QueryReportsComponent} from './query-reports/query-reports.component';
import {StaticFunctions} from '../../../Shared/Services/StaticFunctions';
@Component({
    selector: 'app-Report',
    imports: [BaseComponent,ButtonModule,RouterLink,TooltipModule,QueryReportsComponent],
    providers:[ReportClient],
    templateUrl: './Report.component.html',
    styleUrl: './Report.component.scss',
    standalone:true
})
export class ReportComponent {
    readonly libraryParams={includeIndependent:true};
    @ViewChild(BaseComponent) BaseComponent: BaseComponent;
    TableConfig: TableConfig[] = [];
    constructor(private ReportClient:ReportClient,public r:ActivatedRoute
        ,private ConfirmationService:ConfirmationService,private MessageService:MessageService
) {
        this.setTableConfig();
    }
    // Keep the established Reports permission/route and legacy analytics links.
    get queryWorkspace(){const kind=this.r.snapshot.queryParamMap.get('kind');return kind==='query'||kind==='analytics';}
    get queryView(){return this.r.snapshot.queryParamMap.get('view')==='1';}
    get savedQueryReportGuid(){return this.r.snapshot.queryParamMap.get('report');}
    setTableConfig() {
        this.TableConfig = [
    {Name:'name',PersianName:'عنوان',FilterTypeBy:'',FilterType:1},

            { Name: '', PersianName: 'عملیات', FilterTypeBy: '', FilterType: 0 },

        ].map(item => ({
            ...new TableConfig(),
            ...item
        }))
    }

    Delete(item: any) {
        if(item?.reportKind==='independent')return;

        StaticFunctions.confirm(this.ConfirmationService, () => {
            this.ReportClient.deleteReport(item.guid).subscribe(Data => {
                StaticFunctions.ShowSuccess(this.MessageService)
                this.BaseComponent?.LoadData()
            })
        }, () => { })

    }

}


