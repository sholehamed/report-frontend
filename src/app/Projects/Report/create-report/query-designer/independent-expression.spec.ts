/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {IndependentReportService} from './independent-report.service';
import {ExpressionCatalog,ExpressionProgram,ExpressionPreview,ExpressionValidation,verifiedExpressionCatalog,verifiedExpressionPreview,verifiedSavedExpression,verifiedExpressionValidation} from './independent-expression';

const reportGuid='ea072bd7-9fc8-46ae-bbef-a6df7290898a';
const datasetGuid='e7fa7784-0255-4efa-b430-5291a3863190';
const revisionGuid='a10a508b-f0cb-43aa-86c7-62c382bddbc3';
const symbolGuid='96221974-8919-4bf8-ac56-b83078687150';
const cellGuid='fb663371-915f-437b-bbe1-e0f8e7277f65';
const field={ordinal:1,sqlType:56,maxLength:4,precision:10,scale:0,nullable:true};
const program:ExpressionProgram={contractVersion:1,datasetGuid,scope:'dataset',
 bindings:[{symbolGuid,sourceKind:'aggregate',operation:'countRows'}],
 definitions:[{cellGuid,label:'تعداد',valueType:'number',expression:{kind:'reference',referenceGuid:symbolGuid}}]};
const symbols=[{symbolGuid,sourceKind:'aggregate' as const,valueType:'number' as const,label:'تعداد'}];
const preview:ExpressionPreview={reportGuid,datasetGuid,scope:'dataset',complete:true,rowsRead:104,hasMore:true,
 symbols,rows:[],values:[{cellGuid,valueType:'number',value:'104'}]};
const validation:ExpressionValidation={reportGuid,program,symbols,requiresComplete:true};
const catalog:ExpressionCatalog={reportGuid,datasetGuid,scope:'dataset',fields:[{field,label:'تعداد',valueType:null,aggregates:['count','sum']}],
 parameters:[],datasetAggregates:['countRows'],functions:[{kind:'add',operands:['number','number'],resultType:'number'}],
 maxSymbols:256,maxDefinitions:64,maxNodes:512,maxDepth:12,maxTextLength:4096};
const inputs=[{parameterId:'p1',value:{mode:'null' as const,values:[]}}];

describe('RPT-38g expression client',()=>{
 it('uses the five typed POST routes with immutable bodies and explicit revisions',()=>{
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:'http://localhost:1006/'}]});
  const api=TestBed.inject(IndependentReportService),http=TestBed.inject(HttpTestingController);
  const base='http://localhost:1006/Report/Report/Designer/IndependentReports/Expressions/';
  const draft=structuredClone(program);
  api.expressionCatalog(reportGuid,datasetGuid,'dataset',inputs).subscribe();
  let req=http.expectOne(base+'Catalog');
  expect(req.request.method).toBe('POST');
  expect(req.request.body).toEqual({reportGuid,datasetGuid,scope:'dataset',inputs});req.flush(catalog);
  api.expressionValidate(reportGuid,draft,inputs).subscribe();
  draft.definitions[0].label='تغییر';
  req=http.expectOne(base+'Validate');expect(req.request.body).toEqual({reportGuid,program,inputs});req.flush(validation);
  api.expressionPreview(reportGuid,program,inputs).subscribe();
  req=http.expectOne(base+'Preview');expect(req.request.body).toEqual({reportGuid,program,inputs});req.flush(preview);
  api.expressionSave(reportGuid,null,[program],inputs).subscribe();
  req=http.expectOne(base+'Save');expect(req.request.body).toEqual({reportGuid,expectedRevisionGuid:null,expressions:[program],inputs});
  req.flush({reportGuid,revisionGuid,document:{contractVersion:1,tables:[],expressions:[program]}});
  api.savedExpressionPreview(reportGuid,revisionGuid,datasetGuid,'dataset',inputs).subscribe();
  req=http.expectOne(base+'SavedPreview');expect(req.request.body).toEqual({reportGuid,expectedRevisionGuid:revisionGuid,datasetGuid,scope:'dataset',inputs});
  req.flush({reportGuid,revisionGuid,result:preview});http.verify();
 });
 it('accepts verified catalog and denies mismatched field shapes and unknown functions',()=>{
  expect(verifiedExpressionCatalog(catalog,reportGuid,datasetGuid,'dataset',[field])).toEqual(catalog);
  expect(()=>verifiedExpressionCatalog(catalog,reportGuid,datasetGuid,'dataset',[{...field,sqlType:127}])).toThrow();
  expect(()=>verifiedExpressionCatalog({...catalog,fields:[{...catalog.fields[0],valueType:'number'}]},reportGuid,datasetGuid,'dataset',[field])).toThrow();
  expect(()=>verifiedExpressionCatalog({...catalog,functions:[{...catalog.functions[0],kind:'reference'}]},reportGuid,datasetGuid,'dataset',[field])).toThrow();
 });
 it('accepts canonical nullable AST fields but rejects changed program or completeness',()=>{
  const canonical=structuredClone(validation);canonical.program.definitions[0].expression.left=null;
  expect(verifiedExpressionValidation(canonical,reportGuid,program).program.definitions[0].cellGuid).toBe(cellGuid);
  canonical.program.definitions[0].expression.referenceGuid=revisionGuid;
  expect(()=>verifiedExpressionValidation(canonical,reportGuid,program)).toThrow();
  expect(()=>verifiedExpressionValidation({...validation,requiresComplete:false},reportGuid,program)).toThrow();
 });
 it('renders only server values and denies incomplete aggregates, mismatched cells and stale saved revisions',()=>{
  expect(verifiedExpressionPreview(preview,reportGuid,program).values[0].value).toBe('104');
  expect(()=>verifiedExpressionPreview({...preview,complete:false,rowsRead:100},reportGuid,program)).toThrow();
  expect(()=>verifiedExpressionPreview({...preview,values:[{...preview.values[0],cellGuid:revisionGuid}]},reportGuid,program)).toThrow();
  expect(()=>verifiedExpressionPreview({...preview,values:[{...preview.values[0],value:'1e2'}]},reportGuid,program)).toThrow();
  expect(()=>verifiedSavedExpression({reportGuid,revisionGuid,result:preview},reportGuid,cellGuid,program)).toThrow();
  expect(verifiedSavedExpression({reportGuid,revisionGuid,result:preview},reportGuid,revisionGuid,program).values).toEqual(preview.values);
 });
 it('accepts topological dependency order but rejects substituted operands and duplicate results',()=>{
  const dependentGuid='a10a508b-f0cb-43aa-86c7-62c382bddbc3';
  const requested:ExpressionProgram={...program,definitions:[
   {cellGuid:dependentGuid,label:' نسبت ',valueType:'number',expression:{kind:'divide',left:{kind:'reference',referenceGuid:cellGuid},right:{kind:'literal',literalType:'number',literal:'2'}}},
   ...program.definitions]};
  const canonical=structuredClone(requested);
  canonical.definitions.reverse();canonical.definitions[1].label='نسبت';
  const response:ExpressionValidation={...validation,program:canonical};
  expect(verifiedExpressionValidation(response,reportGuid,requested)).toEqual(response);
  const tampered=structuredClone(response);tampered.program.definitions[1].expression.right!.literal='3';
  expect(()=>verifiedExpressionValidation(tampered,reportGuid,requested)).toThrow();
  expect(()=>verifiedExpressionPreview({...preview,values:[preview.values[0],preview.values[0]]},reportGuid,requested)).toThrow();
 });
 it('rejects conditional format substitutions in canonical validation',()=>{
  const request=structuredClone(program);
  request.definitions.push({cellGuid:revisionGuid,label:'شرط',valueType:'boolean',expression:{kind:'literal',literalType:'boolean',literal:'true'}});
  request.definitions[0].conditionalFormat={conditionCellGuid:revisionGuid,tone:'warning',wholeRow:false};
  const canonical={...validation,program:structuredClone(request)};
  expect(verifiedExpressionValidation(canonical,reportGuid,request)).toEqual(canonical);
  canonical.program.definitions[0].conditionalFormat!.tone='negative';
  expect(()=>verifiedExpressionValidation(canonical,reportGuid,request)).toThrow();
 });
 it('validates row preview limits, null results and exact cell shape',()=>{
  const rowProgram:ExpressionProgram={...program,scope:'row',bindings:[],definitions:[{...program.definitions[0],expression:{kind:'literal',literalType:'number',literal:null}}]};
  const row:ExpressionPreview={...preview,scope:'row',complete:false,rowsRead:100,hasMore:true,symbols:[],values:[],
   rows:Array.from({length:100},()=>[{cellGuid,valueType:'number',value:null}])};
  expect(verifiedExpressionPreview(row,reportGuid,rowProgram).rows.length).toBe(100);
  expect(()=>verifiedExpressionPreview({...row,rows:row.rows.slice(1)},reportGuid,rowProgram)).toThrow();
  expect(()=>verifiedExpressionPreview({...row,rowsRead:101},reportGuid,rowProgram)).toThrow();
 });
});
