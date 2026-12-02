import { IUserRoleGetCurrentUserRolesDTO } from './../../../../Services/api-client';
import { FormsModule } from '@angular/forms';
import { DragDropModule } from 'primeng/dragdrop';
import { PanelModule } from 'primeng/panel';
import { ScrollPanelModule } from 'primeng/scrollpanel';
import { StepperModule } from 'primeng/stepper';
import { TableClient, TableFindAllDTO, SqlDatabaseClient, SqlDatabaseFindAllDTO, ReportClient, ReportTableClient, ReportTableFindByReportDTO, ReportFieldClient, ReportFieldUpdateIsActiveCommand, ReportFieldUpdateAllIsActiveCommand, TableRelationClient, ReportCreateFromDesignerCommand, TableRelationGetRelationsDTO, ReportTableInsertRelationsCommand } from './../../../../Services/Report-client';
import { SplitterModule } from 'primeng/splitter';
import { NgClass, NgFor, NgIf } from '@angular/common';
import { AccordionModule } from 'primeng/accordion';
import { Component, EventEmitter, Input, input, Output } from '@angular/core';
import { QueryBuilderComponent } from "../query-builder/query-builder.component";
import { DialogModule } from 'primeng/dialog';
import { InputStringComponent } from "../../../../Shared/Components/input-string/input-string.component";
import { CheckboxComponent } from "../../../../Shared/Components/checkbox/checkbox.component";
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { DesignerSourcesService } from './designer-sources.service';





@Component({
  selector: 'app-select-tables',
  imports: [SplitterModule, TabsModule, PanelModule, NgClass, NgIf, ButtonModule, DialogModule, FormsModule, AccordionModule, FormsModule, NgFor, ScrollPanelModule, DragDropModule, QueryBuilderComponent, InputStringComponent, CheckboxComponent],
  providers: [TableClient, TableRelationClient, SqlDatabaseClient, ReportClient, ReportTableClient, ReportFieldClient


  ],
  templateUrl: './select-tables.component.html',
  styleUrl: './select-tables.component.scss',
  standalone: true
})
export class SelectTablesComponent {

  ShowPanel = true;
  visible = false;
  SelectPathVisible = false;
  Databases: (SqlDatabaseFindAllDTO & {Tables?: TableFindAllDTO[]; loading?:boolean; error?:string})[] = [];
  activeCatalog = '';
  catalogsLoading = true;
  Query = "";
  sourceError = "";
  fieldError = "";
  tabIndex: any = 0;
  @Input() reportGUID: any;
  @Output() OnCreateReport = new EventEmitter();
  constructor(
    private TableRelationClient: TableRelationClient,
    private TableClient: TableClient,
    private SqlDatabaseClient: SqlDatabaseClient,
    private ReportClient: ReportClient,
    private ReportTableClient: ReportTableClient,
    private ReportFieldClient: ReportFieldClient,
    private designerSources: DesignerSourcesService
  ) {

    this.LoadDatabases();

  }

  ngOnInit(): void {
    if (this.reportGUID != null && this.reportGUID != '') {
      this.RefreshQuery();
    }
  }

  LoadDatabases() {
    this.catalogsLoading = true;
    this.sourceError = '';
    this.SqlDatabaseClient.sqlDatabaseFindAll().subscribe({
      next: data => {
        this.Databases = data ?? [];
        this.activeCatalog = this.Databases[0]?.guid ?? '';
        this.catalogsLoading = false;
        if (this.activeCatalog) this.LoadTables(this.activeCatalog);
      },
      error: () => { this.catalogsLoading = false; this.sourceError = 'دریافت کاتالوگ‌ها ناموفق بود.'; }
    });
  }

  onCatalogChange(value: string | number | string[] | number[] | undefined): void {
    this.activeCatalog = typeof value === 'string' ? value : '';
    if (this.activeCatalog) this.LoadTables(this.activeCatalog);
  }

  LoadTables(catalogGuid: string): void {
    const database = this.Databases.find(d=>d.guid===catalogGuid);
    if (!database || database.loading) return;
    database.loading = true;
    database.error = '';
    database.Tables = undefined;
    this.designerSources.read(catalogGuid).subscribe({
      next: data => { database.Tables = data; database.loading = false; },
      error: () => {
        database.loading = false;
        database.error = 'پاسخ منابع مجاز دریافت نشد یا ساختار آن معتبر نیست.';
      }
    });
  }

  ReportTables: any[] = []
  LoadReportTables() {
    if (this.reportGUID == null || this.reportGUID == '') {
      return
    }
    this.ReportTableClient.reportTableFindByReport(this.reportGUID).subscribe(Data => {
      this.ReportTables = Data
      this.LoadFields(0)
    })
  }
  LoadFields(index: any) {

    if (this.reportGUID == null || this.reportGUID == '' || this.ReportTables == null || this.ReportTables.length == 0) {
      return
    }

    let ReportTable = this.ReportTables[index]
    if (ReportTable == null) {
      return;
    }
    if (ReportTable.Fields != null) {
      return
    }
    this.fieldError = '';
    this.ReportFieldClient.getByTable(this.reportGUID, ReportTable.guid || '00000000-0000-0000-0000-000000000000').subscribe({
      next: Data => { ReportTable.Fields = Data; ReportTable.isActive = Data.length > 0 && Data.every(f=>f.isActive); },
      error: () => { this.fieldError = 'دریافت فیلدهای مجاز گزارش ناموفق بود.'; }
    });
  }

  drop() {
    if (this.dragData != null) {
      if (this.reportGUID == null || this.reportGUID == '') {
        this.visible = true;
      } else {
        this.GetRelations();
      }

    }

  }

  RelationsPath: TableRelationGetRelationsDTO[] = [];
  GetRelations() {
    this.TableRelationClient.tableRelationGetRelations(this.reportGUID, this.dragData!.guid!).subscribe(Data => {
      this.RelationsPath = Data;
      this.SelectPathVisible = true;
    })
  }

  ReportCreateFromDesignerCommand = new ReportCreateFromDesignerCommand();
  createFromDesigner() {
    if (this.dragData != null) {


      this.ReportCreateFromDesignerCommand.childTableGUID = this.dragData.guid;
      this.ReportCreateFromDesignerCommand.reportGUID = this.reportGUID;
      this.ReportClient.createFromDesigner(this.ReportCreateFromDesignerCommand).subscribe(Data => {
        this.reportGUID = Data;
        this.visible = false
        this.OnCreateReport.emit(this.reportGUID)
        this.RefreshQuery();
      });
    }

  }

  reportTableInsertRelations(hash: string) {
    if (this.dragData != null) {

      let sendData = new ReportTableInsertRelationsCommand()
      sendData.reportGUID = this.reportGUID;
      sendData.targetTableGUID = this.dragData.guid;
      sendData.hash = hash;
      this.ReportTableClient.reportTableInsertRelations(sendData).subscribe(Data => {
        this.SelectPathVisible = false
        this.OnCreateReport.emit(this.reportGUID)
        this.RefreshQuery();
      });
    }

  }

  ChangeFieldStatus(Field: any, status: boolean) {

    let _ReportFieldUpdateIsActiveCommand = new ReportFieldUpdateIsActiveCommand();
    _ReportFieldUpdateIsActiveCommand.guid = Field.guid;
    _ReportFieldUpdateIsActiveCommand.isActive = status;
    this.fieldError = '';
    this.ReportFieldClient.updateIsActive(_ReportFieldUpdateIsActiveCommand).subscribe({
      next: () => { Field.isActive = status; },
      error: () => { Field.isActive = !status; this.fieldError = 'تغییر وضعیت فیلد ناموفق بود.'; }
    });

  }
  ChangeReportTableFieldStatus(ReportTable: any, status: boolean) {


    let _ReportFieldUpdateAllIsActiveCommand = new ReportFieldUpdateAllIsActiveCommand();
    _ReportFieldUpdateAllIsActiveCommand.reportGUID = this.reportGUID;
    _ReportFieldUpdateAllIsActiveCommand.reportTableGUID = ReportTable.guid || '00000000-0000-0000-0000-000000000000';
    _ReportFieldUpdateAllIsActiveCommand.isActive = status
    this.fieldError = '';
    this.ReportFieldClient.updateAllIsActive(_ReportFieldUpdateAllIsActiveCommand).subscribe({
      next: () => { ReportTable.isActive = status; ReportTable.Fields.forEach((element: any) => { element.isActive = status; }); },
      error: () => { ReportTable.isActive = !status; this.fieldError = 'تغییر گروهی وضعیت فیلدها ناموفق بود.'; }
    });

  }


  dragData: TableFindAllDTO | null;
  DragStart = false;
  dragStart(TableFindAllDTO: TableFindAllDTO) {
    this.dragData = TableFindAllDTO;
    this.DragStart = true;
  }
  dragEnd() {
    this.DragStart = false;
  }


  onDragEnter() {

  }

  onDragLeave() {

  }

  onDrop() {

  }


  RefreshQuery() {
    if (this.reportGUID == null || this.reportGUID == '') {
      return
    }
    this.ShowPanel = false;
    this.LoadReportTables();
    setTimeout(() => {
      this.ShowPanel = true;
    }, 500);
  }

  GetQuery(Index: any) {
    if (Index == 1) {
      this.Query = '';
      this.ReportClient.getQuery(this.reportGUID).subscribe(Data => {
        this.Query = Data.query!;
        this.visible = false;
      })
    }

  }
}


