import { TableConfig, BaseComponent } from './../../../../Shared/base/base.component';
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
import { Component, EventEmitter, Input, input, Output, ViewChild } from '@angular/core';
import { QueryBuilderComponent } from "../query-builder/query-builder.component";
import { DialogModule } from 'primeng/dialog';
import { InputStringComponent } from "../../../../Shared/Components/input-string/input-string.component";
import { CheckboxComponent } from "../../../../Shared/Components/checkbox/checkbox.component";
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { RouterModule } from '@angular/router';





@Component({
  selector: 'app-report-viewer',
  imports: [BaseComponent, RouterModule, ButtonModule, DialogModule, FormsModule, AccordionModule, FormsModule, ScrollPanelModule, DragDropModule],
  providers: [ReportClient
  ],
  templateUrl: './report-viewer.component.html',
  styleUrl: './report-viewer.component.scss',
  standalone: true
})
export class ReportViewerComponent {
@ViewChild(BaseComponent)table:BaseComponent
  ShowPanel = true;
  visible = false;
  SelectPathVisible = false;
  Databases: any[] = [];
  Query = "";
  reportError = '';
  tabIndex: any = 0;
  _config: TableConfig[]=[]
  @Input() reportGUID: any;
  @Output() OnCreateReport = new EventEmitter();
  constructor(
    private ReportClient: ReportClient
  ) {


  }

  public ngOnInit(): void {
    if (this.reportGUID != null && this.reportGUID != '') {
        this.reportError = ''; this._config = [];
        this.ReportClient.getTableConfig(this.reportGUID).subscribe({next:data=>{
            for (let index = 0; index < data.length; index++) {
                const element = data[index];
                const tmp=new     TableConfig()
                tmp.PersianName=element.persianName?.toString() as string
                tmp.Name=element.name?.toString() as string
                tmp.FilterTypeBy=element.filterTypeBy?.toString() as string
                this._config.push(tmp)
            }
            this.table.DataUrl='Report/Report/GetQueryResult/'+this.reportGUID
            this.table.LoadData()
        },error:()=>{this.reportError='نمایش گزارش ممکن نیست؛ دسترسی فیلدهای خروجی یا شرط را بررسی کنید.';}})
    }
  }



  }



