/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {SourceField,OutputDesign,OutputDesignService,columnsChanged,copyColumns,createColumn,groupSourceFields,nextSortPriority,validSort,validAggregateCondition,normalizeNumber,numericResult,validFormula,isAggregate,setPlainSelection,isPlainColumn,changeFormulaKindDraft,formulaConditionInputType} from './output-design.service';
import {newTransformation,transformedType,normalizeTransformations,allowedFunctions} from './field-expression';
describe('Independent report output columns',()=>{
    const field:SourceField={guid:'source',fieldGuid:'physical',reportTableGuid:null,sourceName:'Root',name:'Amount',enName:'Amount',fieldType:'int'};
    it('creates independent columns from one source and copies CASE without mutating baseline',()=>{
        const sum=createColumn(field,'a','sum'),avg=createColumn(field,'b','avg');
        expect(sum.reportFieldGuid).toBe(avg.reportFieldGuid);expect(sum.guid).not.toBe(avg.guid);
        const old=[sum,avg],next=copyColumns(old);next[0].caseDefinition={branches:[{operator:'eq',value:'1',then:'A'}],else:'B'};
        expect(columnsChanged(next,old)).toBeTrue();expect(old[0].caseDefinition).toBeNull();
        expect(columnsChanged([avg],old)).toBeTrue();
    });
    it('keeps repeated physical sources separate by report table instance and labels new columns',()=>{
        const gender={...field,guid:'rf1',fieldGuid:'same-field',reportTableGuid:'join1',sourceName:'پرسنل / جنسیت (ثابت) [Sabet]',sourceLabel:'جنسیت (ثابت)',sourceAlias:'Sabet',name:'عنوان'};
        const employment={...gender,guid:'rf2',reportTableGuid:'join2',sourceName:'پرسنل / استخدام (ثابت) [Sabet_1]',sourceLabel:'استخدام (ثابت)',sourceAlias:'Sabet_1'};
        const groups=groupSourceFields([gender,employment]);
        expect(groups.map(g=>g.id)).toEqual(['join1','join2']);
        expect(createColumn(gender,'c1').label).toContain('جنسیت');
        expect(createColumn(employment,'c2').reportFieldGuid).toBe('rf2');
        expect(groupSourceFields([gender,{...employment,sourceName:gender.sourceName}]).length).toBe(2);
    });
    it('sends CASE and independent ids then restores them from GET',async()=>{
        const base='http://127.0.0.1:1006',url=base+'/Report/Report/Designer/Output';
        TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
        const api=TestBed.inject(OutputDesignService),http=TestBed.inject(HttpTestingController);
        const a=createColumn(field,'a','group');a.caseDefinition={branches:[{operator:'eq',value:'1',then:'فعال'}],else:'سایر'};
        const b=createColumn(field,'b','countDistinct');b.sortDirection='desc';b.sortPriority=1;b.aggregateConditions=[{operator:'gt',values:['10']}];
        const columns=[a,b];
        const response:OutputDesign={reportGuid:'report',reportName:'Test',revision:'new',fields:[field],columns,hiddenColumnCount:0};
        const saved=firstValueFrom(api.save('report','old',columns));const put=http.expectOne(url);
        expect(put.request.body).toEqual({reportGuid:'report',revision:'old',columns});
        put.flush(response);expect((await saved).columns[0].caseDefinition?.branches[0].then).toBe('فعال');
        const loaded=firstValueFrom(api.get('report'));http.expectOne(url+'/report').flush(response);
        const restored=await loaded;expect(restored.columns[0].caseDefinition?.else).toBe('سایر');expect(restored.columns[1].sortPriority).toBe(1);expect(restored.columns[1].aggregateConditions?.[0].values).toEqual(['10']);http.verify();
    });
});

describe('Result rules',()=>{
 const field:SourceField={guid:'f',reportTableGuid:null,sourceName:'پرسنل',name:'نام',fieldType:'text'};
 it('keeps sorting independent of display order and disallows duplicate priorities',()=>{
  const a=createColumn(field,'a'),b=createColumn(field,'b','count');
  a.sortDirection='asc';a.sortPriority=2;b.sortDirection='desc';b.sortPriority=1;
  expect(validSort([a,b])).toBeTrue();expect(validSort([b,a])).toBeTrue();expect(nextSortPriority([a,b])).toBe(3);
  b.sortPriority=2;expect(validSort([a,b])).toBeFalse();
 });
 it('supports count of text and numeric comparisons including Persian digits',()=>{
  const count=createColumn(field,'a','count');expect(numericResult(count,field)).toBeTrue();
  expect(normalizeNumber('۱۲٫۵')).toBe('12.5');
  expect(validAggregateCondition({operator:'between',values:['۱','۲۰']},true)).toBeTrue();
  expect(validAggregateCondition({operator:'gt',values:['x']},true)).toBeFalse();
  expect(validAggregateCondition({operator:'gt',values:['1']},false)).toBeFalse();
  expect(validAggregateCondition({operator:'isNull',values:[]},false)).toBeTrue();
 });
});

describe('Advanced formula definitions',()=>{
 const name:SourceField={guid:'name',reportTableGuid:null,sourceName:'پرسنل',name:'نام',fieldType:'text'};
 const amount:SourceField={...name,guid:'amount',name:'مبلغ',fieldType:'number'};
 const cost:SourceField={...amount,guid:'cost',name:'هزینه'};
 it('distinguishes row expressions from grouped calculations and requires numeric operands',()=>{
  const col=createColumn(amount,'a');col.mode='formula';col.formula={kind:'divide',otherFieldGuid:'cost',conditions:[]};
  expect(validFormula(col.formula,amount,[amount,cost,name])).toBeTrue();expect(isAggregate(col)).toBeFalse();
  expect(validFormula(col.formula,name,[amount,cost,name])).toBeFalse();
  col.formula.kind='ratio';expect(isAggregate(col)).toBeTrue();
 });
 it('requires a permitted condition field, and preserves conditional count of text',()=>{
  const col=createColumn(name,'a');col.mode='formula';col.formula={kind:'countWhere',otherFieldGuid:null,conditions:[{fieldGuid:'amount',operator:'gte',values:['۱۰']}]};
  expect(validFormula(col.formula,name,[name,amount])).toBeTrue();expect(validFormula(col.formula,name,[name])).toBeFalse();expect(numericResult(col,name)).toBeTrue();
 });
});


describe('RPT-18 plain field selection',()=>{
 const a:SourceField={guid:'a',reportTableGuid:null,sourceName:'پرسنل',name:'نام',fieldType:'text'};
 const b:SourceField={...a,guid:'b',name:'نام خانوادگی'};
 it('selects all exactly once, clears only plain columns, and preserves calculations',()=>{
  let id=0;const nextId=()=>String(++id);const calc=createColumn(a,'calc','count');const condition=createColumn(a,'case');condition.caseDefinition={branches:[{operator:'eq',value:'x',then:'A'}],else:'B'};
  const first=setPlainSelection([calc,condition],[a,b,a],true,nextId)!;
  expect(first.length).toBe(4);
  expect(setPlainSelection(first,[a,b],true,nextId)).toEqual(first);
  expect(setPlainSelection(first,[a,b],false,nextId)).toEqual([calc,condition]);
 });
 it('rejects the entire selection if the column limit would be exceeded',()=>{
  const existing=Array.from({length:500},(_,i)=>createColumn(a,String(i),'count'));
  expect(setPlainSelection(existing,[a,b],true,()=> 'new')).toBeNull();
  expect(existing.length).toBe(500);
 });
});

describe('RPT-23 transformed output columns',()=>{
 const field:SourceField={guid:'birth',reportTableGuid:null,sourceName:'پرسنل',name:'تاریخ تولد',fieldType:'text'};
 it('validates typed chains and normalizes Persian integer arguments',()=>{
  const left=newTransformation('left');left.arguments['length']='۴';
  const steps=[left,newTransformation('toInteger')];
  expect(transformedType('text',steps)).toBe('number');
  expect(normalizeTransformations(steps)[0].arguments['length']).toBe('4');
  expect(transformedType('text',[...steps,left])).toBeNull();
  expect(transformedType('text',[newTransformation('year')])).toBeNull();
  expect(transformedType('text',[{function:'left',arguments:{length:'4;--'}}])).toBeNull();
  expect(transformedType('text',[{function:'replace',arguments:{search:'',replacement:'x'}}])).toBeNull();
  expect(allowedFunctions('number').map(f=>f.id)).toEqual(['toInteger','toDecimal']);
 });
 it('keeps transformed columns independent of the plain selection and preserves numeric type',()=>{
  const year=createColumn(field,'year');year.transformations=[newTransformation('left'),newTransformation('toInteger')];
  expect(isPlainColumn(year)).toBeFalse();expect(numericResult(year,field)).toBeTrue();
  const selected=setPlainSelection([year],[field],true,()=> 'raw')!;
  expect(selected.map(c=>c.guid)).toEqual(['year','raw']);
  expect(setPlainSelection(selected,[field],false,()=> 'unused')).toEqual([year]);
  const copy=copyColumns([year]);copy[0].transformations![0].arguments['length']='2';
  expect(year.transformations[0].arguments['length']).toBe('4');
 });
 it('round-trips optional transformations through the existing output API',async()=>{
  const base='http://127.0.0.1:1006',url=base+'/Report/Report/Designer/Output';
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const api=TestBed.inject(OutputDesignService),http=TestBed.inject(HttpTestingController);
  const old=createColumn(field,'raw'),year=createColumn(field,'year','group');year.transformations=[newTransformation('left')];
  const columns=[old,year],response:OutputDesign={reportGuid:'report',reportName:'Test',revision:'new',fields:[field],columns,hiddenColumnCount:0};
  const save=firstValueFrom(api.save('report','old',columns));const put=http.expectOne(url);
  expect(put.request.body.columns[0].transformations).toBeUndefined();
  expect(put.request.body.columns[1].transformations[0].arguments.length).toBe('4');
  put.flush(response);await save;
  const load=firstValueFrom(api.get('report'));http.expectOne(url+'/report').flush(response);
  expect((await load).columns[1].transformations).toEqual(year.transformations);http.verify();
 });
});

describe('RPT-25 advanced transformed formula inputs',()=>{
 const source:SourceField={guid:'birth',reportTableGuid:null,sourceName:'پرسنل',name:'سال',fieldType:'text'};
 const other:SourceField={...source,guid:'other'};
 const c=createColumn(source,'formula');c.mode='formula';
 it('checks numeric operands after conversion and conditional dependencies',()=>{
  const number=newTransformation('toInteger');
  c.formula={kind:'divide',otherFieldGuid:'other',conditions:[],primaryTransformations:[number],otherTransformations:[number]};
  expect(validFormula(c.formula,source,[source,other])).toBeTrue();
  expect(validFormula({...c.formula,otherTransformations:null},source,[source,other])).toBeFalse();
  c.formula={kind:'countWhere',otherFieldGuid:null,conditions:[{fieldGuid:'other',operator:'gte',values:['1373'],transformations:[newTransformation('left'),number]}]};
  expect(validFormula(c.formula,source,[source,other])).toBeTrue();
  expect(validFormula(c.formula,source,[source])).toBeFalse();
  expect(validFormula({...c.formula,conditions:[{...c.formula.conditions[0],operator:'contains'}]},source,[source,other])).toBeFalse();
 });
});

describe('RPT-25 review: formula draft stability',()=>{
 const field:SourceField={guid:'date',reportTableGuid:null,sourceName:'پرسنل',name:'تاریخ',fieldType:'date'};
 it('uses the transformed type for both bounds of the date-part range',()=>{
  const condition={fieldGuid:'date',operator:'between',values:['2020','2026'],transformations:[newTransformation('year')]};
  expect(formulaConditionInputType(field,condition)).toBe('text');
  expect(formulaConditionInputType(field,{...condition,transformations:[]})).toBe('date');
 });
 it('retains the independent primary conversion when changing calculation kind',()=>{
  const formula={kind:'countWhere' as const,otherFieldGuid:null,conditions:[],primaryTransformations:[newTransformation('year')]};
  const next=changeFormulaKindDraft(formula,'sumWhere');
  expect(next.primaryTransformations).toEqual(formula.primaryTransformations);
  expect(next.primaryTransformations).not.toBe(formula.primaryTransformations);
  expect(next.kind).toBe('sumWhere');
 });
});

describe('Text output calculations',()=>{
 const first:SourceField={guid:'name',reportTableGuid:null,sourceName:'پرسنل',name:'نام',fieldType:'text'};
 const last:SourceField={...first,guid:'last',name:'نام خانوادگی'};
 it('validates text operands and keeps the computed output non-numeric and non-aggregate',()=>{
  const col=createColumn(first,'full','formula');
  col.formula={kind:'concat',otherFieldGuid:last.guid,conditions:[],separator:' '};
  expect(validFormula(col.formula,first,[first,last])).toBeTrue();
  expect(validFormula(col.formula,first,[first,{...last,fieldType:'number'}])).toBeFalse();
  expect(validFormula({...col.formula,separator:'x'.repeat(257)},first,[first,last])).toBeFalse();
  expect(numericResult(col,first)).toBeFalse();expect(isAggregate(col)).toBeFalse();
  expect(changeFormulaKindDraft(col.formula,'add').separator).toBeUndefined();
 });
});
