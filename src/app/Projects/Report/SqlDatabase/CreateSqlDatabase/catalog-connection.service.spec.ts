import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { Report_BASE_URL } from '../../../../Services/Report-client';
import { CatalogConnectionService, CatalogConnectionInput, CatalogConnectionSettings } from './catalog-connection.service';
import { CatalogConnectionComponent } from './catalog-connection.component';

describe('Catalog connection administration',()=>{
    const root='http://report.test/Report/SqlDatabase/CustomConnection';
    const id='00000000-0000-0000-0000-000000000046';
    const settings:CatalogConnectionSettings={catalogGuid:id,databaseName:'Sample',mode:'stored',
        server:'sql.example',port:1433,username:'reader',trustServerCertificate:false,version:'v1'};
    const input:CatalogConnectionInput={server:'sql.example',port:1433,username:'reader',
        password:'new-password',trustServerCertificate:false,expectedVersion:'v1'};
    beforeEach(()=>TestBed.configureTestingModule({providers:[
        provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:'http://report.test/'}
    ]}));
    afterEach(()=>TestBed.inject(HttpTestingController).verify());

    it('uses separate protected endpoints with credentials only on write and test',()=>{
        const api=TestBed.inject(CatalogConnectionService),http=TestBed.inject(HttpTestingController);
        api.access().subscribe(a=>expect(a.canManage).toBeTrue());
        const access=http.expectOne(root+'/Access');expect(access.request.method).toBe('GET');
        access.flush({enabled:true,canManage:true,developmentTrustAllowed:false});
        api.read(id).subscribe(s=>expect(s).toEqual(settings));
        const get=http.expectOne(root+'/'+id);expect(get.request.method).toBe('GET');expect(get.request.body).toBeNull();get.flush(settings);
        api.test(id,input).subscribe(r=>expect(r.success).toBeTrue());
        const test=http.expectOne(root+'/'+id+'/Test');expect(test.request.method).toBe('POST');expect(test.request.body).toEqual(input);test.flush({success:true});
        api.save(id,input).subscribe(s=>{expect(s).toEqual(settings);expect(JSON.stringify(s)).not.toContain(input.password!);});
        const save=http.expectOne(root+'/'+id);expect(save.request.method).toBe('PUT');expect(save.request.body).toEqual(input);save.flush(settings);
    });

    it('requires a new password if source settings change, and clears it after saving',()=>{
        const api=jasmine.createSpyObj<CatalogConnectionService>('CatalogConnectionService',['test','save']);
        api.test.and.returnValue(of({success:true}));
        api.save.and.returnValue(of({...settings,server:'other.example',version:'v2'}));
        const component=new CatalogConnectionComponent(api);
        component.catalogGuid=id;component.settings=settings;component.server=settings.server!;
        component.port=settings.port;component.username=settings.username!;
        expect(component.valid).toBeTrue();
        component.server='other.example';
        expect(component.valid).toBeFalse();
        component.password=input.password!;
        expect(component.valid).toBeTrue();
        component.test();
        expect(api.test).toHaveBeenCalledWith(id,{...input,server:'other.example'});
        expect(api.save).not.toHaveBeenCalled();
        component.save();
        expect(api.save).toHaveBeenCalledWith(id,{...input,server:'other.example'});
        expect(component.password).toBe('');expect(component.settings?.version).toBe('v2');
        component.ngOnDestroy();
    });

    it('sends local and named instance addresses without requiring a manual port',()=>{
        const api=jasmine.createSpyObj<CatalogConnectionService>('CatalogConnectionService',['test','save']);
        api.test.and.returnValue(of({success:true}));
        const component=new CatalogConnectionComponent(api);
        component.catalogGuid=id;component.settings=settings;component.username='reader';component.password='new-password';
        component.port=null;
        for(const server of ['.','(local)','.\\SQLEXPRESS']){
            component.server=server;
            expect(component.usesInstanceAddress).toBeTrue();
            expect(component.valid).toBeTrue();
            component.test();
            expect(api.test).toHaveBeenCalledWith(id,{...input,server});
        }
        component.server='sql.example';
        expect(component.usesInstanceAddress).toBeFalse();expect(component.valid).toBeFalse();
        component.ngOnDestroy();
    });

    it('distinguishes a successful SQL login with excessive permissions from a network failure',()=>{
        const api=jasmine.createSpyObj<CatalogConnectionService>('CatalogConnectionService',['test','save']);
        const detail='اتصال به SQL برقرار شد، اما حساب SQL دسترسی گسترده دارد. برای اجرای گزارش از حساب محدود با مجوز SELECT روی جدول‌های مجاز استفاده کنید.';
        api.test.and.returnValue(throwError(()=>({error:{detail}})));
        api.save.and.returnValue(throwError(()=>({error:{message:detail}})));
        const component=new CatalogConnectionComponent(api);
        component.catalogGuid=id;component.settings=settings;component.server='.';component.username='sa';component.password='new-password';
        component.test();expect(component.error).toBe(detail);expect(component.notice).toBe('');
        component.save();expect(component.error).toBe(detail);expect(component.notice).toBe('');
        component.ngOnDestroy();
    });
});
