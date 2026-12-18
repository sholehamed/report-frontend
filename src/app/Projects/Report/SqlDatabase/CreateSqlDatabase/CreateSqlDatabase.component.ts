

import {MessageService} from 'primeng/api';
import {Component} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router} from '@angular/router';
import {InputStringComponent} from '../../../../Shared/Components/input-string/input-string.component';
import {CreateSqlDatabaseCommand,SqlDatabaseClient} from '../../../../Services/Report-client';
import {StaticFunctions} from '../../../../Shared/Services/StaticFunctions';
import {Location} from '@angular/common';
import {CatalogConnectionComponent} from './catalog-connection.component';
import {reportUiFeatures} from '../../../../../environments/report-ui-features';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';


@Component({
    selector: 'CreateSqlDatabase',
    imports: [PanelModule,FormsModule,ButtonModule,InputStringComponent,CatalogConnectionComponent],
    providers:[SqlDatabaseClient],
    templateUrl: './CreateSqlDatabase.component.html',
    styleUrl: './CreateSqlDatabase.component.scss',
    standalone:true
})
export class CreateSqlDatabaseComponent {
    CreateSqlDatabaseCommand:CreateSqlDatabaseCommand=new CreateSqlDatabaseCommand();
    ChangePage: boolean = false;
    connectionCatalogGuid: string|null=null;
    readonly catalogConnectionsEnabled=reportUiFeatures.catalogConnectionsEnabled;
    constructor(private SqlDatabaseClient:SqlDatabaseClient,private _loc:Location,
        private MessageService: MessageService,
        private ActivatedRoute: ActivatedRoute,
        private Router: Router) {
        var r=StaticFunctions.GetFormUrl();
        if (StaticFunctions.GetFormUrl()=='/Report/Databases/Change/:SqlDatabaseGUID') {
            this.ChangePage = true;
            this.ActivatedRoute.paramMap.subscribe(params => {
                let guid = params.get('SqlDatabaseGUID') || '';
                this.LoadData(guid)
            });
        }
    }
    LoadData(guid: string) {
        this.SqlDatabaseClient.getSqlDatabaseById(guid).subscribe(Data => {
            this.CreateSqlDatabaseCommand = Data;
            this.connectionCatalogGuid=guid;
        })
    }

    Insert() {
        this.SqlDatabaseClient.createSqlDatabase(this.CreateSqlDatabaseCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }
    Update() {
        this.SqlDatabaseClient.updateSqlDatabase(this.CreateSqlDatabaseCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }

   Back() {this._loc.back()}
}


