/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient,withInterceptors,HttpInterceptorFn} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ReportViewerComponent} from './report-viewer.component';
import {ReportPrintDesignerComponent} from '../export/report-print-designer.component';
import {ReportPreviewService} from './report-preview.service';
import type {RuntimeValue} from '../filters/report-filter.service';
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

// Read the actual native workbook generated by the API, not a reconstructed preview.
// The central directory supplies lengths even when ZipArchive uses data descriptors.
async function readWorkbookXml(blob:Blob,path:string):Promise<Document>{
 const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer);
 let end=bytes.length-22;
 const min=Math.max(0,bytes.length-65557);
 while(end>=min&&view.getUint32(end,true)!==0x06054b50)end--;
 if(end<min)throw new Error('Missing XLSX directory');
 let pos=view.getUint32(end+16,true);
 const count=view.getUint16(end+10,true);
 for(let i=0;i<count;i++){
  if(view.getUint32(pos,true)!==0x02014b50)throw new Error('Invalid XLSX directory');
  const nameLength=view.getUint16(pos+28,true),extraLength=view.getUint16(pos+30,true),commentLength=view.getUint16(pos+32,true);
  const name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+nameLength));
  if(name===path){
   const method=view.getUint16(pos+10,true),size=view.getUint32(pos+20,true),local=view.getUint32(pos+42,true);
   if(view.getUint32(local,true)!==0x04034b50)throw new Error('Invalid XLSX part');
   const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
   const part=new Blob([bytes.buffer.slice(start,start+size)]);
   const xml=method===0?await part.text():method===8
    ?await new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
    :(()=>{throw new Error('Unsupported XLSX compression');})();
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   if(doc.querySelector('parsererror'))throw new Error('Invalid XLSX XML');
   return doc;
  }
  pos+=46+nameLength+extraLength+commentLength;
 }
 throw new Error('Missing XLSX part: '+path);
}

describe('RPT-57H live report output designer / actual PDF and Excel',()=>{
 for(const pivot of [false,true]){
  it('persists, reloads, downloads and resets the '+(pivot?'saved Pivot':'ordinary')+' template',async()=>{
   const {baseUrl,reportId,pivotReportId,filterId}=liveFixture;
   const id=pivot?pivotReportId:reportId;
   if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(baseUrl)||!/^[0-9a-f-]{36}$/i.test(id)||pivotReportId===reportId)
    throw new Error('Missing isolated output designer fixture; use scripts/run-rpt29-live.sh.');
   const auth:HttpInterceptorFn=(req,next)=>next(req.url.startsWith(baseUrl+'/')
    ?req.clone({setHeaders:{Authorization:'Bearer report-local-demo:demo-admin',UserRole:'101'}}):req);
   TestBed.configureTestingModule({imports:[ReportPrintDesignerComponent],providers:[
    provideHttpClient(withInterceptors([auth])),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:baseUrl}]});
   const fixture=TestBed.createComponent(ReportPrintDesignerComponent),host=fixture.nativeElement as HTMLElement,c=fixture.componentInstance;
   const exports=TestBed.inject(ReportExportService),preview=TestBed.inject(ReportPreviewService);
   const filters:RuntimeValue[]=pivot?[]:[{filterGuid:filterId,values:['0']}];
   const pdfTitle=pivot?'چاپ جدول متقاطع':'چاپ گزارش عادی',excelTitle=pivot?'اکسل جدول متقاطع':'اکسل گزارش عادی';
   fixture.componentRef.setInput('reportGuid',id);fixture.componentRef.setInput('reportName','گزارش آزمایش');fixture.componentRef.setInput('filters',filters);
   const button=(label:string)=>{
    const found=Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.textContent?.trim()===label);
    if(!found)throw new Error('Missing button: '+label);return found;
   };
   const input=(label:string)=>{
    const found=Array.from(host.querySelectorAll<HTMLLabelElement>('label')).find(b=>b.textContent?.trim().startsWith(label))?.querySelector<HTMLInputElement>('input');
    if(!found)throw new Error('Missing control: '+label);return found;
   };
   const edit=(label:string,value:string)=>{const el=input(label);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));fixture.detectChanges();};
   const click=(label:string)=>{const b=button(label);if(b.disabled)throw new Error('Disabled button: '+label);b.click();fixture.detectChanges();};
   async function until(predicate:()=>boolean,description:string){
    const deadline=performance.now()+25000;
    do{
     fixture.detectChanges();
     if(c.error||c.previewError||c.excelError)throw new Error(c.error||c.previewError||c.excelError);
     if(predicate())return;
     await new Promise<void>(resolve=>setTimeout(resolve,30));
    }while(performance.now()<deadline);
    throw new Error('Timed out: '+description);
   }
   const downloads:string[]=[];
   spyOn(HTMLAnchorElement.prototype,'click').and.callFake(function(this:HTMLAnchorElement){downloads.push(this.download);});
   const urls=spyOn(URL,'createObjectURL').and.callThrough();
   const draw=spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callThrough();
   const blobs=()=>urls.calls.allArgs().map(args=>args[0]).filter((b):b is Blob=>b instanceof Blob);
   try{
    fixture.detectChanges();
    await until(()=>!!c.revision&&!c.loading,'initial settings');
    expect(c.baseline).toBeNull();
    const oldPreview=await firstValueFrom(preview.read(id,1,1,filters,true));
    expect(!!oldPreview.savedPivot).toBe(pivot);
    const firstRevision=c.revision;
    edit('عنوان چاپ',pdfTitle);edit('متن سربرگ','سربرگ آزمون');edit('متن پابرگ','پابرگ آزمون');
    input('جانمایی آزاد سربرگ و پابرگ').click();fixture.detectChanges();
    await until(()=>!!c.draft.elementPlacement,'free placement enabled');
    await fixture.whenStable();fixture.detectChanges();
    edit('عرض (٪)','65');edit('از چپ (٪)','30');
    expect(c.draft.elementPlacement!.blocks.find(b=>b.kind==='title')!.x).toBe(30);
    click('قالب Excel');
    input('قالب اختصاصی Excel').click();fixture.detectChanges();
    await until(()=>!!c.draft.excel,'Excel template enabled');
    await fixture.whenStable();fixture.detectChanges();
    edit('عنوان اختصاصی Excel',excelTitle);edit('رنگ سرستون‌ها','#112233');edit('اندازه فونت (pt)','13');
    expect(button('دریافت Excel واقعی').disabled).toBeTrue();
    click('ذخیره قالب');
    await until(()=>!c.saving&&!c.dirty&&c.revision!==firstRevision,'save both formats');
    expect(c.baseline!.excel!.headerColor).toBe('#112233');
    click('بازخوانی');
    await until(()=>!!c.baseline&&!c.loading,'reload saved values');
    expect(c.draft.title).toBe(pdfTitle);
    expect(c.draft.excel!.title).toBe(excelTitle);
    expect(c.draft.elementPlacement!.blocks.find(b=>b.kind==='title')!.width).toBe(65);
    const refreshed=await firstValueFrom(preview.read(id,1,1,filters,true));
    expect(!!refreshed.savedPivot).toBe(pivot);
    if(pivot)expect(refreshed.pivotRevision).not.toBe(oldPreview.pivotRevision);
    const data=await firstValueFrom(exports.pdf(id,filters,pivot?refreshed.pivotRevision:undefined));
    expect(data.printTemplate?.title).toBe(pdfTitle);
    expect(data.printTemplate?.excel?.title).toBe(excelTitle);
    if(pivot){expect(data.pivotRowHeaders).toBe(1);expect(data.pivotSourceRows).toBe(2);expect(data.rows.at(-1)?.[0]).toBe('جمع کل');}
    else expect(data.rows).toEqual([['11']]);
    click('قالب PDF');click('پیش‌نمایش PDF واقعی');
    await until(()=>!c.previewing&&!!c.previewUrl,'actual PDF preview');
    const pdf=blobs().find(b=>b.type==='application/pdf');
    expect(pdf).toBeDefined();
    const raw=new TextDecoder('latin1').decode(await pdf!.arrayBuffer());
    expect(raw.startsWith('%PDF-1.4')).toBeTrue();expect(raw).toContain('/Count ');
    const text=draw.calls.allArgs().map(a=>a[0]);
    expect(text).toContain(pdfTitle);expect(text).toContain('سربرگ آزمون');expect(text).toContain('پابرگ آزمون');
    if(pivot)expect(text).toContain('جمع کل');
    else{expect(text).toContain('11');expect(text).not.toContain('12');expect(text).not.toContain('91');}
    click('دریافت PDF');expect(downloads.some(n=>n.endsWith('.pdf'))).toBeTrue();
    click('قالب Excel');click('دریافت Excel واقعی');
    await until(()=>!c.excelDownloading&&downloads.some(n=>n.endsWith('.xlsx')),'actual XLSX download');
    const xlsx=blobs().find(b=>b.type.includes('spreadsheetml'))!;
    expect(xlsx).toBeDefined();
    const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const sheet=await readWorkbookXml(xlsx,'xl/worksheets/sheet1.xml'),styles=await readWorkbookXml(xlsx,'xl/styles.xml');
    const cells=Array.from(sheet.getElementsByTagNameNS(ns,'c'));
    expect(cells[0].textContent).toBe(excelTitle);
    expect(Array.from(styles.getElementsByTagNameNS(ns,'fgColor')).some(e=>e.getAttribute('rgb')==='FF112233')).toBeTrue();
    expect(sheet.getElementsByTagNameNS(ns,'pane')[0].getAttribute('ySplit')).toBe(pivot?'3':'2');
    const numbers=Array.from(sheet.getElementsByTagNameNS(ns,'v')).map(e=>e.textContent);
    if(pivot){
     expect(cells.some(e=>e.textContent==='جمع کل')).toBeTrue();expect(numbers).toContain('10');
     expect(Array.from(sheet.getElementsByTagNameNS(ns,'mergeCell')).some(e=>e.getAttribute('ref')==='A2:A3')).toBeTrue();
    }else expect(numbers).toEqual(['11']);
    click('قالب پیش‌فرض');expect(c.dirty).toBeTrue();click('لغو تغییرات');expect(c.draft.excel!.title).toBe(excelTitle);
    click('قالب پیش‌فرض');click('ذخیره قالب');
    await until(()=>!c.saving&&!c.dirty&&c.baseline===null,'reset both optional templates');
    const final=await firstValueFrom(preview.read(id,1,1,filters,true));
    expect(!!final.savedPivot).toBe(pivot);
    const unstyled=await firstValueFrom(exports.pdf(id,filters,pivot?final.pivotRevision:undefined));
    expect(unstyled.printTemplate??null).toBeNull();
   }finally{fixture.destroy();}
  },120000);
 }
});
