import {Component} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {AsyncPipe} from '@angular/common';
import {map} from 'rxjs';
import {ReportViewerComponent} from '../../create-report/report-viewer/report-viewer.component';
@Component({selector:'app-report-result',standalone:true,imports:[ReportViewerComponent,AsyncPipe],templateUrl:'./ReportResult.component.html',styleUrl:'./ReportResult.component.scss'})
export class ReportResultComponent {
    readonly reportGuid$=this.route.paramMap.pipe(map(params=>params.get('ReportGUID')));
    constructor(private route:ActivatedRoute){}
}
