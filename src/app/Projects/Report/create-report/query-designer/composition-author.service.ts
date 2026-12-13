import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {CustomQueryVerifiedColumn} from './custom-query-author.service';

export type RuntimeValues=Record<string,string|null>;
export interface CompositionSourceDefinition {
 instanceGuid:string;kind:'table'|'query';tableGuid:string|null;queryGuid:string|null;revisionGuid:string|null;fieldGuids:string[];
}
export interface CompositionSourceRef extends CompositionSourceDefinition {values:RuntimeValues}
export interface DatasetColumnRef {instanceGuid:string;ordinal:number}
export interface DatasetJoinKey {left:DatasetColumnRef;right:DatasetColumnRef}
export interface CompositionDefinition {
 contractVersion:1;left:CompositionSourceDefinition;right:CompositionSourceDefinition;joinKind:'inner'|'left';
 keys:DatasetJoinKey[];projection:DatasetColumnRef[];
}
export interface CompositionPreviewRequest {
 left:CompositionSourceRef;right:CompositionSourceRef;joinKind:'inner'|'left';keys:DatasetJoinKey[];projection:DatasetColumnRef[];
}
export interface CompositionSourceDescription {instanceGuid:string;columns:CustomQueryVerifiedColumn[];metadataVerified:true}
export interface CompositionPreviewResult {columns:CustomQueryVerifiedColumn[];rows:(string|null)[][];hasMore:boolean;metadataVerified:true;previewLimit:100}
export interface ComposedReportDesign {guid:string;name:string;definition:CompositionDefinition;columns:CustomQueryVerifiedColumn[];sourceKind:'composition';runtimeAvailable:false}
export interface CompositionRuntimeValues {left:RuntimeValues;right:RuntimeValues}
export interface ComposedDesignOpen {guid:string;name:string;definition:CompositionDefinition;metadataVerified:false}
export interface ComposedDesignPage {page:number;hasMore:boolean;items:{guid:string;name:string}[]}
export interface ComposedReportDesignPreview {design:ComposedReportDesign;rows:(string|null)[][];hasMore:boolean;previewLimit:100}

export function sameColumn(a:DatasetColumnRef,b:DatasetColumnRef){return a.instanceGuid===b.instanceGuid&&a.ordinal===b.ordinal;}
export function compatibleJoinTypes(a:number,b:number){
 const integer=(n:number)=>[48,52,56,127].includes(n);
 return integer(a)&&integer(b)||a===b&&[36,104,40].includes(a);
}
export function validCompositionColumns(columns:unknown):columns is CustomQueryVerifiedColumn[]{
 return Array.isArray(columns)&&columns.length>0&&columns.length<=64&&columns.every((c,i)=>c&&c.ordinal===i+1&&
  typeof c.label==='string'&&c.label.trim().length>0&&Number.isInteger(c.sqlType)&&typeof c.sqlTypeName==='string'&&
  Number.isInteger(c.maxLength)&&Number.isInteger(c.precision)&&Number.isInteger(c.scale)&&typeof c.nullable==='boolean');
}
export function compositionDefinition(request:CompositionPreviewRequest):CompositionDefinition{
 const source=(s:CompositionSourceRef):CompositionSourceDefinition=>({instanceGuid:s.instanceGuid,kind:s.kind,tableGuid:s.tableGuid,
  queryGuid:s.queryGuid,revisionGuid:s.revisionGuid,fieldGuids:[...s.fieldGuids]});
 return {contractVersion:1,left:source(request.left),right:source(request.right),joinKind:request.joinKind,
  keys:request.keys.map(k=>({left:{...k.left},right:{...k.right}})),projection:request.projection.map(c=>({...c}))};
}
@Injectable({providedIn:'root'})
export class CompositionAuthorService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/ComposedReports';}
 inspect(source:CompositionSourceRef){return this.http.post<CompositionSourceDescription>(this.url+'/Inspect',{source});}
 verify(request:CompositionPreviewRequest){return this.http.post<CustomQueryVerifiedColumn[]>(this.url+'/Verify',{request});}
 preview(request:CompositionPreviewRequest){return this.http.post<CompositionPreviewResult>(this.url+'/Preview',{request});}
 create(name:string,definition:CompositionDefinition,values:CompositionRuntimeValues){return this.http.post<ComposedReportDesign>(this.url,{name,definition,values});}
 list(page=1){return this.http.post<ComposedDesignPage>(this.url+'/List',{page});}
 open(designGuid:string){return this.http.post<ComposedDesignOpen>(this.url+'/Open',{designGuid});}
 read(designGuid:string,values:CompositionRuntimeValues){return this.http.post<ComposedReportDesign>(this.url+'/Read',{designGuid,values});}
 savedPreview(designGuid:string,values:CompositionRuntimeValues){return this.http.post<ComposedReportDesignPreview>(this.url+'/SavedPreview',{designGuid,values});}
}
