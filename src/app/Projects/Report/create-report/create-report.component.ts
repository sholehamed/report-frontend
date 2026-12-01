import { TableClient, TableFindAllDTO } from './../../../Services/Report-client';
import { Component } from '@angular/core';
import { SplitterModule } from 'primeng/splitter';
import { LayoutService } from '../../../Shared/layout/service/layout.service';
import { ScrollPanelModule } from 'primeng/scrollpanel';
import { NgFor } from '@angular/common';
import { TreeModule } from 'primeng/tree';
import { DragDropModule } from 'primeng/dragdrop';
import { PanelModule } from 'primeng/panel';
import { FormsModule } from '@angular/forms';
import { StepperModule } from 'primeng/stepper';
import { SelectTablesComponent } from "./select-tables/select-tables.component";
import { ConditionGroupComponent } from "./condition-group/condition-group.component";
import { ReportViewerComponent } from './report-viewer/report-viewer.component';

@Component({
  selector: 'app-create-report',
  imports: [SelectTablesComponent, StepperModule, ConditionGroupComponent, ReportViewerComponent],
  providers: [],
  templateUrl: './create-report.component.html',
  styleUrl: './create-report.component.scss'
})
export class CreateReportComponent {

  ReportGUID=null;
  constructor(private LayoutService: LayoutService
  ) {
    this.LayoutService.closeMenuIfOpen();

  }

}
