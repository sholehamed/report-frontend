import { AfterViewInit, Component, ViewChild } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService, MessageService } from 'primeng/api';
import { BaseComponent, TableConfig } from '../../../Shared/base/base.component';
import { TableClient } from '../../../Services/Report-client';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
import { NgIf } from '@angular/common';
@Component({
    selector: 'app-Table',
    imports: [BaseComponent,NgIf, ButtonModule, RouterLink, TooltipModule],
    providers: [TableClient],
    templateUrl: './Table.component.html',
    styleUrl: './Table.component.scss',
    standalone: true
})
export class TableComponent implements AfterViewInit {
    @ViewChild(BaseComponent) BaseComponent: BaseComponent;
    TableConfig: TableConfig[] = [];
    Params: any ;
    constructor(
        private TableClient: TableClient,
        private r: ActivatedRoute,
        private ConfirmationService: ConfirmationService,
        private MessageService: MessageService
    ) {

    }
    ngAfterViewInit(): void {
        this.r.paramMap.subscribe((x) => {
            debugger;
            this.Params ={SqlDatabaseGUID: x.get('SqlDatabaseGUID')};
            this.setTableConfig();

        });
    }
    setTableConfig() {
        this.TableConfig = [
            // {Name:'sqlDatabaseFaName',PersianName:'دیتا بیس',FilterTypeBy:'',FilterType:1},
            { Name: 'name', PersianName: 'عنوان فارسی', FilterTypeBy: '', FilterType: 1 },
            { Name: 'enName', PersianName: 'عنوان اصلی', FilterTypeBy: '', FilterType: 1 },
            { Name: 'keyName', PersianName: 'عنوان کلید', FilterTypeBy: '', FilterType: 1 },
            { Name: 'schema', PersianName: 'اسکیما', FilterTypeBy: '', FilterType: 1 },

            { Name: '', PersianName: 'عملیات', FilterTypeBy: '', FilterType: 0 }
        ].map((item) => ({
            ...new TableConfig(),
            ...item
        }));
    }

    Delete(item: any) {
        StaticFunctions.confirm(
            this.ConfirmationService,
            () => {
                this.TableClient.deleteTable(item.guid).subscribe((Data) => {
                    StaticFunctions.ShowSuccess(this.MessageService);
                    this.BaseComponent.LoadData();
                });
            },
            () => {}
        );
    }
}
