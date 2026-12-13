/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {RuntimeFilterPanelComponent} from './runtime-filter-panel.component';
import {RuntimeValue} from './report-filter.service';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {filterPayload,validRuntime,RuntimeFilterDto,ReportFilterService,effectiveFilterType,validTransformedRules,allowedOperators,allowedControls,FilterDocument,FilterField} from './report-filter.service';
import {ReportExportService} from '../export/report-export.service';
import {ReportPreviewService} from '../report-viewer/report-preview.service';
import {ReportChartService} from '../charts/report-chart.service';
import {newTransformation} from '../output-design/field-expression';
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

describe('RPT-24 filter transformations',()=>{
 const field:FilterField={guid:'birth',label:'تاریخ تولد',source:'پرسنل',type:'text'};
 const steps=[newTransformation('left'),newTransformation('toInteger')];
 const document:FilterDocument={root:{guid:'root',kind:'group',logic:'and',fieldGuid:null,operator:null,values:null,children:[{guid:'rule',kind:'rule',logic:null,fieldGuid:'birth',operator:'gte',values:['1373'],children:null,transformations:steps}]},filters:[{guid:'year',fieldGuid:'birth',label:'سال',control:'multi',operator:'in',options:[],lookupLabelFieldGuid:'birth',transformations:steps}]};
 it('uses the transformed type for fixed operators and runtime controls but preserves legacy field types',()=>{
  expect(effectiveFilterType('guid',undefined)).toBe('guid');
  expect(effectiveFilterType('boolean',null)).toBe('boolean');
  expect(effectiveFilterType('text',steps)).toBe('number');
  expect(allowedOperators('number').some(o=>o.value==='gte')).toBeTrue();
  expect(allowedControls('number').some(c=>c.value==='range')).toBeTrue();
  expect(validTransformedRules(document.root,[field])).toBeTrue();
  const copy=structuredClone(document.root);copy.children![0].operator='contains';
  expect(validTransformedRules(copy,[field])).toBeFalse();
  expect(validTransformedRules(document.root,[])).toBeFalse();
 });
 it('round-trips saved transformation definitions and sends only values at runtime',async()=>{
  const base='http://127.0.0.1:1006';TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(ReportFilterService),url=base+'/Report/Report/Designer/Filters';
  const save=firstValueFrom(api.save('report','old',document));
  const req=http.expectOne(url);expect(req.request.body.document).toEqual(document);
  const response={revision:'new',document,fields:[field]};req.flush(response);await save;
  const load=firstValueFrom(api.design('report'));http.expectOne(url+'/report').flush(response);
  expect((await load).document.filters[0].transformations).toEqual(steps);
  expect(filterPayload([{definition:document.filters[0],fieldType:'number'}],{year:['1373']})).toEqual([{filterGuid:'year',values:['1373']}]);
  http.verify();
 });
});

describe('RPT-29 baseline filter contract',()=>{
 it('preserves identical manual zero and date range values across all report outputs',async()=>{
  const base='http://127.0.0.1:1006';
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController);
  const defs:RuntimeFilterDto[]=[
   {definition:{guid:'status',fieldGuid:'s',label:'وضعیت',control:'select',operator:'eq',options:[{value:'0',label:'فعال'}]},fieldType:'number'},
   {definition:{guid:'date',fieldGuid:'d',label:'بازه',control:'range',operator:'between',options:[]},fieldType:'date'}
  ];
  const draft={status:['0'],date:['2026-12-01','2026-12-02']};
  expect(validRuntime(defs,draft)).toBeTrue();
  const filters=filterPayload(defs,draft);
  expect(filters).toEqual([{filterGuid:'status',values:['0']},{filterGuid:'date',values:['2026-12-01','2026-12-02']}]);
  const preview=firstValueFrom(TestBed.inject(ReportPreviewService).read('r',1,25,filters));
  const charts=firstValueFrom(TestBed.inject(ReportChartService).read('r','c',filters));
  const api=TestBed.inject(ReportExportService);
  const xlsx=firstValueFrom(api.file('r','xlsx',filters));
  const csv=firstValueFrom(api.file('r','csv',filters));
  const pdf=firstValueFrom(api.pdf('r',filters));
  const root=base+'/Report/Report';
  const p=http.expectOne(root+'/Preview/r');expect(p.request.body).toEqual({pageNumber:1,pageSize:25,filters});
  p.flush({columns:[],data:[],totalCount:0,pageNumber:1,pageSize:25,totalPages:0});
  const c=http.expectOne(root+'/Charts/r');expect(c.request.body).toEqual({chartGuid:'c',filters});c.flush([]);
  for(const format of ['xlsx','csv']){
   const req=http.expectOne(root+'/Export/r/'+format);expect(req.request.body).toEqual({filters});
   expect(req.request.responseType).toBe('blob');req.flush(new Blob(['fixture']));
  }
  const doc=http.expectOne(root+'/ExportPdfData/r');expect(doc.request.body).toEqual({filters});
  doc.flush({title:'گزارش',headers:[],rows:[]});
  await Promise.all([preview,charts,xlsx,csv,pdf]);http.verify();
 });
});

describe('RPT-29B real browser runtime filter panel',()=>{
 it('renders Persian options, retries a failed request and applies or clears a manual zero',async()=>{
  const base='http://127.0.0.1:1006';
  TestBed.configureTestingModule({imports:[RuntimeFilterPanelComponent],providers:[provideHttpClient(),provideHttpClientTesting(),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController);
  const fixture=TestBed.createComponent(RuntimeFilterPanelComponent);
  const emitted:RuntimeValue[][]=[];
  fixture.componentInstance.applied.subscribe(value=>emitted.push(value));
  fixture.componentRef.setInput('reportId','r');
  fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  const url=base+'/Report/Report/Filters/r';
  expect(host.textContent).toContain('دریافت فیلترها');
  http.expectOne(url).flush({}, {status:500,statusText:'Fixture error'});
  fixture.detectChanges();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('ناموفق');
  const click=(label:string)=>{
   const button=Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent?.includes(label));
   expect(button).toBeDefined();button!.click();fixture.detectChanges();
  };
  click('بازخوانی');
  const defs:RuntimeFilterDto[]=[{definition:{guid:'status',fieldGuid:'s',label:'وضعیت',control:'multi',operator:'in',options:[{value:'0',label:'فعال'},{value:'1',label:'غیرفعال'}]},fieldType:'number'}];
  http.expectOne(url).flush(defs);
  fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
  expect(host.querySelector('[dir="rtl"]')).not.toBeNull();
  const checks=host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  expect(checks.length).toBe(2);
  checks[0].click();fixture.detectChanges();
  click('اعمال فیلترها');
  expect(emitted).toEqual([[{filterGuid:'status',values:['0']}]]);
  click('پاک کردن');
  expect(emitted).toEqual([[{filterGuid:'status',values:['0']}],[]]);
  expect(checks[0].checked).toBeFalse();
  fixture.destroy();http.verify();
 });
});
