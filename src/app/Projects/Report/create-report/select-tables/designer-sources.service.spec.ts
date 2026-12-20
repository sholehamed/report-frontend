import {QueryReportsComponent} from '../../Report/query-reports/query-reports.component';
import {Router,provideRouter} from '@angular/router';
import {By} from '@angular/platform-browser';
import {IndependentDraftWorkspaceComponent} from '../query-designer/independent-draft-workspace.component';
import {IndependentDraft,IndependentSavedDefinition} from '../query-designer/independent-report.service';
import {newQueryDraft,queryDraftErrors,CustomQueryParameter,CustomQueryDraftSnapshot,saveQueryDraftRequest} from '../query-designer/custom-query-draft';
/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {DesignerSourcesService} from './designer-sources.service';
import {CustomQueryAuthorService,CustomQueryDraftPage} from '../query-designer/custom-query-author.service';
import {SelectTablesComponent} from './select-tables.component';
import {ParameterDesignerComponent} from '../query-designer/parameter-designer.component';
import {ParameterDefinition,ParameterTarget,ParameterProfileService,QueryLookupInput} from '../query-designer/parameter-profile.service';
import {ProfileScalarInputComponent,selectedIsoDate} from '../query-designer/profile-scalar-input.component';
import {DateAdapter,MAT_DATE_FORMATS} from '@angular/material/core';
import {MaterialPersianDateAdapter,PERSIAN_DATE_FORMATS} from '../../../../../tools/material.persian-date.adapter';
import jalaliMoment from 'moment-jalaali';
import {CompositionDesignerComponent} from '../query-designer/composition-designer.component';
import {compatibleJoinTypes,compositionDefinition} from '../query-designer/composition-author.service';
import {CustomQueryEditorComponent} from '../query-designer/custom-query-editor.component';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {SemanticSourceService,SemanticSourceDescriptor} from '../query-designer/semantic-source.service';
describe('Designer sources HTTP contract',()=>{
    const base='http://127.0.0.1:1006',catalog='catalog-id';
    const url=base+'/Report/Table/DesignerSources/'+catalog;
    beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
    afterEach(()=>TestBed.inject(HttpTestingController).verify());
    it('returns the nonempty list of allowed sources',async()=>{
        const result=firstValueFrom(TestBed.inject(DesignerSourcesService).read(catalog));
        TestBed.inject(HttpTestingController).expectOne(url).flush([{guid:'table-id',name:'عنوان',enName:'Test',sqlDatabaseGUID:catalog,schema:'dbo'}]);
        expect((await result).map(t=>t.guid)).toEqual(['table-id']);
    });
    it('distinguishes an empty array from a malformed response',async()=>{
        const service=TestBed.inject(DesignerSourcesService);
        const empty=firstValueFrom(service.read(catalog));
        TestBed.inject(HttpTestingController).expectOne(url).flush([]);
        expect(await empty).toEqual([]);
        const malformed=firstValueFrom(service.read(catalog));
        const assertion=expectAsync(malformed).toBeRejected();
        TestBed.inject(HttpTestingController).expectOne(url).flush({data:[{guid:'table-id'}]});
        await assertion;
    });
});

describe('RPT-30A semantic source descriptor',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer';
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());
 it('preserves the legacy source list and reads a versioned descriptor separately',async()=>{
  const api=TestBed.inject(SemanticSourceService),http=TestBed.inject(HttpTestingController);
  const items=firstValueFrom(api.sources('catalog'));
  http.expectOne(root+'/Sources/catalog').flush([{guid:'s',name:'آزمایش'}]);
  expect(await items).toEqual([{guid:'s',name:'آزمایش'}]);
  const detail=firstValueFrom(api.descriptor('s'));
  const request=http.expectOne(root+'/SourceDescriptor/s');expect(request.request.method).toBe('GET');
  const response:SemanticSourceDescriptor={contractVersion:1,guid:'s',name:'آزمایش',kind:'view',fields:[
   {guid:'f1',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'f2',name:'مقدار',fieldType:'number',available:true,nullable:true},
   {guid:'f3',name:'فیلد قدیمی',fieldType:'other',available:false,nullable:null}]};
  request.flush(response);
  expect(await detail).toEqual(response);
 });
 it('propagates denied access without falling back to physical metadata',async()=>{
  const api=TestBed.inject(SemanticSourceService),http=TestBed.inject(HttpTestingController);
  const result=firstValueFrom(api.descriptor('denied'));
  const rejected=expectAsync(result).toBeRejected();
  http.expectOne(root+'/SourceDescriptor/denied').flush({}, {status:400,statusText:'Bad Request'});
  await rejected;
 });
});

describe('RPT-30B contextual source details in Chrome',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer';
 const sources=[{guid:'s1',name:'آزمایش‌ها'},{guid:'s2',name:'نتایج'}];
 const response:SemanticSourceDescriptor={contractVersion:1,guid:'s1',name:'آزمایش‌ها',kind:'view',fields:[
  {guid:'f1',name:'شناسه',fieldType:'number',available:true,nullable:false},
  {guid:'f2',name:'عنوان',fieldType:'text',available:true,nullable:true},
  {guid:'f3',name:'فیلد قدیمی',fieldType:'other',available:false,nullable:null}]};
 beforeEach(()=>TestBed.configureTestingModule({imports:[SelectTablesComponent],providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base}]}));
 async function setup(canAuthor=false,canCompose=false,access:Record<string,boolean>={}){
  const fixture=TestBed.createComponent(SelectTablesComponent),http=TestBed.inject(HttpTestingController);
  fixture.componentRef.setInput('showAdvancedSources',true); // opt into suspended capabilities only for their regression tests
  fixture.detectChanges(false);
  http.expectOne(root+'/CustomQueries/Access').flush({canAuthor,canCompose,executionAllowed:false,...access});
  http.expectOne(root+'/Catalogs').flush([{guid:'c',name:'اطلاعات'}]);
  await Promise.resolve();
  http.expectOne(root+'/Sources/c').flush(sources);
  await fixture.whenStable();fixture.detectChanges(false);
  return {fixture,http,host:fixture.nativeElement as HTMLElement};
 }
 it('keeps the normal report designer limited to ordinary sources even for administrators',async()=>{
  const fixture=TestBed.createComponent(SelectTablesComponent),http=TestBed.inject(HttpTestingController);
  fixture.detectChanges(false);
  http.expectNone(root+'/CustomQueries/Access');
  http.expectOne(root+'/Catalogs').flush([{guid:'c',name:'اطلاعات'}]);
  await Promise.resolve();http.expectOne(root+'/Sources/c').flush(sources);
  await fixture.whenStable();fixture.detectChanges(false);
  const host=fixture.nativeElement as HTMLElement,c=fixture.componentInstance;
  expect(host.querySelectorAll('.source-row').length).toBe(2);
  expect(host.querySelector('.query-editor-open,.composition-open,.independent-open')).toBeNull();
  c.canAuthorQueries=true;c.canComposeQueries=true;c.canUseIndependentReports=true;
  c.openQueryEditor();c.openComposition();c.openIndependent();fixture.detectChanges(false);
  expect(c.queryEditorOpen||c.compositionOpen||c.independentOpen).toBeFalse();
  expect(host.querySelector('.query-editor-open,.composition-open,.independent-open')).toBeNull();
  fixture.destroy();http.verify();
 });
 it('only exposes the query editor for an authorized author without affecting the source list',async()=>{
  const {fixture,http,host}=await setup(true);
  expect(host.querySelector('.query-editor-open')).not.toBeNull();
  expect(host.querySelectorAll('.source-row').length).toBe(2);
  http.expectNone(r=>r.url.includes('/CustomQueries/Catalog/'));
  fixture.destroy();http.verify();
 });
 it('requires author and table lookup capabilities before enabling view lookup',async()=>{
  for(const [author,table,view,expected] of [[true,true,true,true],[true,false,true,false],[true,true,false,false],[false,true,true,false]]){
   const {fixture,http}=await setup(author,true,{canPreview:true,canDesign:true,canManageParameters:true,canUseTableOptions:table,canUseViewOptions:view,canUseFkSuggestions:view});
   expect(fixture.componentInstance.canUseViewOptions).toBe(expected);
   expect(fixture.componentInstance.canUseFkSuggestions).toBe(expected);
   fixture.destroy();http.verify();
  }
 });
 it('only exposes independent datasets for explicitly enabled author scope and supported designs',async()=>{
  for(const [author,preview,design,compose,feature,expected] of [
   [true,true,true,false,true,true],[true,true,false,true,true,true],[true,true,true,true,false,false],
   [false,true,true,true,true,false],[true,false,true,true,true,false],[true,true,false,false,true,false]
  ]){
   const {fixture,http,host}=await setup(author,compose,{canPreview:preview,canDesign:design,canUseIndependentReports:feature,canUseIndependentLookups:true});
   expect(!!host.querySelector('.independent-open')).toBe(expected);
   expect(fixture.componentInstance.canUseIndependentLookups).toBe(expected);
   http.expectNone(r=>r.url.includes('/IndependentReports/'));
   fixture.componentInstance.locked=true;fixture.detectChanges(false);
   fixture.componentInstance.openIndependent();expect(fixture.componentInstance.independentOpen).toBeFalse();
   fixture.destroy();http.verify();
  }
  const {fixture,http,host}=await setup(true,true,{canPreview:true,canDesign:true});
  expect(host.querySelector('.independent-open')).toBeNull();
  fixture.destroy();http.verify();
 });
 it('hands independent drafts to the existing CreateReport workspace and opens saved reports there',async()=>{
  const {fixture,http,host}=await setup(true,true,{canPreview:true,canDesign:true,canUseIndependentReports:true});
  const c=fixture.componentInstance;
  fixture.componentRef.setInput('inlineIndependent',true);
  const changes:boolean[]=[];c.independentOpenChange.subscribe(value=>changes.push(value));
  const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
  c.openIndependent();fixture.detectChanges(false);
  expect(c.independentWorkspace).toBeTruthy();expect(c.independentOpen).toBeTrue();expect(changes).toEqual([true]);
  expect(host.querySelector('app-independent-draft-workspace')).toBeNull();
  const guid='00000000-0000-0000-0000-000000000001';
  c.openSavedAnalyticalReport({guid,name:'گزارش',schemas:[],metadataVerified:true,executionAllowed:false});
  expect(changes).toEqual([true,false]);expect(c.independentOpen).toBeFalse();
  expect(navigate).toHaveBeenCalledOnceWith(['/Report/CreateReport',guid],{queryParams:{kind:'independent'}});
  fixture.destroy();http.verify();
 });
 it('hands off the selected composition only from the active catalog and when authorized',async()=>{
  const {fixture,http}=await setup(true,true,{canPreview:true,canDesign:true,canUseIndependentReports:true});
  const c=fixture.componentInstance;
  c.openComposition();expect(c.compositionOpen).toBeTrue();
  const start={sourceKind:'composition' as const,catalogGuid:'c',designGuid:'d',name:'طرح ترکیبی'};
  c.startCompositionReport({...start,catalogGuid:'other'});expect(c.independentOpen).toBeFalse();
  c.locked=true;c.startCompositionReport(start);expect(c.independentOpen).toBeFalse();
  c.locked=false;c.startCompositionReport(start);
  expect(c.compositionOpen).toBeFalse();expect(c.independentOpen).toBeTrue();expect(c.independentCompositionStart).toEqual(start);
  expect(c.independentStart).toBeNull();c.closeIndependent();expect(c.independentCompositionStart).toBeNull();
  fixture.destroy();http.verify();
 });
 it('creates a table analytics report without SQL and opens the pinned design',async()=>{
  const {fixture,http,host}=await setup(true,false,{canPreview:true,canDesign:true,canUseIndependentReports:true});
  const component=fixture.componentInstance;
  component.toggleDetails(sources[0]);
  http.expectOne(root+'/SourceDescriptor/s1').flush({...response,kind:'table'});
  fixture.detectChanges(false);
  expect(host.querySelectorAll('.table-report-field').length).toBe(2);
  component.toggleTableReportField('f3',true);
  expect(component.tableReportFields).toEqual([]);
  component.selectAllTableReportFields();
  expect(component.tableReportFields).toEqual(['f1','f2']);
  const pending=component.createTableReport();
  const request=http.expectOne(root+'/QueryReports');
  expect(request.request.method).toBe('POST');
  expect(request.request.body.tableSource).toEqual({catalogGuid:'c',tableGuid:'s1',fieldGuids:['f1','f2']});
  expect(request.request.body.values).toEqual({});
  expect(request.request.body.sql).toBeUndefined();
  const id='00000000-0000-0000-0000-000000000001',revision='00000000-0000-0000-0000-000000000002',query='00000000-0000-0000-0000-000000000003';
  request.flush({guid:id,revisionGuid:revision,queryGuid:query,name:response.name,sourceKind:'query',runtimeAvailable:false,
   columns:[{ordinal:1,label:'شناسه'},{ordinal:2,label:'عنوان'}],selectedOrdinals:[1,2]});
  await pending;
  expect(component.independentOpen).toBeTrue();
  expect(component.independentStart).toEqual({catalogGuid:'c',designGuid:id,name:response.name,revisionGuid:revision,sampleValues:{}});
  fixture.destroy();http.verify();
 });
 it('supports direct reports from views while retaining capability and lock checks',async()=>{
  const {fixture,http}=await setup(true,false,{canPreview:true,canDesign:true,canUseIndependentReports:true});
  const component=fixture.componentInstance;
  component.toggleDetails(sources[0]);
  http.expectOne(root+'/SourceDescriptor/s1').flush(response);
  expect(component.showTableReport).toBeTrue();
  expect(component.canCreateTableReport).toBeFalse();
  component.selectAllTableReportFields();
  component.locked=true;
  await component.createTableReport();
  component.locked=false;component.canDesignQueries=false;
  await component.createTableReport();
  http.expectNone(root+'/QueryReports');
  component.canDesignQueries=true;
  const pending=component.createTableReport();
  const request=http.expectOne(root+'/QueryReports');
  expect(request.request.body.tableSource).toEqual({catalogGuid:'c',tableGuid:'s1',fieldGuids:['f1','f2']});
  expect(request.request.body.sql).toBeUndefined();
  // Unsafe or unsupported views must fail rather than opening an unverified designer.
  request.flush({message:'نمای داده قابل تأیید نیست.'},{status:400,statusText:'Bad Request'});
  await pending;
  expect(component.independentOpen).toBeFalse();
  expect(component.tableReportError).toBeTruthy();
  fixture.destroy();http.verify();
 });
 it('gates the composition entry independently of legacy report sources',async()=>{
  const {fixture,http,host}=await setup(true,true);
  expect(host.querySelector('.composition-open')).not.toBeNull();
  expect(host.querySelectorAll('.source-row').length).toBe(2);
  fixture.componentInstance.locked=true;fixture.detectChanges(false);
  expect(host.querySelector<HTMLButtonElement>('.composition-open')?.disabled).toBeTrue();
  fixture.componentInstance.openComposition();expect(fixture.componentInstance.compositionOpen).toBeFalse();
  fixture.destroy();http.verify();
 });
 it('loads fields only on demand and keeps the existing add action independent',async()=>{
  const {fixture,http,host}=await setup();
  expect(host.querySelector('.query-editor-open')).toBeNull();
  http.expectNone(r=>r.url.includes('/SourceDescriptor/'));
  const detailButton=host.querySelector<HTMLButtonElement>('.source-detail-toggle')!;
  expect(detailButton.textContent).toContain('فیلدها');
  expect(detailButton.getAttribute('aria-expanded')).toBe('false');
  detailButton.click();fixture.detectChanges(false);
  expect(fixture.componentInstance.rootDialog).toBeFalse();
  expect(detailButton.getAttribute('aria-expanded')).toBe('true');
  expect(host.querySelector('.source-details [role="status"]')).not.toBeNull();
  http.expectOne(root+'/SourceDescriptor/s1').flush(response);
  fixture.detectChanges(false);
  const panel=host.querySelector('.source-details')!;
  expect(panel.textContent).toContain('نمای اطلاعاتی');
  expect(panel.textContent).toContain('عددی');
  expect(panel.textContent).toContain('پذیرش مقدار خالی');
  expect(panel.textContent).toContain('در منبع موجود نیست');
  expect(panel.querySelectorAll('.detail-field').length).toBe(3);
  const search=panel.querySelector<HTMLInputElement>('input')!;
  await fixture.whenStable();
  search.value='عنوان';search.dispatchEvent(new Event('input'));
  fixture.detectChanges(false);
  expect(panel.querySelectorAll('.detail-field').length).toBe(1);
  expect(panel.querySelector('.detail-field')?.textContent).toContain('عنوان');
  const add=host.querySelector<HTMLButtonElement>('.source-row')!;
  fixture.componentRef.setInput('locked',true);fixture.detectChanges(false);
  expect(add.disabled).toBeTrue();expect(detailButton.disabled).toBeFalse();
  fixture.componentRef.setInput('locked',false);fixture.detectChanges(false);
  add.click();
  expect(fixture.componentInstance.rootDialog).toBeTrue();
  expect(fixture.componentInstance.target?.guid).toBe('s1');
  expect(fixture.componentInstance.detailSource).toBeNull();
  http.expectNone(r=>r.url.includes('/SourceDescriptor/'));
  fixture.destroy();http.verify();
 });
 it('cancels stale details, retries safe failures and rejects mismatched payloads',async()=>{
  const {fixture,http,host}=await setup();
  const buttons=host.querySelectorAll<HTMLButtonElement>('.source-detail-toggle');
  buttons[0].click();fixture.detectChanges(false);
  const stale=http.expectOne(root+'/SourceDescriptor/s1');
  buttons[1].click();fixture.detectChanges(false);
  expect(stale.cancelled).toBeTrue();
  http.expectOne(root+'/SourceDescriptor/s2').flush({message:'dbo.PrivateTable'}, {status:500,statusText:'Failure'});
  fixture.detectChanges(false);
  expect(host.querySelector('.source-details [role="alert"]')?.textContent).toContain('ناموفق');
  expect(host.textContent).not.toContain('dbo.PrivateTable');
  host.querySelector<HTMLButtonElement>('.detail-retry')!.click();
  http.expectOne(root+'/SourceDescriptor/s2').flush(response);
  fixture.detectChanges(false);
  expect(host.querySelector('.source-details [role="alert"]')?.textContent).toContain('معتبر نیست');
  expect(host.querySelectorAll('.detail-field').length).toBe(0);
  host.querySelector<HTMLButtonElement>('.detail-retry')!.click();
  const pending=http.expectOne(root+'/SourceDescriptor/s2');
  buttons[1].click();fixture.detectChanges(false);
  expect(pending.cancelled).toBeTrue();
  expect(host.querySelector('.source-details')).toBeNull();
  buttons[0].click();fixture.detectChanges(false);
  const onDestroy=http.expectOne(root+'/SourceDescriptor/s1');
  fixture.destroy();expect(onDestroy.cancelled).toBeTrue();
  http.verify();
 });
});

describe('RPT-31A Custom SQL draft contract',()=>{
 const catalog='12345678-1234-1234-1234-123456789012';
 const p:CustomQueryParameter={name:'@year',label:'سال',type:'integer',required:true,source:'user'};
 it('keeps new drafts empty and checks the metadata without executing SQL',()=>{
  const draft=newQueryDraft(catalog);
  expect(queryDraftErrors(draft)).toEqual(['invalid_title','invalid_sql_length']);
  draft.title='گزارش سالانه';draft.sql='SELECT @year';draft.parameters=[p];
  expect(queryDraftErrors(draft)).toEqual([]);
  expect(draft.contractVersion).toBe(1);
 });
 it('rejects duplicate names regardless of case, invalid identifiers and oversized SQL',()=>{
  const draft={...newQueryDraft(catalog),title:'گزارش',sql:'SELECT @year',parameters:[p,{...p,name:'@YEAR'}]};
  expect(queryDraftErrors(draft)).toContain('duplicate_parameter');
  draft.parameters=[{...p,name:'@@year'}];
  expect(queryDraftErrors(draft)).toContain('invalid_parameter');
  draft.sql='x'.repeat(32001);
  expect(queryDraftErrors(draft)).toContain('invalid_sql_length');
 });
});

describe('RPT-31B versioned Custom SQL draft contract',()=>{
 const draft={...newQueryDraft('catalog'),title:'نسخه اول',sql:'SELECT @p',
  parameters:[{name:'@p',label:'شناسه',type:'integer' as const,required:true,source:'user' as const}]};
 const snapshot:CustomQueryDraftSnapshot={queryGuid:'q',revisionGuid:'v1',version:1,draft,executionAllowed:false};
 it('pins the expected revision and copies the edit without changing the saved version',()=>{
  const edited={...draft,title:'نسخه دوم'};
  const request=saveQueryDraftRequest(snapshot,edited);
  expect(request.queryGuid).toBe('q');expect(request.expectedRevisionGuid).toBe('v1');
  expect(request.draft.title).toBe('نسخه دوم');expect(snapshot.draft.title).toBe('نسخه اول');
  request.draft.parameters[0].label='ویرایش';expect(snapshot.draft.parameters[0].label).toBe('شناسه');
  expect(snapshot.executionAllowed).toBeFalse();
 });
 it('rejects changing the registered catalog on a versioned draft',()=>{
  expect(()=>saveQueryDraftRequest(snapshot,{...draft,catalogGuid:'other'})).toThrowError('catalog_change_not_allowed');
 });
});

describe('RPT-31C1 Custom SQL author HTTP contract',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer/CustomQueries';
 const draft={...newQueryDraft('catalog'),title:'گزارش',sql:'SELECT @p',
  parameters:[{name:'@p',label:'شناسه',type:'integer' as const,required:true,source:'user' as const}]};
 const snapshot:CustomQueryDraftSnapshot={queryGuid:'q',revisionGuid:'v1',version:1,draft,executionAllowed:false};
 const page:CustomQueryDraftPage={page:1,hasMore:false,items:[{queryGuid:'q',revisionGuid:'v1',version:1,title:'گزارش',created:'2026-12-13T00:00:00Z'}]};
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());
 it('checks author capability and reads only paged metadata for the chosen catalog',async()=>{
  const api=TestBed.inject(CustomQueryAuthorService),http=TestBed.inject(HttpTestingController);
  const access=firstValueFrom(api.access());
  http.expectOne(root+'/Access').flush({canAuthor:false,executionAllowed:false});
  expect(await access).toEqual({canAuthor:false,executionAllowed:false});
  const list=firstValueFrom(api.list('catalog'));
  const req=http.expectOne(root+'/Catalog/catalog?page=1');
  expect(req.request.method).toBe('GET');req.flush(page);
  expect(await list).toEqual(page);
 });
 it('analyzes without executing and creates the exact draft payload',async()=>{
  const api=TestBed.inject(CustomQueryAuthorService),http=TestBed.inject(HttpTestingController);
  const analyze=firstValueFrom(api.analyze(draft));
  const req=http.expectOne(root+'/Analyze');expect(req.request.method).toBe('POST');expect(req.request.body).toEqual(draft);
  req.flush({structurallyValid:true,diagnostics:[],usedParameters:['@p'],references:[],executionAllowed:false});
  expect((await analyze).executionAllowed).toBeFalse();
  const create=firstValueFrom(api.create(draft));
  const createReq=http.expectOne(root);expect(createReq.request.method).toBe('POST');expect(createReq.request.body).toEqual(draft);
  createReq.flush(snapshot);expect(await create).toEqual(snapshot);
 });
 it('pins historical reads, paginates history, saves with expected revision and propagates stale errors',async()=>{
  const api=TestBed.inject(CustomQueryAuthorService),http=TestBed.inject(HttpTestingController);
  const latest=firstValueFrom(api.read('q'));http.expectOne(root+'/q').flush(snapshot);expect(await latest).toEqual(snapshot);
  const old=firstValueFrom(api.read('q','v1'));http.expectOne(root+'/q?revisionGuid=v1').flush(snapshot);expect(await old).toEqual(snapshot);
  const history=firstValueFrom(api.history('q',2));http.expectOne(root+'/q/History?page=2').flush({...page,page:2,items:[]});expect((await history).page).toBe(2);
  const request=saveQueryDraftRequest(snapshot,{...draft,title:'ویرایش'});
  const save=firstValueFrom(api.save(request));
  const saveReq=http.expectOne(root);expect(saveReq.request.method).toBe('PUT');expect(saveReq.request.body).toEqual(request);
  saveReq.flush({...snapshot,revisionGuid:'v2',version:2,draft:request.draft});expect((await save).version).toBe(2);
  const stale=firstValueFrom(api.save(request));const rejected=expectAsync(stale).toBeRejected();
  http.expectOne(root).flush({message:'نسخه تغییر کرده است'}, {status:400,statusText:'Bad Request'});
  await rejected;
 });
});

describe('RPT-31C2 SQL editor in Chrome',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer/CustomQueries';
 const catalog='12345678-1234-1234-1234-123456789012';
 const valid={structurallyValid:true,diagnostics:[],usedParameters:['@year'],references:[],executionAllowed:false as const};
 beforeEach(()=>TestBed.configureTestingModule({imports:[CustomQueryEditorComponent],providers:[provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base}]}));
 async function setup(){
  const fixture=TestBed.createComponent(CustomQueryEditorComponent),http=TestBed.inject(HttpTestingController);
  fixture.componentRef.setInput('catalogGuid',catalog);
  fixture.componentRef.setInput('catalogName','مجموعه آزمایشی');
  fixture.detectChanges(false);
  http.expectOne(root+'/Catalog/'+catalog+'?page=1').flush({page:1,hasMore:false,items:[]});
  fixture.detectChanges(false);await fixture.whenStable();fixture.detectChanges(false);
  return {fixture,http,host:fixture.nativeElement as HTMLElement,editor:fixture.componentInstance};
 }
 async function enter(fixture:any,element:HTMLInputElement|HTMLTextAreaElement,value:string){
  element.value=value;element.dispatchEvent(new Event('input'));
  await fixture.whenStable();fixture.detectChanges(false);
 }
 it('starts a report directly from verified query output, using all columns by default and retaining the pinned revision',async()=>{
  const {fixture,http,host,editor}=await setup();
  const designRoot=base+'/Report/Report/Designer/QueryReports';
  fixture.componentRef.setInput('previewEnabled',true);
  fixture.componentRef.setInput('designEnabled',true);
  fixture.componentRef.setInput('independentStartEnabled',true);
  const draft={...newQueryDraft(catalog),title:'آمار تردد',sql:'SELECT Id FROM dbo.Labs'};
  const item={queryGuid:'q',revisionGuid:'v1',version:1,title:draft.title,created:'2026-12-13T00:00:00Z'};
  editor.open(item);http.expectOne(root+'/q').flush({...item,draft,executionAllowed:false});
  const columns=[{ordinal:1,label:'شناسه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:false}];
  editor.preview();http.expectOne(root+'/Preview').flush({queryGuid:'q',revisionGuid:'v1',metadataVerified:true,columns,rows:[['1']],hasMore:false,previewLimit:100});
  fixture.detectChanges(false);
  let emitted:unknown;editor.startIndependent.subscribe(value=>emitted=value);
  host.querySelector<HTMLButtonElement>('.start-query-report')!.click();
  const create=http.expectOne(designRoot);
  expect(create.request.body).toEqual({name:draft.title,queryGuid:'q',revisionGuid:'v1',selectedOrdinals:[1],values:{}});
  create.flush({guid:'design',name:draft.title,queryGuid:'q',revisionGuid:'v1',columns,selectedOrdinals:[1],sourceKind:'query',runtimeAvailable:false});
  expect(emitted).toEqual({catalogGuid:catalog,designGuid:'design',name:draft.title,revisionGuid:'v1',sampleValues:{}});
  fixture.detectChanges(false);emitted=null;editor.startFromDesign();
  expect(emitted).not.toBeNull();http.expectNone(designRoot);
  fixture.componentRef.setInput('independentStartEnabled',false);fixture.detectChanges(false);
  emitted=null;editor.startFromDesign();expect(emitted).toBeNull();fixture.destroy();http.verify();
 });
 it('creates a standalone design with explicit ordered columns and reopens the pinned design for preview',async()=>{
  const {fixture,http,host,editor}=await setup();
  const designRoot=base+'/Report/Report/Designer/QueryReports';
  fixture.componentRef.setInput('previewEnabled',true);
  expect(host.querySelector('.query-design-workspace')).toBeNull();
  const draft={...newQueryDraft(catalog),title:'آمار',sql:'SELECT Id,Score FROM dbo.Labs'};
  const item={queryGuid:'q',revisionGuid:'v1',version:1,title:draft.title,created:'2026-12-13T00:00:00Z'};
  editor.open(item);http.expectOne(root+'/q').flush({...item,draft,executionAllowed:false});
  fixture.detectChanges(false);await fixture.whenStable();
  expect(host.querySelector('.query-design-workspace')).toBeNull();
  fixture.componentRef.setInput('designEnabled',true);fixture.detectChanges(false);
  const columns=[{ordinal:1,label:'شناسه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:false},
   {ordinal:2,label:'امتیاز',sqlType:106,sqlTypeName:'decimal(12,2)',maxLength:9,precision:12,scale:2,nullable:true}];
  editor.preview();http.expectOne(root+'/Preview').flush({queryGuid:'q',revisionGuid:'v1',metadataVerified:true,
   previewLimit:100,hasMore:false,columns,rows:[['1','12.34']]});
  fixture.detectChanges(false);await fixture.whenStable();
  expect(editor.designSelection).toEqual([]);
  await enter(fixture,host.querySelector<HTMLInputElement>('#query-design-name')!,'طرح آزمایش');
  expect(host.querySelector<HTMLButtonElement>('.create-query-design')!.disabled).toBeTrue();
  host.querySelector<HTMLButtonElement>('.select-all-design')!.click();fixture.detectChanges(false);
  expect(editor.designSelection).toEqual([1,2]);
  host.querySelectorAll<HTMLButtonElement>('.design-move-up')[1].click();fixture.detectChanges(false);
  expect(editor.designSelection).toEqual([2,1]);
  host.querySelector<HTMLButtonElement>('.create-query-design')!.click();
  const create=http.expectOne(designRoot);expect(create.request.method).toBe('POST');
  expect(create.request.body).toEqual({name:'طرح آزمایش',queryGuid:'q',revisionGuid:'v1',selectedOrdinals:[2,1],values:{}});
  const design={guid:'d1',name:'طرح آزمایش',queryGuid:'q',revisionGuid:'v1',columns,selectedOrdinals:[2,1],sourceKind:'query',runtimeAvailable:false};
  create.flush(design);fixture.detectChanges(false);
  expect(host.querySelector('.active-query-design')?.textContent).toContain('طرح آزمایش');
  host.querySelector<HTMLButtonElement>('.preview-query-design')!.click();
  const preview=http.expectOne(designRoot+'/Preview');expect(preview.request.body).toEqual({designGuid:'d1',values:{}});
  preview.flush({design,rows:[['12.34','1']],hasMore:false,previewLimit:100});fixture.detectChanges(false);
  const table=host.querySelector('.query-design-table')!;
  expect(Array.from(table.querySelectorAll('th')).map(t=>t.textContent?.trim())).toEqual(['امتیاز','شناسه']);
  expect(Array.from(table.querySelectorAll('td')).map(t=>t.textContent?.trim())).toEqual(['12.34','1']);
  host.querySelector<HTMLButtonElement>('.list-query-designs')!.click();
  const list=http.expectOne(designRoot+'/List');expect(list.request.body).toEqual({queryGuid:'q',revisionGuid:'v1',page:1});
  list.flush({page:1,hasMore:false,items:[{guid:'d1',name:design.name}]});fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.saved-query-design')!.click();
  const read=http.expectOne(designRoot+'/Read');expect(read.request.body).toEqual({designGuid:'d1',values:{}});
  read.flush(design);fixture.detectChanges(false);
  expect(editor.activeDesign?.guid).toBe('d1');expect(editor.designPreview).toBeNull();
  expect(host.querySelector('.query-parameters-open')).toBeNull();
  editor.openParameters();expect(editor.parameterDesign).toBeNull();
  fixture.componentRef.setInput('parametersEnabled',true);fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.query-parameters-open')!.click();fixture.detectChanges(false);
  const targetCatalog=http.expectOne(base+'/Report/Report/Designer/ParameterProfiles/Targets');
  expect(targetCatalog.request.body).toEqual({designKind:'query',designGuid:'d1'});
  targetCatalog.flush({designKind:'query',designGuid:'d1',targets:[],metadataVerified:false});
  fixture.detectChanges(false);expect(host.querySelector('app-parameter-designer')).not.toBeNull();
  editor.closeParameters();fixture.detectChanges(false);await fixture.whenStable();
  expect(editor.activeDesign?.guid).toBe('d1');

  await enter(fixture,host.querySelector<HTMLInputElement>('#query-title')!,'ویرایش محلی');
  expect(host.querySelector('.query-design-workspace')).toBeNull();
  editor.loadDesigns();editor.createDesign();editor.runDesignPreview();http.expectNone(r=>r.url.startsWith(designRoot));
  fixture.destroy();http.verify();
 });
 it('runs only a saved revision with user values, displays verified results and cancels pending preview',async()=>{
  const {fixture,http,host,editor}=await setup();
  expect(host.querySelector('.preview-workspace')).toBeNull();
  fixture.componentRef.setInput('previewEnabled',true);
  const draft={...newQueryDraft(catalog),title:'آمار',sql:'SELECT Id FROM dbo.Labs WHERE Id = @id',
   parameters:[{name:'@id',label:'شناسه',type:'integer' as const,required:true,source:'user' as const},
    {name:'@note',label:'یادداشت',type:'text' as const,required:false,source:'user' as const},
    {name:'@CurrentOrgLocationGUID',label:'سازمان',type:'identifier' as const,required:true,source:'system' as const}]};
  const item={queryGuid:'q',revisionGuid:'v1',version:1,title:draft.title,created:'2026-12-13T00:00:00Z'};
  editor.open(item);http.expectOne(root+'/q').flush({...item,draft,executionAllowed:false});
  fixture.detectChanges(false);await fixture.whenStable();fixture.detectChanges(false);
  const button=()=>host.querySelector<HTMLButtonElement>('.run-preview')!;
  expect(button().disabled).toBeTrue();
  expect(host.querySelectorAll('.preview-value').length).toBe(2);
  await enter(fixture,host.querySelector<HTMLInputElement>('#preview-value-0')!,'0');
  expect(button().disabled).toBeFalse();
  button().click();const req=http.expectOne(root+'/Preview');
  expect(req.request.method).toBe('POST');
  expect(req.request.body).toEqual({queryGuid:'q',revisionGuid:'v1',values:{'@id':'0','@note':null}});
  const result={queryGuid:'q',revisionGuid:'v1',metadataVerified:true,previewLimit:100,hasMore:true,
   columns:[{ordinal:1,label:'شناسه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:false},
    {ordinal:2,label:'عنوان',sqlType:231,sqlTypeName:'nvarchar(50)',maxLength:100,precision:0,scale:0,nullable:true}],
   rows:[['0',null],['1','']]};
  req.flush(result);fixture.detectChanges(false);
  expect(host.querySelector('.preview-table')?.textContent).toContain('شناسه');
  expect(host.querySelector('.preview-table')?.textContent).toContain('NULL');
  expect(host.querySelector('.preview-table')?.textContent).toContain('متن خالی');
  expect(host.querySelector('.preview-summary')?.textContent).toContain('ردیف‌های بیشتری');
  await enter(fixture,host.querySelector<HTMLInputElement>('#preview-value-0')!,'2');
  expect(editor.previewResult).toBeNull();
  button().click();const pending=http.expectOne(root+'/Preview');
  editor.cancelPreview();expect(pending.cancelled).toBeTrue();fixture.detectChanges(false);
  button().click();http.expectOne(root+'/Preview').flush({...result,revisionGuid:'other'});
  fixture.detectChanges(false);expect(editor.previewResult).toBeNull();
  expect(host.textContent).toContain('ساختار نتیجه پیش‌نمایش معتبر نیست');
  await enter(fixture,host.querySelector<HTMLInputElement>('#query-title')!,'ویرایش محلی');
  expect(editor.canPreview).toBeFalse();expect(host.querySelector('.run-preview')).toBeNull();
  http.expectNone(root+'/Preview');
  fixture.destroy();http.verify();
 });
 it('creates a draft, suggests AST parameters, invalidates analysis and saves exactly the analyzed version',async()=>{
  const {fixture,http,host,editor}=await setup();
  host.querySelector<HTMLButtonElement>('.new-query')!.click();fixture.detectChanges(false);await fixture.whenStable();
  await enter(fixture,host.querySelector<HTMLInputElement>('#query-title')!,'گزارش سالانه');
  await enter(fixture,host.querySelector<HTMLTextAreaElement>('#query-sql')!,'SELECT @year');
  const saveButton=()=>host.querySelector<HTMLButtonElement>('.save-query')!;
  expect(saveButton().disabled).toBeTrue();
  host.querySelector<HTMLButtonElement>('.analyze-query')!.click();
  http.expectOne(root+'/Analyze').flush({...valid,structurallyValid:false,diagnostics:[{code:'undeclared_parameter'}]});
  fixture.detectChanges(false);
  expect(host.querySelector('.missing-parameters')?.textContent).toContain('@year');
  host.querySelector<HTMLButtonElement>('.missing-parameters button')!.click();fixture.detectChanges(false);await fixture.whenStable();
  expect(editor.draft?.parameters[0].name).toBe('@year');
  host.querySelector<HTMLButtonElement>('.analyze-query')!.click();
  http.expectOne(root+'/Analyze').flush(valid);fixture.detectChanges(false);
  expect(saveButton().disabled).toBeFalse();
  await enter(fixture,host.querySelector<HTMLInputElement>('#query-title')!,'گزارش ویرایش‌شده');
  expect(saveButton().disabled).toBeTrue();
  host.querySelector<HTMLButtonElement>('.analyze-query')!.click();
  http.expectOne(root+'/Analyze').flush(valid);fixture.detectChanges(false);
  saveButton().click();
  const req=http.expectOne(root);expect(req.request.method).toBe('POST');
  expect(req.request.body.title).toBe('گزارش ویرایش‌شده');
  const snapshot={queryGuid:'q',revisionGuid:'v1',version:1,draft:req.request.body,executionAllowed:false};
  req.flush(snapshot);
  http.expectOne(root+'/Catalog/'+catalog+'?page=1').flush({page:1,hasMore:false,items:[{queryGuid:'q',revisionGuid:'v1',version:1,title:snapshot.draft.title,created:'2026-12-13T00:00:00Z'}]});
  fixture.detectChanges(false);
  expect(editor.dirty).toBeFalse();expect(editor.snapshot?.revisionGuid).toBe('v1');
  expect(host.textContent).toContain('ذخیره شد');
  fixture.destroy();http.verify();
 });
 it('inspects output names, saves Persian labels, and flags stale labels after SQL changes',async()=>{
  const {fixture,http,host,editor}=await setup();
  editor.createNew();fixture.detectChanges(false);await fixture.whenStable();
  await enter(fixture,host.querySelector<HTMLInputElement>('#query-title')!,'گزارش');
  await enter(fixture,host.querySelector<HTMLTextAreaElement>('#query-sql')!,'SELECT CAST(1 AS int) AS Total');
  const analysis={structurallyValid:true,diagnostics:[],usedParameters:[],references:[],executionAllowed:false,
   outputInspection:{complete:true,columns:[{ordinal:1,name:'Total',typeHint:'number'}],diagnostics:[],metadataVerified:false}};
  host.querySelector<HTMLButtonElement>('.inspect-output')!.click();
  http.expectOne(root+'/Analyze').flush(analysis);fixture.detectChanges(false);await fixture.whenStable();
  expect(host.querySelector('.output-column')?.textContent).toContain('Total');
  expect(host.querySelector('.output-column')?.textContent).toContain('عددی');
  await enter(fixture,host.querySelector<HTMLInputElement>('.output-label')!,'تعداد آزمایش');
  expect(editor.canSave).toBeFalse();
  editor.analyze();const checked=http.expectOne(root+'/Analyze');
  expect(checked.request.body.outputLabels).toEqual([{ordinal:1,name:'Total',label:'تعداد آزمایش'}]);
  checked.flush(analysis);fixture.detectChanges(false);
  expect(editor.canSave).toBeTrue();
  await enter(fixture,host.querySelector<HTMLTextAreaElement>('#query-sql')!,'SELECT 2 AS Other');
  expect(editor.outputInspection).toBeNull();expect(editor.canSave).toBeFalse();
  editor.analyze();http.expectOne(root+'/Analyze').flush({...analysis,structurallyValid:false,
   diagnostics:[{code:'invalid_output_labels'}],outputInspection:{...analysis.outputInspection,columns:[{ordinal:1,name:'Other',typeHint:'number'}]}});
  fixture.detectChanges(false);
  expect(host.querySelector('.remove-stale-output')).not.toBeNull();
  host.querySelector<HTMLButtonElement>('.remove-stale-output')!.click();fixture.detectChanges(false);
  expect(editor.draft?.outputLabels).toEqual([]);
  editor.analyze();http.expectOne(root+'/Analyze').flush({...analysis,outputInspection:{...analysis.outputInspection,columns:[{ordinal:1,name:'Other',typeHint:'number'}]}});
  fixture.detectChanges(false);await fixture.whenStable();
  await enter(fixture,host.querySelector<HTMLInputElement>('.output-label')!,'مقدار');
  editor.analyze();http.expectOne(root+'/Analyze').flush({...analysis,outputInspection:{...analysis.outputInspection,columns:[{ordinal:1,name:'Other',typeHint:'number'}]}});
  editor.save();const save=http.expectOne(root);
  expect(save.request.body.outputLabels).toEqual([{ordinal:1,name:'Other',label:'مقدار'}]);
  save.flush({queryGuid:'q',revisionGuid:'v1',version:1,draft:save.request.body,executionAllowed:false});
  http.expectOne(root+'/Catalog/'+catalog+'?page=1').flush({page:1,hasMore:false,items:[]});
  fixture.detectChanges(false);
  expect(editor.snapshot?.draft.outputLabels?.[0].label).toBe('مقدار');
  expect(editor.dirty).toBeFalse();
  fixture.destroy();http.verify();
 });
 it('protects unsaved changes, reads a historical revision without saving and retains edits on errors',async()=>{
  const {fixture,http,host,editor}=await setup();
  const draft={...newQueryDraft(catalog),title:'گزارش',sql:'SELECT 1'};
  const snapshot:CustomQueryDraftSnapshot={queryGuid:'q',revisionGuid:'v2',version:2,draft,executionAllowed:false};
  const item={queryGuid:'q',revisionGuid:'v2',version:2,title:draft.title,created:'2026-12-13T00:00:00Z'};
  editor.open(item);http.expectOne(root+'/q').flush(snapshot);fixture.detectChanges(false);await fixture.whenStable();
  await enter(fixture,host.querySelector<HTMLInputElement>('#query-title')!,'ویرایش محلی');
  expect(editor.dirty).toBeTrue();
  const closed=spyOn(editor.close,'emit');
  editor.requestClose();fixture.detectChanges(false);expect(host.querySelector('.discard-confirm')).not.toBeNull();
  expect(closed).not.toHaveBeenCalled();editor.cancelDiscard();
  editor.analyze();http.expectOne(root+'/Analyze').flush({...valid,usedParameters:[]});
  editor.save();const put=http.expectOne(root);expect(put.request.method).toBe('PUT');expect(put.request.body.expectedRevisionGuid).toBe('v2');
  put.flush({message:'private SQL error'}, {status:400,statusText:'Bad Request'});fixture.detectChanges(false);
  expect(editor.draft?.title).toBe('ویرایش محلی');expect(editor.dirty).toBeTrue();
  expect(host.textContent).not.toContain('private SQL error');
  editor.loadHistory();http.expectOne(root+'/q/History?page=1').flush({page:1,hasMore:false,items:[{...item,revisionGuid:'v1',version:1}]});
  editor.openRevision({...item,revisionGuid:'v1',version:1});expect(editor.discardAction).not.toBeNull();
  editor.discard();http.expectOne(root+'/q?revisionGuid=v1').flush({...snapshot,revisionGuid:'v1',version:1});
  fixture.detectChanges(false);
  expect(editor.historical).toBeTrue();expect(editor.canSave).toBeFalse();
  expect(host.querySelector<HTMLTextAreaElement>('#query-sql')!.readOnly).toBeTrue();
  editor.requestClose();expect(closed).toHaveBeenCalled();
  fixture.destroy();http.verify();
 });
});

describe('RPT-32C4B1 visual composition in Chrome',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer',catalog='c',url=root+'/ComposedReports';
 const column=(ordinal:number,label:string,sqlType=56)=>({ordinal,label,sqlType,sqlTypeName:sqlType===56?'int':'nvarchar(50)',maxLength:sqlType===56?4:100,precision:10,scale:0,nullable:false});
 const item={queryGuid:'q',revisionGuid:'v2',version:2,title:'آمار',created:'2026-12-13T00:00:00Z'};
 beforeEach(()=>TestBed.configureTestingModule({imports:[CompositionDesignerComponent],providers:[provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base}]}));
 it('offers direct report creation only for a saved/opened composition and emits its identity',()=>{
  const fixture=TestBed.createComponent(CompositionDesignerComponent),editor=fixture.componentInstance;
  editor.catalogGuid='10000000-0000-4000-8000-000000000001';editor.independentStartEnabled=true;
  const emit=spyOn(editor.startIndependent,'emit');
  editor.startReport();expect(emit).not.toHaveBeenCalled();
  editor.opened={guid:'10000000-0000-4000-8000-000000000002',name:'طرح ترکیبی',metadataVerified:false,
   definition:{contractVersion:1,left:{instanceGuid:'left',kind:'table',tableGuid:'t',queryGuid:null,revisionGuid:null,fieldGuids:['f']},
   right:{instanceGuid:'right',kind:'query',tableGuid:null,queryGuid:'q',revisionGuid:'v',fieldGuids:[]},joinKind:'left',keys:[],projection:[]}};
  editor.dirty=true;editor.startReport();expect(emit).not.toHaveBeenCalled();
  editor.dirty=false;editor.startReport();expect(emit).toHaveBeenCalledOnceWith({sourceKind:'composition',catalogGuid:editor.catalogGuid,designGuid:editor.opened.guid,name:editor.opened.name});
  editor.independentStartEnabled=false;expect(editor.canStartIndependent).toBeFalse();fixture.destroy();
 });
 it('reopens immutable designs atomically and previews the saved definition with new values and movable cards',async()=>{
  const fixture=TestBed.createComponent(CompositionDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('catalogGuid',catalog);fixture.componentRef.setInput('catalogName','مجموعه');
  fixture.detectChanges(false);
  http.expectOne(root+'/Sources/'+catalog).flush([{guid:'t',name:'پروژه‌ها'}]);
  http.expectOne(root+'/CustomQueries/Catalog/'+catalog+'?page=1').flush({page:1,hasMore:false,items:[item]});
  fixture.detectChanges(false);await fixture.whenStable();
  const host=fixture.nativeElement as HTMLElement;
  const definition={contractVersion:1,left:{instanceGuid:'left-id',kind:'table',tableGuid:'t',queryGuid:null,revisionGuid:null,fieldGuids:['id','title']},
   right:{instanceGuid:'right-id',kind:'query',tableGuid:null,queryGuid:'q',revisionGuid:'v1',fieldGuids:[]},
   joinKind:'left',keys:[{left:{instanceGuid:'left-id',ordinal:1},right:{instanceGuid:'right-id',ordinal:1}}],
   projection:[{instanceGuid:'right-id',ordinal:2},{instanceGuid:'left-id',ordinal:2}]};
  const draft={...newQueryDraft(catalog),title:'آمار قدیمی',sql:'SELECT HiddenPhysicalName FROM dbo.SecretPhysicalTable',
   parameters:[{name:'@min',label:'حداقل',type:'integer',required:true,source:'user'}]};
  const descriptor={contractVersion:1,guid:'t',name:'پروژه‌ها',kind:'table',fields:[
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},{guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false}]};
  editor.name='تغییر محلی';editor.nameChanged();
  host.querySelector<HTMLButtonElement>('.list-composed-designs')!.click();
  http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:'d',name:'طرح ذخیره‌شده'},{guid:'other',name:'طرح دیگر'}]});
  fixture.detectChanges(false);
  host.querySelectorAll<HTMLButtonElement>('.open-composed-design')[0].click();
  expect(editor.confirmClose).toBeTrue();http.expectNone(url+'/Open');
  editor.cancelDiscard();expect(editor.name).toBe('تغییر محلی');
  editor.openDesign(editor.designItems[0]);editor.discard();
  const opened=http.expectOne(url+'/Open');expect(opened.request.body).toEqual({designGuid:'d'});
  opened.flush({guid:'d',name:'طرح ذخیره‌شده',definition,metadataVerified:false});
  http.expectOne(root+'/SourceDescriptor/t').flush(descriptor);
  expect(editor.name).toBe('تغییر محلی');
  http.expectOne(root+'/CustomQueries/q?revisionGuid=v1').flush({...item,revisionGuid:'v1',version:1,draft,executionAllowed:false});
  fixture.detectChanges(false);await fixture.whenStable();
  expect(editor.opened?.guid).toBe('d');expect(editor.dirty).toBeFalse();
  expect(editor.keys).toEqual(definition.keys);expect(editor.projection).toEqual(definition.projection);
  expect(editor.right.values).toEqual({});expect(editor.canInspect('right')).toBeFalse();
  expect(host.querySelector('.composition-save')).toBeNull();
  editor.changeKind('left','query');editor.removeKey(0);editor.clearOutputs();
  expect(editor.left.kind).toBe('table');expect(editor.keys.length).toBe(1);expect(editor.projection.length).toBe(2);
  editor.setValue('right',editor.right.parameters[0],'0');
  editor.inspect('left');http.expectOne(url+'/Inspect').flush({instanceGuid:'left-id',metadataVerified:true,columns:[column(1,'شناسه'),column(2,'عنوان',231)]});
  editor.inspect('right');const inspection=http.expectOne(url+'/Inspect');
  expect(inspection.request.body.source.revisionGuid).toBe('v1');expect(inspection.request.body.source.values).toEqual({'@min':'0'});
  inspection.flush({instanceGuid:'right-id',metadataVerified:true,columns:[column(1,'شناسه'),column(2,'تعداد')]});
  fixture.detectChanges(false);
  expect(editor.canPreview).toBeTrue();
  const path=()=>host.querySelector('.graph-lines path')!.getAttribute('d');
  const before=path(),header=host.querySelector<HTMLElement>('.left-node .drag-handle')!;
  header.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));fixture.detectChanges(false);
  expect(editor.positions.left.y).toBe(40);expect(path()).not.toBe(before);
  const beforeDrag=path();
  header.dispatchEvent(new PointerEvent('pointerdown',{button:0,pointerId:7,clientX:10,clientY:10,bubbles:true}));
  header.dispatchEvent(new PointerEvent('pointermove',{pointerId:7,clientX:80,clientY:60,bubbles:true}));
  header.dispatchEvent(new PointerEvent('pointerup',{pointerId:7,bubbles:true}));
  fixture.detectChanges(false);
  expect(editor.positions.left.x).toBe(94);expect(editor.positions.left.y).toBe(90);expect(path()).not.toBe(beforeDrag);
  editor.moveCard('left',9999,-50);expect(editor.positions.left.x+editor.nodeWidth).toBeLessThan(editor.positions.right.x);
  host.querySelector<HTMLButtonElement>('.reset-layout')!.click();fixture.detectChanges(false);
  expect(path()).toBe(before);
  const columns=[column(1,'تعداد'),column(2,'عنوان',231)];
  const design={guid:'d',name:'طرح ذخیره‌شده',definition,columns,sourceKind:'composition',runtimeAvailable:false};
  editor.preview();const preview=http.expectOne(url+'/SavedPreview');
  expect(preview.request.body).toEqual({designGuid:'d',values:{left:{},right:{'@min':'0'}}});
  preview.flush({design,rows:[[null,'پروژه']],previewLimit:100,hasMore:false});
  fixture.detectChanges(false);expect(host.querySelector('.composition-result')?.textContent).toContain('NULL');
  expect(host.textContent).not.toContain('SecretPhysicalTable');expect(host.textContent).not.toContain('HiddenPhysicalName');
  editor.setValue('right',editor.right.parameters[0],'9');expect(editor.previewResult).toBeNull();
  expect(editor.keys).toEqual(definition.keys);expect(editor.projection).toEqual(definition.projection);
  expect(editor.canPreview).toBeFalse();expect(editor.dirty).toBeFalse();
  editor.inspect('right');http.expectOne(url+'/Inspect').flush({instanceGuid:'right-id',metadataVerified:true,columns:[column(1,'شناسه'),column(2,'تعداد')]});
  editor.preview();const denied=http.expectOne(url+'/SavedPreview');
  expect(denied.request.body.values.right).toEqual({'@min':'9'});
  denied.flush({message:'secret'}, {status:400,statusText:'Bad Request'});
  expect(editor.previewResult).toBeNull();http.expectNone(url+'/Preview');
  editor.openDesign(editor.designItems[1]);
  http.expectOne(url+'/Open').flush({guid:'other',name:'طرح دیگر',metadataVerified:false,
   definition:{...definition,left:{...definition.left,tableGuid:'outside-catalog'}}});
  expect(editor.opened?.guid).toBe('d');expect(editor.error).toContain('بازکردن طرح ناموفق');
  editor.openDesign(editor.designItems[0]);
  const pending=http.expectOne(url+'/Open');editor.cancel();expect(pending.cancelled).toBeTrue();
  expect(editor.opened?.guid).toBe('d');
  editor.newDesign();expect(editor.opened).toBeNull();expect(editor.keys).toEqual([]);expect(editor.projection).toEqual([]);
  fixture.destroy();http.verify();
 });
 it('previews, saves and reopens two related tables without selecting a query',()=>{
  const fixture=TestBed.createComponent(CompositionDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('catalogGuid',catalog);fixture.detectChanges(false);
  http.expectOne(root+'/Sources/'+catalog).flush([{guid:'t1',name:'پروژه‌ها'},{guid:'t2',name:'نتایج'}]);
  http.expectOne(root+'/CustomQueries/Catalog/'+catalog+'?page=1').flush({page:1,hasMore:false,items:[]});
  const descriptor=(guid:string)=>({contractVersion:1,guid,name:guid==='t1'?'پروژه‌ها':'نتایج',kind:'table',fields:[
   {guid:guid+'-id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:guid+'-title',name:'عنوان',fieldType:'text',available:true,nullable:false}]});
  editor.changeKind('right','table');
  for(const [side,id] of [['left','t1'],['right','t2']] as const){
   editor.chooseTable(side,id);http.expectOne(root+'/SourceDescriptor/'+id).flush(descriptor(id));
   editor.selectAllFields(side);editor.inspect(side);
   const inspect=http.expectOne(url+'/Inspect');
   expect(inspect.request.body.source.kind).toBe('table');expect(inspect.request.body.source.values).toEqual({});
   inspect.flush({instanceGuid:editor.side(side).instanceGuid,metadataVerified:true,columns:[column(1,'شناسه'),column(2,'عنوان',231)]});
  }
  editor.connect('left',1);editor.connect('right',1);
  editor.toggleOutput('left',2,true);editor.toggleOutput('right',2,true);
  expect(editor.canPreview).toBeTrue();editor.preview();
  const preview=http.expectOne(url+'/Preview'),request=preview.request.body.request;
  expect(request.left.kind).toBe('table');expect(request.right.kind).toBe('table');
  const columns=[column(1,'پروژه',231),{...column(2,'نتیجه',231),nullable:true}];
  preview.flush({columns,rows:[['الف',null]],metadataVerified:true,previewLimit:100,hasMore:false});
  editor.name='دو جدول';editor.nameChanged();expect(editor.canSave).toBeTrue();editor.save();
  const save=http.expectOne(url);expect(save.request.body.values).toEqual({left:{},right:{}});
  const definition=save.request.body.definition;
  expect(definition).toEqual(compositionDefinition(request));
  save.flush({guid:'d-table',name:'دو جدول',definition,columns,sourceKind:'composition',runtimeAvailable:false});
  expect(editor.saved?.guid).toBe('d-table');editor.loadDesigns();
  http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:'d-table',name:'دو جدول'}]});
  editor.openDesign(editor.designItems[0]);http.expectOne(url+'/Open').flush({guid:'d-table',name:'دو جدول',definition,metadataVerified:false});
  http.expectOne(root+'/SourceDescriptor/t1').flush(descriptor('t1'));
  http.expectOne(root+'/SourceDescriptor/t2').flush(descriptor('t2'));
  expect(editor.opened?.guid).toBe('d-table');expect(editor.dirty).toBeFalse();
  expect(editor.left.kind).toBe('table');expect(editor.right.kind).toBe('table');
  http.expectNone(r=>r.url.includes('/CustomQueries/')&&r.url.includes('revisionGuid'));
  fixture.destroy();http.verify();
 });
 it('pins historical revision, connects semantic columns, projects in order and saves without runtime values in definition',async()=>{
  const fixture=TestBed.createComponent(CompositionDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('catalogGuid',catalog);fixture.componentRef.setInput('catalogName','مجموعه');
  fixture.detectChanges(false);
  http.expectOne(root+'/Sources/'+catalog).flush([{guid:'t',name:'پروژه‌ها'}]);
  http.expectOne(root+'/CustomQueries/Catalog/'+catalog+'?page=1').flush({page:1,hasMore:false,items:[item]});
  fixture.detectChanges(false);await fixture.whenStable();
  editor.chooseTable('left','t');
  http.expectOne(root+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'پروژه‌ها',kind:'table',fields:[
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},{guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false}]});
  expect(editor.left.fieldGuids).toEqual([]);
  editor.toggleField('left','id',true);editor.toggleField('left','title',true);
  editor.chooseQuery('right','q');
  const draft={...newQueryDraft(catalog),title:'آمار',sql:'SELECT HiddenPhysicalName FROM dbo.SecretPhysicalTable',
   parameters:[{name:'@min',label:'حداقل',type:'integer',required:true,source:'user'},{name:'@CurrentOrgLocationGUID',label:'سازمان',type:'identifier',required:true,source:'system'}]};
  http.expectOne(root+'/CustomQueries/q?revisionGuid=v2').flush({...item,draft,executionAllowed:false});
  editor.loadHistory('right');
  http.expectOne(root+'/CustomQueries/q/History?page=1').flush({page:1,hasMore:false,items:[item,{...item,revisionGuid:'v1',version:1}]});
  editor.chooseHistory('right','v1');
  http.expectOne(root+'/CustomQueries/q?revisionGuid=v1').flush({...item,revisionGuid:'v1',version:1,draft,executionAllowed:false});
  expect(editor.canInspect('right')).toBeFalse();
  editor.setValue('right',editor.right.parameters[0],'0');
  editor.inspect('left');const leftReq=http.expectOne(url+'/Inspect');
  expect(leftReq.request.body.source.fieldGuids).toEqual(['id','title']);
  leftReq.flush({instanceGuid:editor.left.instanceGuid,metadataVerified:true,columns:[column(1,'شناسه'),column(2,'عنوان',231)]});
  editor.inspect('right');const rightReq=http.expectOne(url+'/Inspect');
  expect(rightReq.request.body.source.revisionGuid).toBe('v1');
  expect(rightReq.request.body.source.values).toEqual({'@min':'0'});
  rightReq.flush({instanceGuid:editor.right.instanceGuid,metadataVerified:true,columns:[column(1,'شناسه'),column(2,'تعداد')]});
  fixture.detectChanges(false);await fixture.whenStable();fixture.detectChanges(false);
  const host=fixture.nativeElement as HTMLElement;
  expect(host.textContent).not.toContain('SecretPhysicalTable');expect(host.textContent).not.toContain('HiddenPhysicalName');
  expect(editor.projection).toEqual([]);
  editor.connect('left',2);editor.connect('right',1);expect(editor.keys.length).toBe(0);
  expect(compatibleJoinTypes(231,56)).toBeFalse();
  host.querySelectorAll<HTMLButtonElement>('.left-node .connect-column')[0].click();
  fixture.detectChanges(false);
  host.querySelectorAll<HTMLButtonElement>('.right-node .connect-column')[0].click();
  fixture.detectChanges(false);
  expect(editor.keys.length).toBe(1);expect(host.querySelectorAll('.graph-lines path').length).toBe(1);
  editor.toggleOutput('left',2,true);editor.toggleOutput('right',2,true);editor.moveOutput(1,-1);
  fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.composition-preview')!.click();
  const preview=http.expectOne(url+'/Preview'),request=preview.request.body.request;
  expect(request.joinKind).toBe('left');expect(request.keys).toEqual(editor.keys);
  expect(request.projection).toEqual([editor.ref('right',2),editor.ref('left',2)]);
  const columns=[column(1,'تعداد'),column(2,'عنوان',231)];
  preview.flush({columns,rows:[[null,'پروژه']],metadataVerified:true,previewLimit:100,hasMore:false});
  fixture.detectChanges(false);
  expect(host.querySelector('.composition-result')?.textContent).toContain('NULL');
  editor.name='گزارش ترکیبی';editor.nameChanged();fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.composition-save')!.click();
  const save=http.expectOne(url);expect(save.request.body.definition).toEqual(compositionDefinition(request));
  expect(save.request.body.definition.right.values).toBeUndefined();
  expect(save.request.body.values).toEqual({left:{},right:{'@min':'0'}});
  save.flush({guid:'d',name:editor.name,definition:save.request.body.definition,columns,sourceKind:'composition',runtimeAvailable:false});
  fixture.detectChanges(false);expect(editor.dirty).toBeFalse();expect(editor.saved?.guid).toBe('d');
  expect(host.querySelector('.composition-parameters-open')).toBeNull();
  editor.openParameters();expect(editor.parameterDesign).toBeNull();
  fixture.componentRef.setInput('parametersEnabled',true);fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.composition-parameters-open')!.click();fixture.detectChanges(false);
  const parameterCatalog=http.expectOne(root+'/ParameterProfiles/Targets');
  expect(parameterCatalog.request.body).toEqual({designKind:'composition',designGuid:'d'});
  parameterCatalog.flush({designKind:'composition',designGuid:'d',targets:[],metadataVerified:false});
  fixture.detectChanges(false);
  editor.closeParameters();fixture.detectChanges(false);await fixture.whenStable();
  expect(editor.saved?.guid).toBe('d');

  editor.setValue('right',editor.right.parameters[0],'1');fixture.detectChanges(false);
  expect(editor.previewResult).toBeNull();expect(editor.keys.length).toBe(0);expect(editor.canPreview).toBeFalse();
  expect(editor.projection).toEqual([editor.ref('left',2)]);
  editor.requestClose();expect(editor.confirmClose).toBeTrue();
  fixture.destroy();http.verify();
 });
});

describe('RPT-33C1 parameter designer in Chrome',()=>{
 const base='http://127.0.0.1:1006',url=base+'/Report/Report/Designer/ParameterProfiles';
 const target=(datasetGuid:string,label:string,system=false):ParameterTarget=>({
  binding:{datasetGuid,kind:'sql',revisionGuid:'v1',sqlParameter:system?'@CurrentOrgLocationGUID':'@min',filterGuid:null,fieldGuid:null},
  label,sourceLabel:'آزمایش '+datasetGuid,type:system?'identifier':'integer',cardinality:'single',operator:'sql',required:true,system,allowedValues:null});
 const targets=[target('a','حداقل'),target('b','آستانه'),target('b','سازمان',true)];
 beforeEach(()=>TestBed.configureTestingModule({imports:[ParameterDesignerComponent,ProfileScalarInputComponent],providers:[
  provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base},
  {provide:DateAdapter,useClass:MaterialPersianDateAdapter},{provide:MAT_DATE_FORMATS,useValue:PERSIAN_DATE_FORMATS}]}));
 it('binds one manual parameter to two pinned targets, validates before save and previews an immutable profile',async()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designKind','composition');fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('designName','آمار');
  fixture.detectChanges(false);
  const targetRequest=http.expectOne(url+'/Targets');expect(targetRequest.request.body).toEqual({designKind:'composition',designGuid:'design'});
  targetRequest.flush({designKind:'composition',designGuid:'design',targets,metadataVerified:false});
  fixture.detectChanges(false);await fixture.whenStable();
  const host=fixture.nativeElement as HTMLElement;
  expect(host.querySelectorAll('.add-parameter').length).toBe(2);expect(host.querySelector('.system-target')?.textContent).toContain('سیستمی');
  host.querySelector<HTMLButtonElement>('.add-parameter')!.click();fixture.detectChanges(false);
  const p=editor.parameters[0];editor.toggleBinding(p,targets[1],true);fixture.detectChanges(false);
  expect(p.bindings.length).toBe(2);expect(editor.unbound.length).toBe(0);
  editor.setSource(p,'manual');editor.addOption(p);editor.addOption(p);
  p.options[0]={value:'0',label:'همه'};p.options[1]={value:'10',label:'حداقل ده'};editor.changed();
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.name='پروفایل مشترک';editor.changed();
  fixture.detectChanges(false);
  expect(editor.canValidate).toBeTrue();expect(editor.canSave).toBeFalse();
  host.querySelector<HTMLButtonElement>('.profile-validate')!.click();
  let validate=http.expectOne(url+'/Validate');expect(validate.request.body.document.parameters[0].bindings).toEqual(p.bindings);
  expect(validate.request.body.sampleInputs).toEqual([]);
  validate.flush({valid:true,metadataVerified:true});fixture.detectChanges(false);
  expect(editor.canSave).toBeTrue();
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'10');fixture.detectChanges(false);
  expect(editor.canSave).toBeFalse();
  editor.validate();validate=http.expectOne(url+'/Validate');
  expect(validate.request.body.sampleInputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['10']}}]);
  validate.flush({valid:true,metadataVerified:true});
  editor.save();const create=http.expectOne(url);
  const document=create.request.body.document;
  expect(document.parameters[0].default.values).toEqual(['0']);
  expect(document.parameters[0].options).toEqual([{value:'0',label:'همه'},{value:'10',label:'حداقل ده'}]);
  expect(create.request.body.sampleInputs[0].value.values).toEqual(['10']);
  expect(document.parameters[0].sampleInputs).toBeUndefined();
  const profile={guid:'profile',name:'پروفایل مشترک',designKind:'composition',designGuid:'design',document,metadataVerified:false};
  create.flush(profile);fixture.detectChanges(false);
  expect(editor.active?.guid).toBe('profile');expect(editor.inputs).toEqual({});expect(editor.dirty).toBeFalse();
  expect(host.querySelector('.profile-save')).toBeNull();
  editor.preview();const preview=http.expectOne(url+'/Preview');expect(preview.request.body).toEqual({profileGuid:'profile',inputs:[]});
  const columns=[{ordinal:1,label:'نتیجه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true}];
  preview.flush({profileGuid:'profile',metadataVerified:true,previewLimit:100,hasMore:false,columns,rows:[[null],['0']]});
  fixture.detectChanges(false);
  expect(host.querySelector('.profile-result')?.textContent).toContain('NULL');
  expect(host.querySelector('.profile-result')?.textContent).toContain('0');
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:'profile',name:profile.name}]});
  editor.open('profile');http.expectOne(url+'/Open').flush(profile);
  expect(editor.inputs).toEqual({});expect(editor.parameters[0].bindings.length).toBe(2);
  editor.setRuntimeMode(editor.parameters[0],'value');editor.setRuntime(editor.parameters[0],'0');
  expect(editor.result).toBeNull();editor.preview();
  const pending=http.expectOne(url+'/Preview');expect(pending.request.body.inputs[0].value.values).toEqual(['0']);
  editor.cancel();expect(pending.cancelled).toBeTrue();
  editor.open('profile');http.expectOne(url+'/Open').flush({...profile,designGuid:'other'});
  expect(editor.active?.designGuid).toBe('design');expect(editor.error).toContain('سازگار نیست');
  fixture.destroy();http.verify();
 });
 it('selects semantic table fields, retains a zero default across pages and opens saved options by profile identity',async()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[targets[0]],metadataVerified:false});
  editor.add(targets[0]);const p=editor.parameters[0];
  expect(editor.sources(p).some(s=>s.value==='table')).toBeFalse();
  editor.setSource(p,'table');expect(p.valueSource).toBe('free');
  fixture.componentRef.setInput('tableOptionsEnabled',true);fixture.detectChanges(false);
  editor.setSource(p,'table');expect(p.presentation.control).toBe('select');expect(editor.canValidate).toBeFalse();
  fixture.detectChanges(false);
  const host=fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLButtonElement>('.lookup-tables')!.click();
  const designer=base+'/Report/Report/Designer';
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'table',name:'پروژه‌ها'},{guid:'view',name:'نمای اطلاعات'}]);
  editor.chooseLookupTable(p,'view');
  http.expectOne(designer+'/SourceDescriptor/view').flush({contractVersion:1,guid:'view',name:'نمای اطلاعات',kind:'view',fields:[]});
  expect(p.tableSource).toBeUndefined();expect(editor.error).toContain('جدول');
  editor.chooseLookupTable(p,'table');
  http.expectOne(designer+'/SourceDescriptor/table').flush({contractVersion:1,guid:'table',name:'پروژه‌ها',kind:'table',fields:[
   {guid:'id',name:'شناسه عددی',fieldType:'number',available:true,nullable:false},
   {guid:'year',name:'سال',fieldType:'number',available:true,nullable:false},
   {guid:'hidden',name:'فیلد غیرمجاز',fieldType:'number',available:false,nullable:false},
   {guid:'text',name:'عنوان',fieldType:'text',available:true,nullable:false}]});
  expect(editor.lookupState(p)?.fields.map(f=>f.guid)).toEqual(['id','year']);
  editor.chooseLookupField(p,'hidden');expect(p.tableSource).toBeUndefined();
  editor.chooseLookupField(p,'id');fixture.detectChanges(false);
  const source={tableGuid:'table',fieldGuid:'id',type:'integer'};
  expect(p.tableSource).toEqual(source as any);
  host.querySelector<HTMLButtonElement>('.load-table-options')!.click();
  const optionRequest=http.expectOne(url+'/Options');
  expect(optionRequest.request.body).toEqual({designKind:'query',designGuid:'design',source,page:1});
  optionRequest.flush({page:1,hasMore:true,options:[{value:'0',label:'0'},{value:'1',label:'1'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'1');
  fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.lookup-next')!.click();
  const next=http.expectOne(url+'/Options');expect(next.request.body.page).toBe(2);
  next.flush({page:2,hasMore:false,options:[{value:'51',label:'51'}]});
  fixture.detectChanges(false);
  expect(p.default?.values).toEqual(['0']);expect(editor.inputs[p.id]?.value).toBe('1');
  expect(host.querySelector('.retained-value')?.textContent).toContain('0');
  editor.setRuntime(p,'999');expect(editor.inputs[p.id]?.value).toBe('1');
  editor.chooseLookupField(p,'year');
  expect(p.default).toBeNull();expect(editor.inputs[p.id]).toBeUndefined();expect(editor.currentOptions(p)).toEqual([]);
  editor.loadOptions(p);const canceled=http.expectOne(url+'/Options');editor.cancel();expect(canceled.cancelled).toBeTrue();
  expect(editor.lookupState(p)?.loaded).toBeFalse();
  editor.chooseLookupField(p,'id');editor.loadOptions(p);
  http.expectOne(url+'/Options').flush({page:1,hasMore:false,options:[{value:'0',label:'0'},{value:'1',label:'1'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'1');
  editor.name='پروفایل جدول';editor.changed();
  expect(editor.canValidate).toBeTrue();editor.validate();
  const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.document.parameters[0].tableSource).toEqual(source);
  expect(validation.request.body.document.parameters[0].options).toEqual([]);
  expect(validation.request.body.sampleInputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['1']}}]);
  validation.flush({valid:true,metadataVerified:true});
  editor.save();const create=http.expectOne(url);
  const document=create.request.body.document;
  expect(document.parameters[0].options).toEqual([]);
  const profile={guid:'profile-table',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false};
  create.flush(profile);fixture.detectChanges(false);
  const saved=editor.parameters[0];expect(editor.active?.guid).toBe('profile-table');expect(editor.currentOptions(saved)).toEqual([]);
  editor.loadOptions(saved,2);
  const savedRequest=http.expectOne(url+'/SavedOptions');
  expect(savedRequest.request.body).toEqual({profileGuid:'profile-table',parameterId:saved.id,page:2});
  savedRequest.flush({page:2,hasMore:false,options:[{value:'51',label:'51'}]});
  editor.setRuntimeMode(saved,'value');editor.setRuntime(saved,'51');editor.preview();
  const preview=http.expectOne(url+'/Preview');expect(preview.request.body).toEqual({profileGuid:'profile-table',inputs:[{parameterId:saved.id,value:{mode:'value',values:['51']}}]});
  preview.flush('denied',{status:400,statusText:'Bad Request'});
  expect(editor.result).toBeNull();
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:'profile-table',name:profile.name}]});
  editor.open('profile-table');http.expectOne(url+'/Open').flush(profile);
  expect(editor.inputs).toEqual({});expect(editor.parameters[0].tableSource).toEqual(source as any);
  expect(editor.currentOptions(editor.parameters[0])).toEqual([]);
  fixture.componentRef.setInput('tableOptionsEnabled',false);fixture.detectChanges(false);
  expect(editor.canPreview).toBeFalse();
  editor.loadOptions(editor.parameters[0]);http.expectNone(url+'/SavedOptions');
  fixture.destroy();http.verify();
 });
 it('uses a separate display field, literal server search and saved option identity without storing labels',async()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.componentRef.setInput('tableOptionsEnabled',true);
  fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[targets[0]],metadataVerified:false});
  editor.add(targets[0]);const p=editor.parameters[0];
  editor.setSource(p,'table');editor.loadLookupTables();
  const designer=base+'/Report/Report/Designer';
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'table',name:'پروژه‌ها'}]);
  editor.chooseLookupTable(p,'table');
  http.expectOne(designer+'/SourceDescriptor/table').flush({contractVersion:1,guid:'table',name:'پروژه‌ها',kind:'table',fields:[
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:'secondTitle',name:'عنوان دوم',fieldType:'text',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'text',available:false,nullable:false}]});
  editor.chooseLookupField(p,'id');editor.loadOptions(p);
  http.expectOne(url+'/Options').flush({page:1,hasMore:false,options:[{value:'0',label:'0'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.chooseDisplayField(p,'denied');expect(p.tableSource?.displayFieldGuid).toBeUndefined();
  editor.chooseDisplayField(p,'id');expect(p.tableSource?.displayFieldGuid).toBeUndefined();
  expect(editor.lookupState(p)?.displayFields.map(f=>f.guid)).toEqual(['title','secondTitle']);
  editor.chooseDisplayField(p,'title');
  expect(p.default).toBeNull();expect(editor.currentOptions(p)).toEqual([]);
  const source={tableGuid:'table',fieldGuid:'id',type:'integer',displayFieldGuid:'title'};
  expect(p.tableSource).toEqual(source as any);
  fixture.detectChanges(false);await fixture.whenStable();
  const host=fixture.nativeElement as HTMLElement;
  expect(host.querySelector('.display-field-select')).not.toBeNull();
  const search=host.querySelector<HTMLInputElement>('.lookup-search-input')!;
  search.value='  %_[A]  ';search.dispatchEvent(new Event('input',{bubbles:true}));fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.lookup-search-submit')!.click();
  const req=http.expectOne(url+'/Options');
  expect(req.request.body).toEqual({designKind:'query',designGuid:'design',source,page:1,search:'%_[A]'});
  req.flush({page:1,hasMore:true,options:[{value:'0',label:'پروژه %_[A]'},{value:'1',label:'عنوان دیگر'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'1');
  fixture.detectChanges(false);
  host.querySelector<HTMLButtonElement>('.lookup-next')!.click();
  const next=http.expectOne(url+'/Options');expect(next.request.body.search).toBe('%_[A]');expect(next.request.body.page).toBe(2);
  next.flush({page:2,hasMore:false,options:[{value:'51',label:'پروژه بعدی'}]});fixture.detectChanges(false);
  expect(p.default?.values).toEqual(['0']);expect(editor.inputs[p.id]?.value).toBe('1');
  expect(host.querySelector('.retained-value')?.textContent).toContain('پروژه %_[A]');
  editor.setLookupSearch(p,'عبارت دیگر');expect(editor.currentOptions(p)).toEqual([]);
  expect(editor.lookupState(p)?.page).toBe(1);expect(editor.optionLabel(p,'0')).toBe('پروژه %_[A]');
  editor.loadOptions(p);const canceled=http.expectOne(url+'/Options');editor.cancel();expect(canceled.cancelled).toBeTrue();
  expect(editor.lookupState(p)?.loaded).toBeFalse();
  editor.clearLookupSearch(p);const cleared=http.expectOne(url+'/Options');expect(cleared.request.body.search).toBeUndefined();
  cleared.flush({page:1,hasMore:false,options:[{value:'0',label:'عنوان به‌روز'},{value:'1',label:'عنوان دیگر'}]});
  expect(editor.optionLabel(p,'0')).toBe('عنوان به‌روز');
  editor.chooseDisplayField(p,'secondTitle');expect(editor.lookupState(p)?.search).toBe('');
  expect(p.default).toBeNull();expect(editor.inputs[p.id]).toBeUndefined();expect(editor.currentOptions(p)).toEqual([]);
  editor.chooseDisplayField(p,null);expect(p.tableSource?.displayFieldGuid).toBeUndefined();
  editor.chooseDisplayField(p,'title');editor.loadOptions(p);
  http.expectOne(url+'/Options').flush({page:1,hasMore:false,options:[{value:'0',label:'عنوان به‌روز'},{value:'1',label:'عنوان دیگر'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');editor.setRuntimeMode(p,'value');editor.setRuntime(p,'1');
  editor.name='پروفایل عنوان';editor.changed();editor.validate();
  const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.document.parameters[0].tableSource).toEqual(source);
  expect(validation.request.body.document.parameters[0].default.values).toEqual(['0']);
  expect(validation.request.body.sampleInputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['1']}}]);
  expect(JSON.stringify(validation.request.body.document)).not.toContain('عنوان به‌روز');
  validation.flush({valid:true,metadataVerified:true});editor.save();
  const create=http.expectOne(url),document=create.request.body.document;
  const profile={guid:'profile-display',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false};
  create.flush(profile);const saved=editor.parameters[0];
  expect(saved.tableSource?.displayFieldGuid).toBe('title');expect(editor.currentOptions(saved)).toEqual([]);
  editor.chooseDisplayField(saved,null);expect(saved.tableSource?.displayFieldGuid).toBe('title');
  editor.setLookupSearch(saved,'عنوان');editor.loadOptions(saved);
  const savedReq=http.expectOne(url+'/SavedOptions');
  expect(savedReq.request.body).toEqual({profileGuid:'profile-display',parameterId:saved.id,page:1,search:'عنوان'});
  savedReq.flush({page:1,hasMore:false,options:[{value:'1',label:'عنوان دیگر'}]});
  editor.setRuntimeMode(saved,'value');editor.setRuntime(saved,'1');editor.preview();
  const preview=http.expectOne(url+'/Preview');expect(preview.request.body.inputs[0].value.values).toEqual(['1']);
  preview.flush('denied',{status:400,statusText:'Bad Request'});
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:profile.guid,name:profile.name}]});
  editor.open(profile.guid);http.expectOne(url+'/Open').flush(profile);
  expect(editor.parameters[0].tableSource?.displayFieldGuid).toBe('title');
  expect(editor.lookupState(editor.parameters[0])).toBeUndefined();
  fixture.destroy();http.verify();
 });
 it('keeps explicit display labels for date options while formatting same-column dates in Jalali',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.componentRef.setInput('tableOptionsEnabled',true);
  fixture.detectChanges(false);
  const dateTarget:ParameterTarget={...targets[0],type:'date'};
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[dateTarget],metadataVerified:false});
  editor.add(dateTarget);const p=editor.parameters[0];editor.setSource(p,'table');
  editor.loadLookupTables();const designer=base+'/Report/Report/Designer';
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'تقویم'}]);
  editor.chooseLookupTable(p,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'تقویم',kind:'table',fields:[
   {guid:'d',name:'تاریخ',fieldType:'date',available:true,nullable:false},{guid:'label',name:'عنوان',fieldType:'text',available:true,nullable:false}]});
  editor.chooseLookupField(p,'d');editor.loadOptions(p);
  http.expectOne(url+'/Options').flush({page:1,hasMore:false,options:[{value:'2026-03-21',label:'2026-03-21'}]});
  expect(editor.currentOptions(p)).toEqual([{value:'2026-03-21',label:'1405/01/01'}]);
  editor.chooseDisplayField(p,'label');editor.loadOptions(p);
  http.expectOne(url+'/Options').flush({page:1,hasMore:false,options:[{value:'2026-03-21',label:'نوروز'}]});
  expect(editor.currentOptions(p)).toEqual([{value:'2026-03-21',label:'نوروز'}]);
  fixture.destroy();http.verify();
 });
 it('authors multi-level dependencies, sends only ancestor inputs and resets all descendants on parent change',async()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.componentRef.setInput('tableOptionsEnabled',true);
  const ts=['region','area','lab','other'].map((name,i)=>({...targets[0],label:name,
    binding:{...targets[0].binding,sqlParameter:'@'+name}}));
  fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:ts,metadataVerified:false});
  // Reverse presentation order; runtime order must respect dependencies.
  for(const t of [...ts].reverse())editor.add(t);
  const [other,lab,area,region]=editor.parameters;
  editor.setRuntimeMode(region,'value');editor.setRuntime(region,'0');
  editor.setRuntimeMode(other,'value');editor.setRuntime(other,'77');
  editor.setSource(area,'table');editor.setSource(lab,'table');
  editor.loadLookupTables();const designer=base+'/Report/Report/Designer';
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'مناطق'}]);
  for(const p of [area,lab]){
   editor.chooseLookupTable(p,'t');
   http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'مناطق',kind:'table',fields:[
    {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
    {guid:'parent',name:'والد',fieldType:'number',available:true,nullable:false},
    {guid:'region',name:'منطقه',fieldType:'number',available:true,nullable:false},
    {guid:'denied',name:'غیرمجاز',fieldType:'number',available:false,nullable:false}]});
   editor.chooseLookupField(p,'id');
  }
  editor.chooseDependencyParent(area,region.id);editor.chooseDependencyField(area,'parent');editor.addDependency(area);
  expect(area.dependencies).toBeUndefined();
  fixture.componentRef.setInput('cascadesEnabled',true);fixture.detectChanges(false);
  function edge(child:typeof area,parent:typeof area,field:string){
   editor.chooseDependencyParent(child,parent.id);editor.chooseDependencyField(child,field);editor.addDependency(child);
  }
  edge(area,region,'parent');edge(lab,area,'parent');edge(lab,region,'region');
  expect(area.dependencies?.length).toBe(1);expect(lab.dependencies?.length).toBe(2);
  expect(editor.parentChoices(area).some(p=>p.value===lab.id)).toBeFalse();
  expect(editor.matchChoices(lab,other.id).map(f=>f.guid)).toEqual([]);
  expect(editor.modes(area,true).some(m=>m.value==='value')).toBeFalse();
  expect(editor.runtimeParameters.map(p=>p.id)).toEqual([other.id,region.id,area.id,lab.id]);
  fixture.detectChanges(false);await fixture.whenStable();
  expect(fixture.nativeElement.querySelectorAll('.cascade-edge').length).toBe(3);
  editor.loadOptions(area);
  const areaReq=http.expectOne(url+'/DependentOptions');
  expect(areaReq.request.body.parameterId).toBe(area.id);
  expect(areaReq.request.body.inputs).toEqual([{parameterId:region.id,value:{mode:'value',values:['0']}}]);
  areaReq.flush({page:1,hasMore:false,options:[{value:'5',label:'شهرستان'}]});
  editor.setRuntimeMode(area,'value');editor.setRuntime(area,'5');
  editor.setLookupSearch(lab,'آزمایشگاه');editor.loadOptions(lab);
  const labReq=http.expectOne(url+'/DependentOptions');
  expect(labReq.request.body.inputs.map((i:any)=>i.parameterId).sort()).toEqual([area.id,region.id].sort());
  expect(labReq.request.body.search).toBe('آزمایشگاه');
  labReq.flush({page:1,hasMore:true,options:[{value:'105',label:'آزمایشگاه'}]});
  editor.setRuntimeMode(lab,'value');editor.setRuntime(lab,'105');
  editor.name='وابسته';editor.changed();editor.validate();
  const valid=http.expectOne(url+'/Validate');valid.flush({valid:true,metadataVerified:true});
  expect(editor.canSave).toBeTrue();
  editor.setRuntime(region,'1');
  expect(editor.inputs[area.id]).toBeUndefined();expect(editor.inputs[lab.id]).toBeUndefined();
  expect(editor.inputs[other.id]?.value).toBe('77');
  expect(editor.currentOptions(area)).toEqual([]);expect(editor.currentOptions(lab)).toEqual([]);
  expect(editor.lookupState(lab)?.search).toBe('');expect(editor.canSave).toBeFalse();
  editor.loadOptions(area);http.expectOne(url+'/DependentOptions').flush({page:1,hasMore:false,options:[{value:'6',label:'ناحیه'}]});
  editor.setRuntimeMode(area,'value');editor.setRuntime(area,'6');
  editor.loadOptions(lab);http.expectOne(url+'/DependentOptions').flush({page:1,hasMore:false,options:[{value:'100',label:'آزمایشگاه'}]});
  editor.setRuntimeMode(lab,'value');editor.setRuntime(lab,'100');
  editor.validate();http.expectOne(url+'/Validate').flush({valid:true,metadataVerified:true});editor.save();
  const create=http.expectOne(url),document=create.request.body.document;
  expect(document.parameters.find((p:any)=>p.id===lab.id).dependencies.length).toBe(2);
  const profile={guid:'cascade',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false};
  create.flush(profile);
  const savedRegion=editor.parameters.find(p=>p.id===region.id)!,savedArea=editor.parameters.find(p=>p.id===area.id)!;
  editor.loadOptions(savedArea);
  const empty=http.expectOne(url+'/SavedOptions');expect(empty.request.body).toEqual({profileGuid:'cascade',parameterId:area.id,page:1,inputs:[]});
  empty.flush({page:1,hasMore:false,options:[]});
  editor.setRuntimeMode(savedRegion,'value');editor.setRuntime(savedRegion,'0');editor.loadOptions(savedArea);
  const saved=http.expectOne(url+'/SavedOptions');expect(saved.request.body.inputs[0].value.values).toEqual(['0']);
  editor.cancel();expect(saved.cancelled).toBeTrue();
  editor.removeDependency(savedArea,savedRegion.id);expect(savedArea.dependencies?.length).toBe(1);
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:'cascade',name:profile.name}]});
  editor.open('cascade');http.expectOne(url+'/Open').flush(profile);
  expect(editor.inputs).toEqual({});
  fixture.componentRef.setInput('cascadesEnabled',false);fixture.detectChanges(false);
  editor.loadOptions(editor.parameters.find(p=>p.id===area.id)!);http.expectNone(url+'/SavedOptions');
  expect(editor.canPreview).toBeFalse();
  fixture.destroy();http.verify();
 });
 it('selects a pinned query revision and verified value/display columns, then uses saved query options',async()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[targets[0]],metadataVerified:false});
  editor.add(targets[0]);const p=editor.parameters[0];
  editor.setSource(p,'query');expect(p.valueSource).toBe('free');
  fixture.componentRef.setInput('queryOptionsEnabled',true);fixture.detectChanges(false);
  editor.setSource(p,'query');expect(p.presentation.control).toBe('select');
  expect(editor.canValidate).toBeFalse();
  fixture.detectChanges(false);await fixture.whenStable();
  const host=fixture.nativeElement as HTMLElement,root=base+'/Report/Report/Designer/CustomQueries';
  const latest={queryGuid:'q',revisionGuid:'v2',version:2,title:'پروژه‌ها',created:'2026-12-01'};
  const old={...latest,revisionGuid:'v1',version:1};
  host.querySelector<HTMLButtonElement>('.query-option-list')!.click();
  http.expectOne(r=>r.url===root+'/Catalog/catalog'&&r.params.get('page')==='1').flush({page:1,hasMore:false,items:[latest]});
  editor.chooseQuery(p,'q');
  http.expectOne(r=>r.url===root+'/q/History'&&r.params.get('page')==='1').flush({page:1,hasMore:false,items:[latest,old]});
  expect(p.querySource).toBeUndefined();expect(editor.queryState(p)?.revisionGuid).toBeNull();
  const column=(ordinal:number,label:string,sqlType:number,maxLength:number)=>({ordinal,label,sqlType,maxLength,sqlTypeName:'type',precision:0,scale:0,nullable:false});
  const columns=[column(1,'شناسه',56,4),column(2,'عنوان',231,160),column(3,'عنوان بلند',231,-1),column(4,'تاریخ',40,3)];
  editor.chooseRevision(p,'v1');
  const inspect=http.expectOne(url+'/QuerySourceColumns');
  expect(inspect.request.body).toEqual({designKind:'query',designGuid:'design',queryGuid:'q',revisionGuid:'v1'});
  inspect.flush({queryGuid:'q',revisionGuid:'v2',columns,metadataVerified:true,executionAllowed:false});
  expect(editor.queryValueChoices(p)).toEqual([]);
  editor.chooseRevision(p,'v1');
  http.expectOne(url+'/QuerySourceColumns').flush({queryGuid:'q',revisionGuid:'v1',columns,metadataVerified:true,executionAllowed:false});
  expect(editor.queryValueChoices(p).map(c=>c.ordinal)).toEqual([1]);expect(editor.queryDisplayChoices(p).map(c=>c.ordinal)).toEqual([2]);
  editor.chooseQueryValue(p,4);expect(p.querySource).toBeUndefined();
  editor.chooseQueryValue(p,1);editor.chooseQueryDisplay(p,3);expect(p.querySource?.displayOrdinal).toBeUndefined();
  editor.chooseQueryDisplay(p,2);
  const source={queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'integer',displayOrdinal:2};
  expect(p.querySource).toEqual(source as any);expect(p.tableSource).toBeUndefined();
  editor.setLookupSearch(p,' % ');editor.loadOptions(p);
  const request=http.expectOne(url+'/QueryOptions');
  expect(request.request.body).toEqual({designKind:'query',designGuid:'design',source,page:1,search:'%'});
  request.flush({page:1,hasMore:true,options:[{value:'0',label:'پروژه صفر'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.loadOptions(p,2);const page=http.expectOne(url+'/QueryOptions');
  expect(page.request.body.page).toBe(2);expect(page.request.body.search).toBe('%');
  page.flush({page:2,hasMore:false,options:[{value:'105',label:'پروژه آخر'}]});
  expect(editor.optionLabel(p,'0')).toBe('پروژه صفر');
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'105');
  editor.chooseRevision(p,'v2');
  const next=http.expectOne(url+'/QuerySourceColumns');expect(next.request.body.revisionGuid).toBe('v2');
  expect(p.default).toBeNull();expect(editor.inputs[p.id]).toBeUndefined();expect(p.querySource).toBeUndefined();
  expect(editor.currentOptions(p)).toEqual([]);editor.cancel();expect(next.cancelled).toBeTrue();
  editor.chooseRevision(p,'v1');
  http.expectOne(url+'/QuerySourceColumns').flush({queryGuid:'q',revisionGuid:'v1',columns,metadataVerified:true,executionAllowed:false});
  editor.chooseQueryValue(p,1);editor.chooseQueryDisplay(p,2);editor.loadOptions(p);
  http.expectOne(url+'/QueryOptions').flush({page:1,hasMore:false,options:[{value:'0',label:'پروژه صفر'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');editor.name='پروفایل کوئری';editor.changed();
  expect(editor.canValidate).toBeTrue();editor.validate();const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.document.parameters[0].querySource).toEqual(source);
  expect(validation.request.body.document.parameters[0].options).toEqual([]);
  expect(JSON.stringify(validation.request.body.document)).not.toContain('پروژه صفر');
  validation.flush({valid:true,metadataVerified:true});editor.save();
  const create=http.expectOne(url),document=create.request.body.document;
  const profile={guid:'query-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false};
  create.flush(profile);const saved=editor.parameters[0];expect(editor.active?.guid).toBe(profile.guid);
  editor.chooseQueryDisplay(saved,null);expect(saved.querySource?.displayOrdinal).toBe(2);
  editor.setLookupSearch(saved,'آخر');editor.loadOptions(saved);
  const savedRequest=http.expectOne(url+'/SavedOptions');
  expect(savedRequest.request.body).toEqual({profileGuid:profile.guid,parameterId:saved.id,page:1,search:'آخر'});
  savedRequest.flush({page:1,hasMore:false,options:[{value:'105',label:'پروژه آخر'}]});
  editor.setRuntimeMode(saved,'value');editor.setRuntime(saved,'105');editor.preview();
  const preview=http.expectOne(url+'/Preview');expect(preview.request.body.inputs[0].value.values).toEqual(['105']);
  preview.flush('denied',{status:400,statusText:'Bad Request'});
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:profile.guid,name:profile.name}]});
  editor.open(profile.guid);http.expectOne(url+'/Open').flush(profile);
  expect(editor.parameters[0].querySource).toEqual(source as any);expect(editor.inputs).toEqual({});
  fixture.componentRef.setInput('queryOptionsEnabled',false);fixture.detectChanges(false);
  expect(editor.canPreview).toBeFalse();editor.loadOptions(editor.parameters[0]);http.expectNone(url+'/SavedOptions');
  fixture.destroy();http.verify();
 });
 it('uses a saved query-backed parameter as a table cascade parent and clears its descendant',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.componentRef.setInput('queryOptionsEnabled',true);fixture.componentRef.setInput('tableOptionsEnabled',true);
  fixture.componentRef.setInput('cascadesEnabled',true);fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:targets.slice(0,2),metadataVerified:false});
  const presentation={label:'منبع',control:'select',order:0,group:null,help:null,visibility:'visible'};
  const parent={id:'parent',key:'parent',type:'integer',cardinality:'single',required:true,presentation,valueSource:'query',
   options:[],default:null,bindings:[targets[0].binding],querySource:{queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'integer'}};
  const child={id:'child',key:'child',type:'integer',cardinality:'single',required:true,presentation:{...presentation,order:1},
   valueSource:'table',options:[],default:null,bindings:[targets[1].binding],
   tableSource:{tableGuid:'t',fieldGuid:'id',type:'integer'},dependencies:[{parentParameterId:'parent',matchFieldGuid:'parentId'}]};
  const profile={guid:'mixed',name:'ترکیبی',designKind:'query',designGuid:'design',document:{contractVersion:1,parameters:[child,parent]},metadataVerified:false};
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:profile.guid,name:profile.name}]});
  editor.open(profile.guid);http.expectOne(url+'/Open').flush(profile);
  expect(editor.runtimeParameters.map(p=>p.id)).toEqual(['parent','child']);
  const p=editor.parameters.find(x=>x.id==='parent')!,c=editor.parameters.find(x=>x.id==='child')!;
  editor.loadOptions(p);http.expectOne(url+'/SavedOptions').flush({page:1,hasMore:false,options:[{value:'0',label:'صفر'},{value:'1',label:'یک'}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'0');editor.loadOptions(c);
  const dependent=http.expectOne(url+'/SavedOptions');
  expect(dependent.request.body).toEqual({profileGuid:'mixed',parameterId:'child',page:1,inputs:[{parameterId:'parent',value:{mode:'value',values:['0']}}]});
  dependent.flush({page:1,hasMore:false,options:[{value:'5',label:'فرزند'}]});
  editor.setRuntimeMode(c,'value');editor.setRuntime(c,'5');expect(editor.canPreview).toBeTrue();
  editor.setRuntime(p,'1');expect(editor.inputs[c.id]).toBeUndefined();expect(editor.currentOptions(c)).toEqual([]);
  fixture.componentRef.setInput('queryOptionsEnabled',false);fixture.detectChanges(false);
  editor.loadOptions(c);http.expectNone(url+'/SavedOptions');expect(editor.canPreview).toBeFalse();
  fixture.destroy();http.verify();
 });
 it('runs saved bound query children independently of table cascades, then resets mixed descendants',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.componentRef.setInput('queryOptionsEnabled',true);fixture.detectChanges(false);
  const ts=['region','area','lab','other'].map(name=>({...targets[0],label:name,binding:{...targets[0].binding,sqlParameter:'@'+name}}));
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:ts,metadataVerified:false});
  const make=(i:number,control:string)=>({id:ts[i].label,key:ts[i].label,type:'integer',cardinality:'single',required:true,
   presentation:{label:ts[i].label,control,order:i,group:null,help:null,visibility:'visible'},options:[],default:null,bindings:[ts[i].binding]});
  const root={...make(0,'number'),valueSource:'free'};
  const area={...make(1,'select'),valueSource:'query',querySource:{queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'integer'},
   queryBindings:[{parentParameterId:'region',sqlParameter:'@parent'}]};
  const lab={...make(2,'select'),valueSource:'table',tableSource:{tableGuid:'t',fieldGuid:'value',type:'integer'},
   dependencies:[{parentParameterId:'area',matchFieldGuid:'areaId'}]};
  const other={...make(3,'number'),valueSource:'free'};
  const profile={guid:'bound',name:'وابسته',designKind:'query',designGuid:'design',document:{contractVersion:1,parameters:[lab,area,root,other]},metadataVerified:false};
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:profile.guid,name:profile.name}]});
  editor.open(profile.guid);http.expectOne(url+'/Open').flush(profile);
  expect(editor.active?.guid).toBe('bound');
  expect(editor.runtimeParameters.map(p=>p.id)).toEqual(['region','area','lab','other']);
  const [r,a,l,o]=editor.runtimeParameters;
  editor.setRuntimeMode(r,'value');editor.setRuntime(r,'0');
  editor.setRuntimeMode(o,'value');editor.setRuntime(o,'77');
  editor.loadOptions(a);http.expectNone(url+'/SavedOptions');
  fixture.componentRef.setInput('queryInputBindingsEnabled',true);fixture.detectChanges(false);
  expect(editor.canLoadOptions(a)).toBeTrue();
  expect(editor.canLoadOptions(l)).toBeFalse();
  editor.loadOptions(a);
  const req=http.expectOne(url+'/SavedOptions');
  expect(req.request.body).toEqual({profileGuid:'bound',parameterId:'area',page:1,inputs:[{parameterId:'region',value:{mode:'value',values:['0']}}]});
  req.flush({page:1,hasMore:false,options:[{value:'5',label:'ناحیه'}]});
  editor.setRuntimeMode(a,'value');editor.setRuntime(a,'5');
  fixture.componentRef.setInput('tableOptionsEnabled',true);fixture.componentRef.setInput('cascadesEnabled',true);fixture.detectChanges(false);
  editor.setLookupSearch(l,'آزمایشگاه');editor.loadOptions(l);
  const child=http.expectOne(url+'/SavedOptions');
  expect(child.request.body.inputs.map((i:any)=>i.parameterId).sort()).toEqual(['area','region']);
  child.flush({page:1,hasMore:false,options:[{value:'105',label:'آزمایشگاه'}]});
  editor.setRuntimeMode(l,'value');editor.setRuntime(l,'105');expect(editor.canPreview).toBeTrue();
  editor.setRuntime(r,'1');expect(editor.inputs[a.id]).toBeUndefined();expect(editor.inputs[l.id]).toBeUndefined();
  expect(editor.inputs[o.id]?.value).toBe('77');expect(editor.currentOptions(a)).toEqual([]);expect(editor.currentOptions(l)).toEqual([]);
  expect(editor.lookupState(l)?.search).toBe('');expect(editor.canPreview).toBeFalse();
  editor.loadOptions(a);const pending=http.expectOne(url+'/SavedOptions');
  fixture.componentRef.setInput('queryInputBindingsEnabled',false);fixture.detectChanges(false);
  pending.flush({page:1,hasMore:false,options:[{value:'6',label:'ناحیه دیگر'}]});
  expect(editor.currentOptions(a)).toEqual([]);
  editor.loadOptions(a);editor.loadOptions(l);http.expectNone(url+'/SavedOptions');
  fixture.destroy();http.verify();
 });
 it('uses exact Boolean lookup fields and query outputs without inventing unavailable options',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  for(const key of ['tableOptionsEnabled','queryOptionsEnabled','cascadesEnabled'])fixture.componentRef.setInput(key,true);
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.detectChanges(false);
  const flag:ParameterTarget={...targets[0],type:'boolean',label:'وضعیت',binding:{...targets[0].binding,sqlParameter:'@flag'}};
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[flag,targets[1]],metadataVerified:false});
  editor.add(flag);editor.add(targets[1]);const [p,child]=editor.parameters;
  expect(editor.sources(p).map(s=>s.value)).toEqual(['free','manual','table','query']);
  editor.setSource(p,'table');expect(p.presentation.control).toBe('select');
  const designer=base+'/Report/Report/Designer';
  editor.loadLookupTables();http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'منبع'}]);
  const fields=[
   {guid:'flag',name:'وضعیت',fieldType:'boolean',available:true,nullable:true},
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'boolean',available:false,nullable:false}];
  editor.chooseLookupTable(p,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  expect(editor.lookupState(p)?.fields.map(f=>f.guid)).toEqual(['flag']);
  editor.chooseLookupField(p,'id');expect(p.tableSource).toBeUndefined();
  editor.chooseLookupField(p,'flag');editor.loadOptions(p);
  const lookup=http.expectOne(url+'/Options');
  expect(lookup.request.body.source).toEqual({tableGuid:'t',fieldGuid:'flag',type:'boolean'});
  lookup.flush({page:1,hasMore:false,options:[{value:'false',label:'false'}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'true');expect(editor.inputs[p.id]?.value).toBeNull();
  editor.setRuntime(p,'false');expect(editor.inputs[p.id]?.value).toBe('false');
  fixture.detectChanges(false);
  expect(editor.currentOptions(p).map(o=>o.value)).toEqual(['false']);
  editor.setSource(child,'table');editor.chooseLookupTable(child,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  editor.chooseLookupField(child,'id');
  expect(editor.parentChoices(child).map(x=>x.value)).toEqual([p.id]);
  expect(editor.matchChoices(child,p.id).map(x=>x.guid)).toEqual(['flag']);
  editor.chooseDependencyParent(child,p.id);editor.chooseDependencyField(child,'flag');editor.addDependency(child);
  editor.loadOptions(child);
  const dep=http.expectOne(url+'/DependentOptions');
  expect(dep.request.body.inputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['false']}}]);
  dep.flush({page:1,hasMore:false,options:[{value:'5',label:'پروژه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'5');
  editor.setSource(p,'query');expect(editor.inputs[child.id]).toBeUndefined();
  const root=designer+'/CustomQueries',revision={queryGuid:'q',revisionGuid:'v1',version:1,title:'وضعیت',created:'2026-12-01'};
  editor.loadQueries();http.expectOne(r=>r.url===root+'/Catalog/catalog').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseQuery(p,'q');http.expectOne(r=>r.url===root+'/q/History').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseRevision(p,'v1');
  const column=(ordinal:number,label:string,sqlType:number,maxLength:number)=>({ordinal,label,sqlType,maxLength,sqlTypeName:'type',precision:0,scale:0,nullable:false});
  http.expectOne(url+'/QuerySourceColumns').flush({queryGuid:'q',revisionGuid:'v1',metadataVerified:true,executionAllowed:false,columns:[column(1,'وضعیت',104,1),column(2,'عدد',56,4),column(3,'عنوان',231,100)]});
  expect(editor.queryValueChoices(p).map(c=>c.ordinal)).toEqual([1]);editor.chooseQueryValue(p,2);expect(p.querySource).toBeUndefined();
  editor.chooseQueryValue(p,1);editor.chooseQueryDisplay(p,3);editor.loadOptions(p);
  const q=http.expectOne(url+'/QueryOptions');
  expect(q.request.body.source).toEqual({queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'boolean',displayOrdinal:3});
  q.flush({page:1,hasMore:false,options:[{value:'true',label:'فعال'},{value:'false',label:'غیرفعال'}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'false');
  expect(editor.inputs[p.id]?.value).toBe('false');expect(editor.optionLabel(p,'false')).toBe('غیرفعال');
  editor.loadOptions(child);const next=http.expectOne(url+'/DependentOptions');
  expect(next.request.body.inputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['false']}}]);
  next.flush({page:1,hasMore:false,options:[{value:'5',label:'پروژه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'5');
  editor.name='وضعیت وابسته';editor.validate();const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.document.parameters[0].querySource.type).toBe('boolean');validation.flush({valid:true,metadataVerified:true});
  editor.save();const create=http.expectOne(url),document=create.request.body.document;
  create.flush({guid:'boolean-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false});
  expect(editor.active?.guid).toBe('boolean-profile');expect(editor.parameters[0].querySource?.type).toBe('boolean');
  fixture.destroy();http.verify();
 });
 it('preserves exact decimal strings and rejects query outputs beyond the supported precision and scale',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  for(const key of ['tableOptionsEnabled','queryOptionsEnabled','cascadesEnabled'])fixture.componentRef.setInput(key,true);
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.detectChanges(false);
  const amount:ParameterTarget={...targets[0],type:'decimal',label:'مقدار',binding:{...targets[0].binding,sqlParameter:'@amount'}};
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[amount,targets[1]],metadataVerified:false});
  editor.add(amount);editor.add(targets[1]);const [p,child]=editor.parameters;
  const exact='9007199254740993.00000001',negative='-0.12500000',designer=base+'/Report/Report/Designer';
  expect(editor.sources(p).map(s=>s.value)).toEqual(['free','manual','table','query']);
  editor.setSource(p,'table');expect(p.presentation.control).toBe('select');
  editor.loadLookupTables();http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'منبع'}]);
  const fields=[{guid:'amount',name:'مبلغ',fieldType:'number',available:true,nullable:true},
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'number',available:false,nullable:false}];
  editor.chooseLookupTable(p,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  expect(editor.lookupState(p)?.fields.map(f=>f.guid)).toEqual(['amount','id']);
  editor.chooseLookupField(p,'amount');editor.loadOptions(p);
  const table=http.expectOne(url+'/Options');
  expect(table.request.body.source).toEqual({tableGuid:'t',fieldGuid:'amount',type:'decimal'});
  table.flush({page:1,hasMore:false,options:[{value:negative,label:negative},{value:exact,label:exact}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,exact);
  expect(editor.inputs[p.id]?.value).toBe(exact);
  editor.setRuntime(p,'9007199254740993.00000002');expect(editor.inputs[p.id]?.value).toBe(exact);
  editor.setSource(p,'query');expect(editor.inputs[p.id]).toBeUndefined();
  const root=designer+'/CustomQueries',revision={queryGuid:'q',revisionGuid:'v1',version:1,title:'مقادیر',created:'2026-12-01'};
  editor.loadQueries();http.expectOne(r=>r.url===root+'/Catalog/catalog').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseQuery(p,'q');http.expectOne(r=>r.url===root+'/q/History').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseRevision(p,'v1');
  const column=(ordinal:number,sqlType:number,precision:number,scale:number)=>({ordinal,label:'ستون '+ordinal,sqlType,maxLength:17,sqlTypeName:'type',precision,scale,nullable:true});
  http.expectOne(url+'/QuerySourceColumns').flush({queryGuid:'q',revisionGuid:'v1',metadataVerified:true,executionAllowed:false,columns:[
   column(1,106,28,8),column(2,108,20,0),column(3,106,29,8),column(4,108,28,9),column(5,106,21,0),
   column(6,106,5,6),column(7,62,15,0),column(8,56,10,0)]});
  expect(editor.queryValueChoices(p).map(c=>c.ordinal)).toEqual([1,2]);
  editor.chooseQueryValue(p,3);expect(p.querySource).toBeUndefined();
  editor.chooseQueryValue(p,1);editor.loadOptions(p);
  const query=http.expectOne(url+'/QueryOptions');
  expect(query.request.body.source).toEqual({queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'decimal'});
  query.flush({page:1,hasMore:false,options:[{value:negative,label:negative},{value:exact,label:exact}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,exact);
  editor.setSource(child,'table');editor.chooseLookupTable(child,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  editor.chooseLookupField(child,'id');
  expect(editor.parentChoices(child).map(x=>x.value)).toEqual([p.id]);
  expect(editor.matchChoices(child,p.id).map(x=>x.guid)).toEqual(['amount']);
  editor.chooseDependencyParent(child,p.id);editor.chooseDependencyField(child,'amount');editor.addDependency(child);
  editor.loadOptions(child);const dependent=http.expectOne(url+'/DependentOptions');
  expect(dependent.request.body.inputs).toEqual([{parameterId:p.id,value:{mode:'value',values:[exact]}}]);
  dependent.flush({page:1,hasMore:false,options:[{value:'105',label:'پروژه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'105');
  editor.name='پروفایل اعشاری';editor.validate();const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:[exact]}});
  validation.flush({valid:true,metadataVerified:true});editor.save();const create=http.expectOne(url);
  expect(create.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:[exact]}});
  const document=create.request.body.document;
  create.flush({guid:'decimal-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false});
  expect(editor.active?.guid).toBe('decimal-profile');
  expect(editor.parameters[0].querySource?.type).toBe('decimal');
  fixture.destroy();http.verify();
 });
 it('keeps seven digit DateTime values intact with Jalali labels and exact query metadata',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  for(const key of ['tableOptionsEnabled','queryOptionsEnabled','cascadesEnabled'])fixture.componentRef.setInput(key,true);
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.detectChanges(false);
  const instant:ParameterTarget={...targets[0],type:'datetime',label:'زمان',binding:{...targets[0].binding,sqlParameter:'@instant'}};
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[instant,targets[1]],metadataVerified:false});
  editor.add(instant);editor.add(targets[1]);const [p,child]=editor.parameters;
  const exact='2026-03-21T23:59:59.1234567',midnight='2026-03-21T00:00:00.0000000',designer=base+'/Report/Report/Designer';
  expect(editor.sources(p).map(s=>s.value)).toEqual(['free','manual','table','query']);
  editor.setSource(p,'table');expect(p.presentation.control).toBe('select');
  editor.loadLookupTables();http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'منبع'}]);
  const fields=[{guid:'instant',name:'زمان',fieldType:'date',available:true,nullable:true},
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'date',available:false,nullable:false}];
  editor.chooseLookupTable(p,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  expect(editor.lookupState(p)?.fields.map(f=>f.guid)).toEqual(['instant']);
  editor.chooseLookupField(p,'instant');editor.loadOptions(p);
  const table=http.expectOne(url+'/Options');
  expect(table.request.body.source).toEqual({tableGuid:'t',fieldGuid:'instant',type:'datetime'});
  table.flush({page:1,hasMore:false,options:[{value:midnight,label:midnight},{value:exact,label:exact}]});
  expect(editor.currentOptions(p)).toEqual([{value:midnight,label:'1405/01/01 00:00:00.0000000'},{value:exact,label:'1405/01/01 23:59:59.1234567'}]);
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,exact);
  editor.setRuntime(p,'2026-03-21T23:59:59.1234568');expect(editor.inputs[p.id]?.value).toBe(exact);
  editor.setSource(p,'query');expect(editor.inputs[p.id]).toBeUndefined();
  const root=designer+'/CustomQueries',revision={queryGuid:'q',revisionGuid:'v1',version:1,title:'زمان',created:'2026-12-01'};
  editor.loadQueries();http.expectOne(r=>r.url===root+'/Catalog/catalog').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseQuery(p,'q');http.expectOne(r=>r.url===root+'/q/History').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseRevision(p,'v1');
  const column=(ordinal:number,sqlType:number,scale:number,maxLength=8)=>({ordinal,label:'ستون '+ordinal,sqlType,maxLength,sqlTypeName:'type',precision:27,scale,nullable:true});
  http.expectOne(url+'/QuerySourceColumns').flush({queryGuid:'q',revisionGuid:'v1',metadataVerified:true,executionAllowed:false,columns:[
   column(1,42,7),column(2,42,0),column(3,42,8),column(4,40,0),column(5,43,7),column(6,61,3),column(7,58,0),column(8,231,0,100)]});
  expect(editor.queryValueChoices(p).map(c=>c.ordinal)).toEqual([1,2]);
  editor.chooseQueryValue(p,5);expect(p.querySource).toBeUndefined();
  editor.chooseQueryValue(p,1);editor.chooseQueryDisplay(p,8);editor.loadOptions(p);
  const query=http.expectOne(url+'/QueryOptions');
  expect(query.request.body.source).toEqual({queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'datetime',displayOrdinal:8});
  query.flush({page:1,hasMore:false,options:[{value:exact,label:'زمان تحویل'}]});
  expect(editor.currentOptions(p)).toEqual([{value:exact,label:'زمان تحویل'}]);
  editor.chooseQueryDisplay(p,null);editor.setLookupSearch(p,'1234567');editor.loadOptions(p);
  const search=http.expectOne(url+'/QueryOptions');expect(search.request.body.search).toBe('1234567');
  search.flush({page:1,hasMore:false,options:[{value:exact,label:exact}]});
  expect(editor.optionLabel(p,exact)).toBe('1405/01/01 23:59:59.1234567');
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,exact);
  editor.setSource(child,'table');editor.chooseLookupTable(child,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  editor.chooseLookupField(child,'id');
  expect(editor.parentChoices(child).map(x=>x.value)).toEqual([p.id]);
  expect(editor.matchChoices(child,p.id).map(x=>x.guid)).toEqual(['instant']);
  editor.chooseDependencyParent(child,p.id);editor.chooseDependencyField(child,'instant');editor.addDependency(child);
  editor.loadOptions(child);const dependent=http.expectOne(url+'/DependentOptions');
  expect(dependent.request.body.inputs).toEqual([{parameterId:p.id,value:{mode:'value',values:[exact]}}]);
  dependent.flush({page:1,hasMore:false,options:[{value:'105',label:'پروژه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'105');
  editor.name='پروفایل زمان';editor.validate();const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:[exact]}});
  validation.flush({valid:true,metadataVerified:true});editor.save();const create=http.expectOne(url);
  expect(create.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:[exact]}});
  const document=create.request.body.document;
  create.flush({guid:'datetime-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false});
  expect(editor.active?.guid).toBe('datetime-profile');expect(editor.parameters[0].querySource?.type).toBe('datetime');
  fixture.destroy();http.verify();
 });
 it('preserves exact Unicode text identities, trailing spaces and scoped dependent inputs',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  for(const key of ['tableOptionsEnabled','queryOptionsEnabled','cascadesEnabled'])fixture.componentRef.setInput(key,true);
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.detectChanges(false);
  const textTarget:ParameterTarget={...targets[0],type:'text',label:'متن',binding:{...targets[0].binding,sqlParameter:'@textValue'}};
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[textTarget,targets[1]],metadataVerified:false});
  editor.add(textTarget);editor.add(targets[1]);const [p,child]=editor.parameters;
  const exact='Alpha ',persian='پروژه %_[A]',designer=base+'/Report/Report/Designer';
  expect(editor.sources(p).map(s=>s.value)).toEqual(['free','manual','table','query']);
  editor.setSource(p,'table');expect(p.presentation.control).toBe('select');
  editor.loadLookupTables();http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'منبع'}]);
  const fields=[{guid:'text',name:'متن',fieldType:'text',available:true,nullable:true},
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'text',available:false,nullable:false}];
  editor.chooseLookupTable(p,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  expect(editor.lookupState(p)?.fields.map(f=>f.guid)).toEqual(['text']);
  editor.chooseLookupField(p,'text');editor.loadOptions(p);
  const table=http.expectOne(url+'/Options');
  expect(table.request.body.source).toEqual({tableGuid:'t',fieldGuid:'text',type:'text'});
  const options=['Alpha',exact,'alpha',persian].map(value=>({value,label:value}));
  table.flush({page:1,hasMore:false,options});
  expect(editor.currentOptions(p)).toEqual(options);
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,exact);
  editor.setRuntime(p,'ALPHA');expect(editor.inputs[p.id]?.value).toBe(exact);
  editor.setSource(p,'query');expect(editor.inputs[p.id]).toBeUndefined();
  const root=designer+'/CustomQueries',revision={queryGuid:'q',revisionGuid:'v1',version:1,title:'متن',created:'2026-12-01'};
  editor.loadQueries();http.expectOne(r=>r.url===root+'/Catalog/catalog').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseQuery(p,'q');http.expectOne(r=>r.url===root+'/q/History').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseRevision(p,'v1');
  const column=(ordinal:number,sqlType:number,maxLength:number)=>({ordinal,label:'ستون '+ordinal,sqlType,maxLength,sqlTypeName:'type',precision:0,scale:0,nullable:true});
  http.expectOne(url+'/QuerySourceColumns').flush({queryGuid:'q',revisionGuid:'v1',metadataVerified:true,executionAllowed:false,columns:[
   column(1,231,512),column(2,167,256),column(3,231,514),column(4,167,257),column(5,231,-1),column(6,239,100),column(7,175,100),column(8,231,3)]});
  expect(editor.queryValueChoices(p).map(c=>c.ordinal)).toEqual([1,2]);
  editor.chooseQueryValue(p,6);expect(p.querySource).toBeUndefined();
  editor.chooseQueryValue(p,1);editor.setLookupSearch(p,'%_[A]');editor.loadOptions(p);
  const search=http.expectOne(url+'/QueryOptions');
  expect(search.request.body.source).toEqual({queryGuid:'q',revisionGuid:'v1',valueOrdinal:1,type:'text'});
  expect(search.request.body.search).toBe('%_[A]');
  search.flush({page:1,hasMore:false,options:[{value:persian,label:persian}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,persian);expect(editor.inputs[p.id]?.value).toBe(persian);
  editor.clearLookupSearch(p);
  http.expectOne(url+'/QueryOptions').flush({page:1,hasMore:false,options});
  editor.setRuntime(p,exact);expect(editor.optionLabel(p,exact)).toBe(exact);
  editor.setSource(child,'table');editor.chooseLookupTable(child,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',name:'منبع',kind:'table',fields});
  editor.chooseLookupField(child,'id');
  expect(editor.parentChoices(child).map(x=>x.value)).toEqual([p.id]);
  expect(editor.matchChoices(child,p.id).map(x=>x.guid)).toEqual(['text']);
  editor.chooseDependencyParent(child,p.id);editor.chooseDependencyField(child,'text');editor.addDependency(child);
  editor.loadOptions(child);const dependent=http.expectOne(url+'/DependentOptions');
  expect(dependent.request.body.inputs).toEqual([{parameterId:p.id,value:{mode:'value',values:[exact]}}]);
  dependent.flush({page:1,hasMore:false,options:[{value:'3',label:'پروژه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'3');
  editor.name='پروفایل متن';editor.validate();const validation=http.expectOne(url+'/Validate');
  expect(validation.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:[exact]}});
  validation.flush({valid:true,metadataVerified:true});editor.save();const create=http.expectOne(url);
  expect(create.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:[exact]}});
  const document=create.request.body.document;
  create.flush({guid:'text-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false});
  expect(editor.active?.guid).toBe('text-profile');expect(editor.parameters[0].querySource?.type).toBe('text');
  fixture.destroy();http.verify();
 });
 it('admits a semantic view only with capability and persists the existing lookup descriptor',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.componentRef.setInput('tableOptionsEnabled',true);fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[targets[0]],metadataVerified:false});
  editor.add(targets[0]);const p=editor.parameters[0],designer=base+'/Report/Report/Designer';
  editor.setSource(p,'table');editor.loadLookupTables();
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'v',name:'نمای پروژه‌ها'},{guid:'t',name:'پروژه‌ها'}]);
  const view={contractVersion:1,guid:'v',name:'نمای پروژه‌ها',kind:'view',fields:[
   {guid:'value',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'display',name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'number',available:false,nullable:false}]};
  editor.chooseLookupTable(p,'v');http.expectOne(designer+'/SourceDescriptor/v').flush(view);
  expect(editor.lookupState(p)?.fields).toEqual([]);expect(p.tableSource).toBeUndefined();
  editor.chooseLookupField(p,'value');expect(p.tableSource).toBeUndefined();
  fixture.componentRef.setInput('viewOptionsEnabled',true);fixture.detectChanges(false);
  expect(editor.sources(p).find(s=>s.value==='table')?.label).toContain('نما');
  editor.chooseLookupTable(p,'v');http.expectOne(designer+'/SourceDescriptor/v').flush(view);
  expect(editor.lookupSourceKind(p)).toBe('view');
  expect(editor.lookupState(p)?.fields.map(f=>f.guid)).toEqual(['value']);
  editor.chooseLookupField(p,'denied');expect(p.tableSource).toBeUndefined();
  editor.chooseLookupField(p,'value');editor.chooseDisplayField(p,'display');
  const source={tableGuid:'v',fieldGuid:'value',type:'integer',displayFieldGuid:'display'};
  expect(p.tableSource).toEqual(source as any);
  editor.loadOptions(p);const pending=http.expectOne(url+'/Options');
  fixture.componentRef.setInput('viewOptionsEnabled',false);fixture.detectChanges(false);
  pending.flush({page:1,hasMore:false,options:[{value:'105',label:'عنوان محرمانه'}]});
  expect(editor.currentOptions(p)).toEqual([]);expect(editor.canValidate).toBeFalse();
  editor.loadOptions(p);http.expectNone(url+'/Options');
  fixture.componentRef.setInput('viewOptionsEnabled',true);fixture.detectChanges(false);
  editor.setLookupSearch(p,'نهایی');editor.loadOptions(p);
  const request=http.expectOne(url+'/Options');
  expect(request.request.body).toEqual({designKind:'query',designGuid:'design',source,page:1,search:'نهایی'});
  request.flush({page:1,hasMore:false,options:[{value:'105',label:'پروژه نهایی'}]});
  editor.setDefaultMode(p,'value');editor.setDefault(p,'105');
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'105');
  editor.name='پروفایل نما';editor.validate();
  const validate=http.expectOne(url+'/Validate');expect(validate.request.body.document.parameters[0].tableSource).toEqual(source);
  validate.flush({valid:true,metadataVerified:true});
  editor.save();const create=http.expectOne(url);const document=create.request.body.document;
  expect(document.parameters[0].tableSource).toEqual(source);expect(document.parameters[0].options).toEqual([]);
  const profile={guid:'view-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false};
  create.flush(profile);const saved=editor.parameters[0];
  expect(editor.active?.guid).toBe('view-profile');
  editor.loadOptions(saved);const savedRequest=http.expectOne(url+'/SavedOptions');
  expect(savedRequest.request.body).toEqual({profileGuid:'view-profile',parameterId:saved.id,page:1});
  savedRequest.flush({page:1,hasMore:false,options:[{value:'105',label:'پروژه نهایی'}]});
  fixture.componentRef.setInput('viewOptionsEnabled',false);fixture.detectChanges(false);
  expect(editor.currentOptions(saved)).toEqual([]);expect(editor.canPreview).toBeFalse();
  editor.loadOptions(saved);http.expectNone(url+'/SavedOptions');
  fixture.componentRef.setInput('viewOptionsEnabled',true);fixture.detectChanges(false);
  editor.preview();const preview=http.expectOne(url+'/Preview');
  expect(preview.request.body.profileGuid).toBe('view-profile');
  preview.flush('denied',{status:400,statusText:'Bad Request'});
  expect(editor.result).toBeNull();
  editor.loadProfiles();http.expectOne(url+'/List').flush({page:1,hasMore:false,items:[{guid:'view-profile',name:profile.name}]});
  editor.open('view-profile');http.expectOne(url+'/Open').flush(profile);
  expect(editor.parameters[0].tableSource).toEqual(source as any);
  expect(editor.currentOptions(editor.parameters[0])).toEqual([]);
  fixture.destroy();http.verify();
 });
 it('uses exact lookup compatibility for value, display and cascade fields while preserving old descriptors',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  for(const key of ['tableOptionsEnabled','viewOptionsEnabled','cascadesEnabled'])fixture.componentRef.setInput(key,true);
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');fixture.detectChanges(false);
  const types=['integer','decimal','date','datetime','identifier','boolean','text'] as const;
  const typed:ParameterTarget[]=types.map((type,i)=>({...targets[0],type,label:type,binding:{...targets[0].binding,sqlParameter:'@p'+i}}));
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:typed,metadataVerified:false});
  typed.forEach(t=>editor.add(t));
  editor.loadLookupTables();const designer=base+'/Report/Report/Designer';
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'t',name:'منبع'},{guid:'v',name:'نما'}]);
  const field=(guid:string,fieldType:string,lookupTypes:unknown,lookupDisplayAllowed:unknown,available=true)=>({guid,name:guid,fieldType,available,nullable:true,lookupTypes,lookupDisplayAllowed});
  const fields=[
   field('integer','number',['integer'],false),field('decimal','number',['decimal'],false),
   field('date','date',['date'],false),field('datetime','date',['datetime'],false),
   field('identifier','identifier',['identifier'],false),field('boolean','boolean',['boolean'],false),
   field('text','text',['text'],true),field('fixed','text',[],true),field('wide','number',[],false),
   field('long','text',[],false),field('denied','text',['text'],true,false),
   field('bad','number',['integer','unknown'],false),field('duplicate','number',['integer','integer'],false),
   field('null','number',null,null),{guid:'partial',name:'partial',fieldType:'number',available:true,nullable:true,lookupTypes:['integer']}];
  for(const p of editor.parameters){
   editor.setSource(p,'table');editor.chooseLookupTable(p,'t');
   http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',kind:'table',name:'منبع',fields});
   expect(editor.lookupState(p)?.fields.map(f=>f.guid)).withContext(p.type).toEqual([p.type]);
   expect(editor.lookupState(p)?.displayFields.map(f=>f.guid)).toEqual(['text','fixed']);
   editor.chooseLookupField(p,'wide');expect(p.tableSource).toBeUndefined();
   editor.chooseLookupField(p,p.type);expect(p.tableSource?.fieldGuid).toBe(p.type);
  }
  const [integer,decimal,date,datetime,identifier,boolean,text]=editor.parameters;
  expect(editor.matchChoices(integer,decimal.id).map(f=>f.guid)).toEqual(['decimal']);
  expect(editor.matchChoices(integer,datetime.id).map(f=>f.guid)).toEqual(['datetime']);
  expect(editor.matchChoices(integer,date.id).map(f=>f.guid)).toEqual(['date']);
  expect(editor.matchChoices(integer,identifier.id).map(f=>f.guid)).toEqual(['identifier']);
  expect(editor.matchChoices(integer,boolean.id).map(f=>f.guid)).toEqual(['boolean']);
  expect(editor.matchChoices(integer,text.id).map(f=>f.guid)).toEqual(['text']);
  editor.chooseDisplayField(integer,'long');expect(integer.tableSource?.displayFieldGuid).toBeUndefined();
  editor.chooseDisplayField(integer,'fixed');expect(integer.tableSource?.displayFieldGuid).toBe('fixed');
  editor.chooseLookupTable(integer,'v');
  http.expectOne(designer+'/SourceDescriptor/v').flush({contractVersion:1,guid:'v',kind:'view',name:'نما',fields});
  expect(editor.lookupState(integer)?.fields.map(f=>f.guid)).toEqual(['integer']);
  editor.chooseLookupTable(integer,'t');
  http.expectOne(designer+'/SourceDescriptor/t').flush({contractVersion:1,guid:'t',kind:'table',name:'منبع',fields:[
   {guid:'legacy',name:'عدد',fieldType:'number',available:true,nullable:false}]});
  expect(editor.lookupState(integer)?.fields.map(f=>f.guid)).toEqual(['legacy']);
  fixture.destroy();http.verify();
 });
 it('applies a verified FK suggestion only explicitly and retains the draft on denied destination',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.componentRef.setInput('tableOptionsEnabled',true);fixture.detectChanges(false);
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:[targets[0],targets[1]],metadataVerified:false});
  editor.add(targets[0]);editor.add(targets[1]);const [p,child]=editor.parameters;
  const designer=base+'/Report/Report/Designer';
  expect(editor.canSuggestFk(p)).toBeFalse();editor.loadFkSuggestions(p);http.expectNone(url+'/FkSuggestions');
  fixture.componentRef.setInput('fkSuggestionsEnabled',true);fixture.detectChanges(false);
  expect(editor.canSuggestFk(p)).toBeTrue();
  const host=fixture.nativeElement as HTMLElement;
  const response={designKind:'query',designGuid:'design',binding:p.bindings[0],executionAllowed:false,suggestions:[
   {source:{tableGuid:'parent',fieldGuid:'id',type:'integer'},sourceLabel:'پروژه‌ها',valueLabel:'شناسه'}]};
  editor.loadFkSuggestions(p);const late=http.expectOne(url+'/FkSuggestions');
  expect(late.request.body).toEqual({designKind:'query',designGuid:'design',binding:p.bindings[0]});
  fixture.componentRef.setInput('fkSuggestionsEnabled',false);fixture.detectChanges(false);late.flush(response);
  expect(editor.fkSuggestions(p)).toBeUndefined();expect(p.valueSource).toBe('free');
  fixture.componentRef.setInput('fkSuggestionsEnabled',true);fixture.detectChanges(false);
  editor.loadFkSuggestions(p);http.expectOne(url+'/FkSuggestions').flush({...response,binding:{...p.bindings[0],revisionGuid:'wrong'}});
  expect(editor.fkSuggestions(p)).toBeUndefined();
  editor.loadFkSuggestions(p);http.expectOne(url+'/FkSuggestions').flush(response);
  expect(p.valueSource).toBe('free');expect(p.tableSource).toBeUndefined();
  fixture.detectChanges(false);expect(host.querySelector('.apply-fk-suggestion')?.textContent).toContain('انتخاب');
  const suggestion=editor.fkSuggestions(p)![0];
  editor.applyFkSuggestion(p,{...suggestion});http.expectNone(designer+'/Sources/catalog');
  editor.applyFkSuggestion(p,suggestion);
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'parent',name:'پروژه‌ها'}]);
  const descriptor={contractVersion:1,guid:'parent',name:'پروژه‌ها',kind:'table',fields:[
   {guid:'id',name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:'title',name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:'denied',name:'غیرمجاز',fieldType:'text',available:false,nullable:false}]};
  http.expectOne(designer+'/SourceDescriptor/parent').flush({...descriptor,fields:[{...descriptor.fields[0],lookupTypes:[],lookupDisplayAllowed:false}]});
  expect(p.valueSource).toBe('free');expect(p.tableSource).toBeUndefined();
  editor.applyFkSuggestion(p,suggestion);
  http.expectOne(designer+'/Sources/catalog').flush([{guid:'parent',name:'پروژه‌ها'}]);
  http.expectOne(designer+'/SourceDescriptor/parent').flush(descriptor);
  expect(p.valueSource).toBe('table');expect(p.presentation.control).toBe('select');
  expect(p.tableSource).toEqual(response.suggestions[0].source as any);
  expect(editor.fkSuggestions(p)).toBeUndefined();
  expect(editor.lookupState(p)?.displayFields.map(f=>f.guid)).toEqual(['title']);
  editor.chooseDisplayField(p,'title');editor.loadOptions(p);
  const options=http.expectOne(url+'/Options');
  expect(options.request.body.source).toEqual({...response.suggestions[0].source,displayFieldGuid:'title'});
  options.flush({page:1,hasMore:false,options:[{value:'1',label:'پروژه اول'}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'1');
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'2');
  editor.name='پروفایل رابطه';editor.validate();
  const validate=http.expectOne(url+'/Validate');
  expect(validate.request.body.document.parameters[0].tableSource).toEqual(options.request.body.source);
  expect(validate.request.body.document.parameters[0].options).toEqual([]);
  expect(validate.request.body.sampleInputs).toContain({parameterId:p.id,value:{mode:'value',values:['1']}});
  validate.flush({valid:true,metadataVerified:true});
  editor.save();const create=http.expectOne(url);const document=create.request.body.document;
  create.flush({guid:'fk-profile',name:editor.name,designKind:'query',designGuid:'design',document,metadataVerified:false});
  expect(editor.active?.guid).toBe('fk-profile');expect(editor.canSuggestFk(editor.parameters[0])).toBeFalse();
  fixture.destroy();http.verify();
 });
 it('authors a pinned bound query using typed parent dropdowns and metadata-only samples',()=>{
  const fixture=TestBed.createComponent(ParameterDesignerComponent),http=TestBed.inject(HttpTestingController),editor=fixture.componentInstance;
  fixture.componentRef.setInput('designGuid','design');fixture.componentRef.setInput('catalogGuid','catalog');
  fixture.componentRef.setInput('queryOptionsEnabled',true);fixture.componentRef.setInput('queryInputBindingsEnabled',true);fixture.detectChanges(false);
  const ts=[...targets.slice(0,2),{...targets[0],label:'متن',type:'text',binding:{...targets[0].binding,sqlParameter:'@text'}}];
  http.expectOne(url+'/Targets').flush({designKind:'query',designGuid:'design',targets:ts,metadataVerified:false});
  for(const t of editor.userTargets)editor.add(t);
  const [parent,child,other]=editor.parameters;
  editor.setSource(child,'query');
  const root=base+'/Report/Report/Designer/CustomQueries';
  const revision={queryGuid:'q',revisionGuid:'v1',version:1,title:'ناحیه',created:'2026-12-01'};
  editor.loadQueries();http.expectOne(r=>r.url===root+'/Catalog/catalog').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseQuery(child,'q');http.expectOne(r=>r.url===root+'/q/History').flush({page:1,hasMore:false,items:[revision]});
  editor.chooseRevision(child,'v1');
  const declarations=[{name:'@parent',label:'والد',type:'integer',required:true},{name:'@optional',label:'اختیاری',type:'integer',required:false}];
  const req=http.expectOne(url+'/QuerySourceInputs');
  expect(req.request.body).toEqual({designKind:'query',designGuid:'design',queryGuid:'q',revisionGuid:'v1'});
  req.flush({queryGuid:'q',revisionGuid:'v1',inputs:declarations,metadataVerified:false,executionAllowed:false});
  fixture.detectChanges(false);
  expect(fixture.nativeElement.querySelectorAll('.query-binding-row').length).toBe(2);
  expect(editor.queryParentChoices(child,editor.queryState(child)!.declarations![0]).map(p=>p.value)).toEqual([parent.id]);
  editor.chooseQueryParent(child,'@parent',other.id);expect(editor.canInspectBoundQuery(child)).toBeFalse();
  editor.chooseQueryParent(child,'@parent',parent.id);editor.chooseQueryParent(child,'@optional',parent.id);
  editor.setQuerySample(child,'@parent','0');
  expect(editor.canInspectBoundQuery(child)).toBeTrue();
  editor.inspectBoundQuery(child);
  const metadata=http.expectOne(url+'/BoundQuerySourceColumns');
  expect(metadata.request.body.sampleInputs).toEqual([{name:'@parent',type:'integer',value:'0'},{name:'@optional',type:'integer',value:null}]);
  const columns=[{ordinal:1,label:'شناسه',sqlType:56,maxLength:4,sqlTypeName:'int',precision:10,scale:0,nullable:false},
   {ordinal:2,label:'عنوان',sqlType:231,maxLength:100,sqlTypeName:'nvarchar',precision:0,scale:0,nullable:false}];
  metadata.flush({queryGuid:'q',revisionGuid:'v1',columns,metadataVerified:true,executionAllowed:false});
  editor.chooseQueryValue(child,1);editor.chooseQueryDisplay(child,2);
  expect(child.queryBindings).toEqual([{parentParameterId:parent.id,sqlParameter:'@parent'},{parentParameterId:parent.id,sqlParameter:'@optional'}]);
  expect(child.querySource?.displayOrdinal).toBe(2);
  editor.setRuntimeMode(parent,'value');editor.setRuntime(parent,'7');
  editor.loadOptions(child);
  const options=http.expectOne(url+'/DependentOptions');
  expect(options.request.body.inputs).toEqual([{parameterId:parent.id,value:{mode:'value',values:['7']}}]);
  expect(options.request.body.document.parameters.find((p:any)=>p.id===child.id).queryBindings).toEqual(child.queryBindings);
  expect(JSON.stringify(options.request.body.document)).not.toContain('samples');
  options.flush({page:1,hasMore:false,options:[{value:'5',label:'ناحیه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'5');
  editor.setRuntimeMode(other,'value');editor.setRuntime(other,'متن');
  editor.name='وابسته';editor.validate();
  const valid=http.expectOne(url+'/Validate');valid.flush({valid:true,metadataVerified:true});
  editor.save();const create=http.expectOne(url);
  expect(create.request.body.document.parameters.find((p:any)=>p.id===child.id).queryBindings.length).toBe(2);
  expect(JSON.stringify(create.request.body.document)).not.toContain('samples');
  create.flush({guid:'bound-new',name:editor.name,designKind:'query',designGuid:'design',document:create.request.body.document,metadataVerified:false});
  expect(editor.active?.guid).toBe('bound-new');expect(editor.queryLookups).toEqual({});
  fixture.destroy();http.verify();
 });
 it('uses the existing Persian date component and keeps the selected day at the ISO transport boundary',async()=>{
  const fixture=TestBed.createComponent(ProfileScalarInputComponent);
  fixture.componentRef.setInput('type','date');fixture.componentRef.setInput('value','2026-03-21');
  fixture.detectChanges(false);await fixture.whenStable();fixture.detectChanges(false);
  expect(fixture.nativeElement.querySelector('app-date-input')).not.toBeNull();
  const date=jalaliMoment('1405/01/01','jYYYY/jMM/jDD','fa');
  expect(selectedIsoDate(date)).toBe('2026-03-21');
  let emitted:string|null|undefined;
  fixture.componentInstance.valueChange.subscribe(v=>emitted=v);
  fixture.componentInstance.dateChanged(date);expect(emitted).toBe('2026-03-21');
  fixture.componentRef.setInput('type','datetime');fixture.componentRef.setInput('value','2026-03-21T12:34:56');
  fixture.detectChanges(false);
  fixture.componentInstance.dateChanged(date);expect(emitted).toBe('2026-03-21T12:34:56');
  fixture.componentInstance.timeChanged('10:20');expect(emitted).toBe('2026-03-21T10:20:00');
  fixture.destroy();
 });
});

describe('RPT-34E.4D1 query binding metadata HTTP contract',()=>{
 const base='http://127.0.0.1:1006',url=base+'/Report/Report/Designer/ParameterProfiles';
 beforeEach(()=>TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());
 it('reads declarations for the pinned revision without values',async()=>{
  const api=TestBed.inject(ParameterProfileService),http=TestBed.inject(HttpTestingController);
  const result=firstValueFrom(api.querySourceInputs('query','design','query','revision'));
  const request=http.expectOne(url+'/QuerySourceInputs');
  expect(request.request.method).toBe('POST');
  expect(request.request.body).toEqual({designKind:'query',designGuid:'design',queryGuid:'query',revisionGuid:'revision'});
  const catalog={queryGuid:'query',revisionGuid:'revision',inputs:[{name:'@parent',label:'والد',type:'integer',required:true}],metadataVerified:false,executionAllowed:false};
  request.flush(catalog);
  expect(await result).toEqual(jasmine.objectContaining(catalog));
 });
 it('sends exact typed samples only for bound metadata verification',async()=>{
  const api=TestBed.inject(ParameterProfileService),http=TestBed.inject(HttpTestingController);
  const sampleInputs:QueryLookupInput[]=[{name:'@parent',type:'integer',value:'0'},{name:'@optional',type:'integer',value:null}];
  const result=firstValueFrom(api.boundQuerySourceColumns('composition','design','query','revision',sampleInputs));
  const request=http.expectOne(url+'/BoundQuerySourceColumns');
  expect(request.request.method).toBe('POST');
  expect(request.request.body).toEqual({designKind:'composition',designGuid:'design',queryGuid:'query',revisionGuid:'revision',sampleInputs});
  const metadata={queryGuid:'query',revisionGuid:'revision',columns:[],metadataVerified:true,executionAllowed:false};
  request.flush(metadata);
  expect(await result).toEqual(jasmine.objectContaining(metadata));
 });
});


describe('RPT-35F.8 independent dataset draft workspace',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer';
 const id=(n:number)=>'10000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
 const catalog=id(1),query=id(2),revision=id(3),older=id(4),design=id(5),composition=id(6),draftId=id(7);
 beforeEach(()=>TestBed.configureTestingModule({imports:[IndependentDraftWorkspaceComponent],
  providers:[provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base},
  {provide:DateAdapter,useClass:MaterialPersianDateAdapter},{provide:MAT_DATE_FORMATS,useValue:PERSIAN_DATE_FORMATS}]}));
 afterEach(()=>TestBed.inject(HttpTestingController).verify());
 function setup(){
  const fixture=TestBed.createComponent(IndependentDraftWorkspaceComponent);
  fixture.componentRef.setInput('catalogGuid',catalog);fixture.componentRef.setInput('catalogName','مجموعه آزمایشی');
  fixture.componentRef.setInput('enabled',true);fixture.componentRef.setInput('queryEnabled',true);fixture.componentRef.setInput('compositionEnabled',true);
  fixture.detectChanges(false);
  return {fixture,c:fixture.componentInstance,http:TestBed.inject(HttpTestingController)};
 }
 function queryItem(revisionGuid:string,version:number){return {queryGuid:query,revisionGuid,version,title:'کوئری مجاز',created:'2026-01-01T00:00:00Z'};}
 function response(c:IndependentDraftWorkspaceComponent):IndependentDraft{
  return {draftGuid:draftId,catalogGuid:catalog,expiresAt:'2026-12-14T12:00:00Z',
   manifest:{contractVersion:1,datasets:c.datasets.map(d=>({...d,label:d.label.trim()}))},
   targets:[],metadataVerified:false,executionAllowed:false};
 }
 it('adds two registered tables or views directly and captures their verified designs without authored SQL',()=>{
  const {fixture,c,http}=setup();
  const table=id(20),view=id(21),field=id(22),hidden=id(23),notSupported=id(24);
  expect(c.kindOptions.map(o=>o.value)).toContain('table');
  c.changeKind('table');
  http.expectOne(root+'/Sources/'+catalog).flush([{guid:table,name:'پرسنل'},{guid:view,name:'نمای تردد'}]);
  const choose=(source:string,kind:'table'|'view',name:string)=>{
   c.chooseTable(source);
   http.expectOne(root+'/SourceDescriptor/'+source).flush({contractVersion:1,guid:source,kind,name,fields:[
    {guid:field,name:'عنوان',available:true,fieldType:'text',nullable:false},
    {guid:hidden,name:'غیرمجاز',available:false,fieldType:'text',nullable:false},
    {guid:notSupported,name:'ناسازگار',available:true,fieldType:'other',nullable:null}]});
   expect(c.canAdd).toBeFalse();
   c.toggleTableField(hidden,true);c.toggleTableField(notSupported,true);
   expect(c.tableFields).toEqual([]);
   c.selectAllTableFields();expect(c.tableFields).toEqual([field]);expect(c.canAdd).toBeTrue();
  };
  const create=(source:string,name:string,designGuid:string)=>{
   c.add();expect(c.locked).toBeTrue();c.add();
   const request=http.expectOne(root+'/QueryReports');
   expect(request.request.body.tableSource).toEqual({catalogGuid:catalog,tableGuid:source,fieldGuids:[field]});
   expect(request.request.body.sql).toBeUndefined();expect(request.request.body.values).toEqual({});
   request.flush({guid:designGuid,queryGuid:query,revisionGuid:revision,name,sourceKind:'query',runtimeAvailable:false,
    columns:[{ordinal:1,label:'عنوان'}],selectedOrdinals:[1]});
  };
  choose(table,'table','پرسنل');fixture.detectChanges(false);
  expect(fixture.nativeElement.querySelectorAll('.table-field input').length).toBe(1);
  create(table,'پرسنل',design);
  expect(c.datasets.length).toBe(1);expect(c.tableGuid).toBe('');
  choose(view,'view','نمای تردد');create(view,'نمای تردد',id(25));
  expect(c.datasets.map(d=>[d.label,d.sourceKind,d.designGuid])).toEqual([
   ['پرسنل','query',design],['نمای تردد','query',id(25)]]);
  expect(c.datasets[0].datasetGuid).not.toBe(c.datasets[1].datasetGuid);
  c.capture();const expected=response(c);
  const capture=http.expectOne(root+'/IndependentReports/Draft/Capture');
  expect(capture.request.body).toEqual({manifest:expected.manifest});capture.flush(expected);
  expect(c.draft).toEqual(expected);expect(c.parameterOpen).toBeFalse();
  fixture.destroy();
 });
 it('does not add an unverified table, query descriptor, or source when report authoring is revoked',()=>{
  const {fixture,c,http}=setup(),table=id(20),field=id(22);
  c.changeKind('table');http.expectOne(root+'/Sources/'+catalog).flush([{guid:table,name:'پرسنل'}]);
  c.chooseTable(table);http.expectOne(root+'/SourceDescriptor/'+table).flush({contractVersion:1,guid:table,kind:'query',name:'پرسنل',fields:[]});
  expect(c.tableDetail).toBeNull();c.add();http.expectNone(root+'/QueryReports');
  c.chooseTable(table);http.expectOne(root+'/SourceDescriptor/'+table).flush({contractVersion:1,guid:table,kind:'table',name:'پرسنل',
   fields:[{guid:field,name:'عنوان',available:true,fieldType:'text',nullable:false}]});
  c.selectAllTableFields();c.add();
  http.expectOne(root+'/QueryReports').flush({message:'denied'},{status:400,statusText:'Bad Request'});
  expect(c.datasets.length).toBe(0);expect(c.error).toContain('ناموفق');
  expect(c.canAdd).toBeTrue();
  fixture.componentRef.setInput('queryEnabled',false);fixture.detectChanges(false);
  expect(c.kindOptions.some(o=>o.value==='table')).toBeFalse();expect(c.tableDetail).toBeNull();
  c.changeKind('table');c.add();http.expectNone(root+'/QueryReports');
  fixture.destroy();
 });
 it('captures a direct query handoff and initializes its authorized parameters from sample inputs without defaults',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('initialQuery',{catalogGuid:catalog,designGuid:design,name:'تردد پرسنل',revisionGuid:revision,sampleValues:{'@min':'7'}});
  fixture.detectChanges(false);
  const expected=response(c);expect(expected.manifest.datasets.length).toBe(1);
  expected.targets=[{datasetGuid:c.datasets[0].datasetGuid,target:{
   binding:{datasetGuid:c.datasets[0].datasetGuid,kind:'sql',revisionGuid:revision,sqlParameter:'@min',filterGuid:null,fieldGuid:null},
   label:'حداقل',sourceLabel:'...',type:'integer',cardinality:'single',operator:'sql',required:true,system:false,allowedValues:null
  }}];
  const capture=http.expectOne(root+'/IndependentReports/Draft/Capture');
  expect(capture.request.body).toEqual({manifest:expected.manifest});capture.flush(expected);
  fixture.detectChanges(false);
  expect(c.parameterOpen).toBeTrue();
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.name).toBe('تردد پرسنل');expect(editor.parameters.length).toBe(1);
  const p=editor.parameters[0];expect(p.default).toBeNull();
  expect(editor.inputs[p.id]).toEqual({mode:'value',value:'7'});
  expect(editor.unbound.length).toBe(0);expect(editor.canValidate).toBeTrue();
  http.expectNone(r=>r.url.includes('/CustomQueries/')||r.url.includes('/QueryReports/List'));
  fixture.destroy();
 });
 it('opens a composition directly with separate authorized same-name parameters and no guessed samples',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('initialComposition',{sourceKind:'composition',catalogGuid:catalog,designGuid:composition,name:'آمار ترکیبی'});
  fixture.detectChanges(false);
  const expected=response(c),dataset=expected.manifest.datasets[0];
  expect(dataset.sourceKind).toBe('composition');expect(dataset.designGuid).toBe(composition);
  expected.targets=[id(8),id(9)].map((bindingId,i)=>({datasetGuid:dataset.datasetGuid,target:{
   binding:{datasetGuid:bindingId,kind:'sql' as const,revisionGuid:revision,sqlParameter:'@min',filterGuid:null,fieldGuid:null},
   label:'حداقل',sourceLabel:'آمار ترکیبی · '+(i===0?'منبع اول':'منبع دوم'),type:'integer' as const,cardinality:'single' as const,
   operator:'sql' as const,required:true,system:false,allowedValues:null
  }}));
  const capture=http.expectOne(root+'/IndependentReports/Draft/Capture');
  expect(capture.request.body).toEqual({manifest:expected.manifest});capture.flush(expected);
  fixture.detectChanges(false);expect(c.parameterOpen).toBeTrue();
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.name).toBe('آمار ترکیبی');expect(editor.parameters.length).toBe(2);expect(editor.unbound.length).toBe(0);
  expect(editor.parameters.map(p=>p.bindings[0].datasetGuid)).toEqual([id(8),id(9)]);
  expect(editor.parameters[0].presentation.label).toContain('منبع اول');
  expect(editor.parameters[1].presentation.label).toContain('منبع دوم');
  expect(editor.parameters.every(p=>p.default===null&&!editor.inputs[p.id])).toBeTrue();
  http.expectNone(r=>r.url.includes('/ComposedReports/'));fixture.destroy();
 });
 it('allows direct table-only composition with an empty authorized parameter document',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('initialComposition',{sourceKind:'composition',catalogGuid:catalog,designGuid:composition,name:'دو جدول'});
  fixture.detectChanges(false);
  http.expectOne(root+'/IndependentReports/Draft/Capture').flush(response(c));
  fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.name).toBe('دو جدول');expect(editor.userTargets.length).toBe(0);
  expect(editor.parameters.length).toBe(0);expect(editor.canValidate).toBeTrue();fixture.destroy();
 });
 it('does not capture a composition handoff from another catalog or with disabled permission',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('initialComposition',{sourceKind:'composition',catalogGuid:id(99),designGuid:composition,name:'نامعتبر'});
  fixture.detectChanges(false);expect(c.datasets.length).toBe(0);expect(c.error).toContain('معتبر نیست');
  fixture.componentRef.setInput('compositionEnabled',false);
  fixture.componentRef.setInput('initialComposition',{sourceKind:'composition',catalogGuid:catalog,designGuid:composition,name:'محدود'});
  fixture.detectChanges(false);expect(c.datasets.length).toBe(0);http.expectNone(root+'/IndependentReports/Draft/Capture');fixture.destroy();
 });
 it('selects a pinned historical query design, repeats it with unique occurrence IDs and captures in explicit order',()=>{
  const {fixture,c,http}=setup();
  http.expectNone(()=>true);
  c.loadQueries();
  http.expectOne(r=>r.url===root+'/CustomQueries/Catalog/'+catalog&&r.params.get('page')==='1').flush({page:1,hasMore:false,items:[queryItem(revision,2)]});
  c.chooseQuery(query);c.loadHistory();
  http.expectOne(r=>r.url===root+'/CustomQueries/'+query+'/History').flush({page:1,hasMore:false,items:[queryItem(older,1),queryItem(revision,2)]});
  c.chooseRevision(older);c.loadDesigns();
  const list=http.expectOne(root+'/QueryReports/List');
  expect(list.request.body).toEqual({queryGuid:query,revisionGuid:older,page:1});
  list.flush({page:1,hasMore:false,items:[{guid:design,name:'طرح مجاز'}]});
  c.chooseDesign(design);c.add();c.chooseDesign(design);
  expect(c.canAdd).toBeFalse();c.name='نسخه دوم';c.add();
  expect(c.datasets.length).toBe(2);expect(c.datasets[0].datasetGuid).not.toBe(c.datasets[1].datasetGuid);
  c.move(1,-1);expect(c.datasets[0].label).toBe('نسخه دوم');
  const expected=response(c);c.capture();
  const capture=http.expectOne(root+'/IndependentReports/Draft/Capture');
  expect(capture.request.body).toEqual({manifest:expected.manifest});capture.flush(expected);
  expect(c.draft).toEqual(expected);expect(c.locked).toBeTrue();
  c.remove(c.datasets[0].datasetGuid);expect(c.datasets.length).toBe(2);
  c.refresh();http.expectOne(root+'/IndependentReports/Draft/Read').flush(expected);expect(c.draft).toEqual(expected);
  c.editSources();http.expectOne(root+'/IndependentReports/Draft/Discard').flush(true);
  expect(c.draft).toBeNull();expect(c.locked).toBeFalse();
  fixture.destroy();
 });
 it('rejects a mismatched catalog and never adopts an unauthorized draft',()=>{
  const {fixture,c,http}=setup();c.changeKind('composition');c.loadDesigns();
  http.expectOne(root+'/ComposedReports/List').flush({page:1,hasMore:false,items:[{guid:composition,name:'طرح ترکیبی'}]});
  c.chooseDesign(composition);c.add();const expected=response(c);c.capture();
  http.expectOne(root+'/IndependentReports/Draft/Capture').flush({...expected,catalogGuid:id(99)});
  http.expectOne(root+'/IndependentReports/Draft/Discard').flush(true);
  expect(c.draft).toBeNull();expect(c.error).toContain('سازگار نیست');
  fixture.destroy();
 });
 it('cancels pending source requests when capability disappears and confirms unsaved exit',()=>{
  const {fixture,c,http}=setup();c.changeKind('composition');c.loadDesigns();
  const pending=http.expectOne(root+'/ComposedReports/List');
  fixture.componentRef.setInput('enabled',false);fixture.detectChanges(false);
  expect(pending.cancelled).toBeTrue();expect(c.available).toBeFalse();
  fixture.componentRef.setInput('enabled',true);fixture.detectChanges(false);
  c.changeKind('composition');c.loadDesigns();
  http.expectOne(root+'/ComposedReports/List').flush({page:1,hasMore:false,items:[{guid:composition,name:'طرح ترکیبی'}]});
  c.chooseDesign(composition);c.add();let closed=false;c.close.subscribe(()=>closed=true);
  c.requestClose();expect(c.confirmClose).toBeTrue();expect(closed).toBeFalse();
  c.confirmExit();expect(closed).toBeTrue();fixture.destroy();
 });

 it('reuses parameter designer for one shared parameter, validates every schema and saves without legacy profile calls',()=>{
  const {fixture,c,http}=setup();
  c.datasets=[
   {datasetGuid:id(11),designGuid:design,label:'مجموعه اول',sourceKind:'query'},
   {datasetGuid:id(12),designGuid:design,label:'مجموعه دوم',sourceKind:'query'}
  ];
  const expected=response(c);
  expected.targets=c.datasets.map(d=>({datasetGuid:d.datasetGuid,target:{
   binding:{datasetGuid:d.datasetGuid,kind:'sql',revisionGuid:revision,sqlParameter:'@min',filterGuid:null,fieldGuid:null},
   label:'حداقل',sourceLabel:'عنوان منبع',type:'integer',cardinality:'single',operator:'sql',required:true,system:false,allowedValues:null
  }}));
  c.draft=expected;c.openParameters();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.targetsReady).toBeTrue();
  expect(editor.userTargets.map(t=>t.sourceLabel)).toEqual(['مجموعه اول','مجموعه دوم']);
  expect((fixture.nativeElement as HTMLElement).querySelector('.profile-list')).toBeNull();
  http.expectNone(r=>r.url.includes('/ParameterProfiles'));
  editor.add(editor.userTargets[0]);const p=editor.parameters[0];
  editor.toggleBinding(p,editor.userTargets[1],true);expect(p.bindings.length).toBe(2);
  editor.setSource(p,'manual');editor.addOption(p);editor.addOption(p);
  p.options[0]={value:'0',label:'همه'};p.options[1]={value:'10',label:'ده'};editor.changed();
  editor.setDefaultMode(p,'value');editor.setDefault(p,'0');
  editor.name='گزارش مشترک';editor.changed();
  expect(editor.canValidate).toBeTrue();
  const columns=[{ordinal:1,label:'نتیجه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true}];
  const schemas=c.datasets.map(d=>({datasetGuid:d.datasetGuid,columns}));
  editor.validate();
  let req=http.expectOne(root+'/IndependentReports/Draft/Validate');
  expect(req.request.body.draftGuid).toBe(draftId);
  expect(req.request.body.document.parameters[0].bindings).toEqual(p.bindings);
  req.flush({schemas:[...schemas].reverse(),metadataVerified:true,executionAllowed:false});
  expect(editor.canSave).toBeFalse();
  editor.validate();http.expectOne(root+'/IndependentReports/Draft/Validate').flush({schemas,metadataVerified:true,executionAllowed:false});
  expect(editor.canSave).toBeTrue();
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'10');expect(editor.canSave).toBeFalse();
  editor.validate();req=http.expectOne(root+'/IndependentReports/Draft/Validate');
  expect(req.request.body.sampleInputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['10']}}]);
  req.flush({schemas,metadataVerified:true,executionAllowed:false});
  editor.save();const create=http.expectOne(root+'/IndependentReports/Create');
  expect(c.saveAttempted).toBeTrue();editor.save();editor.cancel();
  expect(create.cancelled).toBeFalse();http.expectNone(root+'/IndependentReports/Create');
  expect(create.request.body).toEqual({draftGuid:draftId,name:'گزارش مشترک',
   document:{contractVersion:1,parameters:[p]},sampleInputs:[{parameterId:p.id,value:{mode:'value',values:['10']}}]});
  const saved={guid:id(20),name:'گزارش مشترک',schemas,metadataVerified:true as const,executionAllowed:false as const};
  create.flush(saved);const cleanup=http.expectOne(root+'/IndependentReports/Draft/Discard');
  expect(cleanup.request.body).toEqual({draftGuid:draftId});
  cleanup.flush({}, {status:400,statusText:'Bad Request'});
  fixture.detectChanges(false);
  expect(c.savedReport).toEqual(saved);expect(c.draft).toBeNull();expect(c.parameterOpen).toBeFalse();
  expect((fixture.nativeElement as HTMLElement).textContent).toContain('گزارش مشترک');
  http.expectNone(r=>r.url.includes('/ParameterProfiles'));fixture.destroy();
 });
 it('connects captured sources to a saved report in one guided action',()=>{
  const {fixture,c,http}=setup();
  c.guided=true;
  c.datasets=[{datasetGuid:id(11),designGuid:design,label:'پرسنل',sourceKind:'query'}];
  const selected=response(c);
  c.capture();http.expectOne(root+'/IndependentReports/Draft/Capture').flush(selected);
  fixture.detectChanges(false);
  expect(c.parameterOpen).toBeTrue();
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  const schemas=[{datasetGuid:id(11),columns:[{ordinal:1,label:'نام',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true}]}];
  let captured:unknown;
  c.reportSaved.subscribe(v=>captured=v);
  editor.name='گزارش پرسنل';editor.changed();editor.finishGuided();
  http.expectOne(root+'/IndependentReports/Draft/Validate').flush({schemas,metadataVerified:true,executionAllowed:false});
  const create=http.expectOne(root+'/IndependentReports/Create');
  expect(create.request.body.name).toBe('گزارش پرسنل');
  const saved={guid:id(22),name:'گزارش پرسنل',schemas,metadataVerified:true,executionAllowed:false};
  create.flush(saved);http.expectOne(root+'/IndependentReports/Draft/Discard').flush(true);
  expect(captured).toEqual(saved);expect(c.draft).toBeNull();expect(c.parameterOpen).toBeFalse();
  fixture.destroy();
 });
 it('allows an empty independent parameter document and prevents a second save after an ambiguous write',()=>{
  const {fixture,c,http}=setup();
  c.datasets=[{datasetGuid:id(11),designGuid:design,label:'مجموعه اول',sourceKind:'query'}];
  c.draft=response(c);c.openParameters();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  editor.name='گزارش بدون ورودی';editor.changed();fixture.detectChanges(false);
  expect(editor.canValidate).toBeTrue();
  const schemas=[{datasetGuid:id(11),columns:[{ordinal:1,label:'نتیجه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true}]}];
  editor.validate();const req=http.expectOne(root+'/IndependentReports/Draft/Validate');
  expect(req.request.body).toEqual({draftGuid:draftId,document:{contractVersion:1,parameters:[]},sampleInputs:[]});
  req.flush({schemas,metadataVerified:true,executionAllowed:false});
  editor.save();http.expectOne(root+'/IndependentReports/Create').flush({}, {status:500,statusText:'Server Error'});
  expect(editor.canSave).toBeFalse();editor.save();editor.newProfile();
  http.expectNone(root+'/IndependentReports/Create');expect(editor.name).toBe('گزارش بدون ورودی');
  editor.requestClose();expect(editor.confirmDiscard).toBeTrue();editor.discard();
  expect(c.parameterOpen).toBeFalse();expect(c.canOpenParameters).toBeFalse();
  expect(c.error).toContain('نامشخص');c.openParameters();expect(c.parameterOpen).toBeFalse();
  http.expectNone(r=>r.url.includes('/ParameterProfiles'));fixture.destroy();
 });

 it('uses only independent draft options for table/view roots and cascades with shared bindings and ancestor inputs',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('independentLookupsEnabled',true);
  fixture.componentRef.setInput('tableOptionsEnabled',true);
  fixture.componentRef.setInput('viewOptionsEnabled',true);
  fixture.componentRef.setInput('cascadesEnabled',true);
  c.datasets=[
   {datasetGuid:id(11),designGuid:design,label:'مجموعه اول',sourceKind:'query'},
   {datasetGuid:id(12),designGuid:design,label:'مجموعه دوم',sourceKind:'query'}
  ];
  const expected=response(c);
  function target(datasetGuid:string,sqlParameter:string,label:string):ParameterTarget{
   return {binding:{datasetGuid,kind:'sql',revisionGuid:revision,sqlParameter,filterGuid:null,fieldGuid:null},
    label,sourceLabel:'منبع',type:'integer',cardinality:'single',operator:'sql',required:true,system:false,allowedValues:null};
  }
  expected.targets=[
   {datasetGuid:id(11),target:target(id(11),'@region','منطقه')},
   {datasetGuid:id(11),target:target(id(11),'@project','پروژه')},
   {datasetGuid:id(12),target:target(id(12),'@project','پروژه')},
   {datasetGuid:id(12),target:target(id(12),'@other','سایر')}
  ];
  c.draft=expected;c.openParameters();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  editor.add(editor.userTargets[0]);editor.add(editor.userTargets[1]);editor.add(editor.userTargets[3]);
  const [parent,child,unrelated]=editor.parameters;
  editor.toggleBinding(child,editor.userTargets[2],true);
  expect(child.bindings.length).toBe(2);expect(editor.unbound.length).toBe(0);
  expect(editor.sources(child).map(x=>x.value)).toEqual(['free','manual','table']);
  expect(editor.canSuggestFk(child)).toBeFalse();
  editor.setRuntimeMode(parent,'value');editor.setRuntime(parent,'5');
  editor.setRuntimeMode(unrelated,'value');editor.setRuntime(unrelated,'99');
  editor.setSource(child,'table');editor.loadLookupTables();
  const view=id(30),field=id(31),display=id(32),match=id(33),denied=id(34);
  http.expectOne(root+'/Sources/'+catalog).flush([{guid:view,name:'نمای پروژه‌ها'}]);
  editor.chooseLookupTable(child,view);
  http.expectOne(root+'/SourceDescriptor/'+view).flush({contractVersion:1,guid:view,name:'نمای پروژه‌ها',kind:'view',fields:[
   {guid:field,name:'شناسه',fieldType:'number',available:true,nullable:false},
   {guid:display,name:'عنوان',fieldType:'text',available:true,nullable:false},
   {guid:match,name:'منطقه',fieldType:'number',available:true,nullable:false},
   {guid:denied,name:'غیرمجاز',fieldType:'number',available:false,nullable:false}
  ]});
  editor.chooseLookupField(child,denied);expect(child.tableSource).toBeUndefined();
  editor.chooseLookupField(child,field);editor.chooseDisplayField(child,display);
  expect(child.tableSource).toEqual({tableGuid:view,fieldGuid:field,displayFieldGuid:display,type:'integer'});
  editor.setLookupSearch(child,'  نهایی  ');editor.loadOptions(child,2);
  let request=http.expectOne(root+'/IndependentReports/Draft/Options');
  expect(request.request.body).toEqual({draftGuid:draftId,document:{contractVersion:1,parameters:editor.parameters},
   parameterId:child.id,inputs:[],page:2,search:'نهایی'});
  request.flush({page:2,hasMore:false,options:[{value:'105',label:'پروژه نهایی'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'105');
  editor.chooseDependencyParent(child,parent.id);editor.chooseDependencyField(child,denied);
  expect(editor.dependencyField[child.id]).toBeNull();
  editor.chooseDependencyField(child,match);editor.addDependency(child);
  expect(child.dependencies).toEqual([{parentParameterId:parent.id,matchFieldGuid:match}]);
  expect(editor.inputs[child.id]).toBeUndefined();expect(editor.currentOptions(child)).toEqual([]);
  editor.loadOptions(child);request=http.expectOne(root+'/IndependentReports/Draft/Options');
  expect(request.request.body).toEqual({draftGuid:draftId,document:{contractVersion:1,parameters:editor.parameters},
   parameterId:child.id,inputs:[{parameterId:parent.id,value:{mode:'value',values:['5']}}],page:1});
  request.flush({page:1,hasMore:false,options:[{value:'105',label:'پروژه نهایی'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'105');
  editor.setRuntime(parent,'6');
  expect(editor.inputs[child.id]).toBeUndefined();expect(editor.currentOptions(child)).toEqual([]);
  editor.loadOptions(child);const pending=http.expectOne(root+'/IndependentReports/Draft/Options');
  expect(pending.request.body.inputs).toEqual([{parameterId:parent.id,value:{mode:'value',values:['6']}}]);
  editor.cancel();expect(pending.cancelled).toBeTrue();
  editor.loadOptions(child);request=http.expectOne(root+'/IndependentReports/Draft/Options');
  request.flush({}, {status:400,statusText:'Bad Request'});
  expect(editor.currentOptions(child)).toEqual([]);expect(editor.canValidate).toBeFalse();
  http.expectNone(r=>r.url.includes('/ParameterProfiles'));fixture.destroy();
 });
 it('fails closed for missing independent and view capabilities and ignores an in-flight reply after revocation',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('tableOptionsEnabled',true);
  c.datasets=[{datasetGuid:id(11),designGuid:design,label:'مجموعه اول',sourceKind:'query'}];
  const expected=response(c);
  expected.targets=[{datasetGuid:id(11),target:{binding:{datasetGuid:id(11),kind:'sql',revisionGuid:revision,sqlParameter:'@min'},
   label:'حداقل',sourceLabel:'منبع',type:'integer',cardinality:'single',operator:'sql',required:true,system:false}}];
  c.draft=expected;c.openParameters();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  editor.add(editor.userTargets[0]);const p=editor.parameters[0];
  expect(editor.sources(p).map(x=>x.value)).toEqual(['free','manual']);
  editor.setSource(p,'table');expect(p.valueSource).toBe('free');editor.loadLookupTables();http.expectNone(()=>true);
  fixture.componentRef.setInput('independentLookupsEnabled',true);fixture.detectChanges(false);
  editor.setSource(p,'table');editor.loadLookupTables();
  const view=id(30),table=id(40),field=id(31);
  http.expectOne(root+'/Sources/'+catalog).flush([{guid:view,name:'نما'},{guid:table,name:'جدول'}]);
  editor.chooseLookupTable(p,view);
  http.expectOne(root+'/SourceDescriptor/'+view).flush({contractVersion:1,guid:view,name:'نما',kind:'view',fields:[]});
  expect(p.tableSource).toBeUndefined();expect(editor.error).toContain('نما');
  editor.chooseLookupTable(p,table);
  http.expectOne(root+'/SourceDescriptor/'+table).flush({contractVersion:1,guid:table,name:'جدول',kind:'table',
   fields:[{guid:field,name:'شناسه',fieldType:'number',available:true,nullable:false}]});
  editor.chooseLookupField(p,field);editor.setVisibility(p,'hidden');editor.loadOptions(p);
  http.expectNone(root+'/IndependentReports/Draft/Options');
  editor.setVisibility(p,'visible');editor.loadOptions(p);
  const pending=http.expectOne(root+'/IndependentReports/Draft/Options');
  fixture.componentRef.setInput('independentLookupsEnabled',false);fixture.detectChanges(false);
  fixture.componentRef.setInput('independentLookupsEnabled',true);fixture.detectChanges(false);
  pending.flush({page:1,hasMore:false,options:[{value:'1',label:'پاسخ قدیمی'}]});
  expect(editor.currentOptions(p)).toEqual([]);expect(editor.lookupState(p)?.loaded).toBeFalse();
  editor.loadOptions(p);http.expectOne(root+'/IndependentReports/Draft/Options').flush({page:1,hasMore:false,options:[{value:'0',label:'صفر'}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'0');expect(editor.canValidate).toBeTrue();
  fixture.componentRef.setInput('independentLookupsEnabled',false);fixture.detectChanges(false);
  expect(editor.canValidate).toBeFalse();expect(editor.currentOptions(p)).toEqual([]);expect(editor.inputs[p.id]).toBeUndefined();
  editor.loadOptions(p);http.expectNone(()=>true);fixture.destroy();
 });

 it('authors an independent root query lookup with scoped metadata and discards stale metadata after capability loss',()=>{
  const {fixture,c,http}=setup();
  fixture.componentRef.setInput('queryOptionsEnabled',true);
  c.datasets=[{datasetGuid:id(11),designGuid:design,label:'مجموعه اول',sourceKind:'query'}];
  const expected=response(c);
  expected.targets=[{datasetGuid:id(11),target:{binding:{datasetGuid:id(11),kind:'sql',revisionGuid:revision,sqlParameter:'@min'},
   label:'حداقل',sourceLabel:'منبع',type:'integer',cardinality:'single',operator:'sql',required:true,system:false}}];
  c.draft=expected;c.openParameters();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  editor.add(editor.userTargets[0]);const p=editor.parameters[0];
  expect(editor.sources(p).map(x=>x.value)).toEqual(['free','manual']);
  editor.loadQueries();http.expectNone(()=>true);
  fixture.componentRef.setInput('independentLookupsEnabled',true);fixture.detectChanges(false);
  editor.setSource(p,'query');
  const item=queryItem(revision,2),metadata={queryGuid:query,revisionGuid:revision,metadataVerified:true,executionAllowed:false,columns:[
   {ordinal:1,label:'شناسه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:false},
   {ordinal:2,label:'عنوان',sqlType:231,sqlTypeName:'nvarchar',maxLength:100,precision:0,scale:0,nullable:false}]};
  const choose=()=>{
   editor.loadQueries();http.expectOne(r=>r.url===root+'/CustomQueries/Catalog/'+catalog).flush({page:1,hasMore:false,items:[item]});
   editor.chooseQuery(p,query);http.expectOne(r=>r.url===root+'/CustomQueries/'+query+'/History').flush({page:1,hasMore:false,items:[item]});
   editor.chooseRevision(p,revision);
   const request=http.expectOne(root+'/IndependentReports/Draft/QuerySourceColumns');
   expect(request.request.body).toEqual({draftGuid:draftId,queryGuid:query,revisionGuid:revision});
   return request;
  };
  const stale=choose();
  fixture.componentRef.setInput('independentLookupsEnabled',false);fixture.detectChanges(false);
  fixture.componentRef.setInput('independentLookupsEnabled',true);fixture.detectChanges(false);
  stale.flush(metadata);
  expect(editor.queryValueChoices(p)).toEqual([]);expect(p.querySource).toBeUndefined();
  choose().flush(metadata);editor.chooseQueryValue(p,1);editor.chooseQueryDisplay(p,2);
  expect(p.querySource).toEqual({queryGuid:query,revisionGuid:revision,valueOrdinal:1,type:'integer',displayOrdinal:2});
  editor.setLookupSearch(p,' نهایی ');editor.loadOptions(p,2);
  const options=http.expectOne(root+'/IndependentReports/Draft/Options');
  expect(options.request.body).toEqual({draftGuid:draftId,document:{contractVersion:1,parameters:editor.parameters},
   parameterId:p.id,inputs:[],page:2,search:'نهایی'});
  options.flush({page:2,hasMore:false,options:[{value:'105',label:'پروژه نهایی'}]});
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'105');
  expect(editor.canValidate).toBeTrue();
  fixture.componentRef.setInput('queryOptionsEnabled',false);fixture.detectChanges(false);
  expect(editor.canValidate).toBeFalse();expect(editor.currentOptions(p)).toEqual([]);expect(p.querySource).toBeUndefined();
  editor.loadOptions(p);http.expectNone(()=>true);fixture.destroy();
 });
 it('authors bound independent query metadata with typed samples and sends only ancestor runtime values to draft options',()=>{
  const {fixture,c,http}=setup();
  for(const key of ['independentLookupsEnabled','queryOptionsEnabled','queryInputBindingsEnabled'])fixture.componentRef.setInput(key,true);
  c.datasets=[
   {datasetGuid:id(11),designGuid:design,label:'مجموعه اول',sourceKind:'query'},
   {datasetGuid:id(12),designGuid:design,label:'مجموعه دوم',sourceKind:'query'}
  ];
  const expected=response(c);
  function target(datasetGuid:string,sqlParameter:string,label:string):ParameterTarget{
   return {binding:{datasetGuid,kind:'sql',revisionGuid:revision,sqlParameter},label,sourceLabel:'منبع',
    type:'integer',cardinality:'single',operator:'sql',required:true,system:false};
  }
  expected.targets=[
   {datasetGuid:id(11),target:target(id(11),'@region','منطقه')},
   {datasetGuid:id(11),target:target(id(11),'@area','ناحیه')},
   {datasetGuid:id(12),target:target(id(12),'@area','ناحیه')},
   {datasetGuid:id(12),target:target(id(12),'@other','سایر')}
  ];
  c.draft=expected;c.openParameters();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  editor.add(editor.userTargets[0]);editor.add(editor.userTargets[1]);editor.add(editor.userTargets[3]);
  const [parent,child,other]=editor.parameters;editor.toggleBinding(child,editor.userTargets[2],true);
  editor.setSource(child,'query');
  const item=queryItem(revision,2);
  editor.loadQueries();http.expectOne(r=>r.url===root+'/CustomQueries/Catalog/'+catalog).flush({page:1,hasMore:false,items:[item]});
  editor.chooseQuery(child,query);http.expectOne(r=>r.url===root+'/CustomQueries/'+query+'/History').flush({page:1,hasMore:false,items:[item]});
  editor.chooseRevision(child,revision);
  const declarations=http.expectOne(root+'/IndependentReports/Draft/QuerySourceInputs');
  expect(declarations.request.body).toEqual({draftGuid:draftId,queryGuid:query,revisionGuid:revision});
  declarations.flush({queryGuid:query,revisionGuid:revision,inputs:[{name:'@parent',label:'والد',type:'integer',required:true}],metadataVerified:false,executionAllowed:false});
  editor.chooseQueryParent(child,'@parent',parent.id);editor.setQuerySample(child,'@parent','1');
  expect(editor.canInspectBoundQuery(child)).toBeTrue();editor.inspectBoundQuery(child);
  const metadata=http.expectOne(root+'/IndependentReports/Draft/BoundQuerySourceColumns');
  expect(metadata.request.body).toEqual({draftGuid:draftId,queryGuid:query,revisionGuid:revision,sampleInputs:[{name:'@parent',type:'integer',value:'1'}]});
  const columns=[{ordinal:1,label:'شناسه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:false},
   {ordinal:2,label:'عنوان',sqlType:231,sqlTypeName:'nvarchar',maxLength:100,precision:0,scale:0,nullable:false}];
  metadata.flush({queryGuid:query,revisionGuid:revision,columns,metadataVerified:true,executionAllowed:false});
  editor.chooseQueryValue(child,1);editor.chooseQueryDisplay(child,2);
  expect(child.bindings.length).toBe(2);expect(child.queryBindings).toEqual([{parentParameterId:parent.id,sqlParameter:'@parent'}]);
  editor.setRuntimeMode(parent,'value');editor.setRuntime(parent,'7');
  editor.setRuntimeMode(other,'value');editor.setRuntime(other,'99');
  editor.loadOptions(child);
  const options=http.expectOne(root+'/IndependentReports/Draft/Options');
  expect(options.request.body.inputs).toEqual([{parameterId:parent.id,value:{mode:'value',values:['7']}}]);
  expect(options.request.body.draftGuid).toBe(draftId);expect(options.request.body.parameterId).toBe(child.id);
  expect(JSON.stringify(options.request.body.document)).not.toContain('samples');
  options.flush({page:1,hasMore:false,options:[{value:'5',label:'ناحیه'}]});
  editor.setRuntimeMode(child,'value');editor.setRuntime(child,'5');
  editor.name='گزارش وابسته';editor.validate();
  const valid=http.expectOne(root+'/IndependentReports/Draft/Validate');
  expect(valid.request.body.document.parameters.find((p:ParameterDefinition)=>p.id===child.id).queryBindings).toEqual(child.queryBindings);
  expect(JSON.stringify(valid.request.body.document)).not.toContain('samples');
  valid.flush({schemas:c.datasets.map(d=>({datasetGuid:d.datasetGuid,columns:[columns[0]]})),metadataVerified:true,executionAllowed:false});
  expect(editor.canSave).toBeTrue();
  editor.setRuntime(parent,'2');expect(editor.inputs[child.id]).toBeUndefined();expect(editor.currentOptions(child)).toEqual([]);
  expect(editor.canSave).toBeFalse();
  fixture.componentRef.setInput('queryInputBindingsEnabled',false);fixture.detectChanges(false);
  expect(child.querySource).toBeUndefined();expect(child.queryBindings).toBeUndefined();
  expect(editor.canValidate).toBeFalse();editor.loadOptions(child);http.expectNone(r=>r.url.includes('/ParameterProfiles')||r.url.includes('/IndependentReports/'));
  fixture.destroy();
 });

 function savedDefinition():IndependentSavedDefinition{
  const datasetGuid=id(11),binding={datasetGuid,kind:'sql' as const,revisionGuid:revision,sqlParameter:'@internal'};
  const parameter:ParameterDefinition={id:id(21),key:'internalKey',type:'integer',cardinality:'single',required:true,
   presentation:{label:'حداقل مقدار',control:'number',order:0,group:null,help:null,visibility:'visible'},
   valueSource:'free',options:[],default:{mode:'value',values:['12345']},bindings:[binding]};
  return {guid:id(20),name:'گزارش ذخیره‌شده',catalogGuid:catalog,
   manifest:{contractVersion:1,datasets:[{datasetGuid,label:'مجموعه اول',sourceKind:'query',designGuid:design}]},
   targets:[{datasetGuid,target:{binding,label:'ورودی مجاز',sourceLabel:'منبع',type:'integer',cardinality:'single',operator:'sql',required:true,system:false}}],
   parameters:{contractVersion:1,parameters:[parameter]},metadataVerified:false,executionAllowed:false};
 }
 it('opens the saved report from its own address without a catalog picker or saved inventory',()=>{
  const fixture=TestBed.createComponent(IndependentDraftWorkspaceComponent),c=fixture.componentInstance;
  const definition=savedDefinition(),http=TestBed.inject(HttpTestingController);
  fixture.componentRef.setInput('catalogGuid','');
  fixture.componentRef.setInput('enabled',true);fixture.componentRef.setInput('queryEnabled',true);
  fixture.componentRef.setInput('guided',true);fixture.componentRef.setInput('directReportGuid',definition.guid);
  fixture.detectChanges(false);
  const request=http.expectOne(root+'/IndependentReports/Definition');
  expect(request.request.body).toEqual({reportGuid:definition.guid});request.flush(definition);
  fixture.detectChanges(false);
  expect(c.previewOpen).toBeTrue();expect(c.savedDefinition).toEqual(definition);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.catalogGuid).toBe(definition.catalogGuid);expect(editor.name).toBe(definition.name);
  http.expectNone(root+'/IndependentReports/List');fixture.destroy();
 });
 it('lists saved reports with paging and opens only semantic read-only definitions while preserving draft state',()=>{
  const {fixture,c,http}=setup();
  const definition=savedDefinition(),item={guid:definition.guid,name:definition.name};
  c.datasets=[{datasetGuid:id(12),label:'پیش‌نویس جاری',sourceKind:'query',designGuid:design}];
  c.draft=response(c);const draft=c.draft;
  c.saveAttempted=true; // recovery browsing must not unlock an ambiguous create
  c.openSaved(item.guid);http.expectNone(()=>true);
  c.loadSaved();const list=http.expectOne(root+'/IndependentReports/List');
  expect(list.request.body).toEqual({page:1});list.flush({page:1,hasMore:true,items:[item]});
  expect(c.savedListReady).toBeTrue();expect(c.savedMore).toBeTrue();
  c.loadSaved(2);const next=http.expectOne(root+'/IndependentReports/List');
  expect(next.request.body).toEqual({page:2});next.flush({page:2,hasMore:false,items:[]});
  fixture.detectChanges(false);expect(fixture.nativeElement.textContent).toContain('گزارش ذخیره‌شده‌ای در این صفحه وجود ندارد');
  c.loadSaved();http.expectOne(root+'/IndependentReports/List').flush({page:1,hasMore:false,items:[item]});
  c.openSaved(item.guid);const open=http.expectOne(root+'/IndependentReports/Definition');
  expect(open.request.body).toEqual({reportGuid:item.guid});open.flush(definition);
  fixture.detectChanges(false);
  const section=fixture.nativeElement.querySelector('.saved-definition') as HTMLElement;
  expect(section.textContent).toContain('مجموعه اول');expect(section.textContent).toContain('حداقل مقدار');
  expect(section.textContent).toContain('فقط‌خواندنی');expect(section.textContent).not.toContain('@internal');
  expect(section.textContent).not.toContain('internalKey');expect(section.textContent).not.toContain('12345');
  expect(section.textContent).not.toContain(definition.guid);
  expect(section.querySelector('input,app-dropdown')).toBeNull();
  expect(c.draft).toBe(draft);expect(c.saveAttempted).toBeTrue();expect(c.canOpenParameters).toBeFalse();
  c.closeSaved();expect(c.savedDefinition).toBeNull();
  http.expectNone(r=>r.url.includes('/Preview')||r.url.includes('/Create')||r.url.includes('/Discard'));fixture.destroy();
 });
 it('rejects invalid saved definitions and clears inventory after access is revoked or a request is canceled',()=>{
  const {fixture,c,http}=setup();const definition=savedDefinition(),item={guid:definition.guid,name:definition.name};
  c.loadSaved();http.expectOne(root+'/IndependentReports/List').flush({page:1,hasMore:false,items:[item,item]});
  expect(c.savedListReady).toBeFalse();expect(c.savedItems).toEqual([]);
  c.loadSaved();http.expectOne(root+'/IndependentReports/List').flush({page:1,hasMore:false,items:[item]});
  for(const invalid of [{...definition,catalogGuid:id(99)},{...definition,guid:id(99)},
   {...definition,parameters:{contractVersion:1,parameters:[]}},
   {...definition,manifest:{contractVersion:1,datasets:[...definition.manifest.datasets,...definition.manifest.datasets]}},
   {...definition,executionAllowed:true}]){
   c.openSaved(item.guid);http.expectOne(root+'/IndependentReports/Definition').flush(invalid);
   expect(c.savedDefinition).toBeNull();expect(c.error).toContain('سازگار نیست');
  }
  c.openSaved(item.guid);http.expectOne(root+'/IndependentReports/Definition').flush(definition);
  expect(c.savedDefinition).toEqual(definition);
  c.openSaved(item.guid);const pending=http.expectOne(root+'/IndependentReports/Definition');
  fixture.componentRef.setInput('enabled',false);fixture.detectChanges(false);
  expect(pending.cancelled).toBeTrue();expect(c.savedDefinition).toBeNull();expect(c.savedItems).toEqual([]);
  fixture.componentRef.setInput('enabled',true);fixture.detectChanges(false);
  c.loadSaved();const list=http.expectOne(root+'/IndependentReports/List');c.cancel();expect(list.cancelled).toBeTrue();
  expect(c.savedListReady).toBeFalse();fixture.destroy();
 });
 it('reopens the just-saved identity directly without fetching inventory or running a preview',()=>{
  const {fixture,c,http}=setup();const definition=savedDefinition();
  c.savedReport={guid:definition.guid,name:definition.name,schemas:[],metadataVerified:true,executionAllowed:false};
  fixture.detectChanges(false);fixture.nativeElement.querySelector('.open-last-saved').click();
  http.expectOne(root+'/IndependentReports/Definition').flush(definition);
  expect(c.savedDefinition).toEqual(definition);http.expectNone(()=>true);fixture.destroy();
 });

 it('runs a saved report with shared runtime inputs and renders ordered separate dataset tables atomically',()=>{
  const {fixture,c,http}=setup();
  const definition=savedDefinition();
  const second={...definition.manifest.datasets[0],datasetGuid:id(12),label:'مجموعه دوم'};
  const binding={...definition.targets[0].target.binding,datasetGuid:second.datasetGuid};
  definition.manifest.datasets.push(second);
  definition.targets.push({datasetGuid:second.datasetGuid,target:{...definition.targets[0].target,binding}});
  definition.parameters.parameters[0].bindings.push(binding);
  c.savedReport={guid:definition.guid,name:definition.name,schemas:[],metadataVerified:true,executionAllowed:false};
  c.openSaved(definition.guid);http.expectOne(root+'/IndependentReports/Definition').flush(definition);
  c.datasets=[{datasetGuid:id(13),sourceKind:'query',designGuid:design,label:'پیش‌نویس جاری'}];c.draft=response(c);
  const originalDraft=c.draft;
  c.openPreview();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.canEdit).toBeFalse();expect(editor.canPreview).toBeTrue();
  expect(fixture.nativeElement.querySelector('.profile-save,.profile-validate,.parameter-card')).toBeNull();
  const p=editor.parameters[0];editor.remove(p);editor.newProfile();editor.save();expect(editor.parameters.length).toBe(1);
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'7');
  const columns=[{ordinal:1,label:'نتیجه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true},
   {ordinal:2,label:'عنوان',sqlType:231,sqlTypeName:'nvarchar',maxLength:100,precision:0,scale:0,nullable:true}];
  const result={guid:definition.guid,name:definition.name,metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800,datasets:[
   {datasetGuid:id(11),label:'مجموعه اول',columns,rows:[[null,''],['7','عنوان نمونه']],hasMore:true,previewLimit:100},
   {datasetGuid:id(12),label:'مجموعه دوم',columns:[columns[0]],rows:[],hasMore:false,previewLimit:100}
  ]};
  const run=()=>{editor.preview();const req=http.expectOne(root+'/IndependentReports/Preview');
   expect(req.request.body).toEqual({reportGuid:definition.guid,inputs:[{parameterId:p.id,value:{mode:'value',values:['7']}}]});return req;};
  for(const invalid of [{...result,datasets:[...result.datasets].reverse()},
   {...result,datasets:[{...result.datasets[0],rows:[[null]]},result.datasets[1]]},
   {...result,datasets:[{...result.datasets[0],rows:Array.from({length:101},()=>['7','عنوان'])},result.datasets[1]]},
   {...result,totalPreviewLimit:801}]){
   run().flush(invalid);expect(editor.independentResult).toBeNull();
  }
  run().flush(result);fixture.detectChanges(false);
  const tables=fixture.nativeElement.querySelectorAll('.independent-preview-dataset');
  expect(tables.length).toBe(2);expect(tables[0].textContent).toContain('مجموعه اول');
  expect(tables[0].textContent).toContain('NULL');expect(tables[0].textContent).toContain('متن خالی');
  expect(tables[0].textContent).toContain('ردیف‌های بیشتری');expect(tables[1].textContent).toContain('داده‌ای برای این مجموعه یافت نشد');
  editor.setRuntime(p,'8');expect(editor.independentResult).toBeNull();
  editor.setRuntime(p,'7');run().flush({}, {status:400,statusText:'Bad Request'});expect(editor.independentResult).toBeNull();
  expect(c.savedDefinition!.parameters.parameters[0].default?.values).toEqual(['12345']);
  editor.requestClose();fixture.detectChanges(false);expect(c.previewOpen).toBeFalse();expect(c.draft).toBe(originalDraft);
  http.expectNone(r=>r.url.includes('/ParameterProfiles')||r.url.includes('/Draft/')||r.url.includes('/Create'));fixture.destroy();
 });
 it('uses saved lookup options with ancestor-only runtime context and clears results on capability loss',()=>{
  const {fixture,c,http}=setup();
  for(const key of ['independentLookupsEnabled','queryOptionsEnabled','queryInputBindingsEnabled'])fixture.componentRef.setInput(key,true);
  const definition=savedDefinition(),parent=definition.parameters.parameters[0];
  const binding={...parent.bindings[0],sqlParameter:'@child'};
  const child:ParameterDefinition={...parent,id:id(22),key:'child',presentation:{...parent.presentation,label:'فرزند',control:'select',order:1},
   bindings:[binding],valueSource:'query',default:null,querySource:{queryGuid:query,revisionGuid:revision,valueOrdinal:1,type:'integer'},
   queryBindings:[{parentParameterId:parent.id,sqlParameter:'@parent'}]};
  const hiddenBinding={...parent.bindings[0],sqlParameter:'@hidden'};
  const hidden:ParameterDefinition={...parent,id:id(23),key:'hidden',presentation:{...parent.presentation,visibility:'hidden',label:'ثابت',order:2},bindings:[hiddenBinding]};
  definition.parameters.parameters.push(child,hidden);
  for(const b of [binding,hiddenBinding])definition.targets.push({datasetGuid:id(11),target:{...definition.targets[0].target,binding:b}});
  c.savedReport={guid:definition.guid,name:definition.name,schemas:[],metadataVerified:true,executionAllowed:false};
  c.openSaved(definition.guid);http.expectOne(root+'/IndependentReports/Definition').flush(definition);
  c.openPreview();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  const [p,q,h]=editor.parameters;
  expect(editor.canPreview).toBeFalse();editor.setRuntimeMode(h,'value');expect(editor.inputs[h.id]).toBeUndefined();
  editor.setRuntimeMode(p,'value');editor.setRuntime(p,'7');
  editor.setLookupSearch(q,' عنوان ');editor.loadOptions(q,2);
  const req=http.expectOne(root+'/IndependentReports/Options');
  expect(req.request.body).toEqual({reportGuid:definition.guid,parameterId:q.id,page:2,search:'عنوان',inputs:[{parameterId:p.id,value:{mode:'value',values:['7']}}]});
  req.flush({page:2,hasMore:false,options:[{value:'5',label:'ناحیه'}]});
  editor.setRuntimeMode(q,'value');editor.setRuntime(q,'5');expect(editor.canPreview).toBeTrue();
  editor.preview();const preview=http.expectOne(root+'/IndependentReports/Preview');
  expect(preview.request.body.inputs).toEqual([{parameterId:p.id,value:{mode:'value',values:['7']}},{parameterId:q.id,value:{mode:'value',values:['5']}}]);
  fixture.componentRef.setInput('queryInputBindingsEnabled',false);fixture.detectChanges(false);
  fixture.componentRef.setInput('queryInputBindingsEnabled',true);fixture.detectChanges(false);
  preview.flush({guid:definition.guid,name:definition.name,metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800,datasets:[
   {datasetGuid:id(11),label:'مجموعه اول',columns:[{ordinal:1,label:'نتیجه',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:false}],rows:[['5']],hasMore:false,previewLimit:100}
  ]});
  expect(editor.independentResult).toBeNull();expect(editor.currentOptions(q)).toEqual([]);expect(editor.inputs).toEqual({});
  expect(q.queryBindings).toEqual(child.queryBindings);expect(editor.canPreview).toBeFalse();
  editor.loadOptions(q);const pending=http.expectOne(root+'/IndependentReports/Options');
  fixture.componentRef.setInput('enabled',false);fixture.detectChanges(false);
  expect(pending.cancelled).toBeTrue();expect(c.previewOpen).toBeFalse();expect(c.savedDefinition).toBeNull();
  http.expectNone(r=>r.url.includes('/ParameterProfiles')||r.url.includes('/Draft/'));fixture.destroy();
 });
 it('previews a saved definition without input parameters and cancels an in-flight preview',()=>{
  const {fixture,c,http}=setup();const definition=savedDefinition();
  definition.targets=[];definition.parameters.parameters=[];
  c.savedReport={guid:definition.guid,name:definition.name,schemas:[],metadataVerified:true,executionAllowed:false};
  c.openSaved(definition.guid);http.expectOne(root+'/IndependentReports/Definition').flush(definition);
  c.openPreview();fixture.detectChanges(false);
  const editor=fixture.debugElement.query(By.directive(ParameterDesignerComponent)).componentInstance as ParameterDesignerComponent;
  expect(editor.canPreview).toBeTrue();editor.preview();const request=http.expectOne(root+'/IndependentReports/Preview');
  expect(request.request.body).toEqual({reportGuid:definition.guid,inputs:[]});editor.cancel();
  expect(request.cancelled).toBeTrue();expect(editor.independentResult).toBeNull();
  fixture.destroy();
 });
});

describe('RPT-57A separate query report workspace',()=>{
 const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer';
 beforeEach(()=>TestBed.configureTestingModule({imports:[QueryReportsComponent,IndependentDraftWorkspaceComponent],
  providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base}]}));
 it('loads catalogs only after query author permission is granted and starts a single pinned query',()=>{
  const fixture=TestBed.createComponent(QueryReportsComponent),http=TestBed.inject(HttpTestingController),c=fixture.componentInstance;
  fixture.componentRef.setInput('reportGuid',null);fixture.detectChanges(false);
  http.expectOne(root+'/CustomQueries/Access').flush({canAuthor:true,executionAllowed:false,canPreview:true,canDesign:true,canUseIndependentReports:true});
  const catalog='00000000-0000-0000-0000-000000000001',design='00000000-0000-0000-0000-000000000002',revision='00000000-0000-0000-0000-000000000003';
  http.expectOne(root+'/Catalogs').flush([{guid:catalog,name:'پرسنل'}]);
  fixture.detectChanges(false);expect(c.canStart).toBeTrue();
  c.openEditor();c.startReport({catalogGuid:'wrong',designGuid:design,revisionGuid:revision,name:'تردد',sampleValues:{}});expect(c.start).toBeNull();
  c.startReport({catalogGuid:catalog,designGuid:design,revisionGuid:revision,name:'تردد',sampleValues:{}});
  expect(c.start?.designGuid).toBe(design);expect(c.editorOpen).toBeFalse();
  const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
  c.reportSaved({guid:design,name:'تردد',schemas:[],metadataVerified:true,executionAllowed:false});
  expect(navigate).toHaveBeenCalledOnceWith(['/Report/Reports'],{queryParams:{kind:'query',report:design}});
  fixture.destroy();http.verify();
 });
 it('denies composition and multiple datasets in the new single-query workflow',()=>{
  const fixture=TestBed.createComponent(IndependentDraftWorkspaceComponent),c=fixture.componentInstance;
  c.enabled=true;c.queryEnabled=true;c.compositionEnabled=true;c.singleQuery=true;
  c.catalogGuid='00000000-0000-0000-0000-000000000001';
  expect(c.kindOptions.map(k=>k.value)).toEqual(['query']);
  c.changeKind('table');expect(c.kind).toBe('query');
  c.changeKind('composition');expect(c.kind).toBe('query');
  c.datasets=[{datasetGuid:'00000000-0000-0000-0000-000000000002',designGuid:'00000000-0000-0000-0000-000000000003',sourceKind:'query',label:'تردد'}];
  expect(c.canCapture).toBeTrue();expect(c.canAdd).toBeFalse();
  c.datasets.push({...c.datasets[0],datasetGuid:'00000000-0000-0000-0000-000000000004',label:'دوم'});
  expect(c.canCapture).toBeFalse();fixture.destroy();
 });
});
