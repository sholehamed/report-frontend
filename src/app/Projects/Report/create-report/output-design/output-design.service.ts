import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {DiagramNode} from '../query-designer/semantic-source.service';
export type OutputMode='raw'|'group'|'sum'|'avg'|'count'|'countDistinct'|'countRows'|'min'|'max';
export interface CaseBranch {operator:string;value:string|null;then:string}
export interface FieldCase {branches:CaseBranch[];else:string}
export interface SourceField {guid:string;fieldGuid?:string;reportTableGuid:string|null;sourceName:string;name:string;enName?:string;fieldType:string;sourceLabel?:string;sourceAlias?:string}
export type SortDirection='asc'|'desc';
export interface AggregateCondition {operator:string;values:string[]}
export interface OutputColumn {guid:string;reportFieldGuid:string;mode:OutputMode;label:string;caseDefinition:FieldCase|null;sortDirection?:SortDirection|null;sortPriority?:number|null;aggregateConditions?:AggregateCondition[]|null}
export interface OutputDesign {reportGuid:string;reportName:string;revision:string;fields:SourceField[];columns:OutputColumn[];hiddenColumnCount:number;nodes?:DiagramNode[]}
export const isAggregate=(column:OutputColumn)=>!['raw','group'].includes(column.mode);
export const numericResult=(column:OutputColumn,field?:SourceField)=>['count','countDistinct','countRows','sum','avg'].includes(column.mode)||(!column.caseDefinition&&!!field&&(field.fieldType==='number'||/^(tinyint|smallint|int|bigint|decimal|numeric|money|smallmoney|real|float)$/i.test(field.fieldType.split('(')[0])));
export const sortableResult=(column:OutputColumn,field?:SourceField)=>isAggregate(column)||!!column.caseDefinition||!!field&&field.fieldType!=='other';
export function nextSortPriority(columns:OutputColumn[]){
    const used=new Set(columns.filter(c=>c.sortDirection).map(c=>c.sortPriority));
    for(let i=1;i<=500;i++)if(!used.has(i))return i;
    return null;
}
export function validSort(columns:OutputColumn[]):boolean{
    const active=columns.filter(c=>c.sortDirection!=null);
    return columns.every(c=>c.sortDirection!=null||c.sortPriority==null)&&active.every(c=>['asc','desc'].includes(c.sortDirection!)&&Number.isInteger(c.sortPriority)&&c.sortPriority!>=1&&c.sortPriority!<=500)&&new Set(active.map(c=>c.sortPriority)).size===active.length;
}
export const normalizeNumber=(value:string)=>value.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/٫/g,'.').trim();
export function validAggregateCondition(condition:AggregateCondition,numeric:boolean):boolean{
    if(['isNull','isNotNull'].includes(condition.operator))return condition.values.length===0;
    return numeric&&['eq','ne','gt','gte','lt','lte','between'].includes(condition.operator)&&condition.values.length===(condition.operator==='between'?2:1)&&condition.values.every(v=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalizeNumber(v))&&normalizeNumber(v).length<=256);
}
export const copyColumns=(columns:OutputColumn[])=>structuredClone(columns);
export const columnsChanged=(columns:OutputColumn[],baseline:OutputColumn[])=>JSON.stringify(columns)!==JSON.stringify(baseline);
export const sourceInstanceKey=(field:SourceField)=>field.reportTableGuid??'root';
export function groupSourceFields(fields:SourceField[]){
    const groups=new Map<string,{id:string;label:string;fields:SourceField[]}>();
    for(const field of fields){
        const id=sourceInstanceKey(field);
        let group=groups.get(id);
        if(!group){group={id,label:field.sourceName,fields:[]};groups.set(id,group);}
        group.fields.push(field);
    }
    return [...groups.values()];
}
export function createColumn(field:SourceField,guid:string,mode:OutputMode='raw'):OutputColumn {
    const titles:Partial<Record<OutputMode,string>>={sum:'مجموع',avg:'میانگین',count:'تعداد',countDistinct:'تعداد یکتای',min:'کمینه',max:'بیشینه',countRows:'تعداد ردیف‌ها'};
    const label=field.reportTableGuid&&field.sourceLabel?field.sourceLabel+' — '+field.name:field.name;
    return {guid,reportFieldGuid:field.guid,mode,label:(mode==='countRows'?'تعداد ردیف‌ها':titles[mode]?titles[mode]+' '+label:label).slice(0,256),caseDefinition:null};
}
@Injectable({providedIn:'root'})
export class OutputDesignService {
    private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/Output';}
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    get(report:string){return this.http.get<OutputDesign>(this.url+'/'+encodeURIComponent(report));}
    save(report:string,revision:string,columns:OutputColumn[]){return this.http.put<OutputDesign>(this.url,{reportGuid:report,revision,columns});}
}
