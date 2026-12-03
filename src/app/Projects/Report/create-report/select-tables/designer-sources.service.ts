import { Injectable, Inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import { Report_BASE_URL, TableFindAllDTO } from '../../../../Services/Report-client';

@Injectable({providedIn:'root'})
export class DesignerSourcesService {
    constructor(private http:HttpClient, @Inject(Report_BASE_URL) private baseUrl:string) {}
    read(catalog:string) {
        return this.http.get<unknown>(this.baseUrl.replace(/\/$/,'')+'/Report/Table/DesignerSources/'+encodeURIComponent(catalog))
            .pipe(map(payload=>{
                if(!Array.isArray(payload)) throw new Error('DesignerSources: expected JSON array');
                return payload.map(row=>{
                    if(!row || typeof row.guid!=='string' || !row.guid)
                        throw new Error('DesignerSources: missing source GUID');
                    return TableFindAllDTO.fromJS(row);
                });
            }));
    }
}
