/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient,withInterceptors,HttpInterceptorFn} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {DateAdapter,MAT_DATE_FORMATS} from '@angular/material/core';
import {MaterialPersianDateAdapter,PERSIAN_DATE_FORMATS} from '../../../../../tools/material.persian-date.adapter';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ParameterDesignerComponent} from './parameter-designer.component';
import {bindingFixture as data} from './rpt34-binding-live-fixture';

describe('RPT-34E.4E actual Angular / HTTP / SQL binding',()=>{
 it('authors, saves, reopens and executes a pinned query in a mixed dependency graph',async()=>{
  const {baseUrl,catalogGuid,designGuid,profileGuid,queryGuid,revisionGuid,regionId,areaId,childId}=data;
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(baseUrl)||![catalogGuid,designGuid,profileGuid,queryGuid,revisionGuid,regionId,areaId,childId].every(v=>/^[0-9a-f-]{36}$/i.test(v)))
   throw new Error('Missing isolated binding fixture. Run scripts/run-rpt34-binding-live.sh.');
  const auth:HttpInterceptorFn=(req,next)=>next(req.url.startsWith(baseUrl+'/')
   ?req.clone({setHeaders:{Authorization:'Bearer report-local-demo:demo-admin',UserRole:'101'}}):req);
  TestBed.configureTestingModule({imports:[ParameterDesignerComponent],providers:[
   provideHttpClient(withInterceptors([auth])),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:baseUrl},
   {provide:DateAdapter,useClass:MaterialPersianDateAdapter},{provide:MAT_DATE_FORMATS,useValue:PERSIAN_DATE_FORMATS}]});
  const fixture=TestBed.createComponent(ParameterDesignerComponent),editor=fixture.componentInstance,host=fixture.nativeElement as HTMLElement;
  fixture.componentRef.setInput('designGuid',designGuid);fixture.componentRef.setInput('catalogGuid',catalogGuid);
  for(const key of ['queryOptionsEnabled','queryInputBindingsEnabled','tableOptionsEnabled','cascadesEnabled'])fixture.componentRef.setInput(key,true);
  async function settled(description:string){
   const deadline=performance.now()+35000;
   do {
    fixture.detectChanges();
    if(editor.error)throw new Error(description+': '+editor.error);
    if(!editor.busy)return;
    await new Promise<void>(resolve=>setTimeout(resolve,30));
   }while(performance.now()<deadline);
   throw new Error('Timed out: '+description);
  }
  const param=(id:string)=>{const p=editor.parameters.find(x=>x.id===id);if(!p)throw new Error('Missing parameter');return p;};
  const click=(selector:string)=>{fixture.detectChanges();const button=host.querySelector<HTMLButtonElement>(selector);
   if(!button||button.disabled)throw new Error('Missing or disabled '+selector);button.click();};
  async function select(id:string,value:string){
   const p=param(id);editor.loadOptions(p);await settled('options '+id);
   if(!editor.currentOptions(p).some(o=>o.value===value))throw new Error('Expected scoped option '+value);
   editor.setRuntimeMode(p,'value');editor.setRuntime(p,value);
   expect(editor.inputs[id]?.value).toBe(value);
  }
  async function preview(expected:string){
   click('.profile-preview');await settled('preview');
   expect(editor.result?.rows).toEqual([[expected]]);
   expect(host.querySelector('.profile-result tbody bdi')?.textContent?.trim()).toBe(expected);
  }
  try{
   fixture.detectChanges();await settled('targets');expect(editor.targetsReady).toBeTrue();
   editor.loadProfiles();await settled('profiles');editor.open(profileGuid);await settled('open original');
   expect(editor.active?.guid).toBe(profileGuid);
   expect(editor.runtimeParameters.map(p=>p.id)).toEqual([regionId,areaId,childId]);
   const original=JSON.parse(JSON.stringify(editor.parameters)) as typeof editor.parameters;
   // Reuse only the fixture's table descriptors to focus authoring coverage on query binding.
   editor.newProfile();editor.parameters=original;editor.name='آزمون مرورگر وابستگی';
   const child=param(areaId);editor.setSource(child,'free');editor.setSource(child,'query');
   editor.loadQueries();await settled('query catalog');
   for(let page=2;!editor.queryItems.some(q=>q.queryGuid===queryGuid)&&editor.queryMore&&page<=20;page++){
    editor.loadQueries(page);await settled('query catalog page');
   }
   editor.chooseQuery(child,queryGuid);await settled('query history');
   editor.chooseRevision(child,revisionGuid);await settled('input declarations');
   const declaration=editor.queryState(child)?.declarations;
   expect(declaration?.map(d=>d.name)).toEqual(['@parent']);
   editor.chooseQueryParent(child,'@parent',regionId);editor.setQuerySample(child,'@parent','1');
   click('.inspect-bound-query');await settled('bound column metadata');
   expect(editor.queryValueChoices(child).map(c=>c.ordinal)).toContain(1);
   editor.chooseQueryValue(child,1);
   expect(child.queryBindings).toEqual([{parentParameterId:regionId,sqlParameter:'@parent'}]);
   await select(regionId,'1');await select(areaId,'5');await select(childId,'105');
   click('.profile-validate');await settled('validate');click('.profile-save');await settled('save');
   const savedId=editor.active?.guid;if(!savedId||savedId===profileGuid)throw new Error('New profile not saved');
   expect(editor.queryLookups).toEqual({});
   editor.loadProfiles();await settled('saved list');editor.open(savedId);await settled('reopen new profile');
   expect(editor.active?.guid).toBe(savedId);
   expect(param(areaId).queryBindings?.[0].parentParameterId).toBe(regionId);
   await select(regionId,'1');await select(areaId,'5');await select(childId,'105');await preview('105');
   editor.setRuntime(param(regionId),'2');
   expect(editor.inputs[areaId]).toBeUndefined();expect(editor.inputs[childId]).toBeUndefined();
   expect(editor.currentOptions(param(areaId))).toEqual([]);expect(editor.result).toBeNull();
   await select(areaId,'6');await select(childId,'100');await preview('100');
   expect(host.querySelector('.profile-result')?.textContent).not.toContain('LabLookupOptions');
  }finally{fixture.destroy();}
 },180000);
});
