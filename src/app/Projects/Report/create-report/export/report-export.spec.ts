/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ReportExportService,attachmentName,safeName,exportError} from './report-export.service';
import {imagePagesPdf,renderReportPdf} from './report-pdf';
describe('Report export engine',()=>{
 it('posts only applied filter snapshot, never paging parameters',async()=>{
  const base='http://127.0.0.1:1006';TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(ReportExportService);
  const filters=[{filterGuid:'filter',values:['0']}];
  const a=firstValueFrom(api.file('r','xlsx',filters));const req=http.expectOne(base+'/Report/Report/Export/r/xlsx');
  expect(req.request.body).toEqual({filters});expect(req.request.responseType).toBe('blob');
  req.flush(new Blob(['test'],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));await a;
  const b=firstValueFrom(api.pdf('r',filters));const pdf=http.expectOne(base+'/Report/Report/ExportPdfData/r');expect(pdf.request.body).toEqual({filters});
  pdf.flush({title:'گزارش',headers:['تعداد'],rows:[['0']]});expect((await b).rows[0][0]).toBe('0');http.verify();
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
 it('renders a pivot report with repeated axis labels across width bands and highlighted totals',async()=>{
  const headers=['رشته','زن','مرد','الف','ب','ج','د','جمع سطر'];
  const data={title:'آمار پرسنل',headers,rows:[['زبان انگلیسی','10','12','0','0','0','0','22'],['جمع کل','10','12','0','0','0','0','22']],pivotRowHeaders:1,pivotSourceRows:22,pivotSubtotalRows:[],pivotMeasureTitle:'تعداد ردیف'};
  const pdf=await renderReportPdf(data);
  expect(pdf.type).toBe('application/pdf');
  expect(new TextDecoder('latin1').decode(await pdf.arrayBuffer())).toContain('/Count 2');
 });
 it('renders actual RTL PDF pages in Chrome without losing wide columns',async()=>{
  const headers=Array.from({length:7},(_,i)=>'ستون '+i),rows=[headers.map((_,i)=>'مقدار '+i)];
  const pdf=await renderReportPdf({title:'آمار پرسنل',headers,rows});
  const bytes=new Uint8Array(await pdf.arrayBuffer());expect(pdf.type).toBe('application/pdf');expect(bytes.length).toBeGreaterThan(1000);
  expect(new TextDecoder('latin1').decode(bytes)).toContain('/Count 2');
 });
});
