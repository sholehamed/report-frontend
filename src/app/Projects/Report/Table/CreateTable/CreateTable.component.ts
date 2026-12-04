import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';


import {MessageService} from 'primeng/api';
import {AfterViewInit, Component, Input, OnInit} from '@angular/core';
import {InputTextModule} from 'primeng/inputtext';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router} from '@angular/router';
import {InputStringComponent} from '../../../../Shared/Components/input-string/input-string.component';
import {CreateTableCommand,TableClient,UpdateTableCommand,ReportCategoryClient,ReportCategoryFindAllDTO} from '../../../../Services/Report-client';
import {StaticFunctions} from '../../../../Shared/Services/StaticFunctions';
import {Location} from '@angular/common';
import {Observable} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {SourceMetadataService, SqlSourceInfo} from '../source-metadata.service';
import {ColumnDraft, buildColumnDraft, selectedPayload} from '../source-field-draft';
import {FilterMode,filterMode,filterEnabled,eligibleColumns,validSystemFilters,systemFilterPayload} from '../source-system-filters';


@Component({
    selector: 'CreateTable',
    imports: [DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,DropdownComponent,InputStringComponent,InputTextModule],
    providers:[TableClient,ReportCategoryClient],
    templateUrl: './CreateTable.component.html',
    styleUrl: './CreateTable.component.scss',
    standalone:true
})
export class CreateTableComponent implements AfterViewInit, OnInit {
    @Input() SqlDatabaseGUID:string
    CreateTableCommand:CreateTableCommand=new CreateTableCommand();
    ChangePage: boolean = false;
    sourceInfo?: SqlSourceInfo;
    categories: ReportCategoryFindAllDTO[] = [];
    categoryLoading = true;
    categoryError = '';
    columns: ColumnDraft[] = [];
    columnSearch = '';
    saving = false;
    saveError = '';
    private tableGuid?: string;
    get visibleColumns(): ColumnDraft[] {
        const q=this.columnSearch.trim().toLowerCase();
        return this.columns.filter(c=>!q || [c.columnName,c.label,c.dataType].some(s=>s.toLowerCase().includes(q)));
    }
    get selectedCount(): number { return this.columns.filter(c=>c.selected).length; }
    get softMode(){return filterMode(this.CreateTableCommand.enableSoftDeleteFilter);}
    get orgMode(){return filterMode(this.CreateTableCommand.enableOrgLocationFilter);}
    get softColumns(){return eligibleColumns(this.sourceInfo,'bit');}
    get orgColumns(){return eligibleColumns(this.sourceInfo,'uniqueidentifier');}
    get validPolicies(){return validSystemFilters(this.sourceInfo,this.CreateTableCommand);}
    changeSoftMode(mode:FilterMode){
        const c=this.CreateTableCommand;c.enableSoftDeleteFilter=filterEnabled(mode);
        c.softDeleteColumn=mode==='column'?(this.softColumns.find(x=>x.columnName===this.sourceInfo?.softDeleteColumnName)?.columnName??this.softColumns[0]?.columnName??null):null;
    }
    changeOrgMode(mode:FilterMode){
        const c=this.CreateTableCommand;c.enableOrgLocationFilter=filterEnabled(mode);
        c.orgLocationColumn=mode==='column'?(this.orgColumns.find(x=>x.columnName===this.sourceInfo?.orgColumnName)?.columnName??this.orgColumns[0]?.columnName??null):null;
    }
    get canSave(): boolean {
        const c=this.CreateTableCommand;
        return this.verifiedSource && !this.inspecting && !this.saving && !this.categoryLoading
            && this.categories.some(cat=>!!cat.guid && cat.guid===c.categoryGUID)
            && !!c.name?.trim() && !!c.enName?.trim() && !!c.schema?.trim()
            && (this.sourceInfo?.objectType !== 'Table' || !!c.keyName?.trim())
            && this.validPolicies && this.columns.every(row=>!row.selected || (!!row.label.trim() && row.label.trim().length<=256));
    }
    selectVisible(selected:boolean): void {
        for (const row of this.visibleColumns) if (!row.registered) row.selected=selected;
    }
    ngOnInit(): void { this.loadCategories(); }
    loadCategories(): void {
        this.categoryLoading=true; this.categoryError='';
        this.categoryClient.reportCategoryFindAll().subscribe({
            next: rows=>{this.categories=rows.filter(r=>!!r.guid);this.categoryLoading=false;},
            error:()=>{this.categoryLoading=false;this.categoryError='دریافت دسته‌بندی‌ها ناموفق بود.';}
        });
    }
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
        private Router: Router, private sourceMetadata: SourceMetadataService, private categoryClient:ReportCategoryClient) {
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
            this.tableGuid = guid;
            this.CreateTableCommand = Data;
            this.inspect();
        })
    }

    inspect(): void {
        if (!this.canInspect) return;
        const version = ++this.inspectionVersion;
        const identity = this.sourceIdentity;
        const c = this.CreateTableCommand;
        const previous = this.inspectedIdentity === identity ? this.columns : [];
        this.inspecting = true; this.inspectionError = ''; this.sourceInfo = undefined;
        this.sourceMetadata.inspect(c.sqlDatabaseGUID!,c.schema!,c.enName!,this.tableGuid).subscribe({
            next: info => {
                if (version !== this.inspectionVersion) return;
                this.inspecting = false;
                if (identity !== this.sourceIdentity) return;
                this.sourceInfo = info; this.inspectedIdentity = identity;
                this.columns = buildColumnDraft(info,previous);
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

    Insert() { this.save(false); }
    Update() { this.save(true); }
    private save(update:boolean):void {
        if (!this.canSave) return;
        const c=this.CreateTableCommand;
        const data = {sqlDatabaseGUID:c.sqlDatabaseGUID,name:c.name?.trim(),enName:c.enName,
            schema:c.schema,keyName:c.keyName ?? '',categoryGUID:c.categoryGUID,fields:selectedPayload(this.columns),...systemFilterPayload(c)};
        this.saving=true; this.saveError='';
        const request: Observable<unknown> = update
            ? this.TableClient.updateTable(new UpdateTableCommand({...data,guid:this.tableGuid,updateSystemFilters:true}))
            : this.TableClient.createTable(new CreateTableCommand(data));
        // Both generated methods use the same HTTP boundary; save all metadata once.
        request.subscribe({
            next:()=>{this.saving=false;StaticFunctions.ShowSuccess(this.MessageService);this.Back();},
            error:()=>{this.saving=false;this.saveError='ذخیره منبع و فیلدها ناموفق بود. اطلاعات واردشده حفظ شده است.';}
        });
    }

   Back() {this._loc.back()}
}


