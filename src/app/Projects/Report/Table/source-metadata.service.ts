import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

export interface SourceColumn {
    columnName: string;
    dataType: string;
    systemTypeId?: number;
    isPrimaryKey: boolean;
}
export interface SqlSourceInfo {
    objectType: 'Table' | 'View';
    schema: string;
    name: string;
    columns: SourceColumn[];
    registeredFields?: {guid: string; columnName: string; label: string}[];
    orgColumnName?: string | null;
    softDeleteColumnName?: string | null;
    requiresOrgLocation: boolean;
}
@Injectable({providedIn:'root'})
export class SourceMetadataService {
    constructor(private http: HttpClient) {}
    inspect(sqlDatabaseGUID:string,schema:string,name:string,tableGuid?:string) {
        return this.http.get<SqlSourceInfo>(environment.devUrl + '/Report/Table/InspectSource',{params:{sqlDatabaseGUID,schema,name,...(tableGuid ? {tableGuid} : {})}});
    }
}
