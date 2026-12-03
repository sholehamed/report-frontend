/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {DesignerSourcesService} from './designer-sources.service';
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
