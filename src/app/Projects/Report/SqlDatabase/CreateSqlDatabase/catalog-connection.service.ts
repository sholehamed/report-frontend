import { HttpClient } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { Report_BASE_URL } from '../../../../Services/Report-client';

export interface CatalogConnectionAccess {enabled:boolean;canManage:boolean;developmentTrustAllowed:boolean;}
export interface CatalogConnectionSettings {
    catalogGuid:string;databaseName:string;mode:'stored'|'configuration'|'none';
    server:string|null;port:number|null;dataSource?:string|null;username:string|null;trustServerCertificate:boolean;version:string|null;
}
export interface CatalogConnectionInput {
    server:string;port:number|null;username:string;password:string|null;
    trustServerCertificate:boolean;expectedVersion:string|null;
}
@Injectable({providedIn:'root'})
export class CatalogConnectionService {
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    private get url(){return this.base.replace(/\/$/,'')+'/Report/SqlDatabase/CustomConnection';}
    access(){return this.http.get<CatalogConnectionAccess>(this.url+'/Access');}
    read(guid:string){return this.http.get<CatalogConnectionSettings>(this.url+'/'+encodeURIComponent(guid));}
    test(guid:string,input:CatalogConnectionInput){return this.http.post<{success:boolean}>(this.url+'/'+encodeURIComponent(guid)+'/Test',input);}
    save(guid:string,input:CatalogConnectionInput){return this.http.put<CatalogConnectionSettings>(this.url+'/'+encodeURIComponent(guid),input);}
}
