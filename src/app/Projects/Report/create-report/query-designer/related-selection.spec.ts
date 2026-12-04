import {emptySelection,fieldInstance,relationFields,sortableFields,otherFields,validSelection,selectionPayload,selectionLabel,RelatedSelection} from './related-selection';
import type {SourceField} from '../output-design/output-design.service';
import {SemanticSourceService} from './semantic-source.service';
import {HttpClient} from '@angular/common/http';
import {of} from 'rxjs';
describe('RPT-20 advanced relationship selection',()=>{
 const field=(guid:string,reportTableGuid:string|null,fieldType:string):SourceField=>({guid,reportTableGuid,fieldType,name:guid,sourceName:'semantic'});
 const fields=[field('pOrg',null,'identifier'),field('eOrg','e','identifier'),field('date','e','date'),field('kind','e','text'),field('deleted','e','boolean'),field('ended','e','date'),field('id','e','number'),field('other','other','date')];
 const valid=(s:RelatedSelection)=>validSelection(s,fields,'root','root','e');
 const selection=():RelatedSelection=>({limit:1,sort:[{fieldGuid:'date',direction:'desc'}],conditions:[
 {fieldGuid:'pOrg',operator:'eq',otherFieldGuid:'eOrg',values:null},
 {fieldGuid:'kind',operator:'eq',otherFieldGuid:null,values:['NN1050000000960']},
 {fieldGuid:'deleted',operator:'eq',otherFieldGuid:null,values:['false']},
 {fieldGuid:'ended',operator:'isNull',otherFieldGuid:null,values:[]}]});
 it('selects only the two source instances and destination order fields',()=>{
  expect(fieldInstance(fields[0],'root')).toBe('root');
  expect(relationFields(fields,'root','root','e').length).toBe(7);
  expect(sortableFields(fields,'root','e').length).toBe(6);
  expect(otherFields(relationFields(fields,'root','root','e'),fields[0],'root').map(f=>f.guid)).toEqual(['eOrg']);
  expect(valid(selection())).toBeTrue();
  expect(valid(emptySelection())).toBeTrue();
 });
 it('rejects invalid limits, unrelated or duplicate sort fields and incompatible comparisons',()=>{
  const s=selection();
  expect(valid({...s,limit:0})).toBeFalse();expect(valid({...s,limit:1001})).toBeFalse();expect(valid({...s,limit:1.5})).toBeFalse();
  expect(valid({...s,limit:null})).toBeFalse();expect(valid({...s,sort:[]})).toBeFalse();
  expect(valid({...s,sort:[...s.sort,...s.sort]})).toBeFalse();
  expect(valid({...s,sort:[{fieldGuid:'pOrg',direction:'asc'}]})).toBeFalse();
  expect(valid({...s,sort:[{fieldGuid:'other',direction:'asc'}]})).toBeFalse();
  expect(valid({...s,conditions:[{fieldGuid:'kind',operator:'eq',otherFieldGuid:'pOrg',values:null}]})).toBeFalse();
  expect(valid({...s,conditions:[{fieldGuid:'date',operator:'eq',otherFieldGuid:'ended',values:null}]})).toBeFalse();
  expect(valid({...s,conditions:[{fieldGuid:'ended',operator:'isNull',otherFieldGuid:null,values:['x']}]})).toBeFalse();
 });
 it('normalizes numeric values and preserves exact text without mutating draft',()=>{
  const s=selection();s.conditions.push({fieldGuid:'id',operator:'between',otherFieldGuid:null,values:['۱۲','۲۰']});
  expect(valid(s)).toBeTrue();const payload=selectionPayload(s,fields);
  expect(payload.conditions[4].values).toEqual(['12','20']);expect(s.conditions[4].values).toEqual(['۱۲','۲۰']);
  expect(payload.conditions[1].values).toEqual(['NN1050000000960']);expect(payload.conditions[0].values).toBeNull();
  expect(valid({...s,conditions:[{fieldGuid:'date',operator:'eq',otherFieldGuid:null,values:['2026-02-31']}]})).toBeFalse();
  expect(selectionLabel('left',{limit:1,conditionCount:3})).toContain('حداکثر 1');
 });
 it('sends only semantic IDs and revision to the related selection endpoints',()=>{
  const http=jasmine.createSpyObj<HttpClient>('HttpClient',['get','put']);
  http.get.and.returnValue(of({revision:'r',selection:emptySelection()}));http.put.and.returnValue(of({revision:'r2',selection:selection()}));
  const api=new SemanticSourceService(http,'https://api.example/');
  api.relatedSelection('report','join').subscribe();api.saveRelatedSelection('report','join','r',selection()).subscribe();
  expect(http.get).toHaveBeenCalledWith('https://api.example/Report/Report/Designer/RelatedSelection/report/join');
  expect(http.put).toHaveBeenCalledWith('https://api.example/Report/Report/Designer/RelatedSelection',{reportGuid:'report',joinGuid:'join',revision:'r',selection:selection()});
 });
});

describe('RPT-25 transformed relationship operands',()=>{
 const field=(guid:string,reportTableGuid:string|null,fieldType:string):SourceField=>({guid,reportTableGuid,fieldType,name:guid,sourceName:'semantic'});
 const fields=[field('birth',null,'text'),field('year','e','number'),field('rank','e','text'),field('unrelated','x','text')];
 const left={function:'left',arguments:{length:'4'}},number={function:'toInteger',arguments:{}};
 const selection:RelatedSelection={limit:1,sort:[{fieldGuid:'rank',direction:'desc',transformations:[number]}],conditions:[{fieldGuid:'birth',operator:'eq',otherFieldGuid:'year',values:null,transformations:[left,number]}]};
 it('validates transformed types without permitting unrelated fields',()=>{
  expect(validSelection(selection,fields,'root','root','e')).toBeTrue();
  const invalid=structuredClone(selection);invalid.conditions[0].transformations=[left];
  expect(validSelection(invalid,fields,'root','root','e')).toBeFalse();
  invalid.conditions[0].otherFieldGuid='unrelated';
  expect(validSelection(invalid,fields,'root','root','e')).toBeFalse();
  const literal=structuredClone(selection);literal.conditions=[{fieldGuid:'birth',operator:'gte',otherFieldGuid:null,values:['۱۳۷۳'],transformations:[left,number]}];
  expect(validSelection(literal,fields,'root','root','e')).toBeTrue();
  expect(selectionPayload(literal,fields).conditions[0].values).toEqual(['1373']);
 });
});
