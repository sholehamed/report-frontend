import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {FieldTransformation,transformedType} from '../output-design/field-expression';
import {Report_BASE_URL} from '../../../../Services/Report-client';
export type FieldType='text'|'number'|'date'|'guid'|'boolean'|'other';
export interface FilterField {guid:string;label:string;source:string;enName?:string;type:FieldType}
export interface FilterRule {guid:string;kind:'group'|'rule';logic:'and'|'or'|null;fieldGuid:string|null;operator:string|null;values:string[]|null;children:FilterRule[]|null;transformations?:FieldTransformation[]|null}
export interface FilterOption {value:string;label:string}
export type FilterControl='text'|'number'|'date'|'range'|'select'|'multi';
export interface RuntimeFilter {guid:string;fieldGuid:string;label:string;control:FilterControl;operator:string;options:FilterOption[];lookupLabelFieldGuid?:string|null;transformations?:FieldTransformation[]|null}
export interface FilterDocument {root:FilterRule;filters:RuntimeFilter[]}
export interface FilterDesign {revision:string;document:FilterDocument;fields:FilterField[]}
export interface RuntimeFilterDto {definition:RuntimeFilter;fieldType:FieldType}
export interface LookupPage {options:FilterOption[];hasMore:boolean;page:number}
export interface RuntimeValue {filterGuid:string;values:string[]}
export const operators=[{value:'eq',label:'مساوی'},{value:'ne',label:'نامساوی'},{value:'gt',label:'بزرگ‌تر'},{value:'gte',label:'بزرگ‌تر یا مساوی'},{value:'lt',label:'کوچک‌تر'},{value:'lte',label:'کوچک‌تر یا مساوی'},{value:'contains',label:'شامل'},{value:'starts',label:'شروع با'},{value:'ends',label:'پایان با'},{value:'between',label:'بین دو مقدار'},{value:'isNull',label:'NULL است'},{value:'isNotNull',label:'NULL نیست'}];
export const controls:{value:FilterControl;label:string}[]=[{value:'text',label:'متن'},{value:'number',label:'عدد'},{value:'date',label:'تاریخ'},{value:'range',label:'بازه'},{value:'select',label:'انتخاب تکی'},{value:'multi',label:'انتخاب چندگانه'}];
// Preserve guid/boolean/other for rules that have no transformations.
export function effectiveFilterType(type:FieldType,steps:FieldTransformation[]|null|undefined):FieldType|null{
 return steps?.length?transformedType(type,steps):type;
}
export function validTransformedRules(node:FilterRule,fields:FilterField[]):boolean{
 if(node.kind==='group')return !node.transformations?.length&&(node.children??[]).every(c=>validTransformedRules(c,fields));
 if(!node.transformations?.length)return true;
 const field=fields.find(f=>f.guid===node.fieldGuid);
 const type=field?effectiveFilterType(field.type,node.transformations):null;
 return !!type&&allowedOperators(type).some(o=>o.value===node.operator)&&!!node.values&&node.values.length===valueCount(node.operator)&&node.values.every(v=>v.length<=256&&(type==='text'||v.trim()!==''));
}
export function allowedOperators(type:FieldType){return operators.filter(o=>['isNull','isNotNull'].includes(o.value)||type!=='other'&&(['eq','ne'].includes(o.value)||type==='text'&&['contains','starts','ends'].includes(o.value)||['number','date'].includes(type)&&['gt','gte','lt','lte','between'].includes(o.value)));}
export function allowedControls(type:FieldType){return controls.filter(c=>c.value===type||c.value==='range'&&['number','date'].includes(type)||['select','multi'].includes(c.value)&&['number','text','guid','boolean'].includes(type));}
export function controlOperators(control:FilterControl){const map:Record<FilterControl,string[]>={text:['contains','eq','starts','ends'],number:['eq','gte','lte','gt','lt'],date:['eq','gte','lte'],range:['between'],select:['eq'],multi:['in']};return map[control];}
export function valueCount(op:string|null){return op==='between'?2:op==='isNull'||op==='isNotNull'?0:1;}
export function newId():string{
 if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
export function newGroup():FilterRule{return {guid:newId(),kind:'group',logic:'and',fieldGuid:null,operator:null,values:null,children:[]};}
export function newRule(field:FilterField):FilterRule{return {guid:newId(),kind:'rule',logic:null,fieldGuid:field.guid,operator:field.type==='other'?'isNull':'eq',values:field.type==='other'?[]:[''],children:null};}
export function filterPayload(definitions:RuntimeFilterDto[],draft:Record<string,string[]>):RuntimeValue[]{
 return definitions.flatMap(({definition:f})=>{const values=draft[f.guid]??[];if(!values.length||values.every(v=>v===''))return [];return [{filterGuid:f.guid,values:[...values]}];});
}
export function validRuntime(definitions:RuntimeFilterDto[],draft:Record<string,string[]>):boolean{
 return filterPayload(definitions,draft).every(v=>{const f=definitions.find(x=>x.definition.guid===v.filterGuid)!.definition;return f.control==='range'?v.values.length===2&&v.values.every(x=>x!==''):v.values.length<=(f.control==='multi'?100:1)&&v.values.every(x=>x!=='');});
}
@Injectable({providedIn:'root'})
export class ReportFilterService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report';}
 design(id:string){return this.http.get<FilterDesign>(this.url+'/Designer/Filters/'+encodeURIComponent(id));}
 save(id:string,revision:string,document:FilterDocument){return this.http.put<FilterDesign>(this.url+'/Designer/Filters',{reportGuid:id,revision,document});}
 lookup(report:string,filter:string,search='',page=1){return this.http.get<LookupPage>(this.url+'/Filters/'+encodeURIComponent(report)+'/'+encodeURIComponent(filter)+'/Options',{params:{search,page:String(page)}});}
 runtime(id:string){return this.http.get<RuntimeFilterDto[]>(this.url+'/Filters/'+encodeURIComponent(id));}
}
