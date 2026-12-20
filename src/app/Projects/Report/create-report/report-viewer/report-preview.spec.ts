/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom,Subject,NEVER,of} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {IndependentReportService} from '../query-designer/independent-report.service';
import {CustomQueryAuthorService} from '../query-designer/custom-query-author.service';
import {ReportViewerComponent} from './report-viewer.component';
import {ReportExportService} from '../export/report-export.service';
import {LegacyPivotComponent,verifyLegacyPivot} from './legacy-pivot.component';
import {LegacyPivotRequest,ReportPreviewService,ReportPreview,displayValue} from './report-preview.service';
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
 it('adapts query pages to the ordinary grid and pins the same filters for download',()=>{
  const id='00000000-0000-0000-0000-000000000001';
  const api=jasmine.createSpyObj<ReportPreviewService>('preview',['read']);
  const exports=jasmine.createSpyObj<ReportExportService>('export',['file','pdf']);
  const independent=jasmine.createSpyObj<IndependentReportService>('independent',['definition','layoutOpen','queryPage','queryDownload']);
  const author=jasmine.createSpyObj<CustomQueryAuthorService>('author',['access']);
  author.access.and.returnValue(of({canAuthor:true,executionAllowed:false as const,canPreview:true,canDesign:true,canUseIndependentReports:true,canUseIndependentTableLayouts:true}));
  independent.definition.and.returnValue(of({guid:id,name:'گزارش',catalogGuid:id,manifest:{contractVersion:1 as const,datasets:[{datasetGuid:id,label:'گزارش',sourceKind:'query' as const,designGuid:id}]},targets:[],parameters:{contractVersion:1 as const,parameters:[]},metadataVerified:false as const,executionAllowed:false as const}));
  independent.layoutOpen.and.returnValue(of({reportGuid:id,revisionGuid:null,document:null}));
  independent.queryPage.and.callFake((reportGuid,revisionGuid,inputs,page,pageSize)=>of({reportGuid,revisionGuid,page,pageSize,totalRows:51,headers:['عنوان'],rows:Array.from({length:Math.min(pageSize,51-(page-1)*pageSize)},()=>['مقدار'])}));
  independent.queryDownload.and.returnValue(NEVER);
  const component=new ReportViewerComponent(api,exports,independent,author);
  component.reportId=id;component.queryMode=true;component.ngOnChanges({queryMode:{currentValue:true,previousValue:false,firstChange:true,isFirstChange:()=>true}});
  expect(component.queryDefinition?.guid).toBe(id);
  const values=[{parameterId:id,value:{mode:'value' as const,values:['1']}}];
  component.applyQueryFilters(values);
  expect(component.result?.columns).toEqual([{name:'c0',persianName:'عنوان'}]);
  expect(component.result?.data[0]).toEqual({c0:'مقدار'});
  component.changePage(1);
  expect(component.first).toBe(26);
  expect(component.result?.totalCount).toBe(51);
  component.download('xlsx');
  expect(independent.queryDownload).toHaveBeenCalledWith(id,null,'xlsx',values);
  expect(api.read).not.toHaveBeenCalled();expect(exports.file).not.toHaveBeenCalled();
  component.ngOnDestroy();
 });
 it('keeps the applied filter snapshot across pages and cancels outdated requests',()=>{
  const api=jasmine.createSpyObj<ReportPreviewService>('preview',['read']);
  const exports=jasmine.createSpyObj<ReportExportService>('export',['file','pdf']);
  const first=new Subject<ReportPreview>(),second=new Subject<ReportPreview>(),third=new Subject<ReportPreview>();
  api.read.and.returnValues(first,second,third);
  const component=new ReportViewerComponent(api,exports);component.reportId='r';component.load();
  const selected=[{filterGuid:'f',values:['1']}];component.applyFilters(selected);selected[0].values[0]='2';
  expect(first.observed).toBeFalse();expect(component.appliedFilters[0].values).toEqual(['1']);
  second.next(response);component.changePage(1);
  expect(api.read).toHaveBeenCalledWith('r',2,25,[{filterGuid:'f',values:['1']}],true);expect(second.observed).toBeFalse();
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
  expect(api.read).toHaveBeenCalledWith('r',1,25,[{filterGuid:'f',values:['0']}],true);component.ngOnDestroy();
 });
});

describe('RPT-51C legacy report pivot',()=>{
 const id='00000000-0000-0000-0000-000000000001',a='00000000-0000-0000-0000-000000000002',b='00000000-0000-0000-0000-000000000003',m='00000000-0000-0000-0000-000000000004';
 const request:LegacyPivotRequest={rowOutputGuids:[a],columnOutputGuids:[b],measures:[{measureGuid:m,label:'تعداد',operation:'countRows',valueOutputGuid:null}],rowSubtotals:false,columnSubtotals:false};
 const result={datasetGuid:id,sourceRows:31,measures:[{measureGuid:m,label:'تعداد',operation:'countRows' as const,value:null}],
  columns:[['الف']],rows:[{key:['ب'],cells:[['31']],totals:['31']}],columnTotals:[['31']],grandTotals:['31']};
 it('executes the saved output automatically and exports its revision rather than the raw table',async()=>{
  const base='http://127.0.0.1:1006',revision='A'.repeat(64);
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(ReportPreviewService);
  const exports=jasmine.createSpyObj<ReportExportService>('export',['file','pdf']);exports.file.and.returnValue(NEVER);
  const component=new ReportViewerComponent(api,exports);component.reportId=id;component.load();
  const req=http.expectOne(base+'/Report/Report/Preview/'+id);
  expect(req.request.body.useSavedPivot).toBeTrue();
  const columns=[{name:'a',persianName:'رشته',outputGuid:a},{name:'b',persianName:'جنسیت',outputGuid:b}];
  req.flush({columns,data:[],totalCount:31,pageNumber:1,pageSize:25,totalPages:0,pivot:result,savedPivot:request,pivotRevision:revision,pivotConfigured:true});
  expect(component.isPivot).toBeTrue();expect(component.result?.data).toEqual([]);
  component.download('xlsx');expect(exports.file).toHaveBeenCalledWith(id,'xlsx',[],revision);
  const viewer=new LegacyPivotComponent(api);viewer.reportId=id;viewer.columns=columns;viewer.savedPivot=request;viewer.pivotRevision=revision;viewer.primaryResult=result;viewer.ngOnChanges();
  expect(viewer.open).toBeFalse();expect(viewer.result?.grandTotals).toEqual(['31']);
  viewer.ngOnDestroy();component.ngOnDestroy();http.verify();
 });
 it('returns to report output after authoring a pivot without keeping the draft table open',()=>{
  const api=jasmine.createSpyObj<ReportPreviewService>('api',['read']),pending=new Subject<ReportPreview>();
  api.read.and.returnValue(pending);
  const exports=jasmine.createSpyObj<ReportExportService>('export',['pdf','file']);
  const c=new ReportViewerComponent(api,exports);c.reportId=id;c.allowPivotSave=true;
  c.result={columns:[],data:[],totalCount:0,pageNumber:1,pageSize:25,totalPages:0};
  c.startPivot();expect(c.authorPivot).toBeTrue();
  c.pivotSaved();expect(c.authorPivot).toBeFalse();expect(api.read).toHaveBeenCalledWith(id,1,25,[],true);c.ngOnDestroy();
 });
 it('uses the existing preview API with output IDs and the applied filters, not page data',async()=>{
  const base='http://127.0.0.1:1006';
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),filters=[{filterGuid:a,values:['1']}];
  const pending=firstValueFrom(TestBed.inject(ReportPreviewService).pivot(id,filters,request));
  const req=http.expectOne(base+'/Report/Report/Preview/'+id);
  expect(req.request.body).toEqual({pageNumber:1,pageSize:25,filters,pivot:request});
  req.flush({columns:[],data:[],totalCount:31,pageNumber:1,pageSize:25,totalPages:0,pivot:result});
  expect(verifyLegacyPivot((await pending).pivot,id,request).grandTotals).toEqual(['31']);
  http.verify();
 });
 it('saves the definition separately and uses only its revision when running and exporting',async()=>{
  const base='http://127.0.0.1:1006',revision='A'.repeat(64),next='B'.repeat(64),filters=[{filterGuid:a,values:['1']}];
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(ReportPreviewService),exports=TestBed.inject(ReportExportService);
  const saving=firstValueFrom(api.savePivot(id,revision,request,filters));
  const save=http.expectOne(base+'/Report/Report/Designer/Settings');
  expect(save.request.method).toBe('PUT');expect(save.request.body).toEqual({reportGuid:id,revision,pivotUpdate:{remove:false,definition:request,filters}});
  save.flush({revision:next,savedPivot:request});expect((await saving).revision).toBe(next);
  const running=firstValueFrom(api.runSavedPivot(id,filters,next));
  const run=http.expectOne(base+'/Report/Report/Preview/'+id);
  expect(run.request.body).toEqual({pageNumber:1,pageSize:25,filters,savedPivotRevision:next});
  run.flush({columns:[],data:[],totalCount:31,pageNumber:1,pageSize:25,totalPages:0,pivot:result,pivotRevision:next});
  expect((await running).pivotRevision).toBe(next);
  const csv=firstValueFrom(exports.file(id,'csv',filters,next)),file=http.expectOne(base+'/Report/Report/Export/'+id+'/csv');
  expect(file.request.body).toEqual({filters,savedPivotRevision:next});file.flush(new Blob(['a'],{type:'text/csv'}));await csv;
  const pdf=firstValueFrom(exports.pdf(id,filters,next)),pdfReq=http.expectOne(base+'/Report/Report/ExportPdfData/'+id);
  expect(pdfReq.request.body).toEqual({filters,savedPivotRevision:next});pdfReq.flush({title:'pivot',headers:['a'],rows:[['1']]});await pdf;
  http.verify();
 });
 it('restores a saved pivot and runs it against its revision without allowing viewer edits to persist',()=>{
  const revision='A'.repeat(64),pending=new Subject<ReportPreview>();
  const api=jasmine.createSpyObj<ReportPreviewService>('api',['pivot','runSavedPivot','savePivot']);
  api.runSavedPivot.and.returnValue(pending);
  const c=new LegacyPivotComponent(api);
  c.reportId=id;c.columns=[{name:'a',persianName:'الف',outputGuid:a},{name:'b',persianName:'ب',outputGuid:b}];
  c.savedPivot=request;c.pivotRevision=revision;c.ngOnChanges();c.toggle();
  expect(c.rows).toEqual([a]);expect(c.cols).toEqual([b]);expect(c.savedCurrent).toBeTrue();
  c.run();expect(api.runSavedPivot).toHaveBeenCalledWith(id,[],revision);
  pending.next({columns:[],data:[],totalCount:31,pageNumber:1,pageSize:25,totalPages:0,pivot:result,pivotRevision:revision});
  expect(c.result?.grandTotals).toEqual(['31']);expect(c.canSave).toBeFalse();
  c.saveDefinition();expect(api.savePivot).not.toHaveBeenCalled();c.ngOnDestroy();
 });
 it('accepts the complete 45,000-row ordinary report pivot and enables saving',()=>{
  const pending=new Subject<ReportPreview>(),api=jasmine.createSpyObj<ReportPreviewService>('api',['pivot']);
  api.pivot.and.returnValue(pending);
  const c=new LegacyPivotComponent(api);
  c.reportId=id;c.columns=[{name:'a',persianName:'الف',outputGuid:a},{name:'b',persianName:'ب',outputGuid:b}];
  c.allowSave=true;c.pivotRevision='A'.repeat(64);c.ngOnChanges();c.toggle();
  c.rows=[a];c.cols=[b];c.measures=structuredClone(request.measures);
  const large={...result,sourceRows:45000,rows:[{key:['ب'],cells:[['45000']],totals:['45000']}],columnTotals:[['45000']],grandTotals:['45000']};
  c.run();pending.next({columns:[],data:[],totalCount:45000,pageNumber:1,pageSize:25,totalPages:0,pivot:large});
  expect(c.result?.sourceRows).toBe(45000);expect(c.result?.grandTotals).toEqual(['45000']);
  expect(c.canSave).toBeTrue();expect(c.error).toBe('');c.ngOnDestroy();
 });
 it('rejects mismatched and malformed matrix results',()=>{
  expect(()=>verifyLegacyPivot({...result,sourceRows:2_147_483_648},id,request)).toThrow();
  expect(()=>verifyLegacyPivot({...result,measures:[{...result.measures[0],measureGuid:a}]},id,request)).toThrow();
  expect(()=>verifyLegacyPivot({...result,grandTotals:['bad']},id,request)).toThrow();
 });
 it('cancels the old request when the current report/filter changes and does not add duplicate axes',()=>{
  const api=jasmine.createSpyObj<ReportPreviewService>('api',['pivot']),pending=new Subject<ReportPreview>();
  api.pivot.and.returnValue(pending);
  const c=new LegacyPivotComponent(api);
  c.reportId=id;c.columns=[{name:'a',persianName:'الف',outputGuid:a},{name:'b',persianName:'ب',outputGuid:b}];
  c.toggle();c.addAxis('row',a);c.addAxis('column',a);expect(c.cols).toEqual([]);
  c.addAxis('column',b);
  c.run();expect(pending.observed).toBeTrue();
  expect(api.pivot.calls.mostRecent().args[2].rowOutputGuids).toEqual([a]);
  c.ngOnChanges();expect(pending.observed).toBeFalse();expect(c.result).toBeNull();expect(c.open).toBeFalse();
  c.ngOnDestroy();
 });
});
