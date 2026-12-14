/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {ReportTableDesignerComponent} from './report-table-designer.component';
import type {IndependentDatasetPreview} from './independent-report.service';
import {compileTable,createTable,groupHeaders,splitHeader,moveHeader,renameHeader,addColumn,removeColumn,updateColumn,ReportTableLayout} from './report-table-layout';

const dataset=():IndependentDatasetPreview=>({
 datasetGuid:'e7fa7784-0255-4efa-b430-5291a3863190',label:'آزمایش‌ها',previewLimit:100,hasMore:true,
 columns:[1,2,3,4].map(ordinal=>({ordinal,label:'ستون '+ordinal,sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true})),
 rows:[['10','20',null,'40'],['1','','3','4']]
});
function assertTiled(layout:ReportTableLayout,d:IndependentDatasetPreview){
 const result=compileTable(layout,d),grid=Array.from({length:result.headerRows},()=>Array(layout.columns.length).fill(0));
 for(const cell of result.headerCells){
  expect(cell.rowSpan).toBeGreaterThan(0);expect(cell.colSpan).toBeGreaterThan(0);
  for(let y=cell.row;y<cell.row+cell.rowSpan;y++)for(let x=cell.column;x<cell.column+cell.colSpan;x++)grid[y][x]++;
 }
 expect(grid.flat().every(n=>n===1)).toBeTrue();
 return result;
}
describe('RPT-36C.1 table layout',()=>{
 it('compiles nested groups with exact horizontal and vertical spans',()=>{
  const d=dataset(),flat=createTable(d),h=flat.headers;
  const inner=groupHeaders(flat,d,[h[2].headerGuid,h[3].headerGuid],'نتیجه');
  const outer=groupHeaders(inner,d,[h[1].headerGuid,inner.headers[2].headerGuid],'آمار');
  const result=assertTiled(outer,d);
  expect(result.headerRows).toBe(3);
  expect(result.headerCells.find(c=>c.headerGuid===h[0].headerGuid)?.rowSpan).toBe(3);
  expect(result.headerCells.find(c=>c.label==='آمار')?.colSpan).toBe(3);
  expect(result.headerCells.find(c=>c.label==='نتیجه')?.colSpan).toBe(2);
  expect(flat.headers.length).toBe(4);
 });
 it('groups, moves and splits contiguous siblings preserving leaf identity and data order',()=>{
  const d=dataset(),flat=createTable(d),h=flat.headers;
  const grouped=groupHeaders(flat,d,[h[0].headerGuid,h[1].headerGuid],'گروه');
  const moved=moveHeader(grouped,d,grouped.headers[0].headerGuid,1);
  expect(moved.columns.map(c=>c.field.ordinal)).toEqual([3,1,2,4]);
  const split=splitHeader(moved,d,grouped.headers[0].headerGuid);
  expect(split.headers.map(c=>c.headerGuid)).toEqual([h[2].headerGuid,h[0].headerGuid,h[1].headerGuid,h[3].headerGuid]);
  assertTiled(split,d);
  expect(()=>groupHeaders(flat,d,[h[0].headerGuid,h[2].headerGuid],'نامعتبر')).toThrow();
  expect(()=>groupHeaders(grouped,d,[h[0].headerGuid,h[2].headerGuid],'نامعتبر')).toThrow();
  expect(()=>moveHeader(flat,d,h[0].headerGuid,-1)).toThrow();
 });
 it('adds repeated fields explicitly, resizes, renames and prunes groups without losing identity',()=>{
  const d=dataset(),flat=createTable(d),h=flat.headers;
  const grouped=groupHeaders(flat,d,[h[0].headerGuid,h[1].headerGuid],'گروه');
  const removed=removeColumn(grouped,d,flat.columns[0].columnGuid);
  expect(removed.headers[0].headerGuid).toBe(h[1].headerGuid);
  const added=addColumn(removed,d,2);
  expect(added.columns.map(c=>c.field.ordinal)).toEqual([2,3,4,2]);
  expect(added.columns[0].columnGuid).not.toBe(added.columns[3].columnGuid);
  const resized=updateColumn(added,d,added.columns[0].columnGuid,240,'end');
  const renamed=renameHeader(resized,d,h[1].headerGuid,'  جدید  ');
  expect(renamed.headers[0].label).toBe('جدید');
  expect(renamed.columns[0].width).toBe(240);
  expect(renamed.columns[0].alignment).toBe('end');
  expect(added.columns[0].width).toBe(120);
  expect(()=>updateColumn(added,d,added.columns[0].columnGuid,23,'start')).toThrow();
  assertTiled(renamed,d);
 });
 it('rejects drift, invalid order, duplicate identities, cycles and depth overflow',()=>{
  const d=dataset(),flat=createTable(d);
  expect(()=>compileTable(flat,{...d,columns:d.columns.map(c=>({...c,nullable:false}))})).toThrow();
  expect(()=>compileTable({...flat,headers:[...flat.headers].reverse()},d)).toThrow();
  expect(()=>compileTable({...flat,columns:[flat.columns[0],flat.columns[0],...flat.columns.slice(2)]},d)).toThrow();
  const cyclic={...flat.headers[0],columnGuid:null as string|null,children:[flat.headers[1],flat.headers[2]]};
  cyclic.children[0]=cyclic;
  expect(()=>compileTable({...flat,headers:[cyclic,flat.headers[3]]},d)).toThrow();
  let many=createTable({...d,columns:Array.from({length:9},(_,i)=>({...d.columns[0],ordinal:i+1}))});
  const schema={...d,columns:Array.from({length:9},(_,i)=>({...d.columns[0],ordinal:i+1}))};
  for(let i=0;i<7;i++)many=groupHeaders(many,schema,[many.headers[0].headerGuid,many.headers[1].headerGuid],'سطح');
  expect(assertTiled(many,schema).headerRows).toBe(8);
  expect(()=>groupHeaders(many,schema,many.headers.map(h=>h.headerGuid),'عمیق')).toThrow();
 });
});
describe('RPT-36C.1 actual table designer component',()=>{
 it('opens opt-in, groups through DOM, renders real spans and data, then discards on replacement',()=>{
  TestBed.configureTestingModule({imports:[ReportTableDesignerComponent],providers:[provideHttpClient(),provideNoopAnimations()]});
  const fixture=TestBed.createComponent(ReportTableDesignerComponent),d=dataset();
  fixture.componentRef.setInput('dataset',d);fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  const click=(selector:string)=>{const el=host.querySelector<HTMLButtonElement>(selector);if(!el)throw new Error(selector);el.click();fixture.detectChanges();};
  expect(host.querySelector('.designed-table')).toBeNull();
  click('.open-table-designer');
  expect(host.querySelectorAll('thead th').length).toBe(4);
  const nodes=host.querySelectorAll<HTMLButtonElement>('.header-select');
  nodes[0].click();fixture.detectChanges();nodes[1].click();fixture.detectChanges();
  const input=host.querySelector<HTMLInputElement>('.table-header-title')!;
  input.value='آمار';input.dispatchEvent(new Event('input'));fixture.detectChanges();
  click('.table-group');
  expect(host.querySelector('th[colspan="2"]')?.textContent).toContain('آمار');
  expect(host.querySelectorAll('thead tr').length).toBe(2);
  expect(host.querySelector('th[rowspan="2"]')).not.toBeNull();
  expect(host.querySelector('tbody')?.textContent).toContain('NULL');
  expect(host.querySelector('tbody')?.textContent).toContain('متن خالی');
  expect(fixture.componentInstance.layout?.columns.map(c=>c.field.ordinal)).toEqual([1,2,3,4]);
  click('th[colspan="2"] .header-select');click('.table-split');
  expect(host.querySelectorAll('thead tr').length).toBe(1);
  fixture.componentRef.setInput('dataset',{...d,label:'جایگزین'});fixture.detectChanges();
  expect(host.querySelector('.designed-table')).toBeNull();
  click('.open-table-designer');click('.close-table-designer');
  expect(fixture.componentInstance.layout).toBeUndefined();
 });
});
