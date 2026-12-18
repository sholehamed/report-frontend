import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {FieldTransformation,transformedType,effectiveSourceField} from './field-expression';
import {DiagramNode} from '../query-designer/semantic-source.service';
export type OutputMode='raw'|'group'|'sum'|'avg'|'count'|'countDistinct'|'countRows'|'min'|'max'|'formula';
export interface CaseBranch {operator:string;value:string|null;then:string}
export interface FieldCase {branches:CaseBranch[];else:string}
export interface SourceField {guid:string;fieldGuid?:string;reportTableGuid:string|null;sourceName:string;name:string;enName?:string;fieldType:string;sourceLabel?:string;sourceAlias?:string}
export type SortDirection='asc'|'desc';
export interface AggregateCondition {operator:string;values:string[]}
export type FormulaKind='add'|'subtract'|'multiply'|'divide'|'countWhere'|'sumWhere'|'percentWhere'|'ratio'|'percentRatio'|'concat';
export interface FormulaCondition {fieldGuid:string;operator:string;values:string[];transformations?:FieldTransformation[]|null}
export interface ReportFormula {kind:FormulaKind;otherFieldGuid:string|null;conditions:FormulaCondition[];primaryTransformations?:FieldTransformation[]|null;otherTransformations?:FieldTransformation[]|null;separator?:string|null}
export const formulaKinds:{value:FormulaKind;label:string;description:string}[]=[
 {value:'concat',label:'ترکیب متن دو فیلد',description:'ترکیب دو فیلد متنی با جداکننده دلخواه، در هر ردیف'},
 {value:'add',label:'جمع دو فیلد',description:'جمع مقدار دو فیلد در هر ردیف'},
 {value:'subtract',label:'تفاضل دو فیلد',description:'مقدار فیلد مبنا منهای فیلد دوم'},
 {value:'multiply',label:'ضرب دو فیلد',description:'حاصل‌ضرب مقادیر در هر ردیف'},
 {value:'divide',label:'تقسیم دو فیلد',description:'مقدار مبنا تقسیم بر فیلد دوم'},
 {value:'countWhere',label:'تعداد شرطی',description:'تعداد مقادیر غیرخالی فیلد مبنا که شروط را دارند'},
 {value:'sumWhere',label:'مجموع شرطی',description:'مجموع مقادیر عددی مبنا برای موارد مطابق شروط'},
 {value:'percentWhere',label:'درصد شرطی',description:'تعداد موارد مطابق شروط نسبت به کل مقادیر غیرخالی مبنا × ۱۰۰'},
 {value:'ratio',label:'نسبت مجموع‌ها',description:'مجموع فیلد مبنا تقسیم بر مجموع فیلد دوم'},
 {value:'percentRatio',label:'درصد نسبت مجموع‌ها',description:'نسبت مجموع‌ها × ۱۰۰'}
];
// Switching the formula kind resets kind-specific operands, not the unchanged primary input.
export function changeFormulaKindDraft(formula:ReportFormula,kind:FormulaKind):ReportFormula{
 return {kind,otherFieldGuid:null,conditions:[],...(kind==='concat'?{separator:' '}:{}),...(formula.primaryTransformations?.length?{primaryTransformations:structuredClone(formula.primaryTransformations)}:{})};
}
export function formulaConditionInputType(field:SourceField|undefined,condition:FormulaCondition):'date'|'text'{
 return effectiveSourceField(field,condition.transformations)?.fieldType==='date'?'date':'text';
}
export const conditionalFormula=(kind:FormulaKind)=>['countWhere','sumWhere','percentWhere'].includes(kind);
export const aggregateFormula=(kind:FormulaKind)=>conditionalFormula(kind)||['ratio','percentRatio'].includes(kind);
export const needsNumericPrimary=(kind:FormulaKind)=>!['countWhere','percentWhere','concat'].includes(kind);
export interface OutputColumn {guid:string;reportFieldGuid:string;mode:OutputMode;label:string;caseDefinition:FieldCase|null;sortDirection?:SortDirection|null;sortPriority?:number|null;aggregateConditions?:AggregateCondition[]|null;formula?:ReportFormula|null;transformations?:FieldTransformation[]|null}
export interface OutputDesign {reportGuid:string;reportName:string;revision:string;fields:SourceField[];columns:OutputColumn[];hiddenColumnCount:number;nodes?:DiagramNode[]}
export const isAggregate=(column:OutputColumn)=>column.mode==='formula'?!!column.formula&&aggregateFormula(column.formula.kind):!['raw','group'].includes(column.mode);
export const isPlainColumn=(column:OutputColumn)=>column.mode==='raw'&&!column.caseDefinition&&!column.transformations?.length;
export const numericResult=(column:OutputColumn,field?:SourceField)=>column.mode==='formula'?column.formula?.kind!=='concat':
 ['count','countDistinct','countRows','sum','avg'].includes(column.mode)||(!column.caseDefinition&&!!field&&transformedType(field.fieldType,column.transformations)==='number');
export const sortableResult=(column:OutputColumn,field?:SourceField)=>column.mode==='formula'||isAggregate(column)||!!column.caseDefinition||!!field&&(column.transformations?.length?transformedType(field.fieldType,column.transformations)!==null:field.fieldType!=='other');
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
export function formulaOperators(field?:SourceField):string[]{
 const base=['isNull','isNotNull'];
 if(!field||field.fieldType==='other')return base;
 if(field.fieldType==='number'||field.fieldType==='date')return ['eq','ne','gt','gte','lt','lte','between',...base];
 if(field.fieldType==='text')return ['eq','ne','contains','starts','ends',...base];
 return ['eq','ne',...base];
}
export function normalizeFormulaValue(field:SourceField|undefined,value:string){
 return field?.fieldType==='number'?normalizeNumber(value):value;
}
export function validFormula(formula:ReportFormula|undefined|null,primary:SourceField|undefined,fields:SourceField[]):boolean{
 primary=effectiveSourceField(primary,formula?.primaryTransformations);
 if(!formula||!primary||!formulaKinds.some(k=>k.value===formula.kind)||needsNumericPrimary(formula.kind)&&primary.fieldType!=='number')return false;
 if(formula.kind==='concat')return primary.fieldType==='text'&&fields.some(f=>f.guid===formula.otherFieldGuid&&effectiveSourceField(f,formula.otherTransformations)?.fieldType==='text')&&
  !(formula.conditions?.length)&&(formula.separator==null||typeof formula.separator==='string'&&formula.separator.length<=256&&!formula.separator.includes('\0'));
 if(formula.separator!=null)return false;
 if(!conditionalFormula(formula.kind))return fields.some(f=>f.guid===formula.otherFieldGuid&&effectiveSourceField(f,formula.otherTransformations)?.fieldType==='number')&&!(formula.conditions?.length);
 return !formula.otherFieldGuid&&!formula.otherTransformations?.length&&!!formula.conditions?.length&&formula.conditions.length<=20&&formula.conditions.every(c=>{
  const field=effectiveSourceField(fields.find(f=>f.guid===c.fieldGuid),c.transformations);
  if(!field||!formulaOperators(field).includes(c.operator))return false;
  const n=['isNull','isNotNull'].includes(c.operator)?0:c.operator==='between'?2:1;
  return c.values.length===n&&c.values.every(v=>v.length<=256&&(field.fieldType==='text'||v.trim()!=='')&&(field.fieldType!=='number'||validAggregateCondition({operator:'eq',values:[v]},true)));
 });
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

// Bulk plain selection is atomic; computed and conditional columns are never removed.
export function setPlainSelection(columns:OutputColumn[],fields:SourceField[],checked:boolean,newId:()=>string):OutputColumn[]|null{
 const unique=[...new Map(fields.map(f=>[f.guid,f])).values()];const ids=new Set(unique.map(f=>f.guid));
 const plain=isPlainColumn;
 if(!checked)return columns.filter(c=>!ids.has(c.reportFieldGuid)||!plain(c));
 const missing=unique.filter(f=>!columns.some(c=>c.reportFieldGuid===f.guid&&plain(c)));
 if(columns.length+missing.length>500)return null;
 return [...columns,...missing.map(f=>createColumn(f,newId(),'raw'))];
}
