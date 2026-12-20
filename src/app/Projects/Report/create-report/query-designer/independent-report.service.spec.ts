/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {By} from '@angular/platform-browser';
import {FormulaOperandsComponent} from '../output-design/formula-operands.component';
import {commonFormulaKinds,compileCommonFormula,readCommonFormula} from './independent-formula-adapter';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom,Observable,of,Subject,throwError} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {IndependentReportService,IndependentDatasetManifest,IndependentDraft,IndependentSavedDefinition,IndependentReportPreview} from './independent-report.service';
import {IndependentExpressionEditorComponent} from './independent-expression-editor.component';
import {ExpressionCatalog,ExpressionValidation,ExpressionProgram,readExpressionBaseline} from './independent-expression';
import {defaultPrintSettings} from './independent-print-settings';
import {ParameterDocument,ParameterInput} from './parameter-profile.service';

import {IndependentExportJobService,ExportJobRequest,ExportJobView,verifiedJob} from './independent-export-job.service';
import {IndependentExportJobComponent} from './independent-export-job.component';
import {IndependentExportHistoryComponent} from './independent-export-history.component';
import {ParameterDesignerComponent} from './parameter-designer.component';
import {SimpleChange} from '@angular/core';
import {provideNoopAnimations} from '@angular/platform-browser/animations';

describe('RPT-35F.6 independent report HTTP contract',()=>{
 const base='http://127.0.0.1:1006/',root=base+'Report/Report/Designer/IndependentReports';
 const manifest:IndependentDatasetManifest={contractVersion:1,datasets:[
  {datasetGuid:'d1',label:'گزارش اول',sourceKind:'query',designGuid:'q1'},
  {datasetGuid:'d2',label:'گزارش دوم',sourceKind:'composition',designGuid:'c1'}
 ]};
 const document:ParameterDocument={contractVersion:1,parameters:[]};
 const inputs:ParameterInput[]=[{parameterId:'p1',value:{mode:'null',values:[]}}];
 const draft:IndependentDraft={draftGuid:'draft',expiresAt:'2026-12-14T10:00:00Z',catalogGuid:'catalog',
  manifest,targets:[],metadataVerified:false,executionAllowed:false};
 const definition:IndependentSavedDefinition={guid:'report',name:'گزارش',catalogGuid:'catalog',manifest,
  targets:[],parameters:document,metadataVerified:false,executionAllowed:false};
 const schemas={schemas:[],metadataVerified:true as const,executionAllowed:false as const};
 const options={page:1,hasMore:false,options:[{value:'0',label:'صفر'}]};
 const preview:IndependentReportPreview={guid:'report',name:'گزارش',datasets:[],metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800};
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());

 async function check<T>(request:Observable<T>,suffix:string,body:object,result:T){
  const value=firstValueFrom(request);
  const pending=TestBed.inject(HttpTestingController).expectOne(root+'/'+suffix);
  expect(pending.request.method).toBe('POST');
  expect(pending.request.body).toEqual(body);
  pending.flush(result as any);
  expect<unknown>(await value).toEqual(result);
 }
 it('allows guided single-query downloads without sample rows or a saved layout',()=>{
  const report='12345678-1234-1234-1234-123456789abc';
  const ready={...definition,guid:report,manifest:{contractVersion:1 as const,datasets:[manifest.datasets[0]]}};
  const api=jasmine.createSpyObj<IndependentReportService>('IndependentReportService',['layoutOpen','queryDownload']);
  api.layoutOpen.and.returnValue(of({reportGuid:report,revisionGuid:null,document:null}));
  const pending=new Subject<{blob:Blob;name:string}>();
  api.queryDownload.and.returnValue(pending);
  const designer=new ParameterDesignerComponent(null!,null!,null!,api);
  Object.defineProperty(designer,'independentExportJobsEnabled',{value:true});
  designer.guided=true;designer.independentTableLayoutsEnabled=true;
  designer.independentDefinition=ready;designer.targetsReady=true;
  expect(designer.independentResult).toBeNull();
  expect(designer.directQueryExport).toBeTrue();
  expect(designer.canPreview).toBeTrue();
  designer.downloadQuery('xlsx');
  expect(api.layoutOpen).toHaveBeenCalledOnceWith(report,[]);
  expect(api.queryDownload).toHaveBeenCalledOnceWith(report,null,'xlsx',[]);
  expect(designer.busy).toBeTrue();
  designer.cancel();
  designer.independentDefinition=definition;
  expect(designer.directQueryExport).toBeFalse();
  designer.downloadQuery('pdf');
  expect(api.queryDownload).toHaveBeenCalledTimes(1);
  designer.ngOnDestroy();
 });
 it('requests a bounded query page using the existing authenticated route',async()=>{
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const report='12345678-1234-1234-1234-123456789abc';
  const page=firstValueFrom(api.queryPage(report,null,inputs,901,50));
  const pending=http.expectOne(base+'Report/IndependentQueryExports/Download');
  expect(pending.request.body).toEqual({reportGuid:report,expectedRevisionGuid:null,format:'page',inputs,page:901,pageSize:50});
  const result={reportGuid:report,revisionGuid:null,page:901,pageSize:50,totalRows:45001,headers:['نام'],rows:[['آخرین ردیف']]};
  pending.flush(result);
  expect(await page).toEqual(result);
 });
 it('keeps the query viewer page and full download independent',()=>{
  const report='12345678-1234-1234-1234-123456789abc';
  const api=jasmine.createSpyObj<IndependentReportService>('IndependentReportService',['layoutOpen','queryPage','queryDownload']);
  api.layoutOpen.and.returnValue(of({reportGuid:report,revisionGuid:null,document:null}));
  api.queryPage.and.callFake((id,revision,values,page,pageSize)=>of({reportGuid:id,revisionGuid:revision,page,pageSize,
   totalRows:45001,headers:['نام'],rows:Array.from({length:Math.min(pageSize,45001-(page-1)*pageSize)},()=>['داده'])}));
  api.queryDownload.and.returnValue(new Subject<{blob:Blob;name:string}>());
  const designer=new ParameterDesignerComponent(null!,null!,null!,api);
  Object.defineProperty(designer,'independentExportJobsEnabled',{value:true});
  designer.guided=true;designer.viewOnly=true;designer.independentTableLayoutsEnabled=true;
  designer.independentDefinition={...definition,guid:report,manifest:{contractVersion:1,datasets:[manifest.datasets[0]]}};
  designer.targetsReady=true;
  designer.downloadQuery('xlsx');
  expect(api.queryDownload).not.toHaveBeenCalled();
  designer.preview();
  expect(designer.queryPageResult?.rows.length).toBe(50);
  expect(designer.queryPageCount).toBe(901);
  designer.loadQueryPage(901);
  expect(designer.queryPageResult?.rows.length).toBe(1);
  designer.downloadQuery('xlsx');
  expect(api.queryDownload).toHaveBeenCalledOnceWith(report,null,'xlsx',[]);
  designer.ngOnDestroy();
 });
 it('downloads full query Excel and CSV with exact revision and detached inputs',async()=>{
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const report='12345678-1234-1234-1234-123456789abc',revision='87654321-1234-1234-1234-123456789abc';
  for(const [format,mime,extension] of [
   ['xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx'],
   ['csv','application/zip','zip']
  ] as const){
   const expected=format==='csv'?null:revision;
   const requestInputs=structuredClone(inputs);
   const file=firstValueFrom(api.queryDownload(report,expected,format,requestInputs));
   requestInputs[0].value.values.push('changed');
   const pending=http.expectOne(base+'Report/IndependentQueryExports/Download');
   expect(pending.request.method).toBe('POST');
   expect(pending.request.responseType).toBe('blob');
   expect(pending.request.body).toEqual({reportGuid:report,expectedRevisionGuid:expected,format,inputs});
   const blob=new Blob(['file'],{type:mime});pending.flush(blob);
   expect(await file).toEqual({blob,name:'report-'+report.replace(/-/g,'')+'.'+extension});
  }
  const bad=firstValueFrom(api.queryDownload(report,null,'xlsx',[]));
  const rejected=expectAsync(bad).toBeRejected();
  http.expectOne(base+'Report/IndependentQueryExports/Download').flush(new Blob(['error'],{type:'application/json'}));
  await rejected;
 });
 it('renders authorized query PDF data in the ordinary browser engine and pins revision',async()=>{
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const report='12345678-1234-1234-1234-123456789abc',revision='87654321-1234-1234-1234-123456789abc';
  const file=firstValueFrom(api.queryDownload(report,revision,'pdf',inputs));
  const pending=http.expectOne(base+'Report/IndependentQueryExports/Download');
  expect(pending.request.responseType).toBe('json');
  expect(pending.request.body).toEqual({reportGuid:report,expectedRevisionGuid:revision,format:'pdf',inputs,clientPdf:true});
  const data={reportGuid:report,revisionGuid:revision,title:'گزارش',sections:[
    {data:{title:'گزارش',headers:['نام'],rows:[['سطر اول'],['سطر دوم']]},chartOnly:false}
   ],printSettings:null,printFont:null};
  pending.flush(data);
  const output=await file;
  expect(output.name).toBe('report-'+report.replace(/-/g,'')+'.pdf');
  expect(output.blob.type).toBe('application/pdf');
  expect(await output.blob.slice(0,5).text()).toBe('%PDF-');
  const stale=firstValueFrom(api.queryDownload(report,revision,'pdf',[]));
  const rejection=expectAsync(stale).toBeRejected();
  http.expectOne(base+'Report/IndependentQueryExports/Download').flush({...data,revisionGuid:null});
  await rejection;
 });
 it('captures, reads and discards a server-owned draft',async()=>{
  const api=TestBed.inject(IndependentReportService);
  await check(api.capture(manifest),'Draft/Capture',{manifest},draft);
  await check(api.readDraft('draft'),'Draft/Read',{draftGuid:'draft'},draft);
  await check(api.discard('draft'),'Draft/Discard',{draftGuid:'draft'},true);
 });
 it('validates, saves and requests draft options without trusted identity fields',async()=>{
  const api=TestBed.inject(IndependentReportService);
  await check(api.validate('draft',document),'Draft/Validate',{draftGuid:'draft',document},schemas);
  await check(api.validate('draft',document,[]),'Draft/Validate',{draftGuid:'draft',document,sampleInputs:[]},schemas);
  await check(api.create('draft','گزارش',document,inputs),'Create',
   {draftGuid:'draft',name:'گزارش',document,sampleInputs:inputs},{...schemas,guid:'report',name:'گزارش'});
  await check(api.draftOptions('draft',document,'p1',2,'صفر',[]),'Draft/Options',
   {draftGuid:'draft',document,parameterId:'p1',page:2,search:'صفر',inputs:[]},options);
 });
 it('lists, reopens, looks up and previews saved reports with independent outputs',async()=>{
  const api=TestBed.inject(IndependentReportService);
  await check(api.list(),'List',{page:1},{page:1,hasMore:false,items:[{guid:'report',name:'گزارش'}]});
  await check(api.definition('report'),'Definition',{reportGuid:'report'},definition);
  await check(api.options('report','p1'),'Options',{reportGuid:'report',parameterId:'p1',page:1},options);
  await check(api.options('report','p1',1,'',[]),'Options',{reportGuid:'report',parameterId:'p1',page:1,search:'',inputs:[]},options);
  await check(api.preview('report'),'Preview',{reportGuid:'report'},preview);
  await check(api.preview('report',null),'Preview',{reportGuid:'report',inputs:null},preview);
  await check(api.preview('report',inputs),'Preview',{reportGuid:'report',inputs},preview);
 });
 it('requests saved layout preview using only report identity and typed inputs',async()=>{
  const api=TestBed.inject(IndependentReportService);
  await check(api.layoutPreview('report',inputs),'Layout/Preview',{reportGuid:'report',inputs},
   {reportGuid:'report',revisionGuid:null,preview,tables:[]});
 });
 it('sends exact revision, proposed print settings and explicit reset without scope fields',async()=>{
  const api=TestBed.inject(IndependentReportService),settings=defaultPrintSettings();
  const reference={familyId:'vazirmatn',versionId:'a'.repeat(64)};
  await check(api.printSave('report',null,settings,inputs),'Print/Save',{reportGuid:'report',expectedRevisionGuid:null,settings,inputs},
   {reportGuid:'report',revisionGuid:'revision',document:{contractVersion:1,tables:[],printSettings:settings}});
  await check(api.printSave('report','revision',null,inputs),'Print/Save',{reportGuid:'report',expectedRevisionGuid:'revision',settings:null,inputs},
   {reportGuid:'report',revisionGuid:'revision2',document:{contractVersion:1,tables:[]}});
  await check(api.printFonts('report',inputs),'Print/Fonts',{reportGuid:'report',inputs},{fonts:[]});
  await check(api.printFontPreview('report',reference,inputs),'Print/FontPreview',{reportGuid:'report',reference,inputs},
   {reference,regularFormat:'woff2',regularBase64:'AA==',hasBold:false,boldFormat:null,boldBase64:null});
  await check(api.printPdfPreview('report','revision',settings,inputs),'Print/PdfPreview',
   {reportGuid:'report',expectedRevisionGuid:'revision',settings,inputs},
   {reportGuid:'report',revisionGuid:'revision',pdfBase64:'JVBERi0=',sampleOnly:true});
 });
 it('propagates denied writes without retry or fallback',async()=>{
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const result=firstValueFrom(api.create('draft','گزارش',document));
  const rejected=expectAsync(result).toBeRejected();
  http.expectOne(root+'/Create').flush({message:'غیرمجاز'},{status:400,statusText:'Bad Request'});
  await rejected;
  http.expectNone(()=>true);
 });
 it('cancels the actual HTTP request when unsubscribed',()=>{
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const subscription=api.preview('report').subscribe();
  const request=http.expectOne(root+'/Preview');
  subscription.unsubscribe();
  expect(request.cancelled).toBeTrue();
 });
});


describe('RPT-36E.10 asynchronous export jobs',()=>{
 const base='http://127.0.0.1:1006/',root=base+'Report/IndependentExportJobs';
 const reportGuid='11111111-1111-4111-8111-111111111111',revision='22222222-2222-4222-8222-222222222222',
  id='33333333-3333-4333-8333-333333333333',key='44444444-4444-4444-8444-444444444444';
 const request:ExportJobRequest={reportGuid,expectedRevision:revision,format:'csv',idempotencyKey:key,inputs:[]};
 const queued:ExportJobView={id,status:'Queued',revision:1,format:'csv',created:'2026-12-16T00:00:00Z',updated:'2026-12-16T00:00:00Z',canDownload:false};
 const ready:ExportJobView={...queued,status:'Succeeded',revision:4,canDownload:true};
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());

 it('sends exact pinned revision and idempotency key and never sends client identity',async()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const extended={...request,owner:'not trusted',definitionStamp:'not trusted'};
  const result=firstValueFrom(api.enqueue(extended));
  const pending=http.expectOne(root+'/');
  expect(pending.request.method).toBe('POST');
  expect(pending.request.body).toEqual(request);
  pending.flush(queued);
  expect(await result).toEqual(queued);
 });
 it('reads status, cancels using exact revision and downloads ZIP with a safe filename',async()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const status=firstValueFrom(api.status(id));
  const read=http.expectOne(root+'/'+id);expect(read.request.method).toBe('GET');read.flush(queued);
  expect(await status).toEqual(queued);
  const cancelled=firstValueFrom(api.cancel(queued));
  const cancel=http.expectOne(root+'/'+id+'/Cancel');expect(cancel.request.method).toBe('POST');
  expect(cancel.request.body).toEqual({revision:1});cancel.flush({...queued,status:'Cancelled',revision:2});
  expect((await cancelled).status).toBe('Cancelled');
  const file=firstValueFrom(api.download(ready));
  const download=http.expectOne(root+'/'+id+'/Download');expect(download.request.responseType).toBe('blob');
  const bytes=new Blob(['PK'],{type:'application/zip'});download.flush(bytes);
  expect(await file).toEqual({blob:bytes,name:'report-'+id.replace(/-/g,'')+'.zip'});
 });
 it('rejects invalid status, mismatched id, unsafe revision and invalid download content',async()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const status=firstValueFrom(api.status(id));const rejected=expectAsync(status).toBeRejected();
  http.expectOne(root+'/'+id).flush({...ready,id:key});await rejected;
  expect(()=>verifiedJob({...queued,revision:Number.MAX_SAFE_INTEGER+1})).toThrow();
  expect(()=>verifiedJob({...queued,canDownload:true})).toThrow();
  expect(()=>api.download(queued)).toThrow();
  const file=firstValueFrom(api.download(ready));const failed=expectAsync(file).toBeRejected();
  http.expectOne(root+'/'+id+'/Download').flush(new Blob(['bad'],{type:'text/html'}));await failed;
 });
 it('keeps the same request after uncertain admission and tears down pending requests',()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const panel=new IndependentExportJobComponent(api);panel.reportGuid=reportGuid;panel.revision=revision;panel.inputs=[];
  panel.ngOnInit();
  // Seed the pending request directly, independent of browser secure-context support.
  panel.request=structuredClone(request);panel.retry();
  const first=http.expectOne(root+'/');expect(first.request.body).toEqual(request);
  first.flush({}, {status:503,statusText:'Unavailable'});
  expect(panel.request).toEqual(request);
  panel.retry();
  const retry=http.expectOne(root+'/');expect(retry.request.body).toEqual(request);
  retry.flush(queued);
  expect(panel.job).toEqual(queued);expect(panel.request).toBeNull();
  panel.refresh();
  const poll=http.expectOne(root+'/'+id);
  panel.ngOnDestroy();
  expect(poll.cancelled).toBeTrue();
 });
 it('stops polling after a cancellation conflict and allows status reconciliation',()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const panel=new IndependentExportJobComponent(api);panel.reportGuid=reportGuid;panel.revision=revision;panel.ngOnInit();
  panel.job=queued;
  panel.cancel();const cancel=http.expectOne(root+'/'+id+'/Cancel');
  cancel.flush({}, {status:400,statusText:'Bad Request'});
  expect(panel.job).toEqual(queued);expect(panel.error).not.toBe('');
  panel.refresh();http.expectOne(root+'/'+id).flush(ready);
  expect(panel.job).toEqual(ready);expect(panel.active).toBeFalse();
  panel.reset();expect(panel.job).toBeNull();panel.ngOnDestroy();
 });
});


describe('RPT-36E.11b authorized history and resume',()=>{
 const base='http://127.0.0.1:1006/',root=base+'Report/IndependentExportJobs';
 const report='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
 const queued:ExportJobView={id,status:'Queued',revision:1,format:'csv',created:'2026-12-16T00:00:00Z',updated:'2026-12-16T00:00:00Z',canDownload:false};
 const ready:ExportJobView={...queued,status:'Succeeded',revision:3,canDownload:true};
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());
 function history(page:number){
  return TestBed.inject(HttpTestingController).expectOne(req=>req.url===root+'/History'&&req.params.get('reportGuid')===report&&req.params.get('page')===String(page));
 }
 it('requests only report and page and permits empty authorized pages with more candidates',async()=>{
  const api=TestBed.inject(IndependentExportJobService);
  const response=firstValueFrom(api.history(report,2));const pending=history(2);
  expect(pending.request.method).toBe('GET');expect(pending.request.params.keys().sort()).toEqual(['page','reportGuid']);
  pending.flush({page:2,hasMore:true,items:[]});
  expect(await response).toEqual({page:2,hasMore:true,items:[]});
  expect(()=>api.history(report,101)).toThrow();
 });
 it('rejects duplicate IDs, wrong pages and oversized history',async()=>{
  const api=TestBed.inject(IndependentExportJobService);
  for(const body of [{page:1,hasMore:false,items:[queued,queued]},
   {page:2,hasMore:false,items:[]},{page:1,hasMore:false,items:Array(11).fill(queued)}]){
   const result=firstValueFrom(api.history(report));const rejected=expectAsync(result).toBeRejected();
   history(1).flush(body);await rejected;
  }
 });
 it('loads history only on request, reopens a job with fresh status, and cancels using the latest revision',()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const panel=new IndependentExportHistoryComponent(api);panel.reportGuid=report;
  panel.ngOnChanges({reportGuid:new SimpleChange(undefined,report,true)});
  http.expectNone(()=>true);
  panel.toggle();history(1).flush({page:1,hasMore:true,items:[]});
  expect(panel.hasMore).toBeTrue();
  panel.load(2);history(2).flush({page:2,hasMore:false,items:[queued]});
  panel.select(queued);expect(panel.selected).toBeNull();
  http.expectOne(root+'/'+id).flush({...queued,status:'Running',revision:2});
  expect(panel.selected?.revision).toBe(2);
  panel.cancel();const cancel=http.expectOne(root+'/'+id+'/Cancel');
  expect(cancel.request.body).toEqual({revision:2});
  cancel.flush({...queued,status:'Cancelled',revision:3});
  expect(panel.selected?.status).toBe('Cancelled');expect(panel.items[0].status).toBe('Cancelled');
  panel.toggle();expect(panel.items).toEqual([]);expect(panel.selected).toBeNull();
  panel.ngOnDestroy();
 });
 it('removes stale inaccessible metadata and reconciles failed selection with server',()=>{
  const api=TestBed.inject(IndependentExportJobService),http=TestBed.inject(HttpTestingController);
  const panel=new IndependentExportHistoryComponent(api);panel.reportGuid=report;
  panel.toggle();history(1).flush({page:1,hasMore:false,items:[ready]});
  panel.select(ready);
  http.expectOne(root+'/'+id).flush({}, {status:404,statusText:'Not Found'});
  expect(panel.items).toEqual([]);expect(panel.selected).toBeNull();expect(panel.error).not.toBe('');
  panel.download();http.expectNone(root+'/'+id+'/Download');
  panel.refresh();http.expectOne(root+'/'+id).flush(ready);
  expect(panel.selected?.canDownload).toBeTrue();
  panel.ngOnDestroy();
 });
 it('aborts in-flight history and clears all state on report change',()=>{
  const api=TestBed.inject(IndependentExportJobService);
  const panel=new IndependentExportHistoryComponent(api);panel.reportGuid=report;
  panel.toggle();const pending=history(1);
  panel.reportGuid=id;panel.ngOnChanges({reportGuid:new SimpleChange(report,id,false)});
  expect(pending.cancelled).toBeTrue();expect(panel.open).toBeFalse();expect(panel.items).toEqual([]);
  panel.ngOnDestroy();
 });
});

describe('RPT-38h typed expression editor',()=>{
 const reportGuid='ea072bd7-9fc8-46ae-bbef-a6df7290898a',datasetGuid='e7fa7784-0255-4efa-b430-5291a3863190';
 const field={ordinal:1,sqlType:231,maxLength:80,precision:0,scale:0,nullable:true};
 const preview:IndependentReportPreview={guid:reportGuid,name:'گزارش',metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800,
  datasets:[{datasetGuid,label:'آزمایش‌ها',columns:[{...field,label:'نام آزمایش',sqlTypeName:'nvarchar'}],rows:[['خون']],hasMore:false,previewLimit:100}]};
 const catalog:ExpressionCatalog={reportGuid,datasetGuid,scope:'row',fields:[{field,label:'نام آزمایش',valueType:'text',aggregates:['count']}],
  parameters:[],datasetAggregates:['countRows'],functions:[{kind:'concat',operands:['text','text'],resultType:'text'},{kind:'if',operands:['boolean','T','T'],resultType:'T'}],
  maxSymbols:256,maxDefinitions:64,maxNodes:512,maxDepth:12,maxTextLength:4096};
 function setup(){
  const api=jasmine.createSpyObj<IndependentReportService>('api',['expressionCatalog','expressionValidate','expressionPreview','layoutOpen','expressionSave','savedExpressionPreview']);
  api.expressionCatalog.and.returnValue(of(catalog));
  const c=new IndependentExpressionEditorComponent(api);c.preview=preview;c.toggle();c.chooseDataset(datasetGuid);c.addDefinition();
  const d=c.definitions[0];c.setType(d,'text');return {api,c,d};
 }
 it('persists format choices in the draft and removes conditions when their boolean cells disappear',()=>{
  const {c,d}=setup();c.addDefinition();const condition=c.definitions[1];
  c.setType(condition,'boolean');c.changeLiteral(condition,condition.expression,'true');
  c.setFormatCondition(d,condition.cellGuid);c.setFormatTone(d,'negative');c.setFormatTarget(d,'row');
  expect(c.program.definitions[0].conditionalFormat).toEqual({conditionCellGuid:condition.cellGuid,tone:'negative',wholeRow:true});
  c.setFormatCondition(condition,condition.cellGuid);c.setFormatTarget(condition,'row');
  expect(condition.conditionalFormat?.wholeRow).toBeFalse();
  c.removeDefinition(condition);
  expect(c.program.definitions[0].conditionalFormat).toBeUndefined();
 });
 it('builds nested text expressions using catalog references and server-only computation',()=>{
  const {api,c,d}=setup();
  c.changeKind(d,d.expression,'text','concat',1);
  c.changeKind(d,d.expression.left!,'text','reference',2);
  expect(c.canPreview).toBeFalse();
  const fieldOption=c.referenceOptions(d,'text')[0];
  expect(fieldOption.label).toBe('فیلد: نام آزمایش');
  c.changeReference(d,d.expression.left!,'text',fieldOption.value);
  c.changeLiteral(d,d.expression.right!,' — نتیجه');
  expect(c.canPreview).toBeTrue();
  const p=c.program,symbolGuid=p.bindings[0].symbolGuid;
  expect(p.bindings[0]).toEqual({symbolGuid,sourceKind:'field',field});
  expect(p.definitions[0].expression).toEqual({kind:'concat',left:{kind:'reference',referenceGuid:symbolGuid},right:{kind:'literal',literalType:'text',literal:' — نتیجه'}});
  const symbols=[{symbolGuid,sourceKind:'field' as const,valueType:'text' as const,label:'نام آزمایش'}];
  api.expressionValidate.and.returnValue(of({reportGuid,program:p,symbols,requiresComplete:false}));
  api.expressionPreview.and.returnValue(of({reportGuid,datasetGuid,scope:'row',complete:true,rowsRead:1,hasMore:false,symbols,
   rows:[[{cellGuid:d.cellGuid,valueType:'text',value:'خون — نتیجه'}]],values:[]}));
  c.generate();
  expect(api.expressionValidate).toHaveBeenCalledWith(reportGuid,p,[]);
  expect(api.expressionPreview).toHaveBeenCalledWith(reportGuid,p,[]);
  expect(c.display(c.result!.rows[0],d.cellGuid)).toBe('خون — نتیجه');
  c.ngOnDestroy();
 });
 it('does not execute invalid canonical responses and cancels validation when inputs change',()=>{
  const {api,c,d}=setup();
  const pending=new Subject<ExpressionValidation>();api.expressionValidate.and.returnValue(pending);
  c.generate();expect(c.busy).toBeTrue();
  const p=api.expressionValidate.calls.mostRecent().args[1];
  c.inputs=[{parameterId:'p1',value:{mode:'null',values:[]}}];c.ngOnChanges({inputs:new SimpleChange([],c.inputs,false)});
  pending.next({reportGuid,program:p,symbols:[],requiresComplete:false});expect(api.expressionPreview).not.toHaveBeenCalled();
  expect(c.result).toBeNull();expect(c.open).toBeFalse();
  c.toggle();c.chooseDataset(datasetGuid);c.addDefinition();const next=c.program;
  api.expressionValidate.and.returnValue(of({reportGuid,program:{...next,definitions:[{...next.definitions[0],label:'تغییر'}]},symbols:[],requiresComplete:false}));
  c.generate();expect(api.expressionPreview).not.toHaveBeenCalled();expect(c.error).not.toBe('');
  c.ngOnDestroy();
 });

 it('uses the ordinary formula form to create, validate, save and reopen a combined text column',()=>{
  const second={...field,ordinal:2},source:IndependentReportPreview={...preview,datasets:[{...preview.datasets[0],
   columns:[{...field,label:'نام',sqlTypeName:'nvarchar'},{...second,label:'نام خانوادگی',sqlTypeName:'nvarchar'}],rows:[['علی','احمدی']]}]};
  const schema:ExpressionCatalog={...catalog,fields:[{field,label:'نام',valueType:'text',aggregates:['count']},
   {field:second,label:'نام خانوادگی',valueType:'text',aggregates:['count']}]};
  const revision='11111111-1111-4111-8111-111111111111',next='22222222-2222-4222-8222-222222222222';
  const api=jasmine.createSpyObj<IndependentReportService>('api',['expressionCatalog','layoutOpen','expressionValidate','expressionSave']);
  api.expressionCatalog.and.returnValue(of(schema));
  api.layoutOpen.and.returnValue(of({reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[]}}));
  TestBed.configureTestingModule({imports:[IndependentExpressionEditorComponent],
   providers:[provideHttpClient(),provideNoopAnimations(),{provide:IndependentReportService,useValue:api}]});
  const fixture=TestBed.createComponent(IndependentExpressionEditorComponent),c=fixture.componentInstance;
  fixture.componentRef.setInput('preview',source);fixture.componentRef.setInput('inputs',[]);fixture.componentRef.setInput('guided',true);fixture.detectChanges();
  c.toggle();expect(api.layoutOpen).toHaveBeenCalledWith(reportGuid,[]);expect(c.catalog?.fields.length).toBe(2);
  c.openQuick();fixture.detectChanges();
  const form=fixture.debugElement.query(By.directive(FormulaOperandsComponent)).componentInstance as FormulaOperandsComponent;
  expect(form.supportedKinds).toEqual(['concat']);expect(form.allowTransformations).toBeFalse();
  c.quick!.label='نام کامل';form.changeOther('2');fixture.detectChanges();
  expect(c.canApplyQuick).toBeTrue();c.applyQuick();fixture.detectChanges();
  const program=c.program,[first,last]=program.bindings;
  expect(program.definitions[0].expression).toEqual({kind:'concat',left:{kind:'concat',
   left:{kind:'reference',referenceGuid:first.symbolGuid},right:{kind:'literal',literalType:'text',literal:' '}},
   right:{kind:'reference',referenceGuid:last.symbolGuid}});
  expect(program.bindings.map(b=>b.field?.ordinal)).toEqual([1,2]);
  expect(fixture.nativeElement.querySelector('.common-formula-edit')).not.toBeNull();
  const symbols=program.bindings.map((b,i)=>({symbolGuid:b.symbolGuid,sourceKind:'field' as const,valueType:'text' as const,label:schema.fields[i].label}));
  api.expressionValidate.and.returnValue(of({reportGuid,program,symbols,requiresComplete:false}));
  api.expressionSave.and.returnValue(of({reportGuid,revisionGuid:next,document:{contractVersion:1,tables:[],expressions:[program]}}));
  c.save();expect(api.expressionSave).toHaveBeenCalledWith(reportGuid,revision,[program],[]);
  expect(c.dirty).toBeFalse();
  api.layoutOpen.and.returnValue(of({reportGuid,revisionGuid:next,document:{contractVersion:1,tables:[],expressions:[program]}}));
  c.reloadSaved();c.openQuick(c.definitions[0]);
  expect(c.quick?.label).toBe('نام کامل');expect(c.quick?.draft).toEqual({primary:'1',formula:{kind:'concat',otherFieldGuid:'2',conditions:[],separator:' '}});
  c.quick!.draft.formula.separator='';c.applyQuick();
  expect(c.program.definitions[0].cellGuid).toBe(program.definitions[0].cellGuid);
  expect(c.program.definitions[0].expression).toEqual({kind:'concat',left:{kind:'reference',referenceGuid:first.symbolGuid},right:{kind:'reference',referenceGuid:last.symbolGuid}});
  fixture.destroy();
 });
 it('uses catalog-authorized numeric fields for common arithmetic and sum ratios without flattening advanced formulas',()=>{
  const n={...field,ordinal:3,sqlType:56,maxLength:4,precision:10,scale:0};
  const m={...n,ordinal:4},nFields=[{field:n,label:'مبلغ',valueType:'number' as const,aggregates:['count','sum'] as ('count'|'sum')[]},
   {field:m,label:'هزینه',valueType:'number' as const,aggregates:['count','sum'] as ('count'|'sum')[]}];
  const functions:ExpressionCatalog['functions']=[{kind:'divide',operands:['number','number'],resultType:'number'},{kind:'multiply',operands:['number','number'],resultType:'number'}];
  const arithmetic:ExpressionCatalog={...catalog,fields:nFields,functions};
  const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];let i=0;
  expect(commonFormulaKinds(arithmetic)).toEqual(['multiply','divide']);
  const dataset:ExpressionCatalog={...arithmetic,scope:'dataset',fields:nFields.map(f=>({...f,valueType:null}))};
  expect(commonFormulaKinds(dataset)).toEqual(['ratio','percentRatio']);
  const draft={primary:'3',formula:{kind:'percentRatio' as const,otherFieldGuid:'4',conditions:[]}};
  const result=compileCommonFormula(dataset,draft,[],()=>ids[i++]);
  const d={cellGuid:'33333333-3333-4333-8333-333333333333',label:'درصد',valueType:result.valueType,expression:result.expression};
  expect(result.bindings.map(b=>[b.sourceKind,b.operation,b.field?.ordinal])).toEqual([['aggregate','sum',3],['aggregate','sum',4]]);
  expect(readCommonFormula(dataset,d,result.bindings)).toEqual(draft);
  expect(readCommonFormula(dataset,{...d,expression:{kind:'literal',literalType:'number',literal:'3'}},result.bindings)).toBeNull();
  expect(()=>compileCommonFormula(dataset,{...draft,primary:'99'},[],()=>ids[0])).toThrow();
 });
 it('compiles the actual recursive template and displays nested operands and server values',()=>{
  const api=jasmine.createSpyObj<IndependentReportService>('api',['expressionCatalog','expressionValidate','expressionPreview']);
  api.expressionCatalog.and.returnValue(of(catalog));
  TestBed.configureTestingModule({imports:[IndependentExpressionEditorComponent],
   providers:[provideHttpClient(),provideNoopAnimations(),{provide:IndependentReportService,useValue:api}]});
  const fixture=TestBed.createComponent(IndependentExpressionEditorComponent);
  fixture.componentRef.setInput('preview',preview);fixture.componentRef.setInput('inputs',[]);fixture.detectChanges();
  const c=fixture.componentInstance;c.toggle();c.chooseDataset(datasetGuid);c.addDefinition();
  const d=c.definitions[0];c.setType(d,'text');c.changeKind(d,d.expression,'text','concat',1);
  c.changeLiteral(d,d.expression.left!,'آزمایش ');c.changeLiteral(d,d.expression.right!,'خون');
  fixture.detectChanges();
  const el=fixture.nativeElement as HTMLElement;
  expect(el.querySelectorAll('.operand').length).toBe(2);
  expect(el.querySelectorAll('.node').length).toBe(3);
  const p=c.program;
  api.expressionValidate.and.returnValue(of({reportGuid,program:p,symbols:[],requiresComplete:false}));
  api.expressionPreview.and.returnValue(of({reportGuid,datasetGuid,scope:'row',complete:true,rowsRead:1,hasMore:false,symbols:[],
   rows:[[{cellGuid:d.cellGuid,valueType:'text',value:'آزمایش خون'}]],values:[]}));
  c.generate();fixture.detectChanges();
  expect(el.querySelector('.expression-result')?.textContent).toContain('آزمایش خون');
  fixture.destroy();
 });

 it('preserves other scopes on revision-pinned save and executes only the confirmed saved version',()=>{
  const {api,c,d}=setup();
  const oldRevision='11111111-1111-4111-8111-111111111111',newRevision='22222222-2222-4222-8222-222222222222';
  const other:ExpressionProgram={contractVersion:1,datasetGuid,scope:'dataset',bindings:[],definitions:[
   {cellGuid:'33333333-3333-4333-8333-333333333333',label:'کل',valueType:'number',expression:{kind:'literal',literalType:'number',literal:'5'}}]};
  api.layoutOpen.and.returnValue(of({reportGuid,revisionGuid:oldRevision,document:{contractVersion:1,tables:[],expressions:[other]}}));
  c.reloadSaved();expect(c.baseline?.revisionGuid).toBe(oldRevision);
  c.addDefinition();const current=c.definitions[0];c.setType(current,'text');c.changeLiteral(current,current.expression,'سلام');
  const program=c.program;
  api.expressionValidate.and.returnValue(of({reportGuid,program,symbols:[],requiresComplete:false}));
  api.expressionSave.and.returnValue(of({reportGuid,revisionGuid:newRevision,document:{contractVersion:1,tables:[],expressions:[other,program]}}));
  expect(c.canSave).toBeTrue();c.save();
  expect(api.expressionSave).toHaveBeenCalledWith(reportGuid,oldRevision,[other,program],[]);
  expect(c.dirty).toBeFalse();expect(c.canExecuteSaved).toBeTrue();expect(c.baseline?.revisionGuid).toBe(newRevision);
  api.savedExpressionPreview.and.returnValue(of({reportGuid,revisionGuid:newRevision,result:{reportGuid,datasetGuid,scope:'row',complete:true,rowsRead:1,hasMore:false,symbols:[],rows:[[{cellGuid:current.cellGuid,valueType:'text',value:'سلام'}]],values:[]}}));
  c.executeSaved();expect(api.savedExpressionPreview).toHaveBeenCalledWith(reportGuid,newRevision,datasetGuid,'row',[]);
  expect(c.resultMode).toBe('saved');expect(c.result?.rows[0][0].value).toBe('سلام');
  const third='44444444-4444-4444-8444-444444444444';
  api.expressionSave.and.returnValue(of({reportGuid,revisionGuid:third,document:{contractVersion:1,tables:[],expressions:[other]}}));
  c.deleteSaved();expect(api.expressionSave.calls.count()).toBe(1);
  c.confirmDelete=true;c.deleteSaved();expect(api.expressionSave.calls.mostRecent().args).toEqual([reportGuid,newRevision,[other],[]]);
  expect(c.baseline?.programs).toEqual([other]);expect(c.definitions).toEqual([]);c.ngOnDestroy();
 });
 it('locks uncertain writes until reload and refuses stale saved execution without fallback',()=>{
  const {api,c}=setup();
  const revision='11111111-1111-4111-8111-111111111111';
  const original=c.program;
  api.layoutOpen.and.returnValue(of({reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[],expressions:[original]}}));
  c.reloadSaved();expect(c.canExecuteSaved).toBeTrue();
  api.savedExpressionPreview.and.returnValue(throwError(()=>new Error('stale')));
  c.executeSaved();expect(c.result).toBeNull();expect(api.expressionPreview).not.toHaveBeenCalled();
  c.setLabel(c.definitions[0],'جدید');const program=c.program;
  api.expressionValidate.and.returnValue(of({reportGuid,program,symbols:[],requiresComplete:false}));
  api.expressionSave.and.returnValue(throwError(()=>new Error('conflict')));
  c.save();expect(c.uncertain).toBeTrue();expect(c.canSave).toBeFalse();expect(c.canExecuteSaved).toBeFalse();
  c.reloadSaved();expect(c.uncertain).toBeFalse();expect(c.dirty).toBeFalse();expect(c.canExecuteSaved).toBeTrue();c.ngOnDestroy();
 });
 it('rejects duplicate stored scopes, tampered fields and stale save acknowledgements',()=>{
  const {api,c}=setup();
  const revision='11111111-1111-4111-8111-111111111111',program=c.program;
  expect(()=>readExpressionBaseline(preview,{reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[],expressions:[program,program]}})).toThrow();
  const invalid:ExpressionProgram={...program,bindings:[{symbolGuid:'33333333-3333-4333-8333-333333333333',sourceKind:'field',field:{...field,sqlType:56}}]};
  expect(()=>readExpressionBaseline(preview,{reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[],expressions:[invalid]}})).toThrow();
  api.layoutOpen.and.returnValue(of({reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[],expressions:[program]}}));
  c.reloadSaved();c.setLabel(c.definitions[0],'تغییر');const changed=c.program;
  api.expressionValidate.and.returnValue(of({reportGuid,program:changed,symbols:[],requiresComplete:false}));
  api.expressionSave.and.returnValue(of({reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[],expressions:[changed]}}));
  c.save();expect(c.uncertain).toBeTrue();expect(c.baseline?.programs).toEqual([program]);expect(c.canSave).toBeFalse();c.ngOnDestroy();
 });
 it('prevents dangling cell references and prunes unused bindings from the request',()=>{
  const {c,d}=setup();
  c.changeKind(d,d.expression,'text','reference',1);
  c.changeReference(d,d.expression,'text',c.referenceOptions(d,'text')[0].value);
  expect(c.program.bindings.length).toBe(1);
  c.changeKind(d,d.expression,'text','literal',1);expect(c.program.bindings.length).toBe(0);
  c.addDefinition();const dependent=c.definitions[1];c.setType(dependent,'text');
  c.changeKind(dependent,dependent.expression,'text','reference',1);
  c.changeReference(dependent,dependent.expression,'text','cell:'+d.cellGuid);expect(c.canPreview).toBeTrue();
  c.removeDefinition(d);expect(c.canPreview).toBeFalse();c.ngOnDestroy();
 });
});
