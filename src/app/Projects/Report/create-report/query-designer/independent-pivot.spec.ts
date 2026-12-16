/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {SimpleChange} from '@angular/core';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {Subject,of} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {IndependentReportService,IndependentReportPreview} from './independent-report.service';
import {IndependentPivotComponent} from './independent-pivot.component';
import {PivotDefinition,PivotResult,pivotField,verifiedPivotResult} from './independent-pivot';

import {PivotFormula,freezeFormula} from './pivot-formula';

const datasetGuid='e7fa7784-0255-4efa-b430-5291a3863190';
const reportGuid='ea072bd7-9fc8-46ae-bbef-a6df7290898a';
const columns=[1,2,3,4].map(ordinal=>({ordinal,label:'فیلد '+ordinal,sqlType:56,sqlTypeName:'int',maxLength:4,precision:10,scale:0,nullable:true}));
const preview:IndependentReportPreview={guid:reportGuid,name:'گزارش',metadataVerified:true,previewLimitPerDataset:100,totalPreviewLimit:800,
 datasets:[{datasetGuid,label:'آزمایش‌ها',columns,rows:[],hasMore:true,previewLimit:100}]};
const inputs=[{parameterId:'p1',value:{mode:'null' as const,values:[]}}];
function configure(c:IndependentPivotComponent){
 c.preview=preview;c.inputs=inputs;c.chooseDataset(datasetGuid);c.addAxis('row',1);c.addAxis('row',2);
 c.addAxis('column',3);c.addMeasure();c.setOperation(c.measures[0],'sum');c.setValue(c.measures[0],4);
 c.updateLabel(c.measures[0],'مجموع');c.setSubtotal('row',true);
}
function response(d:PivotDefinition):PivotResult{
 return {datasetGuid,sourceRows:104,measures:d.measures,columns:[['X']],rows:[
 {key:['A',null],cells:[['1283.36']],totals:['1283.36']},
 {key:['A'],cells:[['1283.36']],totals:['1283.36']}],columnTotals:[['1283.36']],grandTotals:['1283.36']};
}
describe('RPT-37e pivot designer',()=>{
 it('sends exact field shapes and applied parameters to the advanced endpoint',()=>{
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:'http://localhost:1006/'}]});
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const c=new IndependentPivotComponent(api);configure(c);c.generate();
  const req=http.expectOne('http://localhost:1006/Report/Report/Designer/IndependentReports/Pivot/AdvancedPreview');
  expect(req.request.method).toBe('POST');
  const definition:PivotDefinition=req.request.body.definition;
  expect(req.request.body).toEqual({reportGuid,inputs,definition});
  expect(definition.rowDimensions).toEqual(columns.slice(0,2).map(pivotField));
  expect(definition.columnDimensions).toEqual([pivotField(columns[2])]);
  expect(definition.measures[0].value).toEqual(pivotField(columns[3]));
  expect(definition.rowSubtotals).toBeTrue();
  req.flush(response(definition));expect(c.result?.sourceRows).toBe(104);
  expect(c.result?.grandTotals).toEqual(['1283.36']);expect(c.busy).toBeFalse();
  c.ngOnDestroy();http.verify();
 });
 it('rejects duplicate axes and invalid values, and cancels pending requests when inputs change',()=>{
  const api=jasmine.createSpyObj<IndependentReportService>('api',['advancedPivotPreview']);
  const pending=new Subject<PivotResult>();api.advancedPivotPreview.and.returnValue(pending);
  const c=new IndependentPivotComponent(api);configure(c);c.addAxis('column',1);expect(c.columns).toEqual([3]);
  c.moveAxis('row',1,-1);expect(c.rows).toEqual([2,1]);c.generate();
  expect(c.busy).toBeTrue();const d=api.advancedPivotPreview.calls.mostRecent().args[1];
  c.inputs=[];c.ngOnChanges({inputs:new SimpleChange(inputs,[],false)});
  pending.next(response(d));expect(c.result).toBeNull();expect(c.busy).toBeFalse();expect(c.open).toBeFalse();
  c.ngOnDestroy();
 });
 it('renders actual returned values, subtotal and NULL without recomputing in JavaScript',()=>{
  const api=jasmine.createSpyObj<IndependentReportService>('api',['advancedPivotPreview']);
  api.advancedPivotPreview.and.callFake((_id,d)=>of(response(d)));
  TestBed.configureTestingModule({imports:[IndependentPivotComponent],providers:[provideHttpClient(),provideNoopAnimations(),{provide:IndependentReportService,useValue:api}]});
  const fixture=TestBed.createComponent(IndependentPivotComponent);
  fixture.componentRef.setInput('preview',preview);fixture.componentRef.setInput('inputs',inputs);fixture.detectChanges();
  const c=fixture.componentInstance;c.toggle();configure(c);c.generate();fixture.detectChanges();
  const el=fixture.nativeElement as HTMLElement;
  expect(el.querySelector('.pivot-matrix')?.textContent).toContain('1283.36');
  expect(el.querySelector('.pivot-matrix .subtotal')?.textContent).toContain('جمع میانی');
  expect(el.querySelector('.pivot-matrix')?.textContent).toContain('NULL');
  expect(el.querySelector('.pivot-matrix tfoot')?.textContent).toContain('جمع کل');
  fixture.destroy();
 });
 it('denies mismatched measure, duplicate key, unknown prefix and wrong matrix widths',()=>{
  const api=jasmine.createSpyObj<IndependentReportService>('api',['advancedPivotPreview']);
  api.advancedPivotPreview.and.returnValue(new Subject<PivotResult>());
  const c=new IndependentPivotComponent(api);configure(c);c.generate();
  const d=api.advancedPivotPreview.calls.mostRecent().args[1],v=response(d);
  expect(()=>verifiedPivotResult({...v,datasetGuid:reportGuid},d)).toThrow();
  expect(()=>verifiedPivotResult({...v,grandTotals:[]},d)).toThrow();
  expect(()=>verifiedPivotResult({...v,rows:[v.rows[0],v.rows[0]]},d)).toThrow();
  expect(()=>verifiedPivotResult({...v,rows:[v.rows[0],{...v.rows[1],key:['B']}]},d)).toThrow();
  c.ngOnDestroy();
 });
});

describe('RPT-37f calculated pivot measures',()=>{
 function setup(){
  const api=jasmine.createSpyObj<IndependentReportService>('api',['advancedPivotPreview']);
  const c=new IndependentPivotComponent(api);configure(c);
  c.addMeasure();const count=c.measures[1];c.updateLabel(count,'تعداد');
  c.addMeasure();const calculated=c.measures[2];c.updateLabel(calculated,'نسبت');
  c.setOperation(calculated,'formula');
  c.changeKind(calculated,calculated.formula!,'divide',1);
  c.changeReference(calculated,calculated.formula!.left!,c.measures[0].measureGuid);
  c.changeReference(calculated,calculated.formula!.right!,count.measureGuid);
  return {api,c,count,calculated};
 }
 it('builds nested formula trees, preserves references during reorder and sends decimal constants as strings',()=>{
  const {api,c,count,calculated}=setup();
  const original=c.measures[0];
  c.changeKind(calculated,calculated.formula!.left!,'multiply',2);
  c.changeReference(calculated,calculated.formula!.left!.left!,original.measureGuid);
  c.changeKind(calculated,calculated.formula!.left!.right!,'constant',3);
  c.changeConstant(calculated,calculated.formula!.left!.right!,'100.00000001');
  c.moveMeasure(2,-1);c.updateLabel(original,'مجموع اصلاح شده');
  expect(c.formulaText(calculated)).toContain('مجموع اصلاح شده');
  expect(c.canPreview).toBeTrue();
  api.advancedPivotPreview.and.returnValue(new Subject<PivotResult>());
  c.generate();
  const d=api.advancedPivotPreview.calls.mostRecent().args[1];
  expect(d.measures[1].formula).toEqual({kind:'divide',left:{kind:'multiply',left:{kind:'measure',measureGuid:original.measureGuid},right:{kind:'constant',constant:'100.00000001'}},right:{kind:'measure',measureGuid:count.measureGuid}});
  expect(d.measures[0].formula).toBeUndefined();
  c.ngOnDestroy();
 });
 it('blocks incomplete and dangling references instead of silently substituting or deleting them',()=>{
  const {c,count,calculated}=setup();
  expect(c.canPreview).toBeTrue();
  c.removeMeasure(c.measures.indexOf(count));
  expect(c.measures).toContain(calculated);expect(c.formulaValid(calculated)).toBeFalse();expect(c.canPreview).toBeFalse();
  expect(c.formulaText(calculated)).toContain('مقدار نامعتبر');
  c.changeKind(calculated,calculated.formula!.right!,'constant',2);
  c.changeConstant(calculated,calculated.formula!.right!,'0.123456789');
  expect(c.canPreview).toBeFalse();
  c.changeConstant(calculated,calculated.formula!.right!,'0.125');
  expect(c.canPreview).toBeTrue();c.ngOnDestroy();
 });
 it('validates exact server formula echo including nullable wire properties',()=>{
  const {api,c}=setup();
  api.advancedPivotPreview.and.returnValue(new Subject<PivotResult>());c.generate();
  const d=api.advancedPivotPreview.calls.mostRecent().args[1];
  const wire=(n:PivotFormula):PivotFormula=>({kind:n.kind,measureGuid:n.measureGuid??null,constant:n.constant??null,left:n.left?wire(n.left):null,right:n.right?wire(n.right):null});
  const values=['1283.36','104','12.34'];
  const v:PivotResult={...response(d),measures:d.measures.map(m=>({...m,formula:m.formula?wire(m.formula):null})),rows:[{key:['A',null],cells:[values],totals:values},{key:['A'],cells:[values],totals:values}],columnTotals:[values],grandTotals:values};
  expect(verifiedPivotResult(v,d).grandTotals).toEqual(values);
  const tampered={...v,measures:v.measures.map((m,i)=>i===2?{...m,formula:{kind:'constant' as const,constant:'42'}}:m)};
  expect(()=>verifiedPivotResult(tampered,d)).toThrow();c.ngOnDestroy();
 });
 it('rejects invalid formula references, malformed leaves and excessive depth',()=>{
  const ids=new Set(['base']);
  expect(()=>freezeFormula({kind:'measure',measureGuid:'other'},ids)).toThrow();
  expect(()=>freezeFormula({kind:'constant',constant:'1e3'},ids)).toThrow();
  expect(()=>freezeFormula({kind:'constant',constant:'1',left:{kind:'constant',constant:'2'}},ids)).toThrow();
  let deep:PivotFormula={kind:'measure',measureGuid:'base'};
  for(let i=0;i<8;i++)deep={kind:'add',left:deep,right:{kind:'constant',constant:'1'}};
  expect(()=>freezeFormula(deep,ids)).toThrow();
 });
 it('renders nested operands and invalid formula warning in the actual Angular template',()=>{
  const api=jasmine.createSpyObj<IndependentReportService>('api',['advancedPivotPreview']);
  TestBed.configureTestingModule({imports:[IndependentPivotComponent],providers:[provideHttpClient(),provideNoopAnimations(),{provide:IndependentReportService,useValue:api}]});
  const fixture=TestBed.createComponent(IndependentPivotComponent);
  fixture.componentRef.setInput('preview',preview);fixture.componentRef.setInput('inputs',inputs);fixture.detectChanges();
  const c=fixture.componentInstance;c.toggle();configure(c);c.addMeasure();const m=c.measures[1];c.setOperation(m,'formula');c.changeKind(m,m.formula!,'divide',1);
  fixture.detectChanges();const el=fixture.nativeElement as HTMLElement;
  expect(el.querySelectorAll('.formula-node').length).toBe(3);
  expect(el.querySelector('.formula-editor [role="alert"]')?.textContent).toContain('فرمول ناقص');
  c.changeReference(m,m.formula!.left!,c.measures[0].measureGuid);
  c.changeKind(m,m.formula!.right!,'constant',2);fixture.detectChanges();
  expect(el.querySelector('.formula-expression')?.textContent).toContain('÷');
  expect(el.querySelector('.formula-editor [role="alert"]')).toBeNull();
  expect(el.querySelector<HTMLButtonElement>('.pivot-generate')?.disabled).toBeFalse();
  fixture.destroy();
 });
});
