import {emptySelection,fieldInstance,relationFields,sortableFields,otherFields,validSelection,selectionPayload,selectionLabel,RelatedSelection} from './related-selection';
import type {SourceField} from '../output-design/output-design.service';
import {SemanticSourceService} from './semantic-source.service';
import {HttpClient,provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {of,firstValueFrom} from 'rxjs';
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

describe('RPT-29B3 designer revision contract',()=>{
 it('round-trips layout and TOP selection with independent semantic identifiers and rejects stale revisions',async()=>{
  const base='http://127.0.0.1:1006',root=base+'/Report/Report/Designer';
  TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
  const http=TestBed.inject(HttpTestingController),api=TestBed.inject(SemanticSourceService);
  const positions={root:{x:0,y:0,width:400,height:300},join:{x:450,y:0,width:350,height:260}};
  const settings={positions,joinModes:{join:'left' as const}};
  const load=firstValueFrom(api.settings('report'));http.expectOne(root+'/Settings/report').flush({revision:'r1',settings});
  expect((await load).settings.positions['join'].width).toBe(350);
  const save=firstValueFrom(api.saveSettings('report','r1',{positions,joinGuid:'join',joinMode:'left'}));
  const req=http.expectOne(root+'/Settings');expect(req.request.method).toBe('PUT');expect(req.request.body).toEqual({reportGuid:'report',revision:'r1',positions,joinGuid:'join',joinMode:'left'});
  req.flush({revision:'r2',settings});expect((await save).revision).toBe('r2');
  const top:RelatedSelection={limit:1,sort:[{fieldGuid:'rank',direction:'desc',transformations:[{function:'toInteger',arguments:{}}]}],conditions:[]};
  const get=firstValueFrom(api.relatedSelection('report','join'));http.expectOne(root+'/RelatedSelection/report/join').flush({revision:'r2',selection:emptySelection()});expect((await get).revision).toBe('r2');
  const put=firstValueFrom(api.saveRelatedSelection('report','join','r2',top));const topReq=http.expectOne(root+'/RelatedSelection');
  expect(topReq.request.body).toEqual({reportGuid:'report',joinGuid:'join',revision:'r2',selection:top});
  topReq.flush({revision:'r3',selection:top});expect((await put).selection).toEqual(top);
  const old=firstValueFrom(api.saveRelatedSelection('report','join','r2',top));
  const rejected=expectAsync(old).toBeRejected();
  http.expectOne(root+'/RelatedSelection').flush({detail:'تنظیمات تغییر کرده است'}, {status:400,statusText:'Bad Request'});
  await rejected;
  const reload=firstValueFrom(api.settings('report'));http.expectOne(root+'/Settings/report').flush({revision:'r3',settings,relatedSummary:{join:{limit:1,conditionCount:0}}});
  const result=await reload;expect(result.settings.positions).toEqual(positions);expect(result.relatedSummary?.['join'].limit).toBe(1);expect(result.revision).toBe('r3');
  http.verify();
 });
});
