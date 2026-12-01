
import {AfterViewInit,Component,ViewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {TooltipModule} from 'primeng/tooltip';
import {ConfirmationService,MessageService} from 'primeng/api';
import {BaseComponent,TableConfig} from '../../../Shared/base/base.component';
import {ReportClient} from '../../../Services/Report-client';
import {StaticFunctions} from '../../../Shared/Services/StaticFunctions';
@Component({
    selector: 'app-Report',
    imports: [BaseComponent,ButtonModule,RouterLink,TooltipModule],
    providers:[ReportClient],
    templateUrl: './Report.component.html',
    styleUrl: './Report.component.scss',
    standalone:true
})
export class ReportComponent  {
    @ViewChild(BaseComponent) BaseComponent: BaseComponent;
    TableConfig: TableConfig[] = [];
    Params:any={}
    constructor(private ReportClient:ReportClient,private r:ActivatedRoute
        ,private ConfirmationService:ConfirmationService,private MessageService:MessageService
) {
        this.setTableConfig();
    }
ngAfterViewInit(): void {
        this.r.paramMap.subscribe(x=>{
            debugger
            this.Params['']=x.get('')
            this.setTableConfig();
            this.BaseComponent.Params=this.Params
            this.BaseComponent.LoadData()
        })    }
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

        StaticFunctions.confirm(this.ConfirmationService, () => {
            this.ReportClient.deleteReport(item.guid).subscribe(Data => {
                StaticFunctions.ShowSuccess(this.MessageService)
                this.BaseComponent.LoadData()
            })
        }, () => { })

    }

}


