import {Component,inject} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {AsyncPipe} from '@angular/common';
import {combineLatest,map} from 'rxjs';
import {ReportViewerComponent} from '../../create-report/report-viewer/report-viewer.component';
@Component({selector:'app-report-result',standalone:true,imports:[ReportViewerComponent,AsyncPipe],templateUrl:'./ReportResult.component.html',styleUrl:'./ReportResult.component.scss'})
export class ReportResultComponent {
    private readonly route=inject(ActivatedRoute);
    readonly view$=combineLatest([this.route.paramMap,this.route.queryParamMap]).pipe(
        map(([params,query])=>({id:params.get('ReportGUID'),query:query.get('kind')==='query'})));
}
