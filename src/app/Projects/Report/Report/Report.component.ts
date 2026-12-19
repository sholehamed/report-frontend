
import {Component,OnInit,ViewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router,RouterLink} from '@angular/router';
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
export class ReportComponent implements OnInit {
    readonly libraryParams={includeIndependent:true};
    @ViewChild(BaseComponent) BaseComponent: BaseComponent;
    TableConfig: TableConfig[] = [];
    constructor(private ReportClient:ReportClient,public r:ActivatedRoute
        ,private ConfirmationService:ConfirmationService,private MessageService:MessageService,private router:Router
) {
        this.setTableConfig();
    }
    ngOnInit(){
        // Preserve bookmarks from the former separate workspace without keeping a second list.
        const params=this.r.snapshot.queryParamMap;
        if(params.get('kind')!=='analytics')return;
        const guid=params.get('report');
        if(guid)void this.router.navigate(['/Report/CreateReport',guid],{queryParams:{kind:'independent'},replaceUrl:true});
        else if(params.get('create')==='1')void this.router.navigate(['/Report/CreateReport'],{replaceUrl:true});
        else void this.router.navigate(['/Report/Reports'],{replaceUrl:true});
    }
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


