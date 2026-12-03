import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

export interface FieldGrant {fieldGuid:string;tableGuid:string}
export interface PermissionScope {roleGuid:string;sqlDatabaseGuid:string;grants:FieldGrant[]}
export interface PermissionChange {roleGuid:string;sqlDatabaseGuid:string;grantFieldGuids:string[];revokeFieldGuids:string[]}

@Injectable({providedIn:'root'})
export class PermissionScopeService {
    private readonly url=environment.devUrl+'/Report/Permission/Scope';
    constructor(private http:HttpClient){}
    read(role:string,catalog:string){
        return this.http.get<PermissionScope>(this.url+'/'+encodeURIComponent(role)+'/'+encodeURIComponent(catalog));
    }
    change(request:PermissionChange){
        return this.http.put<PermissionScope>(this.url,request);
    }
}
