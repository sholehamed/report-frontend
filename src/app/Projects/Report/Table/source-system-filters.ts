import type {SourceColumn,SqlSourceInfo} from './source-metadata.service';
export type FilterMode='auto'|'column'|'off';
export interface SourceSystemFilters{
 enableSoftDeleteFilter?:boolean|null;
 softDeleteColumn?:string|null;
 enableOrgLocationFilter?:boolean|null;
 orgLocationColumn?:string|null;
}
export function filterMode(value:boolean|null|undefined):FilterMode{return value===true?'column':value===false?'off':'auto';}
export function filterEnabled(mode:FilterMode):boolean|null{return mode==='column'?true:mode==='off'?false:null;}
export function eligibleColumns(info:SqlSourceInfo|undefined,type:'bit'|'uniqueidentifier'):SourceColumn[]{
 const systemType=type==='bit'?104:36;
 return (info?.columns??[]).filter(c=>c.systemTypeId==null?c.dataType.toLowerCase()===type:c.systemTypeId===systemType);
}
export function validSystemFilters(info:SqlSourceInfo|undefined,settings:SourceSystemFilters):boolean{
 return !!info&&(settings.enableSoftDeleteFilter!==true||eligibleColumns(info,'bit').some(c=>c.columnName===settings.softDeleteColumn))&&
 (settings.enableOrgLocationFilter!==true||eligibleColumns(info,'uniqueidentifier').some(c=>c.columnName===settings.orgLocationColumn));
}
export function systemFilterPayload(s:SourceSystemFilters):SourceSystemFilters{
 return {enableSoftDeleteFilter:s.enableSoftDeleteFilter??null,softDeleteColumn:s.enableSoftDeleteFilter===true?s.softDeleteColumn??null:null,
 enableOrgLocationFilter:s.enableOrgLocationFilter??null,orgLocationColumn:s.enableOrgLocationFilter===true?s.orgLocationColumn??null:null};
}
