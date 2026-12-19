import {TestBed} from '@angular/core/testing';
import type {IndependentSavedDefinition} from './independent-report.service';
import {freezeLayoutPreview,IndependentLayoutPreview,IndependentRenderedExpression} from './independent-layout-preview';
import {IndependentRenderedVisualComponent} from './independent-rendered-visual.component';
import {createVisualBlock} from './independent-visual-layout';
import {pivotField,type PivotDefinition} from './independent-pivot';
import {IndependentRenderedExpressionComponent} from './independent-rendered-expression.component';

describe('RPT-38k saved expression presentation',()=>{
 const id=(n:number)=>'aaaa0000-0000-4000-8000-'+String(n).padStart(12,'0');
 const reportGuid=id(1),datasetGuid=id(2),label='فروش';
 const definition:IndependentSavedDefinition={
  guid:reportGuid,name:label,catalogGuid:id(3),targets:[],metadataVerified:false,executionAllowed:false,
  parameters:{contractVersion:1,parameters:[]},
  manifest:{contractVersion:1,datasets:[{datasetGuid,label,sourceKind:'query',designGuid:id(4)}]}
 };
 function response():IndependentLayoutPreview{
  const columns=[{ordinal:1,sqlType:231,sqlTypeName:'nvarchar',label:'نام',maxLength:80,precision:0,scale:0,nullable:true}];
  const row:IndependentRenderedExpression={datasetGuid,scope:'row',complete:true,rowsRead:1,hasMore:false,values:[],
   columns:[{cellGuid:id(6),label:'عدد',valueType:'number'},{cellGuid:id(7),label:'متن',valueType:'text'}],
   rows:[[{cellGuid:id(7),valueType:'text',value:''},{cellGuid:id(6),valueType:'number',value:'9007199254740993.000001'}]]};
  const summary:IndependentRenderedExpression={datasetGuid,scope:'dataset',complete:true,rowsRead:1,hasMore:false,rows:[],
   columns:[{cellGuid:id(8),label:'وضعیت',valueType:'boolean'}],values:[{cellGuid:id(8),valueType:'boolean',value:null}]};
  return {reportGuid,revisionGuid:id(5),tables:[],expressions:[row,summary],
   preview:{guid:reportGuid,name:label,metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800,
    datasets:[{datasetGuid,label,columns,rows:[['الف']],previewLimit:100,hasMore:false}]}};
 }
 it('supports legacy previews and expressions without a table, projecting only presentation data in column order',()=>{
  const value=response();
  Object.assign(value.expressions![0],{bindings:['internal']});
  Object.assign(value.expressions![0].rows[0][0],{referenceGuid:'internal'});
  const result=freezeLayoutPreview(definition,value);
  expect(JSON.stringify(result)).not.toContain('internal');
  expect(result.expressions![0].rows[0].map(c=>c.value)).toEqual(['9007199254740993.000001','']);
  expect(result.expressions![1].values[0].value).toBeNull();
  delete value.expressions;value.revisionGuid=null;
  expect(freezeLayoutPreview(definition,value)).toEqual(value);
 });
 it('rejects invalid scope, identity, column, row, summary and typed value combinations as one response',()=>{
  const errors:((row:IndependentRenderedExpression,summary:IndependentRenderedExpression)=>void)[]=[
   r=>r.datasetGuid=id(99),r=>r.columns[0].label=' ',r=>r.columns[0].cellGuid=id(7),
   r=>r.rows.length=0,r=>r.rows[0][0].cellGuid=id(6),r=>r.rows[0][1].value='NaN',
   r=>r.rows[0][1].valueType='text',r=>r.rows[0][0].value='x'.repeat(4097),
   r=>r.complete=false,r=>r.hasMore=true,r=>r.rowsRead=2,
   (r,s)=>s.scope=r.scope,(r,s)=>s.values[0].value='yes',(r,s)=>s.rows=r.rows,
   (r,s)=>r.values=s.values,(r,s)=>s.values=[],(r,s)=>s.columns[0].cellGuid=s.values[0].cellGuid=r.columns[0].cellGuid
  ];
  for(const change of errors){
   const value=response();change(value.expressions![0],value.expressions![1]);
   expect(()=>freezeLayoutPreview(definition,value)).withContext(String(change)).toThrow();
  }
  const value=response();value.revisionGuid=null;
  expect(()=>freezeLayoutPreview(definition,value)).toThrow();
 });
 it('distinguishes a limited sample from a complete read and requires a common snapshot',()=>{
  const value=response(),dataset=value.preview.datasets[0],[row,summary]=value.expressions!;
  dataset.rows=Array.from({length:100},()=>['الف']);dataset.hasMore=true;
  row.rows=Array.from({length:100},()=>row.rows[0]);
  for(const item of [row,summary]){item.hasMore=true;item.complete=false;item.rowsRead=100;}
  expect(freezeLayoutPreview(definition,value).expressions![0].complete).toBeFalse();
  summary.rowsRead=104;summary.complete=true;
  expect(()=>freezeLayoutPreview(definition,value)).toThrow();
  row.rowsRead=104;row.complete=true;
  expect(freezeLayoutPreview(definition,value).expressions![0].rows.length).toBe(100);
  row.rows[0][0].value='ف'.repeat(4096);
  row.columns.push(...[9,10].map(n=>({cellGuid:id(n),label:'متن',valueType:'text' as const})));
  row.rows[0].push(...[9,10].map(n=>({...row.rows[0][0],cellGuid:id(n)})));
  expect(()=>freezeLayoutPreview(definition,value)).toThrow();
 });
 it('renders saved conditional cell and row tones only for true and rejects unverified conditions',()=>{
  const value=response(),row=value.expressions![0];
  row.columns.push({cellGuid:id(9),label:'شرط',valueType:'boolean'});
  row.rows[0].push({cellGuid:id(9),valueType:'boolean',value:'true'});
  row.columns[0].conditionalFormat={conditionCellGuid:id(9),tone:'warning',wholeRow:false};
  row.columns[1].conditionalFormat={conditionCellGuid:id(9),tone:'positive',wholeRow:true};
  const fixture=TestBed.createComponent(IndependentRenderedExpressionComponent),host=fixture.nativeElement as HTMLElement;
  const show=()=>{fixture.componentRef.setInput('result',freezeLayoutPreview(definition,value).expressions![0]);fixture.detectChanges();};
  show();
  expect(host.querySelector('tbody tr[data-tone="positive"]')).not.toBeNull();
  expect(host.querySelector('td[data-tone="warning"]')?.textContent).toContain('9007199254740993');
  for(const falseValue of ['false',null]){
   row.rows[0][2].value=falseValue;show();
   expect(host.querySelector('tbody [data-tone]')).toBeNull();
  }
  row.columns[0].conditionalFormat!.conditionCellGuid=id(6);
  expect(()=>freezeLayoutPreview(definition,value)).toThrow();
  row.columns[0].conditionalFormat!.conditionCellGuid=id(9);
  row.columns[0].conditionalFormat!.wholeRow=true;
  expect(()=>freezeLayoutPreview(definition,value)).toThrow();
 });
 it('renders verified row expressions as extra columns alongside the source row, not a second table',()=>{
  const checked=freezeLayoutPreview(definition,response()),fixture=TestBed.createComponent(IndependentRenderedExpressionComponent);
  const host=fixture.nativeElement as HTMLElement;
  fixture.componentRef.setInput('result',checked.expressions![0]);fixture.componentRef.setInput('dataset',checked.preview.datasets[0]);fixture.detectChanges();
  expect(host.querySelectorAll('table').length).toBe(1);
  expect(Array.from(host.querySelectorAll('thead th')).map(e=>e.textContent?.trim())).toEqual(['نام','عدد','متن']);
  expect(Array.from(host.querySelectorAll('tbody td')).map(e=>e.textContent?.trim())).toEqual(['الف','9007199254740993.000001','متن خالی']);
  fixture.componentRef.setInput('dataset',{...checked.preview.datasets[0],datasetGuid:id(99)});fixture.detectChanges();
  expect(host.querySelector('thead th')?.textContent).toContain('ردیف');
  fixture.destroy();
 });
 it('renders literal text, empty strings, exact numeric strings and null distinctly',()=>{
  const value=response();value.expressions![0].columns[0].label='<em>جمع</em>';
  const [row,summary]=freezeLayoutPreview(definition,value).expressions!;
  const fixture=TestBed.createComponent(IndependentRenderedExpressionComponent);
  const host=fixture.nativeElement as HTMLElement;
  fixture.componentRef.setInput('result',row);fixture.detectChanges();
  expect(host.querySelector('em')).toBeNull();expect(host.textContent).toContain('<em>جمع</em>');
  expect(host.textContent).toContain('9007199254740993.000001');expect(host.textContent).toContain('متن خالی');
  fixture.componentRef.setInput('result',summary);fixture.detectChanges();
  expect(host.textContent).toContain('NULL');expect(host.textContent).not.toContain('متن خالی');
 });
 it('validates and renders the ordered saved visual layout, matching the same snapshot',()=>{
  const value=response(),dataset=value.preview.datasets[0];
  dataset.columns.push({...dataset.columns[0],ordinal:2,label:'گروه'});dataset.rows[0].push('B');
  const measureGuid=id(12);
  const pivot:PivotDefinition={contractVersion:2,datasetGuid,rowDimensions:[pivotField(dataset.columns[0])],
   columnDimensions:[pivotField(dataset.columns[1])],rowSubtotals:false,columnSubtotals:false,
   measures:[{measureGuid,label:'تعداد',operation:'countRows',value:null}]};
  value.visualLayout={contractVersion:1,blocks:[
   {...createVisualBlock('text'),text:'<strong>عنوان</strong>'},createVisualBlock('datasetExpressions',datasetGuid),
   createVisualBlock('pivot',datasetGuid),createVisualBlock('table',datasetGuid),createVisualBlock('signature')]};
  value.visualPivots=[{definition:pivot,result:{datasetGuid,sourceRows:1,measures:pivot.measures,columns:[['B']],
   rows:[{key:['الف'],cells:[['1']],totals:['1']}],columnTotals:[['1']],grandTotals:['1']}}];
  const checked=freezeLayoutPreview(definition,value);
  const fixture=TestBed.createComponent(IndependentRenderedVisualComponent);
  fixture.componentRef.setInput('result',checked);fixture.detectChanges();
  const host=fixture.nativeElement as HTMLElement;
  expect(Array.from(host.querySelectorAll('.visual-output-block')).map(b=>b.getAttribute('data-kind')))
   .toEqual(['text','datasetExpressions','pivot','table','signature']);
  expect(host.querySelector('.runtime-pivot tfoot')?.textContent).toContain('1');
  expect(host.querySelector('.visual-text strong')).toBeNull();
  expect(host.querySelector('.visual-text')?.textContent).toContain('<strong>عنوان</strong>');
  expect(host.querySelectorAll('app-independent-rendered-expression').length).toBe(1);
  value.visualPivots[0].result.sourceRows=2;expect(()=>freezeLayoutPreview(definition,value)).toThrow();
  value.visualPivots[0].result.sourceRows=1;
  value.visualLayout.blocks.push(createVisualBlock('pivotChart',datasetGuid,id(99)));
  expect(()=>freezeLayoutPreview(definition,value)).toThrow();
  value.visualLayout.blocks.pop();
  value.visualPivots=[];expect(()=>freezeLayoutPreview(definition,value)).toThrow();
 });

});
