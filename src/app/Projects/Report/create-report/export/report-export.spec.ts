/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ReportExportService,attachmentName,safeName,exportError} from './report-export.service';
import {defaultPrintTemplate,validPrintTemplate,printPaper,printHeaderInk,defaultPrintLayout,validPrintLogo,normalizePrintLogo} from './report-print-template';
import {paginatePrintChart,renderPrintChart} from './report-pdf-charts';
import type {ChartData} from '../charts/report-chart.service';
import {readFontBrowserFixture} from '../query-designer/custom-font-browser-fixture';
import {validatePrintFontPayload,loadReportPrintFont} from './report-print-font';
import {defaultPrintPlacement,validPrintPlacement,placementConflicts,updatePrintBlock,printBlockRect} from './report-print-placement';
import {defaultExcelTemplate,validExcelTemplate} from './report-excel-template';
import {ReportPrintPlacementComponent} from './report-print-placement.component';
import {imagePagesPdf,renderReportPdf,renderReportPdfSections} from './report-pdf';

import {pivotAxisSpans,pivotHeaderRows} from '../query-designer/pivot-presentation';
function chartFixture(count=2):ChartData{
 return {definition:{guid:'chart-id',title:'نمودار گروهی',type:'bar',dimensionGuid:null,measureGuids:[],showLegend:true,showValues:false,pivotMeasureGuid:'measure'},labels:Array.from({length:count},(_,i)=>'رشته '+i),
  series:[{label:'زن',values:Array.from({length:count},(_,i)=>i+10)},{label:'مرد',values:Array.from({length:count},(_,i)=>i+20)}],error:null};
}
describe('Report export engine',()=>{
 // Query sections go through the same page writer as an ordinary report.
 it('writes a single PDF with more than 100 physical pages using Blob-backed images',async()=>{
  const page={bytes:new Blob([new Uint8Array([255,216,255,217])]),width:10,height:10};
  const pdf=imagePagesPdf(Array.from({length:125},()=>page));
  const raw=await pdf.text();
  expect(raw).toContain('/Count 125');
  expect(raw.match(/\/Type \/Page\b/g)?.length).toBe(125);
 });
 it('assembles browser-rendered query sections into one PDF without native tools',async()=>{
  const pdf=await renderReportPdfSections([{title:'گزارش',headers:['نام'],rows:[['اول']]},{title:'خلاصه',headers:['جمع'],rows:[['1']]}]);
  expect(pdf.type).toBe('application/pdf');
  const text=new TextDecoder().decode(await pdf.arrayBuffer());
  expect(text).toContain('/Type /Pages /Count 2');
 });
 it('validates independent Excel appearance without changing PDF defaults',()=>{
  const excel=defaultExcelTemplate(),pdf=defaultPrintTemplate();
  expect(validExcelTemplate(excel)).toBeTrue();
  expect(validPrintTemplate({...pdf,excel})).toBeTrue();
  expect(validPrintTemplate(pdf)).toBeTrue();
  expect(validPrintTemplate({...pdf,excel:{...excel,fontSize:99}})).toBeFalse();
  expect(validExcelTemplate({...excel,headerColor:'red'})).toBeFalse();
  expect(validExcelTemplate({...excel,title:'bad\nvalue'})).toBeFalse();
  expect(validExcelTemplate({...excel,axisWidth:0})).toBeFalse();
  expect(validExcelTemplate({...excel,fontName:'arbitrary' as 'Arial'})).toBeFalse();
  expect(printPaper({...pdf,excel},0,false)).toEqual(printPaper(pdf,0,false));
 });
 it('bounds placement, rejects collisions and missing or duplicate blocks, and retains legacy templates',()=>{
  const initial=defaultPrintPlacement();
  expect(validPrintPlacement(initial)).toBeTrue();
  expect(validPrintTemplate({...defaultPrintTemplate(),elementPlacement:initial})).toBeTrue();
  const collision=updatePrintBlock(initial,'title',{x:0});
  expect(placementConflicts(collision).has('logo')).toBeTrue();
  expect(validPrintTemplate({...defaultPrintTemplate(),elementPlacement:collision})).toBeFalse();
  const moved=updatePrintBlock(initial,'title',{x:900,y:-20});
  expect(moved.blocks.find(b=>b.kind==='title')?.x).toBe(24);
  const resized=updatePrintBlock(initial,'logo',{width:2,height:999});
  expect(resized.blocks.find(b=>b.kind==='logo')?.width).toBe(8);
  expect(validPrintPlacement({...initial,blocks:initial.blocks.slice(1)})).toBeFalse();
  expect(validPrintPlacement({...initial,blocks:initial.blocks.map(b=>b.kind==='logo'?{...b,kind:'title'}:b)})).toBeFalse();
  expect(printBlockRect(initial.blocks[0],1000,180,36,36)).toEqual({x:36,y:36,width:220,height:180});
 });
 it('commits a drag and resize only when released, using percentages of the original band',()=>{
  const component=new ReportPrintPlacementComponent();
  component.placement=defaultPrintPlacement();component.template=defaultPrintTemplate();
  const changed=spyOn(component.placementChange,'emit');
  const band=document.createElement('div');band.className='placement-band';
  const handle=document.createElement('div');band.appendChild(handle);
  spyOn(band,'getBoundingClientRect').and.returnValue(new DOMRect(0,0,1000,200));
  spyOn(handle,'setPointerCapture').and.stub();
  const event=(x:number,y:number)=>({currentTarget:handle,pointerId:1,button:0,clientX:x,clientY:y,preventDefault:()=>{},stopPropagation:()=>{}} as unknown as PointerEvent);
  component.begin(event(0,0),'logo',true);component.move(event(-100,-40));
  expect(changed).not.toHaveBeenCalled();
  expect(component.current.blocks[0]).toEqual({...component.placement.blocks[0],width:12,height:80});
  component.end(event(-100,-40));
  expect(changed.calls.mostRecent().args[0]?.blocks[0]).toEqual({...component.placement.blocks[0],width:12,height:80});
  component.placement=changed.calls.mostRecent().args[0]!;changed.calls.reset();
  component.begin(event(0,0),'logo');component.move(event(50,20));component.end(event(50,20));
  expect(changed.calls.mostRecent().args[0]?.blocks[0]).toEqual({...component.placement.blocks[0],x:5,y:10});
  component.ngOnDestroy();
 });
 it('renders placed title, footer, page numbers and full table separated by reserved bands across pages',async()=>{
  const placement=defaultPrintPlacement(),template={...defaultPrintTemplate(),elementPlacement:placement,title:'عنوان آزمون',footerText:'پابرگ آزمون',layout:{...defaultPrintLayout(),titleAlignment:'left' as const}};
  const draw=spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callThrough();
  const rows=Array.from({length:45},(_,i)=>['رکورد '+i]);
  const pdf=await renderReportPdf({title:'آمار',headers:['ستون نمونه'],rows,printTemplate:template});
  const calls=draw.calls.allArgs(),raw=new TextDecoder('latin1').decode(await pdf.arrayBuffer());
  expect(Number(/\/Count (\d+)/.exec(raw)![1])).toBeGreaterThan(1);
  const title=printBlockRect(placement.blocks[1],1190-72,180,36,36);
  expect(calls.find(a=>a[0]==='عنوان آزمون')?.[1]).toBeCloseTo(title.x+3,4);
  expect(calls.filter(a=>a[0]==='عنوان آزمون').length).toBeGreaterThan(1);
  expect(calls.filter(a=>a[0]==='ستون نمونه').every(a=>a[2]>=36+180+17)).toBeTrue();
  expect(calls.filter(a=>a[0]==='پابرگ آزمون').every(a=>a[2]>=842-36-72)).toBeTrue();
  rows.forEach(row=>expect(calls.some(a=>a[0]===row[0])).toBeTrue());
  expect(calls.some(a=>a[0]==='صفحه ۲'||a[0]==='صفحه 2')).toBeTrue();
 },20000);
 it('rejects text that cannot fit instead of clipping placed elements',async()=>{
  const placement=updatePrintBlock(defaultPrintPlacement(),'title',{height:10});
  await expectAsync(renderReportPdf({title:'آمار',headers:['رشته'],rows:[['A']],printTemplate:{...defaultPrintTemplate(),elementPlacement:placement}})).toBeRejectedWithError(/فضای عنصر/);
 });

 it('validates the exact pinned font version without trusting arbitrary font URLs',()=>{
  const reference={familyId:'vazirmatn',versionId:'a'.repeat(64)};
  const payload={descriptor:{reference,displayName:'وزیرمتن',builtIn:true,hasBold:true,regularSha256:'b'.repeat(64),boldSha256:'c'.repeat(64)},
    font:{reference,regularFormat:'woff2',regularBase64:'d09GMg==',hasBold:true,boldFormat:'woff2',boldBase64:'d09GMg=='}};
  expect(validPrintTemplate({...defaultPrintTemplate(),font:reference})).toBeTrue();
  expect(validPrintTemplate({...defaultPrintTemplate(),font:{...reference,versionId:'bad'}})).toBeFalse();
  expect(Array.from(validatePrintFontPayload(payload,reference).regular)).toEqual([119,79,70,50]);
  expect(()=>validatePrintFontPayload(payload,{...reference,versionId:'d'.repeat(64)})).toThrow();
  expect(()=>validatePrintFontPayload({...payload,font:{...payload.font,regularBase64:'https://invalid.example/font.woff2'}},reference)).toThrow();
 });
 it('uses a real sanitized font face in PDF and releases registered faces',async()=>{
  const fixture=readFontBrowserFixture();
  if(!fixture){pending('CI provisions real sanitized browser fonts.');return;}
  const entry=fixture.entries[0],reference=entry.descriptor.reference,payload={descriptor:entry.descriptor,font:entry.preview};
  const sample=await loadReportPrintFont(payload,reference);
  const regular=await document.fonts.load('400 16px '+sample.family.split(',')[0],'سلام ۱۲۳');
  expect(regular.length).toBe(1);expect(regular[0].status).toBe('loaded');sample.release();expect(document.fonts.has(regular[0])).toBeFalse();
  const added=spyOn(document.fonts,'add').and.callThrough(),deleted=spyOn(document.fonts,'delete').and.callThrough();
  const used:string[]=[];const real=CanvasRenderingContext2D.prototype.fillText;
  spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callFake(function(this:CanvasRenderingContext2D,text:string,x:number,y:number,maxWidth?:number){
   if(text==='متن گزارش')used.push(this.font);if(maxWidth===undefined)real.call(this,text,x,y);else real.call(this,text,x,y,maxWidth);
  });
  const pdf=await renderReportPdf({title:'آمار',headers:['عنوان'],rows:[['متن گزارش']],printTemplate:{...defaultPrintTemplate(),font:reference},printFont:payload});
  expect(pdf.size).toBeGreaterThan(1000);expect(used.some(font=>font.includes('ReportPrint_'))).toBeTrue();
  expect(added.calls.count()).toBeGreaterThan(0);for(const args of added.calls.allArgs())expect(deleted).toHaveBeenCalledWith(args[0]);
 },20000);

 it('splits wide grouped charts by category without changing series or scale',()=>{
  const chart=chartFixture(29),pages=paginatePrintChart(chart);
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.flatMap(p=>p.chart.labels)).toEqual(chart.labels);
  chart.series.forEach((series,i)=>expect(pages.flatMap(p=>p.chart.series[i].values)).toEqual(series.values));
  expect(pages.every(p=>p.range?.max===48&&p.range.min===0)).toBeTrue();
  const pie={...chart,definition:{...chart.definition,type:'pie' as const},series:chart.series.slice(0,1)};
  expect(paginatePrintChart(pie)[0].message).toBeTruthy();
 });
 it('renders actual chart pixels and includes chart pages before or after the report table',async()=>{
  const chart=chartFixture();
  const canvas=await renderPrintChart(paginatePrintChart(chart)[0],640,380,16);
  const pixels=canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data;
  let colored=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]>pixels[i]+20&&pixels[i+2]>pixels[i]+20)colored++;
  expect(colored).toBeGreaterThan(500);
  const draw=spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callThrough();
  const base={title:'گزارش',headers:['رشته','تعداد'],rows:[['رکورد نمونه','42']],charts:[chart]};
  const before=await renderReportPdf({...base,printTemplate:{...defaultPrintTemplate(),chartPlacement:'before'}});
  expect(new TextDecoder('latin1').decode(await before.arrayBuffer())).toContain('/Count 2');
  const first=draw.calls.allArgs().map(a=>a[0]);
  expect(first.indexOf('نمودار گروهی')).toBeLessThan(first.indexOf('رکورد نمونه'));
  expect(first).not.toContain('تولید تصویر نمودار ناموفق بود؛ تنظیمات نمودار را بررسی کنید.');
  draw.calls.reset();
  const after=await renderReportPdf({...base,printTemplate:{...defaultPrintTemplate(),chartPlacement:'after'}});
  expect(new TextDecoder('latin1').decode(await after.arrayBuffer())).toContain('/Count 2');
  const second=draw.calls.allArgs().map(a=>a[0]);
  expect(second.indexOf('نمودار گروهی')).toBeGreaterThan(second.indexOf('رکورد نمونه'));
 });

 it('round-trips a normalized local raster logo and rejects invalid layouts',async()=>{
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=32;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#176e69';ctx.fillRect(0,0,64,32);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNG')),'image/png'));
  const logo=await normalizePrintLogo(new File([blob],'logo.png',{type:'image/png'}));
  expect(validPrintLogo(logo)).toBeTrue();expect(validPrintLogo('https://example.invalid/logo.png')).toBeFalse();
  expect(validPrintLogo(logo+'AAAA')).toBeFalse();
  const layout={...defaultPrintLayout(),logoPng:logo,titleAlignment:'center' as const,headerAlignment:'left' as const,
    footerAlignment:'left' as const,logoAlignment:'right' as const,titleSize:28,bodySize:18,titleColor:'#223344'};
  expect(validPrintTemplate({...defaultPrintTemplate(),layout})).toBeTrue();
  expect(validPrintTemplate({...defaultPrintTemplate(),layout:{...layout,bodySize:100}})).toBeFalse();
  const draw=spyOn(CanvasRenderingContext2D.prototype,'drawImage').and.callThrough();
  const positions:{text:string;align:CanvasTextAlign;font:string;x:number}[]=[];
  const real=CanvasRenderingContext2D.prototype.fillText;
  spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callFake(function(this:CanvasRenderingContext2D,text:string,x:number,y:number,maxWidth?:number){
    positions.push({text,align:this.textAlign,font:this.font,x});
    if(maxWidth===undefined)real.call(this,text,x,y);else real.call(this,text,x,y,maxWidth);
  });
  const pdf=await renderReportPdf({title:'آمار',headers:['رشته','تعداد'],rows:[['رشته الف','12']],
   printTemplate:{...defaultPrintTemplate(),title:'عنوان',headerText:'سربرگ',footerText:'پابرگ',layout}});
  expect(pdf.size).toBeGreaterThan(1000);expect(draw).toHaveBeenCalled();
  expect(positions.find(p=>p.text==='عنوان')?.align).toBe('center');
  expect(positions.find(p=>p.text==='عنوان')?.font).toContain('28px');
  expect(positions.find(p=>p.text==='سربرگ')?.align).toBe('left');
  expect(positions.find(p=>p.text==='پابرگ')?.align).toBe('left');
  expect(positions.find(p=>p.text==='12')?.font).toContain('18px');
 });

 it('validates template input and keeps legacy automatic paper sizing',()=>{
  const t=defaultPrintTemplate();expect(validPrintTemplate(t)).toBeTrue();
  expect(validPrintTemplate({...t,marginMm:0})).toBeFalse();
  expect(validPrintTemplate({...t,orientation:'portrait'})).toBeFalse();
  expect(validPrintTemplate({...t,headerColor:'red'})).toBeFalse();
  expect(printPaper(t,1500,true).ptW).toBe(1190.55);
  expect(printHeaderInk('#ffffff')).toBe('#000000');
 });
 it('uses the saved page template on the actual PDF and retains all columns',async()=>{
  const template={...defaultPrintTemplate(),paper:'A4' as const,orientation:'portrait' as const,title:'عنوان سفارشی',headerText:'سربرگ',footerText:'پابرگ',showSummary:false,showPageNumbers:false};
  const draw=spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callThrough();
  const values=Array.from({length:9},(_,i)=>'رکورد '+i);
  const pdf=await renderReportPdf({title:'عنوان اصلی',headers:values.map((_,i)=>'ستون '+i),rows:[values],printTemplate:template});
  const raw=new TextDecoder('latin1').decode(await pdf.arrayBuffer());
  expect(raw).toContain('/MediaBox [0 0 595.28 841.89]');
  const drawn=draw.calls.allArgs().map(args=>args[0]);
  expect(drawn).toContain('عنوان سفارشی');expect(drawn).toContain('سربرگ');expect(drawn).toContain('پابرگ');
  expect(drawn).not.toContain('عنوان اصلی');expect(drawn.some(v=>v.startsWith('صفحه '))).toBeFalse();
  values.forEach(value=>expect(drawn).toContain(value));
 });

 it('posts only applied filter snapshot, never paging parameters',async()=>{
  const base='http://127.0.0.1:1006';TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(ReportExportService);
  const filters=[{filterGuid:'filter',values:['0']}];
  const a=firstValueFrom(api.file('r','xlsx',filters));const req=http.expectOne(base+'/Report/Report/Export/r/xlsx');
  expect(req.request.body).toEqual({filters});expect(req.request.responseType).toBe('blob');
  req.flush(new Blob(['test'],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));await a;
  const b=firstValueFrom(api.pdf('r',filters));const pdf=http.expectOne(base+'/Report/Report/ExportPdfData/r');expect(pdf.request.body).toEqual({filters});
  pdf.flush({title:'گزارش',headers:['تعداد'],rows:[['0']]});expect((await b).rows[0][0]).toBe('0');
  const withCharts=firstValueFrom(api.pdf('r',filters,undefined,true));
  const chartRequest=http.expectOne(base+'/Report/Report/ExportPdfData/r');expect(chartRequest.request.body).toEqual({filters,includeCharts:true});
  chartRequest.flush({title:'گزارش',headers:['تعداد'],rows:[['0']],charts:[]});expect((await withCharts).charts).toEqual([]);
  const draft=firstValueFrom(api.pdf('r',filters,undefined,true,false));const draftRequest=http.expectOne(base+'/Report/Report/ExportPdfData/r');
  expect(draftRequest.request.body).toEqual({filters,includeCharts:true,includePrintFont:false});
  draftRequest.flush({title:'گزارش',headers:['تعداد'],rows:[['0']]});await draft;http.verify();
 });
 it('reads attachment filenames safely and extracts JSON errors from blobs',async()=>{
  expect(attachmentName("attachment; filename*=UTF-8''%DA%AF%D8%B2%D8%A7%D8%B1%D8%B4.xlsx",'fallback','xlsx')).toBe('گزارش.xlsx');
  expect(safeName('a/b','pdf')).toBe('a_b.pdf');
  expect(await exportError({error:new Blob([JSON.stringify({detail:'limit'})])})).toBe('limit');
 });
 it('writes byte-correct PDF xref offsets for multiple pages',async()=>{
  const blob=imagePagesPdf([{bytes:new Uint8Array([255,216,255,217]),width:10,height:10},{bytes:new Uint8Array([255,216,255,217]),width:10,height:10}]);
  const bytes=new Uint8Array(await blob.arrayBuffer()),text=new TextDecoder('latin1').decode(bytes);
  expect(text.startsWith('%PDF-1.4')).toBeTrue();expect(text).toContain('/Count 2');
  const xref=Number(/startxref\n(\d+)/.exec(text)![1]);expect(new TextDecoder().decode(bytes.slice(xref,xref+4))).toBe('xref');
  const entries=text.slice(xref).split('\n').slice(3,11);
  entries.forEach((entry,i)=>{const offset=Number(entry.slice(0,10));expect(new TextDecoder().decode(bytes.slice(offset,offset+7))).toBe((i+1)+' 0 obj');});
 });
 it('renders a moderate pivot without horizontal splitting',async()=>{
  const headers=['رشته','زن','مرد','الف','ب','ج','د','جمع سطر'];
  const data={title:'آمار پرسنل',headers,rows:[['زبان انگلیسی','10','12','0','0','0','0','22'],['جمع کل','10','12','0','0','0','0','22']],pivotRowHeaders:1,pivotSourceRows:22,pivotSubtotalRows:[],pivotMeasureTitle:'تعداد ردیف'};
  const pdf=await renderReportPdf(data);
  expect(pdf.type).toBe('application/pdf');
  expect(new TextDecoder('latin1').decode(await pdf.arrayBuffer())).toContain('/Count 1');
 });
 it('merges only matching raw prefixes, keeping subtotals and missing values distinct',()=>{
  const keys=[['A','روزانه'],['A','شبانه'],['A'],[null,'روزانه'],['','روزانه'],['بدون مقدار','روزانه'],['B','روزانه']];
  expect(pivotAxisSpans(keys,2).map(r=>r[0])).toEqual([2,0,1,1,1,1,1]);
  const headers=pivotHeaderRows([['روزانه','زن'],['روزانه','مرد'],['روزانه'],['شبانه','زن'],null],2,['تعداد']);
  expect(headers[0].map(c=>[c.label,c.colspan,c.rowspan])).toEqual([['روزانه',2,1],['جمع میانی: روزانه',1,2],['شبانه',1,1],['جمع سطر',1,2]]);
  expect(headers[1].map(c=>c.label)).toEqual(['زن','مرد','زن']);
 });
 it('prints every measure column on a single wider page for a realistic pivot',async()=>{
  const columnKeys=Array.from({length:12},(_,i)=>['دوره '+Math.floor(i/2),i%2?'مرد':'زن']);
  const headers=['رشته',...columnKeys.map(k=>k.join(' / ')),'جمع سطر'];
  const values=Array.from({length:13},(_,i)=>String(9001+i));
  const draw=spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callThrough();
  const pdf=await renderReportPdf({title:'آمار',headers,rows:[['رشته الف',...values],['جمع کل',...values]],
   pivotRowHeaders:1,pivotSourceRows:10,pivotSubtotalRows:[],pivotRowKeys:[['رشته الف']],
   pivotColumnKeys:columnKeys,pivotColumnDepth:2,pivotMeasureLabels:['تعداد']});
  const raw=new TextDecoder('latin1').decode(await pdf.arrayBuffer());
  expect(raw).toContain('/Count 1');expect(raw).toContain('/MediaBox [0 0 1190.55 841.89]');
  for(const value of values)expect(draw.calls.allArgs().some(args=>args[0]===value)).toBeTrue();
 });
 it('retains every column when the pivot is wider than even A2',async()=>{
  const columnKeys=Array.from({length:25},(_,i)=>['گروه '+i]);
  const headers=['رشته',...columnKeys.map(k=>k[0]),'جمع سطر'];
  const values=Array.from({length:26},(_,i)=>String(7001+i));
  const draw=spyOn(CanvasRenderingContext2D.prototype,'fillText').and.callThrough();
  const pdf=await renderReportPdf({title:'آمار',headers,rows:[['الف',...values],['جمع کل',...values]],
   pivotRowHeaders:1,pivotSourceRows:10,pivotSubtotalRows:[],pivotRowKeys:[['الف']],pivotColumnKeys:columnKeys,
   pivotColumnDepth:1,pivotMeasureLabels:['تعداد']});
  expect(new TextDecoder('latin1').decode(await pdf.arrayBuffer())).toContain('/Count 2');
  for(const value of values)expect(draw.calls.allArgs().some(args=>args[0]===value)).toBeTrue();
 });
 it('renders actual RTL PDF pages in Chrome without losing wide columns',async()=>{
  const headers=Array.from({length:7},(_,i)=>'ستون '+i),rows=[headers.map((_,i)=>'مقدار '+i)];
  const pdf=await renderReportPdf({title:'آمار پرسنل',headers,rows});
  const bytes=new Uint8Array(await pdf.arrayBuffer());expect(pdf.type).toBe('application/pdf');expect(bytes.length).toBeGreaterThan(1000);
  expect(new TextDecoder('latin1').decode(bytes)).toContain('/Count 2');
 });
});
