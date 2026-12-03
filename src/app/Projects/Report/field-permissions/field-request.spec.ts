/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {FieldClient,FieldWithPaginationQuery,Report_BASE_URL} from '../../../Services/Report-client';

describe('Field tree request contract',()=>{
    const table='bc3445f8-4a65-4b0b-bfd6-52835c68b9dd';
    const field='00000000-0000-4000-8000-000000000001';
    const base='http://127.0.0.1:1006';
    beforeEach(()=>TestBed.configureTestingModule({providers:[
        provideHttpClient(),provideHttpClientTesting(),FieldClient,{provide:Report_BASE_URL,useValue:base}
    ]}));
    afterEach(()=>TestBed.inject(HttpTestingController).verify());
    it('preserves table GUID in derived query constructor and serialized body',()=>{
        const query=new FieldWithPaginationQuery({tableGUID:table,pageNumber:1,pageSize:200,filters:[]});
        expect(query.tableGUID).toBe(table);
        expect(JSON.parse(JSON.stringify(query)).tableGUID).toBe(table);
    });
    it('sends the selected table GUID and reads real paginated DTO shape',async()=>{
        const query=new FieldWithPaginationQuery();
        query.tableGUID=table;query.pageNumber=1;query.pageSize=200;query.sortBy='GUID';query.isDescending=false;query.filters=[];
        const promise=firstValueFrom(TestBed.inject(FieldClient).getFieldWithPagination(query));
        const request=TestBed.inject(HttpTestingController).expectOne(base+'/Report/Field/BindPaging');
        expect(request.request.method).toBe('POST');
        expect(JSON.parse(request.request.body)).toEqual({tableGUID:table,pageNumber:1,pageSize:200,sortBy:'GUID',isDescending:false,filters:[]});
        request.flush(new Blob([JSON.stringify({data:[{guid:field,name:'عنوان',enName:'Title',fieldType:'nvarchar'}],pageNumber:1,totalPages:1,totalCount:1,hasNextPage:false,hasPreviousPage:false})],{type:'application/json'}));
        const result=await promise;
        expect(result.data?.[0].guid).toBe(field);
        expect(result.data?.[0].name).toBe('عنوان');
    });
});
