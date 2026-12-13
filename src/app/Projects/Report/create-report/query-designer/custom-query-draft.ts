export const queryParameterTypes=['text','integer','decimal','boolean','date','datetime','identifier'] as const;
export type QueryParameterType=typeof queryParameterTypes[number];
export interface CustomQueryParameter {name:string;label:string;type:QueryParameterType;required:boolean;source:'user'|'system'}
export interface CustomQueryOutputLabel {ordinal:number;name:string;label:string}
export interface CustomQueryOutputColumn {ordinal:number;name:string;typeHint:string}
export interface CustomQueryOutputInspection {complete:boolean;columns:CustomQueryOutputColumn[];diagnostics:QueryDraftDiagnostic[];metadataVerified:false}
export interface CustomQueryDraft {contractVersion:1;catalogGuid:string;title:string;sql:string;parameters:CustomQueryParameter[];outputLabels?:CustomQueryOutputLabel[]|null}
export interface QueryDraftDiagnostic {code:string;line?:number|null;column?:number|null}
export interface QueryDraftAnalysis {structurallyValid:boolean;diagnostics:QueryDraftDiagnostic[];usedParameters:string[];references:{schema:string|null;name:string}[];executionAllowed:false;outputInspection?:CustomQueryOutputInspection|null}
export function newQueryDraft(catalogGuid=''):CustomQueryDraft{
 return {contractVersion:1,catalogGuid,title:'',sql:'',parameters:[]};
}
// Local shape checks only. The backend AST analyzer is authoritative; never execute on this result.
export function queryDraftErrors(draft:CustomQueryDraft):string[]{
 const errors:string[]=[];
 if(draft.contractVersion!==1)errors.push('unsupported_version');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draft.catalogGuid)||draft.catalogGuid==='00000000-0000-0000-0000-000000000000')errors.push('catalog_required');
 if(!draft.title.trim()||draft.title.trim().length>256)errors.push('invalid_title');
 if(!draft.sql.trim()||draft.sql.length>32000)errors.push('invalid_sql_length');
 if(draft.parameters.length>100){errors.push('invalid_parameters');return errors;}
 const names=new Set<string>();
 for(const p of draft.parameters){
  if(!/^@[a-z_][a-z_0-9]{0,63}$/i.test(p.name)||!p.label.trim()||p.label.trim().length>256||!queryParameterTypes.includes(p.type)||!['user','system'].includes(p.source)||typeof p.required!=='boolean'){
   errors.push('invalid_parameter');continue;
  }
  const key=p.name.toLowerCase();
  if(names.has(key))errors.push('duplicate_parameter');
  names.add(key);
 }
 return errors;
}

/** A persisted, non-executable snapshot. A report will later pin revisionGuid, not the latest version. */
export interface CustomQueryDraftSnapshot {
 queryGuid:string;
 revisionGuid:string;
 version:number;
 draft:CustomQueryDraft;
 executionAllowed:false;
}
export interface SaveCustomQueryDraft {
 queryGuid:string;
 expectedRevisionGuid:string;
 draft:CustomQueryDraft;
}
export function saveQueryDraftRequest(snapshot:CustomQueryDraftSnapshot,edited:CustomQueryDraft):SaveCustomQueryDraft{
 if(edited.catalogGuid!==snapshot.draft.catalogGuid)throw new Error('catalog_change_not_allowed');
 return {queryGuid:snapshot.queryGuid,expectedRevisionGuid:snapshot.revisionGuid,draft:{
  ...edited,parameters:edited.parameters.map(p=>({...p})),
  ...(edited.outputLabels?{outputLabels:edited.outputLabels.map(c=>({...c}))}:{})
 }};
}
