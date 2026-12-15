/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController,provideHttpClientTesting} from '@angular/common/http/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {Report_BASE_URL} from '../../../Services/Report-client';
import {CustomPrintFontService,ManagedFont,FontUpload,managedCatalog,uploadValid} from './custom-print-font.service';
import {CustomPrintFontsComponent} from './custom-print-fonts.component';
import {of,throwError} from 'rxjs';

const font:ManagedFont={reference:{familyId:'custom-'+'1'.repeat(32),versionId:'a'.repeat(64)},
 displayName:'فونت نمونه',licenseDeclaration:'Licensed',regularFormat:'ttf',regularSha256:'b'.repeat(64),
 hasBold:false,boldFormat:null,boldSha256:null};
const upload:FontUpload={displayName:font.displayName,licenseDeclaration:font.licenseDeclaration,
 confirmsEmbeddingRights:true,regular:new File(['fixture'],'regular.ttf'),bold:null};

describe('RPT-36E font management transport',()=>{
 let service:CustomPrintFontService;let http:HttpTestingController;
 beforeEach(()=>{
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:'http://localhost:1234/'}]});
  service=TestBed.inject(CustomPrintFontService);http=TestBed.inject(HttpTestingController);
 });
 afterEach(()=>http.verify());
 it('lists and posts only the exact management multipart contract',()=>{
  service.list().subscribe();
  const url='http://localhost:1234/Report/CustomPrintFonts';
  http.expectOne({method:'GET',url:url+'/List'}).flush({fonts:[font]});
  service.upload(upload,null).subscribe();
  const r=http.expectOne({method:'POST',url:url+'/Create'});
  expect(r.request.body instanceof FormData).toBeTrue();
  expect(r.request.headers.has('Content-Type')).toBeFalse();
  const body=r.request.body as FormData;
  const keys:string[]=[];body.forEach((_,key)=>keys.push(key));
  expect(keys.sort()).toEqual(['confirmsEmbeddingRights','displayName','licenseDeclaration','regular']);
  expect(body.get('confirmsEmbeddingRights')).toBe('true');r.flush(font);
  service.upload({...upload,bold:new File(['bold'],'bold.otf')},font.reference).subscribe();
  const version=http.expectOne({method:'POST',url:url+'/'+font.reference.familyId+'/'+font.reference.versionId+'/Versions'});
  expect((version.request.body as FormData).has('bold')).toBeTrue();version.flush(font);
 });
 it('requires explicit rights and rejects invalid extensions and duplicate catalog versions',()=>{
  expect(uploadValid(upload)).toBeTrue();
  expect(()=>service.upload({...upload,confirmsEmbeddingRights:false},null)).toThrow();
  expect(()=>service.upload({...upload,regular:new File(['x'],'wrong.txt')},null)).toThrow();
  expect(()=>managedCatalog({fonts:[font,font]})).toThrow();
 });
});

describe('RPT-36E font management workspace',()=>{
 let api:jasmine.SpyObj<CustomPrintFontService>;
 beforeEach(()=>{
  api=jasmine.createSpyObj('api',['list','upload']);
  api.list.and.returnValue(of({fonts:[font]}));
  TestBed.configureTestingModule({imports:[CustomPrintFontsComponent],providers:[
   provideNoopAnimations(),{provide:CustomPrintFontService,useValue:api}]});
 });
 const input=()=>document.createElement('input');
 it('starts a new immutable version and retains form on an uncertain submission',()=>{
  const c=new CustomPrintFontsComponent(api);c.ngOnInit();
  const regular=input(),bold=input();
  c.startVersion(font,regular,bold);
  expect(c.previous?.reference).toEqual(font.reference);
  expect(c.confirmsEmbeddingRights).toBeFalse();
  c.regular=upload.regular;c.confirmsEmbeddingRights=true;
  api.upload.and.returnValue(throwError(()=>new Error('lost response')));
  c.submit(regular,bold);expect(c.uncertain).toBeTrue();expect(c.regular).toBe(upload.regular);
  expect(c.canUpload).toBeFalse();
  c.reload();expect(c.uncertain).toBeTrue();expect(c.canUpload).toBeFalse();
  c.newFamily(regular,bold);expect(c.uncertain).toBeFalse();expect(c.regular).toBeNull();
  expect(api.upload).toHaveBeenCalledTimes(1);c.ngOnDestroy();
 });
 it('keeps form disabled when server catalog is unavailable',()=>{
  api.list.and.returnValue(throwError(()=>new Error('disabled')));
  const c=new CustomPrintFontsComponent(api);c.ngOnInit();
  expect(c.available).toBeFalse();expect(c.canUpload).toBeFalse();c.ngOnDestroy();
 });
 it('renders Persian management workspace and allows no submission until valid input',()=>{
  const fixture=TestBed.createComponent(CustomPrintFontsComponent);fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  expect(host.textContent).toContain('مدیریت فونت‌های اختصاصی');
  expect(host.textContent).toContain(font.displayName);
  expect(fixture.componentInstance.canUpload).toBeFalse();fixture.destroy();
 });
});
