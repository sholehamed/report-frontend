/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom,Observable} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {IndependentReportService,IndependentDatasetManifest,IndependentDraft,IndependentSavedDefinition,IndependentReportPreview} from './independent-report.service';
import {defaultPrintSettings} from './independent-print-settings';
import {ParameterDocument,ParameterInput} from './parameter-profile.service';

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
