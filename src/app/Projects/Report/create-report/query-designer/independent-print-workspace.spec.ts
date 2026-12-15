/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {DomSanitizer} from '@angular/platform-browser';
import {of,throwError} from 'rxjs';
import {IndependentPrintWorkspaceComponent} from './independent-print-workspace.component';
import {IndependentReportService,IndependentReportPreview} from './independent-report.service';
import {IndependentLayoutState} from './independent-layout';
import {defaultPrintSettings,freezePrintSettings} from './independent-print-settings';

describe('RPT-36E print designer',()=>{
 const reportGuid='ea072bd7-9fc8-46ae-bbef-a6df7290898a',revision='8cdb21e1-138f-484d-b889-033c71df5311',
  nextRevision='8cdb21e1-138f-484d-b889-033c71df5312';
 const preview:IndependentReportPreview={guid:reportGuid,name:'گزارش',datasets:[],metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800};
 const state:IndependentLayoutState={reportGuid,revisionGuid:revision,document:{contractVersion:1,tables:[]}};
 let api:jasmine.SpyObj<IndependentReportService>;
 beforeEach(()=>{
  api=jasmine.createSpyObj('api',['layoutOpen','printFonts','printSave','printFontPreview','printPdfPreview']);
  api.layoutOpen.and.returnValue(of(state));api.printFonts.and.returnValue(of({fonts:[]}));
  TestBed.configureTestingModule({imports:[IndependentPrintWorkspaceComponent],providers:[
   provideHttpClient(),provideNoopAnimations(),{provide:IndependentReportService,useValue:api}]});
 });
 const settle=async()=>{await Promise.resolve();await Promise.resolve();};
 async function component(){
  const c=new IndependentPrintWorkspaceComponent(api,TestBed.inject(DomSanitizer));c.preview=preview;c.ngOnInit();await settle();return c;
 }
 it('validates physical paper dimensions and preserves explicit legacy defaults',()=>{
  const d=defaultPrintSettings();
  expect(freezePrintSettings(null)).toBeNull();
  expect(freezePrintSettings(d)).toEqual(d);
  expect(()=>freezePrintSettings({...d,paper:'A5',margins:{topMm:100,rightMm:100,bottomMm:100,leftMm:100}})).toThrow();
  expect(()=>freezePrintSettings({...d,paper:'custom',customWidthMm:49,customHeightMm:150})).toThrow();
 });
 it('renders Persian workspace and does not save unchanged defaults',async()=>{
  const fixture=TestBed.createComponent(IndependentPrintWorkspaceComponent);
  fixture.componentRef.setInput('preview',preview);fixture.componentRef.setInput('inputs',[]);
  fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  expect(host.textContent).toContain('طراحی چاپ');
  expect(host.querySelector<HTMLButtonElement>('.print-save')?.disabled).toBeTrue();
  expect(host.querySelector<HTMLButtonElement>('.print-generate')?.disabled).toBeFalse();
  fixture.destroy();
 });
 it('retains draft after failed save and reconciles exact server revision',async()=>{
  const c=await component();c.paper('A5');c.orientation('portrait');
  const draft=c.draft!;
  api.printSave.and.returnValue(throwError(()=>new Error('failed')));
  c.save();expect(c.uncertain).toBeTrue();expect(c.draft).toEqual(draft);
  expect(api.printSave).toHaveBeenCalledOnceWith(reportGuid,revision,draft,[]);
  api.layoutOpen.and.returnValue(of({...state,revisionGuid:nextRevision,document:{contractVersion:1,tables:[],printSettings:draft}}));
  c.reload();await settle();expect(c.uncertain).toBeFalse();expect(c.dirty).toBeFalse();
  expect(c.baseline?.revisionGuid).toBe(nextRevision);
  c.reset();expect(c.draft).toBeNull();expect(c.dirty).toBeTrue();c.ngOnDestroy();
 });
 it('rejects stale PDF and revokes local object URL when settings change',async()=>{
  const c=await component();
  api.printPdfPreview.and.returnValue(of({reportGuid,revisionGuid:nextRevision,pdfBase64:'JVBERi0=',sampleOnly:true}));
  c.generate();await settle();expect(c.pdfUrl).toBeNull();expect(c.error).toBeTruthy();
  api.printPdfPreview.and.returnValue(of({reportGuid,revisionGuid:revision,pdfBase64:'JVBERi0=',sampleOnly:true}));
  const revoke=spyOn(URL,'revokeObjectURL').and.callThrough();
  c.generate();await settle();const url=c.pdfUrl;expect(url).toMatch(/^blob:/);
  c.paper('A5');expect(c.pdfUrl).toBeNull();expect(revoke).toHaveBeenCalledWith(url!);c.ngOnDestroy();
 });
});
