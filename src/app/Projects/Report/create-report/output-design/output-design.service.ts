import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
export type OutputMode='raw'|'group'|'sum'|'avg'|'count'|'countDistinct'|'min'|'max';
export interface CaseBranch {operator:string;value:string|null;then:string}
export interface FieldCase {branches:CaseBranch[];else:string}
export interface OutputField {guid:string;fieldGuid:string;reportTableGuid:string|null;sourceName:string;name:string;enName:string;fieldType:string;isActive:boolean;gorder:number;mode:OutputMode;label:string|null;case:FieldCase|null}
export interface OutputDesign {reportGuid:string;reportName:string;fields:OutputField[];hiddenActiveCount:number}
export interface OutputChange {guid:string;isActive:boolean;gorder:number;mode:OutputMode;label:string|null;case:FieldCase|null}
export const changes=(rows:OutputField[]):OutputChange[]=>rows.map(({guid,isActive,gorder,mode,label,case:definition})=>({guid,isActive,gorder,mode,label,case:definition}));
export function diffFields(rows:OutputField[],baseline:OutputField[]):OutputChange[]{
    const old=new Map(changes(baseline).map(row=>[row.guid,JSON.stringify(row)]));
    return changes(rows).filter(row=>old.get(row.guid)!==JSON.stringify(row));
}
@Injectable({providedIn:'root'})
export class OutputDesignService {
    private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/OutputDesign';}
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    get(report:string){return this.http.get<OutputDesign>(this.url+'/'+encodeURIComponent(report));}
    save(report:string,fields:OutputChange[]){return this.http.put<OutputDesign>(this.url,{reportGuid:report,fields});}
}
