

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
import {SourceMetadataService, SqlSourceInfo} from '../source-metadata.service';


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
    sourceInfo?: SqlSourceInfo;
    inspecting = false;
    inspectionError = "";
    private inspectionVersion = 0;
    private inspectedIdentity = "";
    get sourceIdentity(): string { const c=this.CreateTableCommand; return JSON.stringify([c.sqlDatabaseGUID,c.schema,c.enName]); }
    get verifiedSource(): boolean { return !!this.sourceInfo && this.inspectedIdentity === this.sourceIdentity; }
    get canInspect(): boolean { const c=this.CreateTableCommand; return !!(c.sqlDatabaseGUID && c.schema?.trim() && c.enName?.trim()); }
    constructor(private TableClient:TableClient,private _loc:Location,
        private MessageService: MessageService,
        private ActivatedRoute: ActivatedRoute,
        private Router: Router, private sourceMetadata: SourceMetadataService) {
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
        if (!this.ChangePage && !this.CreateTableCommand.sqlDatabaseGUID) this.CreateTableCommand.sqlDatabaseGUID=this.SqlDatabaseGUID;
    }
    LoadData(guid: string) {
        this.TableClient.getTableById(guid).subscribe(Data => {
            this.CreateTableCommand = Data;
            this.inspect();
        })
    }

    inspect(): void {
        if (!this.canInspect) return;
        const version = ++this.inspectionVersion;
        const identity = this.sourceIdentity;
        const c = this.CreateTableCommand;
        this.inspecting = true; this.inspectionError = ''; this.sourceInfo = undefined;
        this.sourceMetadata.inspect(c.sqlDatabaseGUID!,c.schema!,c.enName!).subscribe({
            next: info => {
                if (version !== this.inspectionVersion) return;
                this.inspecting = false;
                if (identity !== this.sourceIdentity) return;
                this.sourceInfo = info; this.inspectedIdentity = identity;
                const keys = info.columns.filter(col=>col.isPrimaryKey);
                if (!c.keyName && keys.length === 1) c.keyName = keys[0].columnName;
                if (info.objectType === 'View' && !c.keyName) c.keyName = '';
            },
            error: () => {
                if (version !== this.inspectionVersion) return;
                this.inspecting = false;
                if (identity === this.sourceIdentity) this.inspectionError = 'منبع یافت نشد یا دسترسی خواندن متادیتای آن وجود ندارد.';
            }
        });
    }

    Insert() {
        if (!this.verifiedSource) return;
        this.CreateTableCommand.keyName ??= '';
        this.TableClient.createTable(this.CreateTableCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }
    Update() {
        if (!this.verifiedSource) return;
        this.CreateTableCommand.keyName ??= '';
        this.TableClient.updateTable(this.CreateTableCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }

   Back() {this._loc.back()}
}


