/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {IndependentVisualLayoutComponent} from './independent-visual-layout.component';
import type {IndependentLayoutState,IndependentLayoutDocument} from './independent-layout';
import type {IndependentReportPreview} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import {createVisualBlock,freezeVisual,quickVisual,VisualLayout} from './independent-visual-layout';
import {pivotField,type PivotDefinition,type PivotResult} from './independent-pivot';
import type {ExpressionProgram,ExpressionPreview} from './independent-expression';
import {visualChartModel} from './independent-visual-chart';
import {createTable} from './report-table-layout';

describe('RPT-39A visual flow authoring',()=>{
 const reportGuid='ea072bd7-9fc8-46ae-bbef-a6df7290898a';
 const revision='8cdb21e1-138f-484d-b889-033c71df5311',newRevision='ca998d9d-77a4-4a2e-b6e8-b03a4649e123';
 const otherRevision='4afdad09-8140-4309-9dba-52c5126eb139';
 const root='http://localhost:1006/Report/Report/Designer/IndependentReports';
 const preview:IndependentReportPreview={guid:reportGuid,name:'گزارش آزمایش',metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800,datasets:[
  {datasetGuid:'e7fa7784-0255-4efa-b430-5291a3863190',label:'آزمایش‌ها',previewLimit:100,hasMore:true,
   columns:[{ordinal:1,label:'مقدار',sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true},{ordinal:2,label:'گروه',sqlType:231,sqlTypeName:'nvarchar',maxLength:20,precision:0,scale:0,nullable:true}],
   rows:Array.from({length:10},(_,i)=>[String(i+1),'گروه'])},
  {datasetGuid:'84310ba2-45f1-4268-b74c-199ce8e83753',label:'دوم',previewLimit:100,hasMore:false,
   columns:[{ordinal:1,label:'نام',sqlType:231,sqlTypeName:'nvarchar',maxLength:20,precision:0,scale:0,nullable:true}],rows:[['تهران']]}
 ]};
 const inputs:ParameterInput[]=[{parameterId:'2f4d0d83-abf0-49db-a438-f9aa090c9fa1',value:{mode:'value',values:['1']}}];
 const state=(document:IndependentLayoutDocument|null,revisionGuid:string|null):IndependentLayoutState=>({reportGuid,revisionGuid,document});
 function setup(){
  TestBed.configureTestingModule({imports:[IndependentVisualLayoutComponent],providers:[provideHttpClient(),provideHttpClientTesting(),
   {provide:Report_BASE_URL,useValue:'http://localhost:1006'}]});
  const fixture=TestBed.createComponent(IndependentVisualLayoutComponent),c=fixture.componentInstance;
  fixture.componentRef.setInput('preview',preview);fixture.componentRef.setInput('inputs',inputs);fixture.detectChanges();
  const http=TestBed.inject(HttpTestingController),host=fixture.nativeElement as HTMLElement;
  const click=(selector:string)=>{
   const el=host.querySelector<HTMLButtonElement>(selector);
   if(!el||el.disabled)throw new Error('Missing button '+selector);el.click();fixture.detectChanges();
  };
  const open=(s:IndependentLayoutState)=>{
   const req=http.expectOne(root+'/Layout/Open');expect(req.request.body).toEqual({reportGuid,inputs});
   req.flush(s);fixture.detectChanges();
  };
  return {fixture,c,http,host,click,open};
 }
 it('converts Quick flow, validates kind-specific allowed shape and retains order without data values',()=>{
  const visual=quickVisual(preview);
  expect(visual.blocks.map(b=>b.kind)).toEqual(['text','table','table']);
  expect(visual.blocks.slice(1).map(b=>b.datasetGuid)).toEqual(preview.datasets.map(d=>d.datasetGuid));
  expect(visual.blocks[0].text).toBe(preview.name);
  expect(JSON.stringify(visual)).not.toContain('rows');
  const b=visual.blocks[0],table=visual.blocks[1];
  expect(()=>freezeVisual(preview,{contractVersion:1,blocks:[b,b]})).toThrow();
  expect(()=>freezeVisual(preview,{contractVersion:1,blocks:[{...table,datasetGuid:revision}]})).toThrow();
  expect(()=>freezeVisual(preview,{contractVersion:1,blocks:[{...table,text:'other'}]})).toThrow();
  expect(()=>freezeVisual(preview,{contractVersion:1,blocks:[{...b,text:'\u0000'}]})).toThrow();
  expect(()=>freezeVisual(preview,{contractVersion:1,blocks:[{...createVisualBlock('spacer'),heightMm:121}]})).toThrow();
  expect(freezeVisual(preview,null)).toBeNull();
 });
 it('edits the real canvas, renders sample rows, undoes/duplicates, and saves/reset only the visual draft',()=>{
  const {fixture,c,http,host,click,open}=setup();
  const table=createTable(preview.datasets[0]);
  const doc:IndependentLayoutDocument={contractVersion:1,tables:[{table,footer:null,grouping:null}]};
  open(state(doc,revision));
  expect(host.querySelector('.visual-paper')).toBeNull();
  click('.visual-convert');expect(c.blocks.length).toBe(3);
  expect(host.querySelectorAll('.paper-table').length).toBe(2);
  expect(host.querySelectorAll('.paper-table tbody tr').length).toBe(6);
  click('[data-add="divider"]');expect(c.blocks[1].kind).toBe('divider');
  click('.visual-move-down');expect(c.blocks[2].kind).toBe('divider');
  click('.visual-duplicate');expect(c.blocks.length).toBe(5);
  click('.visual-undo');expect(c.blocks.length).toBe(4);
  click('.visual-redo');expect(c.blocks.length).toBe(5);
  click('.visual-remove');expect(c.blocks.length).toBe(4);
  const local=c.draft!;
  click('.visual-save');
  const save=http.expectOne(root+'/Layout/Visual/Save');
  expect(save.request.body).toEqual({reportGuid,expectedRevisionGuid:revision,visualLayout:local,inputs});
  save.flush(state({...doc,visualLayout:local},newRevision));fixture.detectChanges();
  expect(c.dirty).toBeFalse();
  expect(c.baseline?.tables[0].table.tableGuid).toBe(table.tableGuid);
  click('.visual-quick');expect(c.confirmQuick).toBeTrue();
  click('.visual-confirm-quick');expect(c.draft).toBeNull();expect(c.dirty).toBeTrue();
  click('.visual-save');
  const reset=http.expectOne(root+'/Layout/Visual/Save');expect(reset.request.body.visualLayout).toBeNull();
  expect(reset.request.body.expectedRevisionGuid).toBe(newRevision);
  reset.flush(state(doc,otherRevision));fixture.detectChanges();
  expect(c.dirty).toBeFalse();expect(c.baseline?.tables[0].table.tableGuid).toBe(table.tableGuid);
  http.verify();
 });
 it('retains the local draft after a stale save and requires explicit revision reconciliation',()=>{
  const {fixture,c,http,click,open}=setup();
  const doc:IndependentLayoutDocument={contractVersion:1,tables:[]};
  open(state(doc,revision));click('.visual-convert');
  const local=c.draft!;
  click('.visual-save');http.expectOne(root+'/Layout/Visual/Save').flush({message:'stale'},{status:400,statusText:'Bad Request'});
  fixture.detectChanges();expect(c.uncertain).toBeTrue();expect(c.draft).toEqual(local);expect(c.canSave).toBeFalse();
  click('.visual-reload');const remote:VisualLayout={contractVersion:1,blocks:[createVisualBlock('divider')]};
  open(state({...doc,visualLayout:remote},newRevision));expect(c.remote?.revisionGuid).toBe(newRevision);
  click('.visual-keep-local');expect(c.draft).toEqual(local);expect(c.canSave).toBeTrue();
  click('.visual-save');const retry=http.expectOne(root+'/Layout/Visual/Save');
  expect(retry.request.body.expectedRevisionGuid).toBe(newRevision);
  retry.flush(state({...doc,visualLayout:local},otherRevision));fixture.detectChanges();
  expect(c.dirty).toBeFalse();http.verify();
 });
 it('does not open a mismatched report or persist an invalid property',()=>{
  const {fixture,c,http,click,open}=setup();
  open({...state({contractVersion:1,tables:[]},revision),reportGuid:newRevision});
  expect(c.baseline).toBeNull();expect(c.canSave).toBeFalse();
  click('.visual-reload');open(state(null,null));click('.visual-convert');
  const before=c.draft;
  c.update({text:''});fixture.detectChanges();
  expect(c.draft).toEqual(before);expect(c.error).toBeTruthy();expect(c.canSave).toBeFalse();
  c.update({text:'عنوان معتبر'});fixture.detectChanges();expect(c.canSave).toBeTrue();
  http.verify();
 });
 const datasetGuid=preview.datasets[0].datasetGuid;
 const measureGuid='976e1ad4-c359-48da-8a2c-f749a37d64b0';
 const avgGuid='0ae8b1ce-12f0-49fa-9adc-5e1b30f24d19';
 const cellGuid='fb663371-915f-437b-bbe1-e0f8e7277f65',conditionGuid='96221974-8919-4bf8-ac56-b83078687150';
 const pivot:PivotDefinition={contractVersion:2,datasetGuid,rowDimensions:[pivotField(preview.datasets[0].columns[0])],
  columnDimensions:[pivotField(preview.datasets[0].columns[1])],rowSubtotals:false,columnSubtotals:false,
  measures:[{measureGuid,label:'تعداد',operation:'countRows',value:null},
   {measureGuid:avgGuid,label:'میانگین',operation:'avg',value:pivotField(preview.datasets[0].columns[0])}]};
 const matrix:PivotResult={datasetGuid,sourceRows:6,measures:pivot.measures,columns:[['A'],['B']],
  rows:[{key:['1'],cells:[['2','1.25'],['4','2.75']],totals:['6','2.25']}],
  columnTotals:[['2','1.25'],['4','2.75']],grandTotals:['6','2.25']};
 const program:ExpressionProgram={contractVersion:1,datasetGuid,scope:'row',bindings:[],definitions:[
  {cellGuid,label:'نتیجه',valueType:'number',expression:{kind:'literal',literalType:'number',literal:'1.25'},
   conditionalFormat:{conditionCellGuid:conditionGuid,tone:'warning',wholeRow:false}},
  {cellGuid:conditionGuid,label:'شرط',valueType:'boolean',expression:{kind:'literal',literalType:'boolean',literal:'true'}}]};
 const formulaResult:ExpressionPreview={reportGuid,datasetGuid,scope:'row',complete:true,rowsRead:6,hasMore:false,
  symbols:[],rows:Array.from({length:6},()=>[{cellGuid,valueType:'number',value:'1.25'},
   {cellGuid:conditionGuid,valueType:'boolean',value:'true'}]),values:[]};
 it('executes saved data blocks at the opened revision, shares the pivot matrix and retains exact formatted cells',()=>{
  const {fixture,c,http,host,click,open}=setup();
  open(state({contractVersion:1,tables:[],pivots:[pivot],expressions:[program]},revision));
  click('.visual-convert');
  expect(c.blocks.map(b=>b.kind)).toEqual(['text','table','pivot','rowExpressions','table']);
  click('[data-kind="pivot"] .visual-preview-data');
  const req=http.expectOne(root+'/Pivot/SavedPreview');
  expect(req.request.body).toEqual({reportGuid,expectedRevisionGuid:revision,datasetGuid,inputs});
  req.flush({reportGuid,revisionGuid:revision,result:matrix});fixture.detectChanges();
  expect(host.querySelector('.visual-pivot-table')?.textContent).toContain('1.25');
  click('[data-add="pivotChart"]');
  const chart=c.selected!;
  expect(c.pivotResult(chart)).toEqual(matrix);
  expect(host.querySelector('app-independent-visual-chart')).not.toBeNull();
  http.expectNone(root+'/Pivot/SavedPreview');
  c.updateChartMode({target:{value:'stacked'}} as unknown as Event);
  expect(c.selected?.chartMode).toBe('stacked');
  c.updateMeasure({target:{value:avgGuid}} as unknown as Event);
  expect(c.selected?.chartMode).toBe('grouped');
  c.updateChartMode({target:{value:'stacked'}} as unknown as Event);
  expect(c.selected?.chartMode).toBe('grouped');fixture.detectChanges();
  click('[data-kind="rowExpressions"] .visual-preview-data');
  const expr=http.expectOne(root+'/Expressions/SavedPreview');
  expect(expr.request.body).toEqual({reportGuid,expectedRevisionGuid:revision,datasetGuid,scope:'row',inputs});
  expr.flush({reportGuid,revisionGuid:revision,result:formulaResult});fixture.detectChanges();
  expect(host.querySelectorAll('app-independent-rendered-expression tbody tr').length).toBe(5);
  expect(host.querySelectorAll('app-independent-rendered-expression td[data-tone="warning"]').length).toBe(5);
  expect(host.querySelector('app-independent-rendered-expression')?.textContent).toContain('1.25');
  click('.visual-save');
  const save=http.expectOne(root+'/Layout/Visual/Save');
  expect(save.request.body.visualLayout.blocks.find((b:{kind:string})=>b.kind==='pivotChart').measureGuid).toBe(avgGuid);
  save.flush(state({contractVersion:1,tables:[],pivots:[pivot],expressions:[program],visualLayout:c.draft},newRevision));
  fixture.detectChanges();expect(c.pivotResult(chart)).toBeUndefined();expect(c.dirty).toBeFalse();http.verify();
 });
 it('rejects stale data and requires repairing orphaned saved blocks without discarding the draft',()=>{
  const {fixture,c,http,click,open}=setup();
  const block=createVisualBlock('pivot',datasetGuid);
  const doc:IndependentLayoutDocument={contractVersion:1,tables:[],pivots:[pivot],visualLayout:{contractVersion:1,blocks:[block,createVisualBlock('text')]}};
  open(state(doc,revision));click('[data-kind="pivot"] .visual-preview-data');
  http.expectOne(root+'/Pivot/SavedPreview').flush({reportGuid,revisionGuid:newRevision,result:matrix});
  fixture.detectChanges();expect(c.previewError(block)).toBeTruthy();expect(c.pivotResult(block)).toBeUndefined();
  click('.visual-reload');open(state({...doc,pivots:[]},newRevision));
  expect(c.blocks[0]).toEqual(block);expect(c.missingSources).toBe(1);
  click('.visual-move-down');expect(c.canSave).toBeFalse();
  click('.visual-remove');expect(c.missingSources).toBe(0);expect(c.canSave).toBeTrue();http.verify();
 });
 it('excludes subtotal axes and retains exact numeric strings for chart tooltips',()=>{
  const definition={...pivot,rowDimensions:[...pivot.rowDimensions,{...pivot.rowDimensions[0],ordinal:3}],
   columnDimensions:[...pivot.columnDimensions,{...pivot.columnDimensions[0],ordinal:4}],rowSubtotals:true,columnSubtotals:true};
  const exact='12345678901234567890.12345678';
  const nested:PivotResult={...matrix,columns:[['B','b'],['B']],rows:[
   {key:['A','a'],cells:[[exact,'1'],['7','1']],totals:['7','1']},
   {key:['A'],cells:[['7','1'],['7','1']],totals:['7','1']}],
   columnTotals:[['7','1'],['7','1']],grandTotals:['7','1']};
  const chart=visualChartModel(nested,definition,measureGuid,'stacked');
  expect(chart.labels).toEqual(['A / a']);expect(chart.series).toEqual([{label:'B / b',values:[exact]}]);
  expect(chart.partial).toBeFalse();
  expect(()=>visualChartModel(nested,definition,avgGuid,'stacked')).toThrow();
 });

});
