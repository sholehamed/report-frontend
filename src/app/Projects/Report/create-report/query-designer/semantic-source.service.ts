import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
export interface SemanticItem {guid:string;name:string}
export interface SemanticPath {hash:string;title:string;level:number}
export interface DiagramNode {guid:string;parentGuid:string|null;title:string;path:string;level:number;isRoot:boolean;hasFields:boolean;parentFieldGuid:string|null;childFieldGuid:string|null;parentFieldTitle:string|null;childFieldTitle:string|null;conditionCount:number}
@Injectable({providedIn:'root'})
export class SemanticSourceService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer';}
 catalogs(){return this.http.get<SemanticItem[]>(this.url+'/Catalogs');}
 sources(id:string){return this.http.get<SemanticItem[]>(this.url+'/Sources/'+encodeURIComponent(id));}
 paths(report:string,target:string){return this.http.get<SemanticPath[]>(this.url+'/Paths/'+encodeURIComponent(report)+'/'+encodeURIComponent(target));}
}
