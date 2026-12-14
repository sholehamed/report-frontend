import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {CustomQueryVerifiedColumn} from './custom-query-author.service';
import {QueryParameterType,queryParameterTypes} from './custom-query-draft';

export type ProfileDesignKind='query'|'composition';
export type ParameterVisibility='visible'|'hidden'|'readonly';
export type ParameterSource='free'|'manual'|'organization'|'table'|'query';
export interface ParameterBinding {datasetGuid:string;kind:'sql';revisionGuid:string;sqlParameter:string;filterGuid?:null;fieldGuid?:null}
export interface ParameterTarget {binding:ParameterBinding;type:QueryParameterType;cardinality:'single';operator:'sql';required:boolean;system:boolean;label:string;sourceLabel:string;allowedValues?:null}
export interface TargetCatalog {designKind:ProfileDesignKind;designGuid:string;targets:ParameterTarget[];metadataVerified:false}
export interface ParameterValue {mode:'value'|'null';values:string[]}
export interface ParameterInput {parameterId:string;value:ParameterValue}
export interface ParameterTableSource {tableGuid:string;fieldGuid:string;type:QueryParameterType;displayFieldGuid?:string|null}
export interface ParameterLookupSuggestion {source:ParameterTableSource;sourceLabel:string;valueLabel:string}
export interface ParameterFkSuggestionResult {designKind:ProfileDesignKind;designGuid:string;binding:ParameterBinding;suggestions:ParameterLookupSuggestion[];executionAllowed:false}
export interface ParameterQuerySource {queryGuid:string;revisionGuid:string;valueOrdinal:number;type:QueryParameterType;displayOrdinal?:number|null}
export interface ParameterQueryBinding {parentParameterId:string;sqlParameter:string}
export interface QueryLookupInputDeclaration {name:string;label:string;type:QueryParameterType;required:boolean}
export interface QueryLookupInputCatalog {queryGuid:string;revisionGuid:string;inputs:QueryLookupInputDeclaration[];metadataVerified:false;executionAllowed:false}
export interface QueryLookupInput {name:string;type:QueryParameterType;value:string|null}
export interface ParameterQueryColumns {queryGuid:string;revisionGuid:string;columns:CustomQueryVerifiedColumn[];metadataVerified:true;executionAllowed:false}
export interface ParameterLookupPage {page:number;hasMore:boolean;options:ParameterOption[]}
export interface ParameterOption {value:string;label:string}
export interface ParameterPresentation {label:string;control:string;order:number;group:string|null;help:string|null;visibility:ParameterVisibility}
export interface ParameterDependency {parentParameterId:string;matchFieldGuid:string}
export interface ParameterDefinition {id:string;key:string;type:QueryParameterType;cardinality:'single';required:boolean;presentation:ParameterPresentation;valueSource:ParameterSource;options:ParameterOption[];default:ParameterValue|null;bindings:ParameterBinding[];tableSource?:ParameterTableSource|null;dependencies?:ParameterDependency[]|null;querySource?:ParameterQuerySource|null;queryBindings?:ParameterQueryBinding[]|null}
export interface ParameterDocument {contractVersion:1;parameters:ParameterDefinition[]}
export interface ParameterProfile {guid:string;name:string;designKind:ProfileDesignKind;designGuid:string;document:ParameterDocument;metadataVerified:false}
export interface ProfilePage {page:number;hasMore:boolean;items:{guid:string;name:string}[]}
export interface ProfileValidation {valid:true;metadataVerified:true}
export interface ProfilePreview {profileGuid:string;columns:CustomQueryVerifiedColumn[];rows:(string|null)[][];hasMore:boolean;metadataVerified:true;previewLimit:100}
export interface ProfileValidationRequest {designKind:ProfileDesignKind;designGuid:string;document:ParameterDocument;sampleInputs:ParameterInput[]}
export interface ProfileCreateRequest extends ProfileValidationRequest {name:string}
export const bindingKey=(b:ParameterBinding)=>[b.datasetGuid,b.revisionGuid,b.sqlParameter.toUpperCase()].join(':');
export function validTargets(targets:unknown):targets is ParameterTarget[]{
 return Array.isArray(targets)&&targets.length<=200&&targets.every(t=>t&&t.binding?.kind==='sql'&&
  typeof t.binding.datasetGuid==='string'&&!!t.binding.datasetGuid&&typeof t.binding.revisionGuid==='string'&&!!t.binding.revisionGuid&&
  typeof t.binding.sqlParameter==='string'&&/^@[a-z_][a-z_0-9]{0,63}$/i.test(t.binding.sqlParameter)&&t.binding.filterGuid==null&&t.binding.fieldGuid==null&&
  queryParameterTypes.includes(t.type)&&t.cardinality==='single'&&t.operator==='sql'&&t.allowedValues==null&&
  typeof t.required==='boolean'&&typeof t.system==='boolean'&&typeof t.label==='string'&&typeof t.sourceLabel==='string')&&
  new Set(targets.map(t=>bindingKey(t.binding))).size===targets.length;
}
export function scalarControl(type:QueryParameterType,source:ParameterSource):string{
 return source==='manual'||source==='table'||source==='query'?'select':type==='integer'||type==='decimal'?'number':type;
}
export function supportsTableOptions(type:QueryParameterType){return ['integer','identifier','date','boolean','decimal','datetime','text'].includes(type);}
export function validTableSource(source:unknown,type:QueryParameterType):source is ParameterTableSource{
 const s=source as ParameterTableSource|null;
 return !!s&&typeof s.tableGuid==='string'&&!!s.tableGuid&&typeof s.fieldGuid==='string'&&!!s.fieldGuid&&s.type===type&&supportsTableOptions(type)&&
  (s.displayFieldGuid==null||typeof s.displayFieldGuid==='string'&&!!s.displayFieldGuid&&s.displayFieldGuid!==s.fieldGuid);
}
export function validQuerySource(source:unknown,type:QueryParameterType):source is ParameterQuerySource{
 const s=source as ParameterQuerySource|null;
 return !!s&&typeof s.queryGuid==='string'&&!!s.queryGuid&&typeof s.revisionGuid==='string'&&!!s.revisionGuid&&s.type===type&&supportsTableOptions(type)&&
  Number.isInteger(s.valueOrdinal)&&s.valueOrdinal>=1&&s.valueOrdinal<=256&&
  (s.displayOrdinal==null||Number.isInteger(s.displayOrdinal)&&s.displayOrdinal>=1&&s.displayOrdinal<=256&&s.displayOrdinal!==s.valueOrdinal);
}
@Injectable({providedIn:'root'})
export class ParameterProfileService{
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/ParameterProfiles';}
 targets(designKind:ProfileDesignKind,designGuid:string){return this.http.post<TargetCatalog>(this.url+'/Targets',{designKind,designGuid});}
 validate(request:ProfileValidationRequest){return this.http.post<ProfileValidation>(this.url+'/Validate',request);}
 create(request:ProfileCreateRequest){return this.http.post<ParameterProfile>(this.url,request);}
 list(designKind:ProfileDesignKind,designGuid:string,page=1){return this.http.post<ProfilePage>(this.url+'/List',{designKind,designGuid,page});}
 open(profileGuid:string){return this.http.post<ParameterProfile>(this.url+'/Open',{profileGuid});}
 fkSuggestions(designKind:ProfileDesignKind,designGuid:string,binding:ParameterBinding){return this.http.post<ParameterFkSuggestionResult>(this.url+'/FkSuggestions',{designKind,designGuid,binding});}
 options(designKind:ProfileDesignKind,designGuid:string,source:ParameterTableSource,page=1,search?:string){return this.http.post<ParameterLookupPage>(this.url+'/Options',{designKind,designGuid,source,page,...(search?{search}:{})});}
 savedOptions(profileGuid:string,parameterId:string,page=1,search?:string,inputs?:ParameterInput[]){return this.http.post<ParameterLookupPage>(this.url+'/SavedOptions',{profileGuid,parameterId,page,...(search?{search}:{}),...(inputs!==undefined?{inputs}:{})});}
 dependentOptions(designKind:ProfileDesignKind,designGuid:string,document:ParameterDocument,parameterId:string,inputs:ParameterInput[],page=1,search?:string){return this.http.post<ParameterLookupPage>(this.url+'/DependentOptions',{designKind,designGuid,document,parameterId,inputs,page,...(search?{search}:{})});}
 querySourceColumns(designKind:ProfileDesignKind,designGuid:string,queryGuid:string,revisionGuid:string){return this.http.post<ParameterQueryColumns>(this.url+'/QuerySourceColumns',{designKind,designGuid,queryGuid,revisionGuid});}
 querySourceInputs(designKind:ProfileDesignKind,designGuid:string,queryGuid:string,revisionGuid:string){return this.http.post<QueryLookupInputCatalog>(this.url+'/QuerySourceInputs',{designKind,designGuid,queryGuid,revisionGuid});}
 boundQuerySourceColumns(designKind:ProfileDesignKind,designGuid:string,queryGuid:string,revisionGuid:string,sampleInputs:QueryLookupInput[]){return this.http.post<ParameterQueryColumns>(this.url+'/BoundQuerySourceColumns',{designKind,designGuid,queryGuid,revisionGuid,sampleInputs});}
 queryOptions(designKind:ProfileDesignKind,designGuid:string,source:ParameterQuerySource,page=1,search?:string){return this.http.post<ParameterLookupPage>(this.url+'/QueryOptions',{designKind,designGuid,source,page,...(search?{search}:{})});}
 preview(profileGuid:string,inputs:ParameterInput[]){return this.http.post<ProfilePreview>(this.url+'/Preview',{profileGuid,inputs});}
}
