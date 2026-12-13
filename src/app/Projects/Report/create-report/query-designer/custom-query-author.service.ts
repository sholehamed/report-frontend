import {Injectable,Inject} from '@angular/core';
import {HttpClient,HttpParams} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {CustomQueryDraft,CustomQueryDraftSnapshot,QueryDraftAnalysis,SaveCustomQueryDraft} from './custom-query-draft';

export interface CustomQueryAuthorAccess {canAuthor:boolean;executionAllowed:false}
export interface CustomQueryDraftItem {queryGuid:string;revisionGuid:string;version:number;title:string;created:string}
export interface CustomQueryDraftPage {page:number;hasMore:boolean;items:CustomQueryDraftItem[]}

@Injectable({providedIn:'root'})
export class CustomQueryAuthorService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/CustomQueries';}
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
 history(queryGuid:string,page=1){
  return this.http.get<CustomQueryDraftPage>(this.url+'/'+encodeURIComponent(queryGuid)+'/History',{params:new HttpParams().set('page',page)});
 }
}
