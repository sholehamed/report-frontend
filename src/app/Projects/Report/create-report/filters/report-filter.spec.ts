/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {filterPayload,validRuntime,RuntimeFilterDto,ReportFilterService} from './report-filter.service';
import {ReportPreviewService} from '../report-viewer/report-preview.service';
import {ReportChartService} from '../charts/report-chart.service';
describe('Runtime report filters',()=>{
 const defs:RuntimeFilterDto[]=[{definition:{guid:'gender',fieldGuid:'f',label:'Gender',control:'multi',operator:'in',options:[]},fieldType:'number'},{definition:{guid:'date',fieldGuid:'d',label:'Date',control:'range',operator:'between',options:[]},fieldType:'date'}];
 it('keeps zero, omits blank values and blocks incomplete ranges',()=>{expect(filterPayload(defs,{gender:['0'],date:['','']})).toEqual([{filterGuid:'gender',values:['0']}]);expect(validRuntime(defs,{date:['2026-01-01','']})).toBeFalse();});
 it('sends identical applied filters to grid and chart',async()=>{
 const base='http://127.0.0.1:1006';TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
 const http=TestBed.inject(HttpTestingController),filters=filterPayload(defs,{gender:['0']});
 const a=firstValueFrom(TestBed.inject(ReportPreviewService).read('r',1,25,filters));
 const b=firstValueFrom(TestBed.inject(ReportChartService).read('r','c',filters));
 const grid=http.expectOne(base+'/Report/Report/Preview/r');expect(grid.request.body.filters).toEqual(filters);grid.flush({columns:[],data:[],totalCount:0,pageNumber:1,pageSize:25,totalPages:0});
 const chart=http.expectOne(base+'/Report/Report/Charts/r');expect(chart.request.body).toEqual({chartGuid:'c',filters});chart.flush([]);await a;await b;http.verify();
 });
});

describe('Dynamic lookup options',()=>{
 it('requests a scoped page and preserves selected values independently of the page',async()=>{
  const base='http://127.0.0.1:1006';TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(ReportFilterService);
  const loaded=firstValueFrom(api.lookup('report','filter','واحد',2));
  const req=http.expectOne(r=>r.url===base+'/Report/Report/Filters/report/filter/Options');
  expect(req.request.params.get('search')).toBe('واحد');expect(req.request.params.get('page')).toBe('2');
  req.flush({options:[{value:'2',label:'مالی'}],page:2,hasMore:true});
  expect((await loaded).options[0].label).toBe('مالی');
  const definitions:RuntimeFilterDto[]=[{definition:{guid:'filter',fieldGuid:'id',label:'واحد',control:'multi',operator:'in',options:[],lookupLabelFieldGuid:'label'},fieldType:'number'}];
  expect(filterPayload(definitions,{filter:['1','2']})).toEqual([{filterGuid:'filter',values:['1','2']}]);
  expect(validRuntime(definitions,{filter:Array.from({length:101},(_,i)=>String(i))})).toBeFalse();http.verify();
 });
});
