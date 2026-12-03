import { NgFor, NgIf } from '@angular/common';
import { ConditionGroupClient, ConditionGroupFindAllDTO, CreateConditionGroupCommand, FieldFindAllDTO, ReportClient, UpdateConditionGroupCommand } from './../../../../Services/Report-client';
import { Component, Input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { PanelModule } from 'primeng/panel';
import { TreeModule } from 'primeng/tree';
import { ConditionGroupBoxComponent } from "./condition-group-box/condition-group-box.component";
import { OrganizationChartModule } from 'primeng/organizationchart';
import { TreeNode, ConfirmationService } from 'primeng/api';
import { TooltipModule } from 'primeng/tooltip';
import { DropdownComponent } from "../../../../Shared/Components/dropdown/dropdown.component";
import { FormsModule } from '@angular/forms';

import { ToggleButtonModule } from 'primeng/togglebutton';
import { DialogModule } from 'primeng/dialog';
import { InputStringComponent } from "../../../../Shared/Components/input-string/input-string.component";
import { StaticFunctions } from '../../../../Shared/Services/StaticFunctions';
import { TabsModule } from 'primeng/tabs';
import { QueryBuilderComponent } from "../query-builder/query-builder.component";
@Component({
  selector: 'app-condition-group',
  imports: [PanelModule, NgIf, TabsModule, ButtonModule, DialogModule, FormsModule, TooltipModule, OrganizationChartModule, ToggleButtonModule, DropdownComponent, InputStringComponent, QueryBuilderComponent],
  providers: [ConditionGroupClient, ReportClient],
  templateUrl: './condition-group.component.html',
  styleUrl: './condition-group.component.scss',
  standalone: true
})
export class ConditionGroupComponent {

  ConditionCombinationTypes = [{ 'guid': 1, 'name': 'و' }, { 'guid': 2, 'name': 'یا' }]
  Values = [{ 'guid': ' ', 'name': 'مقدار دلخواه' }, { 'guid': 'GETDATE()', 'name': 'تاریخ و ساعت جاری' }, { 'guid': '@UserGUID', 'name': 'کد کاربر جاری' }, { 'guid': '@Username', 'name': 'نام کاربری ، کاربر جاری' }, { 'guid': '@UserRoleGUID', 'name': 'نقش کاربر جاری' }]
  @Input() ReportGUID: any;
  data: any[] = [];
  visible: boolean = false;
  tabIndex: any = 0;
  Query: string;
  constructor(private ConditionGroupClient: ConditionGroupClient, private ReportClient: ReportClient, private ConfirmationService: ConfirmationService) {

  }


  ChangeConditionCombinationType(Key: any, Status: any) {
    let sendData = new UpdateConditionGroupCommand();
    sendData.guid = Key;
    sendData.conditionCombinationType = (Status == true) ? 1 : 0;
    this.ConditionGroupClient.updateConditionGroup(sendData).subscribe(Data => {

    })
  }

  ngOnInit(): void {
    if (this.ReportGUID != null && this.ReportGUID != '') {
      this.LoadConditionGroups();
    }
  }
ListFilter(event:string,component:any){
    debugger
    this.ConditionData.ReportTableGUID=event || '00000000-0000-0000-0000-000000000000';
    this.ConditionData.targetFieldGUID = undefined;
    var c=(component as DropdownComponent)
    c.OptionsUrl='Report/ReportField/GetByTable?ReportGUID='+this.ReportGUID+'&ReportTableGUID='+this.ConditionData.ReportTableGUID
    c.Clear();
    c.Options=[];
    c.LoadOptions()
}

  LoadConditionGroups() {
    this.ConditionGroupClient.conditionGroupFindByReport(this.ReportGUID).subscribe(Data => {
      this.data = Data;
    })
  }

  CreateNewGroup(pConditionGroupGUID: any) {
    let SendData = new CreateConditionGroupCommand();
    SendData.reportGUID = this.ReportGUID;
    SendData.pConditionGroupGUID = pConditionGroupGUID;
    SendData.isGroup = true;
    this.ConditionGroupClient.createConditionGroup(SendData).subscribe(Data => {
      this.LoadConditionGroups();
    })
  }

  ConditionData: any;
  OpenModal(ParentID: any) {
    this.ConditionData = new CreateConditionGroupCommand();
    this.ConditionData.reportGUID = this.ReportGUID;
    this.ConditionData.pConditionGroupGUID = ParentID;
    this.visible = true;
  }

  CreateNewCondition() {

    this.ConditionData.reportGUID = this.ReportGUID;
    this.ConditionData.isGroup = false;
    this.ConditionGroupClient.createConditionGroup(this.ConditionData).subscribe(Data => {
      this.visible = false;
      this.LoadConditionGroups();
    })
  }

  Delete(key: any) {
    StaticFunctions.confirm(this.ConfirmationService, () => {

      this.ConditionGroupClient.deleteConditionGroup(key).subscribe(Data => {
        this.LoadConditionGroups();
      })
    }, () => { })

  }

  GetTargetValue(value: string) {
    let item = this.Values.find(item => item.guid == value);
    if (item == null) {
      return value;
    } else {
      return item.name;
    }
  }

  GetQuery(Index: any) {
    if (Index == 1) {
      this.Query='';
      this.ReportClient.getQuery(this.ReportGUID).subscribe(Data => {
        this.Query = Data.query!;
        this.visible = false;
      })
    }

  }
}
