/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient,withInterceptors,HttpInterceptorFn} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ReportViewerComponent} from './report-viewer.component';
import {ReportChartService} from '../charts/report-chart.service';
import {ReportExportService} from '../export/report-export.service';
import {ReportFilterService} from '../filters/report-filter.service';
import {liveFixture} from './rpt29-live-fixture';

describe('RPT-29 live Angular / HTTP / SQL Server',()=>{
 it('uses the rendered filter and reads actual scoped report results and exports',async()=>{
  const {baseUrl,reportId,filterId,lookupId,chartId}=liveFixture;
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(baseUrl)||![reportId,filterId,lookupId,chartId].every(v=>/^[0-9a-f-]{36}$/i.test(v)))
   throw new Error('Missing or invalid loopback fixture metadata. Run scripts/run-rpt29-live.sh.');
  const auth:HttpInterceptorFn=(req,next)=>next(req.url.startsWith(baseUrl+'/')
   ?req.clone({setHeaders:{Authorization:'Bearer report-local-demo:demo-admin',UserRole:'101'}}):req);
  TestBed.configureTestingModule({imports:[ReportViewerComponent],providers:[
   provideHttpClient(withInterceptors([auth])),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:baseUrl}]});
  const fixture=TestBed.createComponent(ReportViewerComponent),host=fixture.nativeElement as HTMLElement;
  fixture.componentRef.setInput('showCharts',false);
  fixture.componentRef.setInput('reportId',reportId);
  async function until(predicate:()=>boolean,description:string){
   const deadline=performance.now()+20000;
   do {
    fixture.detectChanges();
    if(predicate())return;
    if(fixture.componentInstance.error)throw new Error(fixture.componentInstance.error);
    await new Promise<void>(resolve=>setTimeout(resolve,30));
   }while(performance.now()<deadline);
   throw new Error('Timed out: '+description);
  }
  const rows=()=>Array.from(host.querySelectorAll('tbody tr bdi')).map(e=>e.textContent?.trim()??'').sort();
  const button=(label:string)=>{
   const found=Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent?.trim()===label);
   if(!found)throw new Error('Missing button: '+label);return found;
  };
  try{
   fixture.detectChanges();
   await until(()=>rows().length===2&&!!host.querySelector('app-runtime-filter-panel app-dropdown [role="combobox"]'),'initial scoped results and controls');
   expect(rows()).toEqual(['11','12']);
   expect(host.querySelector('thead')?.textContent).toContain('شناسه');
   expect(host.querySelector('table')?.textContent).not.toContain('Rpt29Rows');
   const start=performance.now();
   (host.querySelector('app-runtime-filter-panel app-dropdown [role="combobox"]') as HTMLElement).click();
   const option=()=>Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(el=>el.textContent?.trim()==='فعال');
   await until(()=>!!option(),'manual options');
   option()!.click();fixture.detectChanges();
   button('اعمال فیلترها').click();
   await until(()=>rows().length===1&&!fixture.componentInstance.loading,'filtered row');
   expect(rows()).toEqual(['11']);
   expect(fixture.componentInstance.appliedFilters).toEqual([{filterGuid:filterId,values:['0']}]);
   console.info('RPT29_BROWSER_FILTER_MS='+Math.round(performance.now()-start)+'; interactions=3 (open/select/apply)');
   const filters=fixture.componentInstance.appliedFilters;
   const lookup=await firstValueFrom(TestBed.inject(ReportFilterService).lookup(reportId,lookupId,'',1));
   expect(lookup.options.map(o=>o.value).sort()).toEqual(['0','1']);
   const chart=await firstValueFrom(TestBed.inject(ReportChartService).read(reportId,chartId,filters));
   expect(chart.length).toBe(1);expect(chart[0].error).toBeNull();expect(chart[0].series[0].values).toEqual([11]);
   const exports=TestBed.inject(ReportExportService);
   const csv=await firstValueFrom(exports.file(reportId,'csv',filters));
   const text=await csv.body!.text();expect(text).toContain('11');expect(text).not.toContain('91');expect(text).not.toContain('92');
   const xlsx=await firstValueFrom(exports.file(reportId,'xlsx',filters));
   expect(Array.from(new Uint8Array(await xlsx.body!.slice(0,2).arrayBuffer()))).toEqual([80,75]);
   const pdf=await firstValueFrom(exports.pdf(reportId,filters));
   expect(pdf.rows).toEqual([['11']]);
   button('پاک کردن').click();
   await until(()=>rows().length===2&&!fixture.componentInstance.loading,'reset results');
   expect(rows()).toEqual(['11','12']);expect(fixture.componentInstance.appliedFilters).toEqual([]);
  }finally{fixture.destroy();}
 },60000);
});
