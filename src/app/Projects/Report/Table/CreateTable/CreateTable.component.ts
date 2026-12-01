

import {MessageService} from 'primeng/api';
import {AfterViewInit, Component, Input} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router} from '@angular/router';
import {InputStringComponent} from '../../../../Shared/Components/input-string/input-string.component';
import {CreateTableCommand,TableClient} from '../../../../Services/Report-client';
import {StaticFunctions} from '../../../../Shared/Services/StaticFunctions';
import {Location} from '@angular/common';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';


@Component({
    selector: 'CreateTable',
    imports: [PanelModule,FormsModule,ButtonModule,DropdownComponent,InputStringComponent],
    providers:[TableClient],
    templateUrl: './CreateTable.component.html',
    styleUrl: './CreateTable.component.scss',
    standalone:true
})
export class CreateTableComponent implements AfterViewInit {
    @Input() SqlDatabaseGUID:string
    CreateTableCommand:CreateTableCommand=new CreateTableCommand();
    ChangePage: boolean = false;
    constructor(private TableClient:TableClient,private _loc:Location,
        private MessageService: MessageService,
        private ActivatedRoute: ActivatedRoute,
        private Router: Router) {
            debugger
            this.CreateTableCommand.sqlDatabaseGUID=this.SqlDatabaseGUID
        var r='/Report/Databases/:SqlDatabaseGUID/Tables/Change/:TableGUID'
        if (StaticFunctions.GetFormUrl()?.endsWith(r)) {
            this.ChangePage = true;
            this.ActivatedRoute.paramMap.subscribe(params => {
                let guid = params.get('TableGUID') || '';
                this.LoadData(guid)
            });
        }
    }
    ngAfterViewInit(): void {
        this.CreateTableCommand.sqlDatabaseGUID=this.SqlDatabaseGUID
    }
    LoadData(guid: string) {
        this.TableClient.getTableById(guid).subscribe(Data => {
            this.CreateTableCommand = Data;
        })
    }

    Insert() {
        this.TableClient.createTable(this.CreateTableCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }
    Update() {
        this.TableClient.updateTable(this.CreateTableCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }

   Back() {this._loc.back()}
}


