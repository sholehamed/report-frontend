/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {ReportTableDesignerComponent} from './report-table-designer.component';
import type {IndependentDatasetPreview} from './independent-report.service';
import {compileTable,createTable,groupHeaders,splitHeader,moveHeader,renameHeader,addColumn,removeColumn,updateColumn,ReportTableLayout,moveHeaderTo,clampColumnWidth} from './report-table-layout';

import {compileFooter,createFooter,appendFooterRow,removeFooterRow,updateFooterCell,mergeFooterCells,splitFooterCell,setFooterScope} from './report-table-footer';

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


describe('RPT-36C.2 footer definition',()=>{
 it('tiles merged rows and preserves cell identity and content when split',()=>{
  const d=dataset(),t=createTable(d),base=createFooter(t,d),cells=base.footer.rows[0].cells;
  const labeled=updateFooterCell(t,d,base,{...cells[0],kind:'label',label:' جمع کل '});
  const merged=mergeFooterCells(t,d,labeled,[cells[0].cellGuid,cells[1].cellGuid,cells[2].cellGuid]);
  expect(merged.footer.rows[0].cells.map(c=>c.colSpan)).toEqual([3,1]);
  expect(merged.footer.rows[0].cells[0].label).toBe('جمع کل');
  const split=splitFooterCell(t,d,merged,cells[0].cellGuid);
  expect(split.footer.rows[0].cells.map(c=>c.startColumnGuid)).toEqual(t.columns.map(c=>c.columnGuid));
  expect(split.footer.rows[0].cells[0].cellGuid).toBe(cells[0].cellGuid);
  expect(split.footer.rows[0].cells[0].label).toBe('جمع کل');
  expect(base.footer.rows[0].cells[0].kind).toBe('blank');
  expect(()=>mergeFooterCells(t,d,labeled,[cells[0].cellGuid,cells[2].cellGuid])).toThrow();
  const second=updateFooterCell(t,d,labeled,{...cells[1],kind:'label',label:'حفظ'});
  expect(()=>mergeFooterCells(t,d,second,[cells[0].cellGuid,cells[1].cellGuid])).toThrow();
 });
 it('rejects invalid spans, stale bindings and invalid aggregate types',()=>{
  const d=dataset();d.columns[0]={...d.columns[0],sqlType:231,sqlTypeName:'nvarchar(50)',maxLength:100,precision:0};
  const t=createTable(d),base=createFooter(t,d),c=base.footer.rows[0].cells[0];
  const count=updateFooterCell(t,d,base,{...c,kind:'aggregate',operation:'count',valueColumnGuid:t.columns[0].columnGuid});
  expect(count.footer.rows[0].cells[0].operation).toBe('count');
  expect(()=>updateFooterCell(t,d,base,{...c,kind:'aggregate',operation:'sum',valueColumnGuid:t.columns[0].columnGuid})).toThrow();
  expect(()=>updateFooterCell(t,d,base,{...c,kind:'aggregate',operation:'percent',valueColumnGuid:t.columns[1].columnGuid})).toThrow();
  const pct=updateFooterCell(t,d,base,{...c,kind:'aggregate',operation:'percent',valueColumnGuid:t.columns[1].columnGuid,denominatorColumnGuid:t.columns[2].columnGuid});
  expect(pct.footer.rows[0].cells[0].denominatorColumnGuid).toBe(t.columns[2].columnGuid);
  expect(()=>compileFooter(t,d,{...base,footer:{...base.footer,rows:[{cells:[{...c,colSpan:3}]}]}})).toThrow();
  expect(()=>updateFooterCell(t,d,base,{...c,kind:'aggregate',operation:'countRows',valueColumnGuid:t.columns[1].columnGuid})).toThrow();
 });
 it('validates group scope, keys and row limits without modifying earlier definitions',()=>{
  const d=dataset(),t=createTable(d),base=createFooter(t,d);
  const group=setFooterScope(t,d,base,'group',[t.columns[0].columnGuid,t.columns[1].columnGuid]);
  expect(group.footer.groupGuid).toBe(group.grouping?.groupingGuid??'');
  expect(group.grouping?.keyColumnGuids.length).toBe(2);
  expect(()=>setFooterScope(t,d,group,'group',[])).toThrow();
  expect(()=>setFooterScope(t,d,group,'group',[t.columns[0].columnGuid,t.columns[0].columnGuid])).toThrow();
  const visible=setFooterScope(t,d,group,'visibleRows');
  expect(visible.grouping).toBeNull();expect(visible.footer.groupGuid).toBeNull();
  expect(base.footer.scope).toBe('dataset');
  let many=base;for(let i=1;i<8;i++)many=appendFooterRow(t,d,many);
  expect(many.footer.rows.length).toBe(8);expect(()=>appendFooterRow(t,d,many)).toThrow();
  expect(()=>removeFooterRow(t,d,base,0)).toThrow();
  expect(removeFooterRow(t,d,many,0).footer.rows.length).toBe(7);
 });
});
describe('RPT-36C.2 actual footer editor',()=>{
 it('renders actual tfoot spans, typed aggregate descriptions and grouping without changing data or silently losing footer',()=>{
  TestBed.configureTestingModule({imports:[ReportTableDesignerComponent],providers:[provideHttpClient(),provideNoopAnimations()]});
  const fixture=TestBed.createComponent(ReportTableDesignerComponent),d=dataset(),component=fixture.componentInstance;
  fixture.componentRef.setInput('dataset',d);fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  const click=(selector:string)=>{const el=host.querySelector<HTMLButtonElement>(selector);if(!el)throw new Error(selector);el.click();fixture.detectChanges();};
  click('.open-table-designer');click('.footer-create');
  expect(host.querySelectorAll('tfoot td').length).toBe(4);
  const cells=host.querySelectorAll<HTMLButtonElement>('.footer-select');
  cells[0].click();fixture.detectChanges();cells[1].click();fixture.detectChanges();click('.footer-merge');
  expect(host.querySelector('tfoot td[colspan="2"]')).not.toBeNull();
  click('tfoot .footer-select');component.chooseFooterKind('label');fixture.detectChanges();
  const label=host.querySelector<HTMLInputElement>('.footer-label')!;
  label.value='جمع کل';label.dispatchEvent(new Event('input'));fixture.detectChanges();click('.footer-apply');
  expect(host.querySelector('tfoot td')?.textContent).toContain('جمع کل');
  click('.footer-split');expect(host.querySelectorAll('tfoot td').length).toBe(4);
  click('tfoot .footer-select');component.chooseFooterKind('aggregate');component.chooseFooterOperation('percent');
  component.chooseFooterValue(component.layout!.columns[1].columnGuid);
  component.chooseFooterValue(component.layout!.columns[2].columnGuid,true);fixture.detectChanges();click('.footer-apply');
  expect(host.querySelector('tfoot td')?.textContent).toContain('درصد وزنی');
  component.chooseFooterScope('group');fixture.detectChanges();
  expect(host.querySelectorAll('.footer-group-key').length).toBe(4);
  expect(component.footerDesign?.grouping?.keyColumnGuids.length).toBe(1);
  click('.header-select');
  expect(host.querySelector<HTMLButtonElement>('.table-remove-column')?.disabled).toBeTrue();
  const previous=component.layout;component.remove();fixture.detectChanges();expect(component.layout).toBe(previous);
  expect(host.querySelectorAll('tbody tr').length).toBe(d.rows.length);
  click('.footer-discard');expect(host.querySelector('tfoot')).toBeNull();
  expect(host.querySelector<HTMLButtonElement>('.table-remove-column')?.disabled).toBeFalse();
  click('.footer-create');fixture.componentRef.setInput('dataset',{...d,label:'جدید'});fixture.detectChanges();
  expect(component.footerDesign).toBeNull();expect(host.querySelector('tfoot')).toBeNull();
 });
});


describe('RPT-36C.3 pointer interaction contracts',()=>{
 it('moves complete sibling subtrees without changing their identities or field bindings',()=>{
  const d=dataset(),t=createTable(d),h=t.headers;
  const grouped=groupHeaders(t,d,[h[0].headerGuid,h[1].headerGuid],'گروه');
  const g=grouped.headers[0];
  const moved=moveHeaderTo(grouped,d,g.headerGuid,h[3].headerGuid,'after');
  expect(moved.columns.map(c=>c.field.ordinal)).toEqual([3,4,1,2]);
  expect(moved.headers[2]).toEqual(g);
  expect(moved.columns.map(c=>c.columnGuid)).toEqual([t.columns[2].columnGuid,t.columns[3].columnGuid,t.columns[0].columnGuid,t.columns[1].columnGuid]);
  const nested=moveHeaderTo(moved,d,h[1].headerGuid,h[0].headerGuid,'before');
  expect(nested.columns.map(c=>c.field.ordinal)).toEqual([3,4,2,1]);
  assertTiled(nested,d);
  expect(grouped.columns.map(c=>c.field.ordinal)).toEqual([1,2,3,4]);
  expect(()=>moveHeaderTo(grouped,d,h[0].headerGuid,h[2].headerGuid,'after')).toThrow();
  expect(()=>moveHeaderTo(grouped,d,g.headerGuid,h[0].headerGuid,'before')).toThrow();
  expect(()=>moveHeaderTo(grouped,d,g.headerGuid,g.headerGuid,'before')).toThrow();
 });
 it('clamps fractional and extreme pointer widths and rejects nonfinite inputs',()=>{
  expect(clampColumnWidth(23)).toBe(24);expect(clampColumnWidth(1201)).toBe(1200);
  expect(clampColumnWidth(120.7)).toBe(121);
  expect(()=>clampColumnWidth(NaN)).toThrow();expect(()=>clampColumnWidth(Infinity)).toThrow();
 });
});
describe('RPT-36C.3 actual table pointer controls',()=>{
 function setup(){
  TestBed.configureTestingModule({imports:[ReportTableDesignerComponent],providers:[provideHttpClient(),provideNoopAnimations()]});
  const fixture=TestBed.createComponent(ReportTableDesignerComponent);
  fixture.componentRef.setInput('dataset',dataset());fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLButtonElement>('.open-table-designer')!.click();fixture.detectChanges();
  return {fixture,host,component:fixture.componentInstance};
 }
 it('reorders via RTL native drag events, rejects foreign drags and preserves footer geometry',()=>{
  const {fixture,host,component}=setup();
  const buttons=()=>Array.from(host.querySelectorAll<HTMLButtonElement>('.header-select'));
  const target=buttons()[2].closest('th')!;
  spyOn(target,'getBoundingClientRect').and.returnValue(new DOMRect(100,0,120,40));
  const transfer=new DataTransfer();
  function fire(el:HTMLElement,type:string,x:number,dt=transfer){
   const event=new DragEvent(type,{bubbles:true,cancelable:true,clientX:x,dataTransfer:dt});
   el.dispatchEvent(event);fixture.detectChanges();return event;
  }
  expect(fire(target,'dragover',110).defaultPrevented).toBeFalse();
  fire(buttons()[0],'dragstart',200);
  expect(fire(target,'dragover',110).defaultPrevented).toBeTrue();
  expect(target.classList.contains('drop-after')).toBeTrue();
  fire(target,'drop',110);
  expect(component.layout?.columns.map(c=>c.field.ordinal)).toEqual([2,3,1,4]);
  expect(component.dropTarget).toBeNull();
  const before=component.layout;
  component.addFooter();fixture.detectChanges();
  expect(buttons()[0].draggable).toBeFalse();
  fire(buttons()[0],'dragstart',200);fire(target,'drop',210);
  expect(component.layout).toBe(before);
  expect(component.footerDesign?.footer.rows[0].cells.length).toBe(4);
 });
 it('previews RTL pointer resize, commits on release, cancels and supports keyboard with footer intact',()=>{
  const {fixture,host,component}=setup();
  component.addFooter();fixture.detectChanges();
  const handle=host.querySelector<HTMLButtonElement>('.column-resize-handle')!;
  // Synthetic DOM events have no active hardware pointer. Stub only native capture.
  spyOn(handle,'setPointerCapture');spyOn(handle,'hasPointerCapture').and.returnValue(true);spyOn(handle,'releasePointerCapture');
  const pointer=(type:string,x:number,pointerId=7)=>{
   handle.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,button:0,isPrimary:true,pointerId,clientX:x,pointerType:'mouse'}));
   fixture.detectChanges();
  };
  pointer('pointerdown',300);pointer('pointermove',250);
  expect(component.layout?.columns[0].width).toBe(120);
  expect(handle.getAttribute('aria-valuenow')).toBe('170');
  expect(host.querySelector('col')?.style.width).toBe('170px');
  pointer('pointermove',100,8);expect(handle.getAttribute('aria-valuenow')).toBe('170');
  pointer('pointerup',250);expect(component.layout?.columns[0].width).toBe(170);
  expect(component.footerDesign?.footer.rows[0].cells.length).toBe(4);
  pointer('pointerdown',300);pointer('pointermove',-2000);
  expect(handle.getAttribute('aria-valuenow')).toBe('1200');
  pointer('pointercancel',-2000);expect(handle.getAttribute('aria-valuenow')).toBe('170');
  pointer('pointerdown',300);pointer('pointermove',500);
  expect(handle.getAttribute('aria-valuenow')).toBe('24');
  handle.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));fixture.detectChanges();
  expect(handle.getAttribute('aria-valuenow')).toBe('170');
  handle.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',shiftKey:true,bubbles:true,cancelable:true}));fixture.detectChanges();
  expect(component.layout?.columns[0].width).toBe(171);
  handle.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}));fixture.detectChanges();
  expect(component.layout?.columns[0].width).toBe(24);
  pointer('pointerdown',300);pointer('pointermove',200);
  fixture.componentRef.setInput('dataset',{...dataset(),label:'جدید'});fixture.detectChanges();
  expect(component.layout).toBeUndefined();expect(component.footerDesign).toBeNull();
  expect(host.querySelector('.column-resize-handle')).toBeNull();
 });
});
