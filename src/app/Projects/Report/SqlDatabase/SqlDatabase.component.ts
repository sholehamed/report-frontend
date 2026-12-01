
import {AfterViewInit,Component,ViewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {TooltipModule} from 'primeng/tooltip';
import {ConfirmationService,MessageService} from 'primeng/api';
import {BaseComponent,TableConfig} from '../../../Shared/base/base.component';
import {SqlDatabaseClient} from '../../../Services/Report-client';
import {StaticFunctions} from '../../../Shared/Services/StaticFunctions';
@Component({
    selector: 'app-SqlDatabase',
    imports: [BaseComponent,ButtonModule,RouterLink,TooltipModule],
    providers:[SqlDatabaseClient],
    templateUrl: './SqlDatabase.component.html',
    styleUrl: './SqlDatabase.component.scss',
    standalone:true
})
export class SqlDatabaseComponent implements AfterViewInit {
    @ViewChild(BaseComponent) BaseComponent: BaseComponent;
    TableConfig: TableConfig[] = [];
    Params:any={}
    constructor(private SqlDatabaseClient:SqlDatabaseClient,private r:ActivatedRoute
        ,private ConfirmationService:ConfirmationService,private MessageService:MessageService
) {
        this.setTableConfig();
    }
ngAfterViewInit(): void {
        this.r.paramMap.subscribe(x=>{
            debugger
            this.Params['GUID']=x.get('GUID')
            this.setTableConfig();
            this.BaseComponent.Params=this.Params
            this.BaseComponent.LoadData()
        })    }
    setTableConfig() {
        this.TableConfig = [
    {Name:'faName',PersianName:'عنوان فارسی',FilterTypeBy:'',FilterType:1},
    {Name:'enName',PersianName:'عنوان اصلی',FilterTypeBy:'',FilterType:1},

            { Name: '', PersianName: 'عملیات', FilterTypeBy: '', FilterType: 0 },

        ].map(item => ({
            ...new TableConfig(),
            ...item
        }))
    }

    Delete(item: any) {

        StaticFunctions.confirm(this.ConfirmationService, () => {
            this.SqlDatabaseClient.deleteSqlDatabase(item.guid).subscribe(Data => {
                StaticFunctions.ShowSuccess(this.MessageService)
                this.BaseComponent.LoadData()
            })
        }, () => { })

    }

}


