import { ButtonModule } from 'primeng/button';
import { Component, Input } from '@angular/core';
import { ConditionGroupClient, ConditionGroupFindAllDTO, CreateConditionGroupCommand } from '../../../../../Services/Report-client';
import { NgFor, NgIf } from '@angular/common';
import { PanelModule } from 'primeng/panel';
import { DividerModule } from 'primeng/divider';
@Component({
  selector: 'app-condition-group-box',
  imports: [DividerModule, PanelModule, ButtonModule],
  providers: [ConditionGroupClient],
  templateUrl: './condition-group-box.component.html',
  styleUrl: './condition-group-box.component.scss'
})
export class ConditionGroupBoxComponent {
  @Input() ConditionGroup = new ConditionGroupFindAllDTO();
  @Input() ReportGUID: any;
  @Input() Path: string;
  ConditionGroups: ConditionGroupFindAllDTO[] = []
  constructor(private ConditionGroupClient: ConditionGroupClient) {

  }

  ngOnInit(): void {
    if (this.ReportGUID != null && this.ReportGUID != '') {
      this.LoadConditionGroups();
    }
  }


  LoadConditionGroups() {
    debugger
    // this.ConditionGroupClient.conditionGroupFindAll(this.ReportGUID, this.ConditionGroup.guid).subscribe(Data => {
    //   debugger
    //   this.ConditionGroups = Data;
    // })
  }

  CreateNewConditionGroup() {

    let SendData = new CreateConditionGroupCommand();
    SendData.reportGUID = this.ReportGUID.toString();
    SendData.pConditionGroupGUID = this.ConditionGroup.guid;
    this.ConditionGroupClient.createConditionGroup(SendData).subscribe(Data => {
      this.LoadConditionGroups();
    })
  }
}
