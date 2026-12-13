/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {DesignerSourcesService} from './designer-sources.service';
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
