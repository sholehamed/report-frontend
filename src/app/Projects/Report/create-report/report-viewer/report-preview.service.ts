import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import type {ChartData} from '../charts/report-chart.service';
import type {PivotResult} from '../query-designer/independent-pivot';
import {RuntimeValue} from '../filters/report-filter.service';
export interface PreviewColumn {name:string;persianName:string;outputGuid?:string;isNumeric?:boolean}
export type LegacyPivotOperation='countRows'|'count'|'sum'|'avg'|'min'|'max';
export interface LegacyPivotMeasure {measureGuid:string;label:string;operation:LegacyPivotOperation;valueOutputGuid:string|null}
export interface LegacyPivotRequest {rowOutputGuids:string[];columnOutputGuids:string[];measures:LegacyPivotMeasure[];rowSubtotals:boolean;columnSubtotals:boolean}
export interface ReportPreview {columns:PreviewColumn[];data:Record<string,unknown>[];totalCount:number;pageNumber:number;pageSize:number;totalPages:number;pivot?:PivotResult;savedPivot?:LegacyPivotRequest;pivotRevision?:string;pivotConfigured?:boolean;pivotCharts?:ChartData[]}
export function displayValue(value:unknown):string {
    if(value===null||value===undefined)return '—';
    if(value===true)return 'بله';if(value===false)return 'خیر';
    if(typeof value==='object')return JSON.stringify(value);
    return String(value);
}
@Injectable({providedIn:'root'})
export class ReportPreviewService {
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    pivot(report:string,filters:RuntimeValue[],pivot:LegacyPivotRequest){
        return this.http.post<ReportPreview>(this.base.replace(/\/$/,'')+'/Report/Report/Preview/'+encodeURIComponent(report),{pageNumber:1,pageSize:25,filters,pivot});
    }
    runSavedPivot(report:string,filters:RuntimeValue[],savedPivotRevision:string){
        return this.http.post<ReportPreview>(this.base.replace(/\/$/,'')+'/Report/Report/Preview/'+encodeURIComponent(report),{pageNumber:1,pageSize:25,filters,savedPivotRevision});
    }
    savePivot(reportGuid:string,revision:string,definition:LegacyPivotRequest|null,filters:RuntimeValue[]){
        const pivotUpdate=definition?{remove:false,definition,filters}:{remove:true};
        return this.http.put<{revision:string;savedPivot?:LegacyPivotRequest}>(this.base.replace(/\/$/,'')+'/Report/Report/Designer/Settings',{reportGuid,revision,pivotUpdate});
    }
    read(report:string,page:number,size:number,filters?:RuntimeValue[],useSavedPivot=false){return this.http.post<ReportPreview>(this.base.replace(/\/$/,'')+'/Report/Report/Preview/'+encodeURIComponent(report),{pageNumber:page,pageSize:size,...(filters?{filters}:{}),...(useSavedPivot?{useSavedPivot:true}:{})});}
}
