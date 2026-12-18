import {Injectable,Inject} from '@angular/core';
import {HttpClient,HttpParams} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {CustomQueryDraft,CustomQueryDraftSnapshot,QueryDraftAnalysis,SaveCustomQueryDraft} from './custom-query-draft';

export interface CustomQueryAuthorAccess {canAuthor:boolean;executionAllowed:false;canPreview?:boolean;canDesign?:boolean;canCompose?:boolean;canManageParameters?:boolean;canUseTableOptions?:boolean;canUseParameterCascades?:boolean;canUseQueryOptions?:boolean;canUseQueryInputBindings?:boolean;canUseViewOptions?:boolean;canUseFkSuggestions?:boolean;canUseIndependentReports?:boolean;canUseIndependentLookups?:boolean;canUseIndependentTableLayouts?:boolean}
export interface CustomQueryDraftItem {queryGuid:string;revisionGuid:string;version:number;title:string;created:string}
export interface CustomQueryDraftPage {page:number;hasMore:boolean;items:CustomQueryDraftItem[]}

export interface CustomQueryVerifiedColumn {ordinal:number;label:string;sqlType:number;sqlTypeName:string;maxLength:number;precision:number;scale:number;nullable:boolean}
export interface CustomQueryPreviewResult {queryGuid:string;revisionGuid:string;columns:CustomQueryVerifiedColumn[];rows:(string|null)[][];hasMore:boolean;metadataVerified:true;previewLimit:100}
export interface CustomQueryPreviewRequest {queryGuid:string;revisionGuid:string;values:Record<string,string|null>}

export interface QueryReportDesign {guid:string;name:string;queryGuid:string;revisionGuid:string;columns:CustomQueryVerifiedColumn[];selectedOrdinals:number[];sourceKind:'query';runtimeAvailable:false}
export interface QueryReportDesignItem {guid:string;name:string}
export interface QueryReportDesignPage {page:number;hasMore:boolean;items:QueryReportDesignItem[]}
export interface QueryReportDesignPreview {design:QueryReportDesign;rows:(string|null)[][];hasMore:boolean;previewLimit:100}
export interface CreateQueryReportDesign extends CustomQueryPreviewRequest {name:string;selectedOrdinals:number[]}
@Injectable({providedIn:'root'})
export class CustomQueryAuthorService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/CustomQueries';}
 private get designUrl(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/QueryReports';}
 listDesigns(queryGuid:string,revisionGuid:string,page=1){return this.http.post<QueryReportDesignPage>(this.designUrl+'/List',{queryGuid,revisionGuid,page});}
 createDesign(request:CreateQueryReportDesign){return this.http.post<QueryReportDesign>(this.designUrl,request);}
 createTableDesign(name:string,catalogGuid:string,tableGuid:string,fieldGuids:string[]){
  const empty='00000000-0000-0000-0000-000000000000';
  return this.http.post<QueryReportDesign>(this.designUrl,{name,queryGuid:empty,revisionGuid:empty,selectedOrdinals:[],values:{},tableSource:{catalogGuid,tableGuid,fieldGuids}});
 }
 readDesign(designGuid:string,values:Record<string,string|null>){return this.http.post<QueryReportDesign>(this.designUrl+'/Read',{designGuid,values});}
 previewDesign(designGuid:string,values:Record<string,string|null>){return this.http.post<QueryReportDesignPreview>(this.designUrl+'/Preview',{designGuid,values});}
 access(){return this.http.get<CustomQueryAuthorAccess>(this.url+'/Access');}
 list(catalogGuid:string,page=1){
  return this.http.get<CustomQueryDraftPage>(this.url+'/Catalog/'+encodeURIComponent(catalogGuid),{params:new HttpParams().set('page',page)});
 }
 analyze(draft:CustomQueryDraft){return this.http.post<QueryDraftAnalysis>(this.url+'/Analyze',draft);}
 create(draft:CustomQueryDraft){return this.http.post<CustomQueryDraftSnapshot>(this.url,draft);}
 read(queryGuid:string,revisionGuid?:string){
  const params=revisionGuid?new HttpParams().set('revisionGuid',revisionGuid):new HttpParams();
  return this.http.get<CustomQueryDraftSnapshot>(this.url+'/'+encodeURIComponent(queryGuid),{params});
 }
 save(request:SaveCustomQueryDraft){return this.http.put<CustomQueryDraftSnapshot>(this.url,request);}
 preview(request:CustomQueryPreviewRequest){return this.http.post<CustomQueryPreviewResult>(this.url+'/Preview',request);}
 history(queryGuid:string,page=1){
  return this.http.get<CustomQueryDraftPage>(this.url+'/'+encodeURIComponent(queryGuid)+'/History',{params:new HttpParams().set('page',page)});
 }
}
