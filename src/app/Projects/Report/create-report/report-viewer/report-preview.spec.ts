/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom,Subject} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ReportViewerComponent} from './report-viewer.component';
import {ReportExportService} from '../export/report-export.service';
import {ReportPreviewService,ReportPreview,displayValue} from './report-preview.service';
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

describe('Report viewer regression',()=>{
 const response:ReportPreview={columns:[{name:'col_id',persianName:'تعداد'}],data:[{col_id:0}],totalCount:51,pageNumber:1,pageSize:25,totalPages:3};
 it('keeps the applied filter snapshot across pages and cancels outdated requests',()=>{
  const api=jasmine.createSpyObj<ReportPreviewService>('preview',['read']);
  const exports=jasmine.createSpyObj<ReportExportService>('export',['file','pdf']);
  const first=new Subject<ReportPreview>(),second=new Subject<ReportPreview>(),third=new Subject<ReportPreview>();
  api.read.and.returnValues(first,second,third);
  const component=new ReportViewerComponent(api,exports);component.reportId='r';component.load();
  const selected=[{filterGuid:'f',values:['1']}];component.applyFilters(selected);selected[0].values[0]='2';
  expect(first.observed).toBeFalse();expect(component.appliedFilters[0].values).toEqual(['1']);
  second.next(response);component.changePage(1);
  expect(api.read).toHaveBeenCalledWith('r',2,25,[{filterGuid:'f',values:['1']}]);expect(second.observed).toBeFalse();
  component.ngOnDestroy();expect(third.observed).toBeFalse();
 });
 it('cancels the export for an old filter when a new filter is applied',()=>{
  const api=jasmine.createSpyObj<ReportPreviewService>('preview',['read']);
  const exports=jasmine.createSpyObj<ReportExportService>('export',['file','pdf']);
  api.read.and.returnValue(new Subject<ReportPreview>());
  const component=new ReportViewerComponent(api,exports);component.reportId='r';
  const cancel=spyOn(component,'cancelExport').and.callThrough();component.exporting='xlsx';
  component.applyFilters([{filterGuid:'f',values:['0']}]);
  expect(cancel).toHaveBeenCalled();expect(component.exporting).toBeNull();expect(component.page).toBe(1);expect(component.chartRefresh).toBe(1);
  expect(api.read).toHaveBeenCalledWith('r',1,25,[{filterGuid:'f',values:['0']}]);component.ngOnDestroy();
 });
});
