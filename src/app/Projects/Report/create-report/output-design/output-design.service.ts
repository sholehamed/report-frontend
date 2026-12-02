import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
export type OutputMode='raw'|'group'|'sum'|'avg'|'count'|'countDistinct'|'countRows'|'min'|'max';
export interface CaseBranch {operator:string;value:string|null;then:string}
export interface FieldCase {branches:CaseBranch[];else:string}
export interface SourceField {guid:string;fieldGuid:string;reportTableGuid:string|null;sourceName:string;name:string;enName:string;fieldType:string}
export interface OutputColumn {guid:string;reportFieldGuid:string;mode:OutputMode;label:string;caseDefinition:FieldCase|null}
export interface OutputDesign {reportGuid:string;reportName:string;revision:string;fields:SourceField[];columns:OutputColumn[];hiddenColumnCount:number}
export const copyColumns=(columns:OutputColumn[])=>structuredClone(columns);
export const columnsChanged=(columns:OutputColumn[],baseline:OutputColumn[])=>JSON.stringify(columns)!==JSON.stringify(baseline);
export function createColumn(field:SourceField,guid:string,mode:OutputMode='raw'):OutputColumn {
    const titles:Partial<Record<OutputMode,string>>={sum:'مجموع',avg:'میانگین',count:'تعداد',countDistinct:'تعداد یکتای',min:'کمینه',max:'بیشینه',countRows:'تعداد ردیف‌ها'};
    return {guid,reportFieldGuid:field.guid,mode,label:mode==='countRows'?'تعداد ردیف‌ها':titles[mode]?titles[mode]+' '+field.name:field.name,caseDefinition:null};
}
@Injectable({providedIn:'root'})
export class OutputDesignService {
    private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/OutputColumns';}
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    get(report:string){return this.http.get<OutputDesign>(this.url+'/'+encodeURIComponent(report));}
    save(report:string,revision:string,columns:OutputColumn[]){return this.http.put<OutputDesign>(this.url,{reportGuid:report,revision,columns});}
}
