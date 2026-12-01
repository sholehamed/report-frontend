
import {AfterViewInit,Component,ViewChild} from '@angular/core';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,RouterLink} from '@angular/router';
import {TooltipModule} from 'primeng/tooltip';
import {ConfirmationService,MessageService} from 'primeng/api';
import {BaseComponent,TableConfig} from '../../../Shared/base/base.component';
import {FieldClient} from '../../../Services/Report-client';
import {StaticFunctions} from '../../../Shared/Services/StaticFunctions';
import { NgIf } from '@angular/common';
@Component({
    selector: 'app-Field',
    imports: [BaseComponent,ButtonModule,NgIf,RouterLink,TooltipModule],
    providers:[FieldClient],
    templateUrl: './Field.component.html',
    styleUrl: './Field.component.scss',
    standalone:true
})
export class FieldComponent implements AfterViewInit {
    @ViewChild(BaseComponent) BaseComponent: BaseComponent;
    TableConfig: TableConfig[] = [];
    Params:any
    constructor(private FieldClient:FieldClient,private r:ActivatedRoute
        ,private ConfirmationService:ConfirmationService,private MessageService:MessageService
) {
        this.setTableConfig();
    }
ngAfterViewInit(): void {
        this.r.paramMap.subscribe(x=>{

               this.Params ={TableGUID: x.get('TableGUID')};

            this.setTableConfig();

        })    }
    setTableConfig() {
        this.TableConfig = [
    // {Name:'tableName',PersianName:'جدول',FilterTypeBy:'',FilterType:1},
    {Name:'name',PersianName:'عنوان فارسی',FilterTypeBy:'',FilterType:1},
    {Name:'enName',PersianName:'عنوان اصلی',FilterTypeBy:'',FilterType:1},
    {Name:'fieldType',PersianName:'نوع فیلد',FilterTypeBy:'',FilterType:1},

            { Name: '', PersianName: 'عملیات', FilterTypeBy: '', FilterType: 0 },

        ].map(item => ({
            ...new TableConfig(),
            ...item
        }))
    }

    Delete(item: any) {

        StaticFunctions.confirm(this.ConfirmationService, () => {
            this.FieldClient.deleteField(item.guid).subscribe(Data => {
                StaticFunctions.ShowSuccess(this.MessageService)
                this.BaseComponent.LoadData()
            })
        }, () => { })

    }

}


