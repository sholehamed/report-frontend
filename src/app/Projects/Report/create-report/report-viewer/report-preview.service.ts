import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {RuntimeValue} from '../filters/report-filter.service';
export interface PreviewColumn {name:string;persianName:string}
export interface ReportPreview {columns:PreviewColumn[];data:Record<string,unknown>[];totalCount:number;pageNumber:number;pageSize:number;totalPages:number}
export function displayValue(value:unknown):string {
    if(value===null||value===undefined)return '—';
    if(value===true)return 'بله';if(value===false)return 'خیر';
    if(typeof value==='object')return JSON.stringify(value);
    return String(value);
}
@Injectable({providedIn:'root'})
export class ReportPreviewService {
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    read(report:string,page:number,size:number,filters?:RuntimeValue[]){return this.http.post<ReportPreview>(this.base.replace(/\/$/,'')+'/Report/Report/Preview/'+encodeURIComponent(report),{pageNumber:page,pageSize:size,...(filters?{filters}:{})});}
}
