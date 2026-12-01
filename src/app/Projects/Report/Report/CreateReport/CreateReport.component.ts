

import {MessageService} from 'primeng/api';
import {Component} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router} from '@angular/router';
import {InputStringComponent} from '../../../../Shared/Components/input-string/input-string.component';
import {CreateReportCommand,ReportClient} from '../../../../Services/Report-client';
import {StaticFunctions} from '../../../../Shared/Services/StaticFunctions';
import {Location} from '@angular/common';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';


@Component({
    selector: 'CreateReport',
    imports: [PanelModule,FormsModule,ButtonModule,InputStringComponent],
    providers:[ReportClient],
    templateUrl: './CreateReport.component.html',
    styleUrl: './CreateReport.component.scss',
    standalone:true
})
export class CreateReportComponent {
    CreateReportCommand:CreateReportCommand=new CreateReportCommand();
    ChangePage: boolean = false;
    constructor(private ReportClient:ReportClient,private _loc:Location,
        private MessageService: MessageService,
        private ActivatedRoute: ActivatedRoute,
        private Router: Router) {
        var r=this.ActivatedRoute.routeConfig?.path as string
        if (StaticFunctions.GetFormUrl()?.endsWith(r)) {
            this.ChangePage = true;
            this.ActivatedRoute.paramMap.subscribe(params => {
                let guid = params.get('ReportGUID') || '';
                this.LoadData(guid)
            });
        }
    }
    LoadData(guid: string) {
        this.ReportClient.getReportById(guid).subscribe(Data => {
            this.CreateReportCommand = Data;
        })
    }

    Insert() {
        this.ReportClient.createReport(this.CreateReportCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }
    Update() {
        this.ReportClient.updateReport(this.CreateReportCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }

   Back() {this._loc.back()}
}


