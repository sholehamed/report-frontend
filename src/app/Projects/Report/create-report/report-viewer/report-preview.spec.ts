/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ReportPreviewService,displayValue} from './report-preview.service';
describe('Report preview contract',()=>{
    it('retains zero, false and empty text rather than treating them as null',()=>{
        expect(displayValue(0)).toBe('0');expect(displayValue(false)).toBe('خیر');expect(displayValue('')).toBe('');expect(displayValue(null)).toBe('—');
    });
    it('reads headers and rows together using server paging',async()=>{
        const base='http://127.0.0.1:1006';
        TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
        const http=TestBed.inject(HttpTestingController);
        const result=firstValueFrom(TestBed.inject(ReportPreviewService).read('r',2,25));
        const req=http.expectOne(base+'/Report/Report/Preview/r');expect(req.request.body).toEqual({pageNumber:2,pageSize:25});
        req.flush({columns:[{name:'col_id',persianName:'تعداد'}],data:[{col_id:0}],totalCount:26,pageNumber:2,pageSize:25,totalPages:2});
        const page=await result;expect(page.data[0][page.columns[0].name]).toBe(0);http.verify();
    });
});
