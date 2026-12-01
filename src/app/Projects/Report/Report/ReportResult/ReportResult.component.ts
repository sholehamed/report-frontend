

import {MessageService} from 'primeng/api';
import {AfterViewInit, Component, ViewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router} from '@angular/router';
import {InputStringComponent} from '../../../../Shared/Components/input-string/input-string.component';
import {CreateReportCommand,ReportClient} from '../../../../Services/Report-client';
import {StaticFunctions} from '../../../../Shared/Services/StaticFunctions';
import {Location} from '@angular/common';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import { ReportViewerComponent } from '../../create-report/report-viewer/report-viewer.component';


@Component({
    selector: 'CreateReport',
    imports: [ReportViewerComponent],
    providers:[ReportClient],
    templateUrl: './ReportResult.component.html',
    styleUrl: './ReportResult.component.scss',
    standalone:true
})
export class ReportResultComponent implements AfterViewInit {
    ChangePage: boolean = false;
    @ViewChild(ReportViewerComponent) viewer:ReportViewerComponent
    constructor(private ReportClient:ReportClient,private _loc:Location,
        private MessageService: MessageService,
        private ActivatedRoute: ActivatedRoute,
        private Router: Router) {

    }
    ngAfterViewInit(): void {
 this.ActivatedRoute.paramMap.subscribe(params => {
                let guid = params.get('ReportGUID') || '';
                this.viewer.reportGUID=guid
                this.viewer.ngOnInit()
            });    }


   Back() {this._loc.back()}
}


