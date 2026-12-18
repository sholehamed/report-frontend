/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {reportUiFeatures} from '../../../../../environments/report-ui-features';
import {By} from '@angular/platform-browser';
import {provideHttpClient,withInterceptors,HttpInterceptorFn,HttpErrorResponse,HttpClient} from '@angular/common/http';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {DateAdapter,MAT_DATE_FORMATS} from '@angular/material/core';
import {catchError,throwError,firstValueFrom} from 'rxjs';
import {MaterialPersianDateAdapter,PERSIAN_DATE_FORMATS} from '../../../../../tools/material.persian-date.adapter';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {IndependentDraftWorkspaceComponent} from './independent-draft-workspace.component';
import {ParameterDesignerComponent} from './parameter-designer.component';
import {CustomQueryAuthorService} from './custom-query-author.service';
import {IndependentReportService,type IndependentSavedDefinition} from './independent-report.service';
import type {ParameterDefinition} from './parameter-profile.service';
import {IndependentLayoutWorkspaceComponent} from './independent-layout-workspace.component';
import {IndependentPrintWorkspaceComponent} from './independent-print-workspace.component';
import {fontKey} from './independent-print-settings';
import {IndependentExportJobComponent} from './independent-export-job.component';
import {IndependentExportHistoryComponent} from './independent-export-history.component';
import type {JobFormat} from './independent-export-job.service';
import {ReportTableDesignerComponent} from './report-table-designer.component';
import {updateFooterCell,setFooterScope} from './report-table-footer';
import {IndependentPivotComponent} from './independent-pivot.component';
import {IndependentExpressionEditorComponent} from './independent-expression-editor.component';
import {sameExpressionPrograms} from './independent-expression';
import {createVisualBlock,type VisualLayout} from './independent-visual-layout';
import {pivotField,type PivotDefinition,type PivotResult} from './independent-pivot';
import {bindingFixture as data} from './rpt34-binding-live-fixture';

interface Values{region:string;area:string;child:string}
interface IndependentFixture{
 cascadeReportGuid:string;cascadeReportName:string;cascadeDesignGuid:string;
 mixedReportGuid:string;mixedReportName:string;mixedSources:{label:string;sourceKind:'query'|'composition';designGuid:string}[];
 first:Values;alternate:Values;deniedChild:string;
}
interface LayoutFixture{
 reportGuid:string;reportName:string;queryDatasetGuid:string;compositionDatasetGuid:string;
 sharedParameterId:string;rightParameterId:string;sampleLimit:number;completeRowCount:number;
 decimalValue:string;completeSum:string;visibleSum:string;alternateRight:string;emptyShared:string;
}
interface ExportFixture{reportGuid:string;revisionGuid:string;token:string;otherToken:string;expiredToken:string;cancelledId:string}
interface PivotFixture{reportGuid:string;initialRevisionGuid:string;datasetGuid:string;sharedParameterId:string;emptyShared:string;completeRowCount:number;completeSum:string;decimalValue:string;exportHttpVerified:boolean;exportBrowserEnabled:boolean}
interface ExpressionFixture{reportGuid:string;initialRevisionGuid:string;datasetGuid:string;sharedParameterId:string;tableGuid:string;completeRowCount:number;completeSum:string;decimalValue:string;sampleLimit:number;emptyShared:string;httpVerified:boolean}
const expressionFixture=data.expressions as ExpressionFixture;
const pivotFixture=data.pivot as PivotFixture;
const exportsFixture=data.exports as ExportFixture;
const layout=data.layout as LayoutFixture;
const independent=data.independent as IndependentFixture;
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));

// Read the small, server-produced acceptance archives rather than checking only their
// magic bytes. Central directory sizes also work for ZIPs with data descriptors.
async function fixtureZipText(blob:Blob):Promise<Map<string,string>>{
 const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer);
 const u16=(p:number)=>view.getUint16(p,true),u32=(p:number)=>view.getUint32(p,true);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
 if(end<0||u32(end)!==0x06054b50)throw new Error('Missing fixture ZIP central directory');
 const count=u16(end+10);let offset=u32(end+16);
 if(count<1||count>100)throw new Error('Unexpected fixture ZIP entry count');
 const entries=new Map<string,string>(),decoder=new TextDecoder();
 for(let i=0;i<count;i++){
  if(u32(offset)!==0x02014b50)throw new Error('Invalid fixture ZIP entry');
  const method=u16(offset+10),compressed=u32(offset+20),size=u32(offset+24);
  const nameLength=u16(offset+28),extraLength=u16(offset+30),commentLength=u16(offset+32),local=u32(offset+42);
  const name=decoder.decode(bytes.slice(offset+46,offset+46+nameLength));
  if(size>4_000_000||u32(local)!==0x04034b50||entries.has(name))throw new Error('Invalid fixture ZIP part');
  const start=local+30+u16(local+26)+u16(local+28);
  if(start+compressed>bytes.length)throw new Error('Truncated fixture ZIP part');
  const part=bytes.slice(start,start+compressed);
  if(method!==0&&method!==8)throw new Error('Unexpected ZIP compression');
  const decoded=method===0?part:new Uint8Array(await new Response(
   new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  if(decoded.length!==size)throw new Error('ZIP part length mismatch');
  entries.set(name,decoder.decode(decoded));
  offset+=46+nameLength+extraLength+commentLength;
 }
 return entries;
}

describe('RPT-35G actual independent Angular / HTTP / SQL acceptance',()=>{
 const actualFeatures={...reportUiFeatures};
 // Explicitly exercise the isolated fixture's off/on transitions. This no
 // longer depends on the real application's old default-off environment.
 beforeEach(()=>{Object.assign(reportUiFeatures,{
  independentExportJobsEnabled:false,independentPivotPreviewEnabled:false,
  independentExpressionEditorEnabled:false,independentVisualLayoutEnabled:false,
  independentPivotExportEnabled:false,catalogConnectionsEnabled:false
 });});
 afterEach(()=>{Object.assign(reportUiFeatures,actualFeatures);});
 async function setup(){
  if(!independent||!/^http:\/\/127\.0\.0\.1:\d+$/.test(data.baseUrl))throw new Error('Missing isolated independent fixture');
  let role='101',exportToken=exportsFixture?.token??'';
  const requests:{route:string;status?:number;body?:unknown}[]=[];
  const auth:HttpInterceptorFn=(req,next)=>{
   if(!req.url.startsWith(data.baseUrl+'/'))throw new Error('Unexpected non-fixture HTTP request');
   const entry:{route:string;status?:number;body?:unknown}={route:req.url.slice(data.baseUrl.length)};
   if(entry.route.includes('/IndependentReports/Pivot/')||entry.route.includes('/IndependentReports/Expressions/')||entry.route==='/Report/IndependentPivotExports/Download'||(entry.route==='/Report/IndependentExportJobs/'&&req.method==='POST'))entry.body=clone(req.body);
   requests.push(entry);
   const token=(req.url.startsWith(data.baseUrl+'/Report/IndependentExportJobs')||entry.route==='/Report/IndependentPivotExports/Download')?exportToken:'report-local-demo:demo-admin';
   return next(req.clone({setHeaders:{Authorization:'Bearer '+token,UserRole:role}})).pipe(
    catchError((e:HttpErrorResponse)=>{entry.status=e.status;return throwError(()=>e);}));
  };
  TestBed.configureTestingModule({imports:[IndependentDraftWorkspaceComponent],providers:[
   provideHttpClient(withInterceptors([auth])),provideNoopAnimations(),{provide:Report_BASE_URL,useValue:data.baseUrl},
   {provide:DateAdapter,useClass:MaterialPersianDateAdapter},{provide:MAT_DATE_FORMATS,useValue:PERSIAN_DATE_FORMATS}]});
  const access=await firstValueFrom(TestBed.inject(CustomQueryAuthorService).access());
  expect(access.canUseIndependentReports).toBeTrue();expect(access.canUseIndependentLookups).toBeTrue();
  expect(access.canUseIndependentTableLayouts).toBeTrue();
  expect(access.canDesign).toBeTrue();expect(access.canCompose).toBeTrue();
  expect(access.canUseQueryOptions).toBeTrue();expect(access.canUseQueryInputBindings).toBeTrue();
  expect(access.canUseTableOptions).toBeTrue();expect(access.canUseParameterCascades).toBeTrue();
  const fixture=TestBed.createComponent(IndependentDraftWorkspaceComponent),workspace=fixture.componentInstance,host=fixture.nativeElement as HTMLElement;
  fixture.componentRef.setInput('catalogGuid',data.catalogGuid);fixture.componentRef.setInput('catalogName','مجموعه آزمایشی');
  const flags={independentTableLayoutsEnabled:access.canUseIndependentTableLayouts===true,enabled:access.canUseIndependentReports===true,queryEnabled:access.canDesign===true,compositionEnabled:access.canCompose===true,
   independentLookupsEnabled:access.canUseIndependentLookups===true,tableOptionsEnabled:access.canUseTableOptions===true,
   queryOptionsEnabled:access.canUseQueryOptions===true,queryInputBindingsEnabled:access.canUseQueryInputBindings===true,
   cascadesEnabled:access.canUseParameterCascades===true,viewOptionsEnabled:access.canUseViewOptions===true};
  for(const [key,value] of Object.entries(flags))fixture.componentRef.setInput(key,value);
  fixture.detectChanges();
  function editor(){return fixture.debugElement.query(By.directive(ParameterDesignerComponent))?.componentInstance as ParameterDesignerComponent|undefined;}
  async function settled(description:string,allowError=false){
   console.log('[live acceptance] '+description);
   const deadline=performance.now()+60000;
   do{
    fixture.detectChanges();const e=editor();
    const l=fixture.debugElement.query(By.directive(IndependentLayoutWorkspaceComponent))?.componentInstance as IndependentLayoutWorkspaceComponent|undefined;
    const p=fixture.debugElement.query(By.directive(IndependentPrintWorkspaceComponent))?.componentInstance as IndependentPrintWorkspaceComponent|undefined;
    if(!workspace.busy&&!e?.busy&&!l?.busy&&!p?.busy){
     const error=workspace.error||e?.error||l?.error||p?.error;
     if(!allowError&&error)throw new Error(description+': '+error);
     return;
    }
    await new Promise<void>(resolve=>setTimeout(resolve,30));
   }while(performance.now()<deadline);
   throw new Error('Timed out: '+description);
  }
  function click(selector:string){
   fixture.detectChanges();const button=host.querySelector<HTMLButtonElement>(selector);
   if(!button||button.disabled)throw new Error('Missing or disabled '+selector);
   button.click();fixture.detectChanges();
  }
  function requireEditor(){const e=editor();if(!e||!e.targetsReady)throw new Error('Missing ready parameter editor');return e;}
  async function openSaved(id:string){
   workspace.loadSaved();await settled('saved inventory');
   for(let page=2;!workspace.savedItems.some(x=>x.guid===id)&&workspace.savedMore&&page<=20;page++){
    workspace.loadSaved(page);await settled('saved inventory page');
   }
   if(!workspace.savedItems.some(x=>x.guid===id))throw new Error('Saved report missing in inventory');
   workspace.openSaved(id);await settled('saved definition');
   if(workspace.savedDefinition?.guid!==id)throw new Error('Saved definition not opened');
   return clone(workspace.savedDefinition) as IndependentSavedDefinition;
  }
  async function select(e:ParameterDesignerComponent,p:ParameterDefinition,value:string){
   e.loadOptions(p);await settled('scoped options '+p.key);
   if(!e.currentOptions(p).some(o=>o.value===value))throw new Error('Expected scoped value '+value+' for '+p.key);
   e.setRuntimeMode(p,'value');fixture.detectChanges();
   const index=e.runtimeParameters.findIndex(x=>x.id===p.id);
   const row=fixture.debugElement.queryAll(By.css('.runtime-row'))[index];
   const dropdown=row?.query(By.css('app-profile-scalar-input'))?.query(By.directive(DropdownComponent))?.componentInstance as DropdownComponent|undefined;
   if(!dropdown||dropdown.ReadOnly||!dropdown.Options.some(o=>Object.is(o[dropdown.DataIdName],value)))throw new Error('Missing enabled runtime option '+value);
   dropdown.valueChanged(value);fixture.detectChanges();expect(e.inputs[p.id]?.value).toBe(value);
  }
  async function assertPreview(e:ParameterDesignerComponent,labels:string[],value:string|null){
   click('.profile-preview');await settled('real independent preview');
   expect(e.independentResult?.datasets.map(d=>d.label)).toEqual(labels);
   expect(e.independentResult?.datasets.map(d=>d.rows)).toEqual(labels.map(()=>value===null?[]:[[value]]));
   const sections=Array.from(host.querySelectorAll('.independent-preview-dataset'));
   expect(sections.map(s=>s.querySelector('h3')?.textContent?.trim())).toEqual(labels);
   for(const section of sections){
    if(value===null){expect(section.textContent).toContain('داده‌ای برای این مجموعه یافت نشد');expect(section.querySelector('tbody tr')).toBeNull();}
    else expect(section.querySelector('tbody bdi')?.textContent?.trim()).toBe(value);
   }
   expect(host.querySelector('.independent-preview-results')?.textContent).not.toMatch(/LabRows|LabLookupOptions|LabFkChild|LabFkParent/);
  }
  function assertIsolatedRoutes(){expect(requests.some(r=>r.route.includes('/ParameterProfiles'))).toBeFalse();}
  return {fixture,workspace,host,requests,setRole:(value:string)=>{role=value;},setExportToken:(value:string)=>{exportToken=value;},settled,click,requireEditor,openSaved,select,assertPreview,assertIsolatedRoutes};
 }
 it('requires the complete independent fixture instead of silently skipping the new journeys',()=>{
  expect(independent?.cascadeDesignGuid).toBe(data.designGuid);
  expect(independent?.mixedSources?.map(x=>x.sourceKind).sort()).toEqual(['composition','composition','query']);
  expect(independent?.first).toEqual({region:'1',area:'5',child:'105'});
  expect(independent?.alternate).toEqual({region:'2',area:'6',child:'100'});
 });
 it('captures two pinned query occurrences, authors shared dependent values, saves and reopens actual SQL previews',async()=>{
  const {fixture,workspace:w,requests,settled,click,requireEditor,openSaved,select,assertPreview,assertIsolatedRoutes}=await setup();
  try{
   const seed=await openSaved(independent.cascadeReportGuid);
   expect(seed.name).toBe(independent.cascadeReportName);expect(seed.manifest.datasets.length).toBe(2);
   const revision=seed.targets[0].target.binding.revisionGuid;
   w.closeSaved();w.loadQueries();await settled('query inventory');
   for(let page=2;!w.queries.some(q=>q.revisionGuid===revision)&&w.queryMore&&page<=20;page++){
    w.loadQueries(page);await settled('query inventory page');
   }
   const source=w.queries.find(q=>q.revisionGuid===revision);if(!source)throw new Error('Pinned source query missing');
   w.chooseQuery(source.queryGuid);w.loadHistory();await settled('source revision history');
   w.chooseRevision(revision);w.loadDesigns();await settled('pinned designs');
   for(let page=2;!w.designs.some(d=>d.guid===independent.cascadeDesignGuid)&&w.designMore&&page<=20;page++){
    w.loadDesigns(page);await settled('pinned designs page');
   }
   const labels=['مجموعه مرورگر اول','مجموعه مرورگر دوم'];
   for(const label of labels){w.chooseDesign(independent.cascadeDesignGuid);w.name=label;click('.add-dataset');}
   expect(w.datasets.length).toBe(2);expect(w.datasets[0].datasetGuid).not.toBe(w.datasets[1].datasetGuid);
   click('.capture-draft');await settled('capture new draft');
   const draft=w.draft;if(!draft)throw new Error('Missing captured draft');
   expect(draft.targets.filter(t=>!t.target.system).length).toBe(6);
   click('.independent-parameters');await settled('parameter editor');
   let e=requireEditor();
   // Reuse authorized table descriptors from the seed, never its occurrence binding IDs.
   e.parameters=seed.parameters.parameters.map(p=>({...clone(p),bindings:draft.targets
    .filter(t=>!t.target.system&&t.target.binding.sqlParameter.toUpperCase()===p.bindings[0].sqlParameter.toUpperCase())
    .map(t=>clone(t.target.binding))}));
   expect(e.parameters.every(p=>p.bindings.length===2)).toBeTrue();expect(e.unbound.length).toBe(0);
   const find=(id:string)=>{const p=e.parameters.find(x=>x.id===id);if(!p)throw new Error('Missing shared parameter');return p;};
   const area=find(data.areaId);
   e.setSource(area,'free');e.setSource(area,'query');e.loadQueries();await settled('lookup query catalog');
   for(let page=2;!e.queryItems.some(q=>q.queryGuid===data.queryGuid)&&e.queryMore&&page<=20;page++){
    e.loadQueries(page);await settled('lookup query catalog page');
   }
   e.chooseQuery(area,data.queryGuid);await settled('lookup revision history');
   e.chooseRevision(area,data.revisionGuid);await settled('scoped input metadata');
   expect(e.queryState(area)?.declarations?.map(i=>i.name)).toEqual(['@parent']);
   e.chooseQueryParent(area,'@parent',data.regionId);e.setQuerySample(area,'@parent',independent.first.region);
   click('.inspect-bound-query');await settled('scoped bound column metadata');e.chooseQueryValue(area,1);
   expect(area.queryBindings?.[0].parentParameterId).toBe(data.regionId);
   const chooseValues=async(v:Values)=>{await select(e,find(data.regionId),v.region);await select(e,find(data.areaId),v.area);await select(e,find(data.childId),v.child);};
   await chooseValues(independent.first);
   e.name='گزارش مستقل پذیرش مرورگر';e.changed();
   click('.profile-validate');await settled('validate both datasets');
   click('.profile-save');await settled('save new report');
   const saved=w.savedReport;if(!saved||saved.guid===seed.guid)throw new Error('New report was not saved');
   expect(saved.schemas.length).toBe(2);
   const reopened=await openSaved(saved.guid);
   expect(reopened.manifest.datasets.map(d=>d.label)).toEqual(labels);
   expect(reopened.parameters.parameters.every(p=>p.bindings.length===2)).toBeTrue();
   click('.open-independent-preview');await settled('open saved runtime');e=requireEditor();
   expect(e.canEdit).toBeFalse();expect(e.inputs).toEqual({});
   await chooseValues(independent.first);await assertPreview(e,labels,independent.first.child);
   await select(e,find(data.regionId),independent.alternate.region);
   expect(e.inputs[data.areaId]).toBeUndefined();expect(e.inputs[data.childId]).toBeUndefined();
   expect(e.independentResult).toBeNull();expect(e.currentOptions(find(data.areaId))).toEqual([]);
   await select(e,find(data.areaId),independent.alternate.area);await select(e,find(data.childId),independent.alternate.child);
   await assertPreview(e,labels,independent.alternate.child);
   for(const suffix of ['Draft/Capture','Draft/QuerySourceInputs','Draft/BoundQuerySourceColumns','Draft/Options','Draft/Validate','Create','List','Definition','Options','Preview'])
    expect(requests.some(x=>x.route.endsWith('/IndependentReports/'+suffix))).withContext(suffix).toBeTrue();
   assertIsolatedRoutes();
  }finally{fixture.destroy();}
 },180000);
 it('renders mixed query and composition datasets, empty results and actual wrong-role denial',async()=>{
  const {fixture,workspace:w,requests,setRole,settled,click,requireEditor,openSaved,assertPreview,assertIsolatedRoutes}=await setup();
  try{
   const definition=await openSaved(independent.mixedReportGuid);
   expect(definition.name).toBe(independent.mixedReportName);
   expect(definition.manifest.datasets.map(({label,sourceKind,designGuid})=>({label,sourceKind,designGuid}))).toEqual(independent.mixedSources);
   const labels=definition.manifest.datasets.map(d=>d.label);
   click('.open-independent-preview');await settled('mixed runtime');let e=requireEditor();
   expect(e.parameters.length).toBe(1);expect(e.parameters[0].bindings.length).toBe(3);
   await assertPreview(e,labels,'1');
   const p=e.parameters[0];e.setRuntimeMode(p,'value');e.setRuntime(p,'938271234');await assertPreview(e,labels,null);
   e.setRuntimeMode(p,'omit');await assertPreview(e,labels,'1');
   setRole('102');click('.profile-preview');await settled('denied preview',true);
   expect(e.error).toBeTruthy();expect(e.independentResult).toBeNull();
   expect(requests.some(x=>x.route.endsWith('/IndependentReports/Preview')&&x.status===400)).toBeTrue();
   e.requestClose();fixture.detectChanges();w.openSaved(definition.guid);await settled('denied definition',true);
   expect(w.savedDefinition).toBeNull();expect(w.error).toBeTruthy();
   expect(requests.some(x=>x.route.endsWith('/IndependentReports/Definition')&&x.status===400)).toBeTrue();
   setRole('101');await openSaved(definition.guid);click('.open-independent-preview');await settled('authorized reopen');e=requireEditor();
   await assertPreview(e,labels,'1');assertIsolatedRoutes();
  }finally{fixture.destroy();}
 },120000);
 it('persists real layouts, reconciles grouped results and exercises authorized print settings and actual PDF',async()=>{
  const {fixture,host,requests,setRole,settled,click,requireEditor,openSaved,assertIsolatedRoutes}=await setup();
  const workspace=()=>{
   const c=fixture.debugElement.query(By.directive(IndependentLayoutWorkspaceComponent))?.componentInstance as IndependentLayoutWorkspaceComponent|undefined;
   if(!c)throw new Error('Missing layout workspace');return c;
  };
  try{
   if(!layout)throw new Error('Missing isolated layout fixture');
   const definition=await openSaved(layout.reportGuid);
   expect(definition.name).toBe(layout.reportName);
   expect(definition.manifest.datasets.map(d=>d.datasetGuid)).toEqual([layout.queryDatasetGuid,layout.compositionDatasetGuid]);
   click('.open-independent-preview');await settled('layout runtime');const e=requireEditor();
   click('.profile-layout-preview');await settled('unconfigured layout preview');
   expect(e.renderedLayout?.revisionGuid).toBeNull();expect(e.renderedLayout?.tables).toEqual([]);
   expect(e.independentResult?.datasets.map(d=>d.rows.length)).toEqual([layout.sampleLimit,layout.sampleLimit]);
   expect(e.independentResult?.datasets.every(d=>d.hasMore)).toBeTrue();
   click('.open-persistent-layout');await settled('initial layout open');
   const l=workspace();expect(l.baseline?.revisionGuid).toBeNull();expect(l.baseline?.document).toBeNull();
   for(let index=0;index<2;index++){
    const buttons=host.querySelectorAll<HTMLButtonElement>('.layout-edit-table');
    if(!buttons[index]||buttons[index].disabled)throw new Error('Missing table editor');
    buttons[index].click();fixture.detectChanges();click('.open-table-designer');
    const d=fixture.debugElement.query(By.directive(ReportTableDesignerComponent))?.componentInstance as ReportTableDesignerComponent|undefined;
    if(!d?.layout)throw new Error('Missing table design');
    for(const h of d.layout.headers)d.toggle(h.headerGuid);
    d.title='نتیجه پذیرش';d.group();fixture.detectChanges();
    expect(host.querySelector('.designed-table thead th[colspan="2"]')?.textContent).toContain('نتیجه پذیرش');
    click('.footer-create');
    const t=d.layout,f=d.footerDesign;
    if(!t||!f||t.columns.length!==2)throw new Error('Unexpected layout schema');
    const cells=f.footer.rows[0].cells;
    const value=t.columns[index===0?1:0].columnGuid;
    let footer=updateFooterCell(t,d.dataset,f,{...cells[0],kind:'aggregate',operation:'sum',valueColumnGuid:value});
    footer=updateFooterCell(t,d.dataset,footer,{...cells[1],kind:'aggregate',operation:'countRows'});
    d.footerDesign=index===0?footer:setFooterScope(t,d.dataset,footer,'visibleRows');
    fixture.detectChanges();click('.layout-apply-table');
   }
   expect(l.draft.tables.length).toBe(2);const saved=clone(l.draft);
   click('.layout-save');await settled('save actual layouts');
   const revision=l.baseline?.revisionGuid;if(!revision)throw new Error('Missing persisted revision');
   expect(l.dirty).toBeFalse();expect(l.baseline?.document).toEqual(saved);
   click('.layout-close');click('.open-persistent-layout');await settled('reopen saved layout');
   expect(workspace().baseline?.revisionGuid).toBe(revision);expect(workspace().draft).toEqual(saved);
   click('.layout-close');click('.profile-layout-preview');await settled('render saved layout');
   expect(e.renderedLayout?.revisionGuid).toBe(revision);
   expect(e.renderedLayout?.tables.map(t=>t.cells.map(c=>c.value))).toEqual([
    [layout.completeSum,String(layout.completeRowCount)],[layout.visibleSum,String(layout.sampleLimit)]]);
   const rendered=Array.from(host.querySelectorAll('.rendered-layout'));
   expect(rendered.length).toBe(2);
   for(const table of rendered){
    expect(table.querySelector('thead th[colspan="2"]')?.textContent).toContain('نتیجه پذیرش');
    expect(table.querySelectorAll('tbody tr').length).toBe(layout.sampleLimit);
   }
   expect(rendered[0].querySelector('tfoot')?.textContent).toContain(layout.completeSum);
   expect(rendered[1].querySelector('tfoot')?.textContent).toContain(layout.visibleSum);
   expect(rendered[0].querySelector('.scope-label')?.textContent).toContain('کل داده مجاز');
   expect(rendered[1].querySelector('.scope-label')?.textContent).toContain('فقط ردیف‌های نمایش‌داده‌شده');
   setRole('102');click('.profile-layout-preview');await settled('denied saved layout',true);
   expect(e.renderedLayout).toBeNull();expect(e.independentResult).toBeNull();expect(e.error).toBeTruthy();
   expect(requests.some(r=>r.route.endsWith('/IndependentReports/Layout/Preview')&&r.status===400)).toBeTrue();
   setRole('101');click('.profile-layout-preview');await settled('authorized layout recovery');
   expect(e.renderedLayout?.revisionGuid).toBe(revision);
   const right=e.parameters.find(p=>p.id===layout.rightParameterId);
   const shared=e.parameters.find(p=>p.id===layout.sharedParameterId);
   if(!right||!shared)throw new Error('Missing layout runtime parameters');
   e.setRuntimeMode(right,'value');e.setRuntime(right,layout.alternateRight);
   expect(e.renderedLayout).toBeNull();
   click('.profile-layout-preview');await settled('changed layout parameters');
   expect(e.renderedLayout?.revisionGuid).toBe(revision);
   expect(e.independentResult?.datasets[1].rows.every(row=>row[1]===layout.decimalValue)).toBeTrue();
   e.setRuntimeMode(shared,'value');e.setRuntime(shared,layout.emptyShared);
   click('.profile-layout-preview');await settled('empty layout result');
   expect(e.independentResult?.datasets.map(d=>d.rows.length)).toEqual([0,0]);
   expect(e.renderedLayout?.tables.map(t=>t.cells.map(c=>c.value))).toEqual([[null,'0'],[null,'0']]);
   // Return to the default data before editing, with a stale revision held by the UI.
   e.setRuntimeMode(shared,'omit');e.setRuntimeMode(right,'omit');
   click('.profile-layout-preview');await settled('default layout before concurrent edit');
   click('.open-persistent-layout');await settled('open layout for grouping');
   const local=workspace();
   expect(local.baseline?.revisionGuid).toBe(revision);
   const button=host.querySelectorAll<HTMLButtonElement>('.layout-edit-table')[1];
   if(!button||button.disabled)throw new Error('Missing composition editor');
   button.click();fixture.detectChanges();
   const designer=fixture.debugElement.query(By.directive(ReportTableDesignerComponent))?.componentInstance as ReportTableDesignerComponent|undefined;
   if(!designer?.layout||!designer.footerDesign)throw new Error('Missing persisted footer');
   const [firstKey,secondKey]=designer.layout.columns.map(c=>c.columnGuid);
   designer.chooseFooterScope('group');
   designer.toggleGroupKey(secondKey);designer.toggleGroupKey(firstKey);
   fixture.detectChanges();
   expect(designer.footerDesign.grouping?.keyColumnGuids).toEqual([secondKey]);
   expect(designer.footerError).toBe('');
   click('.layout-apply-table');
   const localDocument=clone(local.draft);expect(local.dirty).toBeTrue();
   const api=TestBed.inject(IndependentReportService);
   // A second client saves a different document after the editor has loaded its baseline.
   const remoteDocument=clone(saved);remoteDocument.tables[0].table.repeatHeader=false;
   const remote=await firstValueFrom(api.layoutSave(layout.reportGuid,revision,remoteDocument,[]));
   if(!remote.revisionGuid||remote.revisionGuid===revision)throw new Error('Second client did not advance revision');
   expect(remote.document).toEqual(remoteDocument);
   const saveCount=()=>requests.filter(r=>r.route.endsWith('/IndependentReports/Layout/Save')).length;
   const before=saveCount();
   click('.layout-save');await settled('actual stale layout conflict',true);
   expect(local.uncertain).toBeTrue();expect(local.canSave).toBeFalse();
   expect(local.draft).toEqual(localDocument);
   expect(saveCount()).toBe(before+1);
   expect(requests.some(r=>r.route.endsWith('/IndependentReports/Layout/Save')&&r.status===400)).toBeTrue();
   local.save();expect(saveCount()).toBe(before+1);
   click('.layout-reload');await settled('reconcile actual server revision',true);
   expect(local.remote?.revisionGuid).toBe(remote.revisionGuid);
   expect(local.remote?.document).toEqual(remoteDocument);expect(local.draft).toEqual(localDocument);
   click('.layout-keep-local');expect(local.canSave).toBeTrue();
   click('.layout-save');await settled('explicit replacement against current revision');
   const groupedRevision=local.baseline?.revisionGuid;
   if(!groupedRevision||groupedRevision===remote.revisionGuid||groupedRevision===revision)throw new Error('Missing new grouped revision');
   expect(local.baseline?.document).toEqual(localDocument);expect(local.dirty).toBeFalse();
   click('.layout-close');click('.profile-layout-preview');await settled('render full group totals');
   expect(e.renderedLayout?.revisionGuid).toBe(groupedRevision);
   const assertGroup=(key:string|null)=>{
    const groups=e.renderedLayout?.tables[1].groups;
    expect(groups?.map(g=>({key:g.key,rowCount:g.rowCount,values:g.cells.map(c=>c.value)}))).toEqual([
     {key:[key],rowCount:layout.completeRowCount,values:[layout.completeSum,String(layout.completeRowCount)]}]);
    expect(e.renderedLayout?.tables[1].cells).toEqual([]);
    const table=host.querySelectorAll('.rendered-layout')[1];
    expect(table?.querySelectorAll('table.rendered-table:not(.group-footer) tbody tr').length).toBe(layout.sampleLimit);
    expect(table?.querySelector('tfoot')).toBeNull();
    expect(table?.querySelectorAll('.group-result').length).toBe(1);
    expect(table?.querySelector('.group-heading')?.textContent).toContain(key??'NULL');
    expect(table?.querySelector('.group-heading')?.textContent).toContain(String(layout.completeRowCount));
    expect(table?.querySelector('.group-result')?.textContent).toContain(layout.completeSum);
   };
   assertGroup(null);
   e.setRuntimeMode(right,'value');e.setRuntime(right,layout.alternateRight);
   click('.profile-layout-preview');await settled('group key changes with parameters');assertGroup(layout.decimalValue);
   e.setRuntimeMode(shared,'value');e.setRuntime(shared,layout.emptyShared);
   click('.profile-layout-preview');await settled('empty groups');
   expect(e.renderedLayout?.tables[1].groups).toEqual([]);
   expect(host.querySelectorAll('.group-result').length).toBe(0);
   expect(host.querySelector('.group-results')?.textContent).toContain('گروهی برای این مجموعه داده وجود ندارد');
   for(const suffix of ['Layout/Open','Layout/Save','Layout/Preview'])
    expect(requests.some(r=>r.route.endsWith('/IndependentReports/'+suffix))).withContext(suffix).toBeTrue();
   // Extend this same disposable report journey; no dependency on Jasmine execution order.
   if(data.printEnabled!==true)throw new Error('Missing required real print fixture');
   e.setRuntimeMode(shared,'omit');e.setRuntimeMode(right,'omit');
   click('.profile-layout-preview');await settled('default data before print');
   click('.open-persistent-layout');await settled('open layout for print');
   expect(workspace().baseline?.revisionGuid).toBe(groupedRevision);
   const print=()=>{
    const p=fixture.debugElement.query(By.directive(IndependentPrintWorkspaceComponent))?.componentInstance as IndependentPrintWorkspaceComponent|undefined;
    if(!p)throw new Error('Missing print workspace');return p;
   };
   click('.open-print-designer');await settled('open real print settings');
   let p=print();expect(p.baseline?.revisionGuid).toBe(groupedRevision);expect(p.savedSettings).toBeNull();
   expect(host.querySelector('.print-workspace')?.getAttribute('dir')).toBe('rtl');
   expect(host.textContent).toContain('خروجی کامل نیست');
   const font=p.catalog.find(f=>f.reference.familyId==='vazirmatn');
   if(!font||!font.builtIn||!font.hasBold)throw new Error('Missing real bundled font');
   const choosePrint=(index:number,value:string)=>{
    const node=fixture.debugElement.query(By.directive(IndependentPrintWorkspaceComponent));
    const d=node.queryAll(By.directive(DropdownComponent))[index]?.componentInstance as DropdownComponent|undefined;
    if(!d||d.ReadOnly||!d.Options.some(o=>Object.is(o[d.DataIdName],value)))throw new Error('Missing print option '+value);
    d.valueChanged(value);fixture.detectChanges();
   };
   choosePrint(0,'A5');choosePrint(1,'portrait');choosePrint(2,fontKey(font.reference));
   expect(p.settings.font).toEqual(font.reference);
   const size=host.querySelector<HTMLInputElement>('.font-select')?.parentElement?.querySelector<HTMLInputElement>('input[type=number]');
   if(!size)throw new Error('Missing typography control');
   size.value='12';size.dispatchEvent(new Event('input',{bubbles:true}));fixture.detectChanges();
   expect(p.settings.bodySizePt).toBe(12);
   click('.print-font-preview');await settled('real WOFF2 FontFace');
   const family=p.fontFamily;
   if(!family)throw new Error('FontFace did not load');
   const sample=host.querySelector<HTMLElement>('.font-sample');
   expect(sample?.textContent).toContain('سلام');expect(sample?.style.fontFamily).toContain(family);
   expect(document.fonts.check('400 12px '+family,'سلام')).toBeTrue();
   expect(document.fonts.check('700 12px '+family,'متن ضخیم')).toBeTrue();
   const proposed=clone(p.draft!);expect(p.dirty).toBeTrue();
   click('.print-generate');await settled('real PDF Blob from Chromium');
   const url=p.pdfUrl;if(!url)throw new Error('Missing real PDF URL');
   expect(host.querySelector<HTMLIFrameElement>('.print-pdf-viewer')?.getAttribute('src')).toBe(url);
   const pdf=await (await fetch(url)).blob();
   expect(pdf.type).toBe('application/pdf');expect(pdf.size).toBeGreaterThan(1024);
   expect(await pdf.slice(0,5).text()).toBe('%PDF-');
   let persisted=await firstValueFrom(api.layoutOpen(layout.reportGuid,[]));
   expect(persisted.revisionGuid).toBe(groupedRevision);
   expect(persisted.document?.printSettings??null).toBeNull();
   click('.print-save');await settled('persist real print settings');
   const printRevision=p.baseline?.revisionGuid;
   if(!printRevision||printRevision===groupedRevision)throw new Error('Print save did not advance revision');
   expect(p.dirty).toBeFalse();expect(p.savedSettings).toEqual(proposed);
   expect(p.pdfUrl).toBeNull();expect(p.fontFamily).toBeNull();
   persisted=await firstValueFrom(api.layoutOpen(layout.reportGuid,[]));
   expect(persisted.document?.tables).toEqual(localDocument.tables);
   expect(persisted.document?.printSettings).toEqual(proposed);
   click('.print-close');await settled('return to table editor');
   expect(workspace().baseline?.revisionGuid).toBe(printRevision);
   expect(workspace().draft).toEqual(localDocument);
   click('.open-print-designer');await settled('reopen saved print settings');
   p=print();expect(p.savedSettings).toEqual(proposed);expect(p.settings.font).toEqual(font.reference);
   setRole('102');click('.print-generate');await settled('wrong role PDF denied',true);
   expect(p.error).toBeTruthy();expect(p.pdfUrl).toBeNull();
   expect(requests.some(r=>r.route.endsWith('/IndependentReports/Print/PdfPreview')&&r.status===400)).toBeTrue();
   setRole('101');click('.print-generate');await settled('authorized PDF recovery');
   expect(p.pdfUrl).toMatch(/^blob:/);
   choosePrint(0,'A4');
   expect(p.pdfUrl).toBeNull();
   const stale=clone(p.draft!);
   const changed=await firstValueFrom(api.printSave(layout.reportGuid,printRevision,{...proposed,bodySizePt:14},[]));
   if(!changed.revisionGuid||changed.revisionGuid===printRevision)throw new Error('Second print client did not advance revision');
   click('.print-save');await settled('actual stale print save denied',true);
   expect(p.uncertain).toBeTrue();expect(p.draft).toEqual(stale);expect(p.canSave).toBeFalse();
   expect(requests.some(r=>r.route.endsWith('/IndependentReports/Print/Save')&&r.status===400)).toBeTrue();
   click('.print-reload');await settled('reconcile stale print revision',true);
   expect(p.uncertain).toBeTrue();expect(p.draft).toEqual(stale);
   const discard=Array.from(host.querySelectorAll<HTMLButtonElement>('.print-actions button')).find(b=>b.textContent?.includes('صرف‌نظر از پیش‌نویس'));
   if(!discard||discard.disabled)throw new Error('Missing explicit print reconciliation control');
   discard.click();await settled('explicit remote print settings adoption');
   expect(p.savedSettings?.bodySizePt).toBe(14);expect(p.baseline?.revisionGuid).toBe(changed.revisionGuid);
   click('.print-reset');expect(p.draft).toBeNull();
   click('.print-save');await settled('persist explicit legacy reset');
   const resetRevision=p.baseline?.revisionGuid;
   if(!resetRevision||resetRevision===changed.revisionGuid)throw new Error('Print reset did not advance revision');
   persisted=await firstValueFrom(api.layoutOpen(layout.reportGuid,[]));
   expect(persisted.revisionGuid).toBe(resetRevision);
   expect(persisted.document?.printSettings??null).toBeNull();
   expect(persisted.document?.tables).toEqual(localDocument.tables);
   click('.print-close');await settled('return after print reset');
   expect(workspace().baseline?.revisionGuid).toBe(resetRevision);
   click('.layout-close');click('.profile-layout-preview');await settled('group results after print reset');
   expect(e.renderedLayout?.revisionGuid).toBe(resetRevision);assertGroup(null);
   // RPT-41: independent laboratory tables must keep their own headers, data
   // and summary scope even when the authored flow reverses manifest order.
   const flow:VisualLayout={contractVersion:1,blocks:[
    {...createVisualBlock('text'),text:'گزارش نمونه آزمایش',textStyle:'title'},
    createVisualBlock('table',layout.compositionDatasetGuid),
    createVisualBlock('pageBreak'),
    createVisualBlock('table',layout.queryDatasetGuid),
    {...createVisualBlock('signature'),text:'تأیید نمونه'}
   ]};
   const visual=await firstValueFrom(api.visualLayoutSave(layout.reportGuid,resetRevision,flow,e.pivotInputs));
   if(!visual.revisionGuid)throw new Error('Missing reference visual revision');
   const reopened=await firstValueFrom(api.layoutOpen(layout.reportGuid,e.pivotInputs));
   expect(reopened.document?.visualLayout).toEqual(visual.document?.visualLayout);
   expect(reopened.document?.tables).toEqual(localDocument.tables);
   click('.profile-layout-preview');await settled('reference two-table preview');
   expect(e.renderedLayout?.revisionGuid).toBe(visual.revisionGuid);
   const blocks=Array.from(host.querySelectorAll('.visual-output-block'));
   expect(blocks.map(b=>b.getAttribute('data-kind'))).toEqual(flow.blocks.map(b=>b.kind));
   expect(blocks[1].querySelector('h3')?.textContent?.trim()).toBe(definition.manifest.datasets[1].label);
   expect(blocks[3].querySelector('h3')?.textContent?.trim()).toBe(definition.manifest.datasets[0].label);
   for(const index of [1,3]){
    expect(blocks[index].querySelector('thead th[colspan="2"]')?.textContent).toContain('نتیجه پذیرش');
    expect(blocks[index].querySelectorAll('table.rendered-table:not(.group-footer) tbody tr').length).toBe(layout.sampleLimit);
   }
   expect(blocks[1].querySelector('.group-result')?.textContent).toContain(layout.completeSum);
   expect(blocks[3].querySelector('tfoot')?.textContent).toContain(layout.completeSum);
   expect(blocks[4].textContent).toContain('تأیید نمونه');
   const quick=await firstValueFrom(api.visualLayoutSave(layout.reportGuid,visual.revisionGuid,null,e.pivotInputs));
   expect(quick.document?.tables).toEqual(localDocument.tables);
   click('.profile-layout-preview');await settled('reference restore quick');
   expect(e.renderedLayout?.revisionGuid).toBe(quick.revisionGuid);assertGroup(null);
   for(const suffix of ['Print/Fonts','Print/FontPreview','Print/PdfPreview','Print/Save'])
    expect(requests.some(r=>r.route.endsWith('/IndependentReports/'+suffix))).withContext(suffix).toBeTrue();
   assertIsolatedRoutes();
  }finally{fixture.destroy();}
 },300000);
 it('RPT-36E.12b renders the real export UI, cancels, resumes, polls and downloads all formats',async()=>{
  if(!exportsFixture?.reportGuid||!exportsFixture.token)throw new Error('Missing required authenticated export fixture');
  const {fixture,workspace:w,host,requests,setExportToken,settled,click,requireEditor,openSaved}=await setup();
  const admission=()=>fixture.debugElement.query(By.directive(IndependentExportJobComponent))?.componentInstance as IndependentExportJobComponent|undefined;
  const history=()=>fixture.debugElement.query(By.directive(IndependentExportHistoryComponent))?.componentInstance as IndependentExportHistoryComponent|undefined;
  async function until(description:string,condition:()=>boolean,timeout=60000){
   console.log('[export acceptance] '+description);
   const deadline=performance.now()+timeout;
   do{
    fixture.detectChanges();
    if(condition())return;
    await new Promise<void>(resolve=>setTimeout(resolve,30));
   }while(performance.now()<deadline);
   throw new Error('Timed out: '+description+'; admission='+String(admission()?.job?.status??'none')+'; history='+String(history()?.selected?.status??'none')+'; admission error='+String(admission()?.error??'')+'; history error='+String(history()?.error??''));
  }
  function press(scope:string,label:string){
   fixture.detectChanges();
   const button=Array.from(host.querySelectorAll<HTMLButtonElement>(scope+' button')).find(b=>b.textContent?.trim()===label);
   if(!button||button.disabled)throw new Error('Missing or disabled export control: '+label);
   button.click();fixture.detectChanges();
  }
  async function openRuntime(){
   await openSaved(exportsFixture.reportGuid);click('.open-independent-preview');await settled('export report runtime');
   const editor=requireEditor();
   // The fixture starts disabled to exercise opt-in transitions independently.
   expect(editor.independentExportJobsEnabled).toBeFalse();
   expect(history()).toBeUndefined();
   Object.defineProperty(editor,'independentExportJobsEnabled',{value:true});
   fixture.detectChanges();
   if(!history())throw new Error('History must be available before preview');
   expect(admission()).toBeUndefined();
   return editor;
  }
  async function preview(){
   click('.profile-layout-preview');await settled('saved export layout');
   expect(requireEditor().renderedLayout?.revisionGuid).toBe(exportsFixture.revisionGuid);
   expect(requireEditor().independentResult?.datasets.map(d=>d.rows.length)).toEqual([100,100]);
   if(!admission())throw new Error('Missing verified export admission panel');
  }
  const created:Blob[]=[];const filenames:string[]=[];
  const originalCreate=URL.createObjectURL.bind(URL);
  spyOn(URL,'createObjectURL').and.callFake((blob:Blob|MediaSource)=>{
   if(blob instanceof Blob)created.push(blob);
   return originalCreate(blob);
  });
  // Observe the actual browser download handoff without writing files on CI.
  spyOn(HTMLAnchorElement.prototype,'click').and.callFake(function(this:HTMLAnchorElement){
   if(this.download)filenames.push(this.download);
  });
  async function verifyDownload(scope:string,id:string,format:JobFormat){
   const count=filenames.length,blobCount=created.length;
   press(scope,'دانلود فایل');
   await until(format+' browser download',()=>filenames.length===count+1);
   expect(created.length).toBe(blobCount+1);
   const blob=created[blobCount];
   expect(blob.size).toBeGreaterThan(100);
   const mime={csv:'application/zip',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'}[format];
   expect(blob.type).toBe(mime);
   expect(filenames[count]).toBe('report-'+id.replace(/-/g,'')+'.'+(format==='csv'?'zip':format));
   if(format==='pdf')expect(await blob.slice(0,5).text()).toBe('%PDF-');
   else expect(Array.from(new Uint8Array(await blob.slice(0,4).arrayBuffer()))).toEqual([80,75,3,4]);
  }
  try{
   let editor=await openRuntime();
   press('app-independent-export-history','تاریخچه خروجی‌ها');
   await until('initial history',()=>history()?.loaded===true);
   expect(history()?.items.some(i=>i.id===exportsFixture.cancelledId&&i.status==='Cancelled')).toBeTrue();
   press('app-independent-export-history','تاریخچه خروجی‌ها');
   await preview();
   press('app-independent-export-job','Excel');
   await until('queued Excel',()=>admission()?.job?.status==='Queued'&&!admission()?.busy);
   const cancelled=admission()!.job!.id;
   press('app-independent-export-job','لغو درخواست');
   await until('cancelled Excel',()=>admission()?.job?.status==='Cancelled');
   expect(host.querySelector('app-independent-export-job')?.textContent).toContain('لغو شده');
   press('app-independent-export-job','خروجی جدید');
   press('app-independent-export-job','CSV (ZIP)');
   await until('queued CSV',()=>admission()?.job?.status==='Queued'&&!admission()?.busy);
   const csv=admission()!.job!.id;
   editor.requestClose();fixture.detectChanges();w.closeSaved();fixture.detectChanges();
   expect(admission()).toBeUndefined();expect(history()).toBeUndefined();
   editor=await openRuntime();
   press('app-independent-export-history','تاریخچه خروجی‌ها');
   await until('reopened history',()=>history()?.loaded===true);
   expect(history()?.items.some(i=>i.id===cancelled&&i.status==='Cancelled')).toBeTrue();
   const index=history()!.items.findIndex(i=>i.id===csv);
   if(index<0)throw new Error('Durable CSV missing after navigation');
   const rows=host.querySelectorAll<HTMLElement>('app-independent-export-history .history-item');
   const follow=rows[index]?.querySelector<HTMLButtonElement>('button');
   if(!follow||follow.disabled)throw new Error('Missing history follow button');
   follow.click();fixture.detectChanges();
   await until('fresh resumed status',()=>history()?.selected?.id===csv&&!history()?.busy);
   expect(history()?.selected?.status).toBe('Queued');
   await firstValueFrom(TestBed.inject(HttpClient).post(data.baseUrl+'/Report/IndependentExportJobsFixture/StartWorker',{}));
   await until('CSV hosted worker completion',()=>history()?.selected?.status==='Succeeded'&&!history()?.busy,90000);
   expect(history()?.selected?.canDownload).toBeTrue();
   await verifyDownload('app-independent-export-history',csv,'csv');
   press('app-independent-export-history','تاریخچه خروجی‌ها');
   await preview();
   for(const [format,label] of [['xlsx','Excel'],['pdf','PDF']] as const){
    press('app-independent-export-job',label);
    await until(format+' hosted worker completion',()=>admission()?.job?.status==='Succeeded'&&!admission()?.busy,90000);
    const job=admission()!.job!;
    expect(job.format).toBe(format);
    await verifyDownload('app-independent-export-job',job.id,format);
    await until('download complete',()=>!admission()?.busy);
    press('app-independent-export-job','خروجی جدید');
   }
   setExportToken(exportsFixture.otherToken);
   press('app-independent-export-history','تاریخچه خروجی‌ها');
   await until('other owner history',()=>history()?.loaded===true);
   expect(history()?.items).toEqual([]);
   setExportToken(exportsFixture.expiredToken);
   press('app-independent-export-history','بازخوانی تاریخچه');
   await until('expired JWT denied',()=>!!history()?.error&&!history()?.busy);
   expect(history()?.items).toEqual([]);
   expect(requests.some(r=>r.route.startsWith('/Report/IndependentExportJobs/History')&&r.status===401)).toBeTrue();
   setExportToken(exportsFixture.token);
   press('app-independent-export-history','بازخوانی تاریخچه');
   await until('authorized history recovery',()=>history()?.loaded===true);
   expect(history()?.items.filter(i=>i.status==='Succeeded').length).toBe(3);
   expect(requests.filter(r=>r.route.endsWith('/Download')).length).toBe(3);
   expect(requests.some(r=>r.route==='/Report/IndependentExportJobs/'+csv)).toBeTrue();
  }finally{fixture.destroy();}
 },240000);

 it('RPT-37s authors, saves, executes and downloads real revision-pinned pivot matrices through Angular and SQL',async()=>{
  if(!pivotFixture?.reportGuid||pivotFixture.exportHttpVerified!==true||pivotFixture.exportBrowserEnabled!==true)throw new Error('Missing required signed pivot download fixture');
  const {fixture,workspace:w,host,requests,setRole,setExportToken,settled,click,requireEditor,openSaved}=await setup();
  const api=TestBed.inject(IndependentReportService);
  const component=()=>fixture.debugElement.query(By.directive(IndependentPivotComponent))?.componentInstance as IndependentPivotComponent|undefined;
  const pivot=()=>{const c=component();if(!c)throw new Error('Missing pivot component');return c;};
  async function idle(description:string){
   console.log('[pivot acceptance] '+description);
   const deadline=performance.now()+60000;
   do{
    fixture.detectChanges();const c=pivot();
    if(!c.busy&&!c.storageBusy&&!c.downloadBusy)return;
    await new Promise<void>(resolve=>setTimeout(resolve,30));
   }while(performance.now()<deadline);
   throw new Error('Timed out: '+description);
  }
  function choose(label:string,value:string|number,index=0){
   fixture.detectChanges();
   const node=fixture.debugElement.query(By.directive(IndependentPivotComponent));
   const controls=node.queryAll(By.directive(DropdownComponent)).map(n=>n.componentInstance as DropdownComponent).filter(d=>d.AriaLabel===label);
   const d=controls[index];
   if(!d||d.ReadOnly||!d.Options.some(o=>Object.is(o[d.DataIdName],value)))throw new Error('Missing pivot option '+label+' '+value);
   d.valueChanged(value);fixture.detectChanges();
  }
  function addMeasure(label:string){
   const b=Array.from(host.querySelectorAll<HTMLButtonElement>('.pivot-workspace button')).find(x=>x.textContent?.trim()==='افزودن مقدار');
   if(!b||b.disabled)throw new Error('Missing add measure control');
   b.click();fixture.detectChanges();
   const inputs=host.querySelectorAll<HTMLInputElement>('.pivot-workspace .measure input');
   const input=inputs[inputs.length-1];
   if(!input)throw new Error('Missing measure label');
   input.value=label;input.dispatchEvent(new Event('input',{bubbles:true}));fixture.detectChanges();
   expect(pivot().measures[pivot().measures.length-1].label).toBe(label);
  }
  const route=(suffix:string)=>requests.filter(r=>r.route.endsWith('/IndependentReports/Pivot/'+suffix));
  function assertMatrix(mode:'draft'|'saved',empty=false){
   const c=pivot();expect(c.error).toBe('');expect(c.resultMode).toBe(mode);
   expect(c.result?.sourceRows).toBe(empty?0:pivotFixture.completeRowCount);
   const expected=empty?['0',null,null]:[String(pivotFixture.completeRowCount),pivotFixture.completeSum,pivotFixture.decimalValue];
   expect(c.result?.grandTotals).toEqual(expected);
   const totals=Array.from(host.querySelectorAll('.pivot-matrix tfoot td.total bdi')).map(n=>n.textContent?.trim());
   expect(totals).toEqual(expected.map(v=>v??'NULL'));
   expect(host.querySelector('.pivot-result-mode')?.textContent).toContain(mode==='saved'?'نتیجه اجرای طرح ذخیره‌شده':'نتیجه پیش‌نمایش طراحی');
   if(empty)expect(host.querySelector('.pivot-workspace')?.textContent).toContain('داده‌ای یافت نشد.');
  }
  async function runtime(){
   await openSaved(pivotFixture.reportGuid);click('.open-independent-preview');await settled('pivot runtime');
   const e=requireEditor();
   expect(e.independentPivotPreviewEnabled).toBeFalse();
   Object.defineProperty(e,'independentPivotPreviewEnabled',{value:true});
   expect(e.independentPivotExportEnabled).toBeFalse();
   Object.defineProperty(e,'independentPivotExportEnabled',{value:true});
   click('.profile-preview');await settled('pivot source sample');
   expect(e.independentResult?.datasets.find(d=>d.datasetGuid===pivotFixture.datasetGuid)?.rows.length).toBe(100);
   click('.pivot-toggle');click('.pivot-reload');await idle('read saved pivot state');
   expect(pivot().storageError).toBe('');
   return e;
  }
  const downloaded:Blob[]=[],filenames:string[]=[];
  const originalCreate=URL.createObjectURL.bind(URL);
  spyOn(URL,'createObjectURL').and.callFake((blob:Blob|MediaSource)=>{
   if(blob instanceof Blob)downloaded.push(blob);
   return originalCreate(blob);
  });
  // Observe the real browser handoff without writing files on CI.
  spyOn(HTMLAnchorElement.prototype,'click').and.callFake(function(this:HTMLAnchorElement){
   if(this.download)filenames.push(this.download);
  });
  const downloadRoute=()=>requests.filter(r=>r.route==='/Report/IndependentPivotExports/Download');
  async function download(format:JobFormat,revision:string,empty=false,denied?:number){
   const count=filenames.length,blobCount=downloaded.length,requestCount=downloadRoute().length;
   const body={reportGuid:pivotFixture.reportGuid,expectedRevisionGuid:revision,datasetGuid:pivotFixture.datasetGuid,format,inputs:clone(pivot().inputs)};
   click('.pivot-download-'+format);
   await idle('real pivot '+format+' download'+(denied?' denied':''));
   expect(downloadRoute().length).toBe(requestCount+1);
   expect(downloadRoute().slice(-1)[0]?.body).toEqual(body);
   if(denied){
    expect(downloadRoute().slice(-1)[0]?.status).toBe(denied);
    expect(pivot().downloadError).toBeTruthy();
    expect(pivot().downloadNotice).toBe('');
    expect(filenames.length).toBe(count);expect(downloaded.length).toBe(blobCount);
    return;
   }
   expect(pivot().downloadError).toBe('');expect(pivot().downloadNotice).toBeTruthy();
   expect(filenames.length).toBe(count+1);expect(downloaded.length).toBe(blobCount+1);
   const blob=downloaded[blobCount];if(!blob)throw new Error('Missing browser download blob');
   expect(blob.size).toBeGreaterThan(0);
   const mime={csv:'text/csv',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'}[format];
   expect(blob.type.split(';')[0]).toBe(mime);
   expect(filenames[count]).toBe('pivot-'+pivotFixture.reportGuid.replace(/-/g,'').toLowerCase()+'.'+format);
   if(format==='csv'){
    expect(Array.from(new Uint8Array(await blob.slice(0,3).arrayBuffer()))).toEqual([239,187,191]);
    const text=await blob.text();
    expect(text).toContain('میانگین ترکیبی');
    expect(text.endsWith(empty?'"جمع کل","","0","",""\r\n':'"104","1283.36","12.34"\r\n')).toBeTrue();
   }else if(format==='xlsx'){
    expect(Array.from(new Uint8Array(await blob.slice(0,4).arrayBuffer()))).toEqual([80,75,3,4]);
    // The paired backend verifies the workbook XML totals; confirm package parts in the actual browser blob.
    const zip=new TextDecoder().decode(await blob.arrayBuffer());
    expect(zip).toContain('xl/worksheets/sheet1.xml');expect(zip).toContain('xl/workbook.xml');
   }else expect(await blob.slice(0,5).text()).toBe('%PDF-');
  }
  try{
   let e=await runtime(),c=pivot();
   expect(c.baseline?.revisionGuid).toBe(pivotFixture.initialRevisionGuid);expect(c.baseline?.pivots).toEqual([]);
   choose('مجموعه داده جدول متقاطع',pivotFixture.datasetGuid);
   const fields=c.dataset?.columns;if(!fields||fields.length<2)throw new Error('Missing verified pivot fields');
   const first=fields[0].ordinal,last=fields[fields.length-1].ordinal;
   choose('افزودن فیلد سطر',first);choose('افزودن فیلد ستون',last);
   const subtotal=host.querySelector<HTMLInputElement>('.pivot-axes input[type=checkbox]');
   if(!subtotal||subtotal.disabled)throw new Error('Missing subtotal toggle');
   subtotal.click();fixture.detectChanges();expect(c.rowSubtotals).toBeTrue();
   addMeasure('تعداد');addMeasure('جمع');
   choose('نوع محاسبه','sum',1);choose('فیلد مقدار',last);
   addMeasure('میانگین ترکیبی');choose('نوع محاسبه','formula',2);
   choose('نوع جزء فرمول','divide');
   choose('مقدار پایه فرمول',c.measures[1].measureGuid,0);
   choose('مقدار پایه فرمول',c.measures[0].measureGuid,1);
   expect(host.querySelector('.formula-expression')?.textContent).toContain('÷');
   expect(c.canPreview).toBeTrue();expect(c.canExecuteSaved).toBeFalse();
   click('.pivot-generate');await idle('draft SQL matrix');assertMatrix('draft');
   expect(host.querySelector<HTMLButtonElement>('.pivot-download-csv')?.disabled).toBeTrue();
   click('.pivot-save');await idle('save actual pivot');
   expect(c.storageError).toBe('');expect(c.dirty).toBeFalse();
   const revision=c.baseline?.revisionGuid;
   if(!revision||revision===pivotFixture.initialRevisionGuid)throw new Error('Missing advanced revision');
   const saved=clone(c.baseline!.pivots);expect(saved.length).toBe(1);
   expect(route('Save').slice(-1)[0]?.body).toEqual({reportGuid:pivotFixture.reportGuid,expectedRevisionGuid:pivotFixture.initialRevisionGuid,pivots:saved,inputs:e.pivotInputs});
   click('.pivot-execute-saved');await idle('saved SQL matrix');assertMatrix('saved');
   expect(route('SavedPreview').slice(-1)[0]?.body).toEqual({reportGuid:pivotFixture.reportGuid,expectedRevisionGuid:revision,datasetGuid:pivotFixture.datasetGuid,inputs:e.pivotInputs});
   e.requestClose();fixture.detectChanges();w.closeSaved();fixture.detectChanges();expect(component()).toBeUndefined();
   e=await runtime();c=pivot();
   expect(c.baseline?.revisionGuid).toBe(revision);expect(c.baseline?.pivots).toEqual(saved);expect(c.rowSubtotals).toBeTrue();
   expect(host.querySelector('.formula-expression')?.textContent).toContain('÷');
   click('.pivot-execute-saved');await idle('reopened saved SQL matrix');assertMatrix('saved');
   const draftCount=route('AdvancedPreview').length;
   for(const format of ['csv','xlsx','pdf'] as const)await download(format,revision);
   setExportToken(exportsFixture.expiredToken);await download('csv',revision,false,401);
   setExportToken(exportsFixture.otherToken);await download('csv',revision,false,400);
   setExportToken(exportsFixture.token);
   setRole('102');click('.pivot-execute-saved');await idle('wrong role saved execution');
   expect(c.result).toBeNull();expect(c.error).toBeTruthy();expect(route('SavedPreview').slice(-1)[0]?.status).toBe(400);
   setRole('101');click('.pivot-execute-saved');await idle('authorized recovery');assertMatrix('saved');
   const remote=clone(saved);remote[0].measures[0].label='تعداد اصلاح شده';
   const changed=await firstValueFrom(api.pivotSave(pivotFixture.reportGuid,revision,remote,e.pivotInputs));
   if(!changed.revisionGuid||changed.revisionGuid===revision)throw new Error('Second client did not advance revision');
   await download('csv',revision,false,400);
   click('.pivot-execute-saved');await idle('stale saved revision denied');
   expect(c.result).toBeNull();expect(c.error).toBeTruthy();expect(route('SavedPreview').slice(-1)[0]?.status).toBe(400);
   expect(route('AdvancedPreview').length).toBe(draftCount);
   click('.pivot-reload');await idle('reload current revision');expect(c.baseline?.revisionGuid).toBe(changed.revisionGuid);
   expect(c.measures[0].label).toBe('تعداد اصلاح شده');
   click('.pivot-execute-saved');await idle('current revision SQL matrix');assertMatrix('saved');
   const shared=e.parameters.find(p=>p.id===pivotFixture.sharedParameterId);
   if(!shared)throw new Error('Missing shared decimal parameter');
   e.setRuntimeMode(shared,'value');e.setRuntime(shared,pivotFixture.emptyShared);fixture.detectChanges();
   click('.profile-preview');await settled('empty filtered source sample');
   click('.pivot-toggle');click('.pivot-reload');await idle('reload pivot with applied filter');
   c=pivot();click('.pivot-execute-saved');await idle('empty saved SQL matrix');assertMatrix('saved',true);
   expect(route('SavedPreview').slice(-1)[0]?.body).toEqual({reportGuid:pivotFixture.reportGuid,expectedRevisionGuid:changed.revisionGuid,datasetGuid:pivotFixture.datasetGuid,inputs:[{parameterId:pivotFixture.sharedParameterId,value:{mode:'value',values:[pivotFixture.emptyShared]}}]});
   await download('csv',changed.revisionGuid,true);
   e.setRuntimeMode(shared,'omit');fixture.detectChanges();click('.profile-preview');await settled('restore default sample');
   click('.pivot-toggle');click('.pivot-reload');await idle('reload before explicit deletion');c=pivot();
   click('.pivot-delete');click('.pivot-delete-confirm');await idle('delete saved pivot');
   expect(c.storageError).toBe('');expect(c.baseline?.pivots).toEqual([]);expect(c.canExecuteSaved).toBeFalse();
   expect((await firstValueFrom(api.layoutOpen(pivotFixture.reportGuid,e.pivotInputs))).document?.pivots??[]).toEqual([]);
   expect(route('AdvancedPreview').length).toBe(draftCount);
   expect(downloadRoute().length).toBe(7);expect(filenames.length).toBe(4);
  }finally{setRole('101');setExportToken(exportsFixture.token);fixture.destroy();}
 },360000);

 it('RPT-40C authors formulas and validates saved visual layout exports through real Angular/HTTP/SQL',async()=>{
  const seed=expressionFixture;
  if(!seed?.reportGuid||seed.httpVerified!==true)throw new Error('Missing reviewed expression HTTP fixture');
  const {fixture,workspace:w,host,requests,setRole,setExportToken,settled,click,requireEditor,openSaved}=await setup();
  const api=TestBed.inject(IndependentReportService);
  const component=()=>fixture.debugElement.query(By.directive(IndependentExpressionEditorComponent))?.componentInstance as IndependentExpressionEditorComponent|undefined;
  const editor=()=>{const c=component();if(!c)throw new Error('Missing expression editor');return c;};
  async function idle(description:string,denied=false){
   console.log('[expression acceptance] '+description);
   const deadline=performance.now()+60000;
   do{
    fixture.detectChanges();const c=editor();
    if(!c.busy){
     if(!denied&&c.error)throw new Error(description+': '+c.error);
     if(denied&&!c.error)throw new Error('Expected denial: '+description);
     return;
    }
    await new Promise<void>(resolve=>setTimeout(resolve,30));
   }while(performance.now()<deadline);
   throw new Error('Timed out: '+description);
  }
  function choose(label:string,value:unknown,index=0){
   fixture.detectChanges();
   const root=fixture.debugElement.query(By.directive(IndependentExpressionEditorComponent));
   const controls=root.queryAll(By.directive(DropdownComponent)).map(n=>n.componentInstance as DropdownComponent).filter(d=>d.AriaLabel===label);
   const control=controls[index];
   if(!control||control.ReadOnly||!control.Options.some(o=>Object.is(o[control.DataIdName],value)))throw new Error('Missing expression dropdown option '+label+' '+String(value));
   control.valueChanged(value);fixture.detectChanges();
  }
  function input(selector:string,value:string,index=0){
   fixture.detectChanges();const control=host.querySelectorAll<HTMLInputElement>(selector)[index];
   if(!control||control.readOnly||control.disabled)throw new Error('Missing expression input '+selector);
   control.value=value;control.dispatchEvent(new Event('input',{bubbles:true}));fixture.detectChanges();
  }
  function add(label:string){
   click('.expression-add');const c=editor();
   input('app-independent-expression-editor .definition > label > input',label,c.definitions.length-1);
   expect(c.definitions[c.definitions.length-1].label).toBe(label);
  }
  function reference(definition:number,match:(r:ReturnType<IndependentExpressionEditorComponent['referenceOptions']>[number])=>boolean,index:number){
   const c=editor(),d=c.definitions[definition],option=c.referenceOptions(d,'number').find(match);
   if(!option)throw new Error('Missing authorized reference');
   choose('مرجع مجاز فرمول',option.value,index);
  }
  const route=(name:string)=>requests.filter(r=>r.route.endsWith('/IndependentReports/Expressions/'+name));
  const resultCells=()=>Array.from(host.querySelectorAll('.expression-result tbody tr')).map(row=>Array.from(row.querySelectorAll('td bdi')).map(n=>n.textContent?.trim()));
  function assertDataset(mode:'draft'|'saved',empty=false){
   const c=editor();expect(c.resultMode).toBe(mode);expect(c.result?.complete).toBeTrue();
   expect(c.result?.rowsRead).toBe(empty?0:seed.completeRowCount);
   const values:Record<string,string|null>={'تعداد':empty?'0':'104','جمع':empty?null:seed.completeSum,'متن ترکیبی':empty?'تعداد: 0':'تعداد: 104','تعداد اصلاح شده':empty?'0':'104'};
   expect(c.definitions.length).toBe(3);
   expect(c.definitions.map(d=>c.result?.values.find(v=>v.cellGuid===d.cellGuid)?.value)).toEqual(c.definitions.map(d=>values[d.label]));
   expect(resultCells()).toEqual([c.definitions.map(d=>values[d.label]??'NULL')]);
  }
  async function checkLayout(revision:string,renamed=false,empty=false){
   const before=route('Preview').length,executions=route('SavedPreview').length;
   click('.profile-layout-preview');await settled('render saved formulas with original table');
   const layout=requireEditor().renderedLayout;
   expect(layout?.revisionGuid).toBe(revision);
   expect(layout?.tables.map(t=>t.header.layout.tableGuid)).toEqual([seed.tableGuid]);
   expect(layout?.expressions?.length).toBe(2);
   expect(host.querySelectorAll('.independent-preview-dataset .layout-formulas').length).toBe(2);
   const row=host.querySelector('.layout-formulas[data-scope="row"]')!;
   const summary=host.querySelector('.layout-formulas[data-scope="dataset"]')!;
   expect(row.closest('.independent-preview-dataset')).toBe(summary.closest('.independent-preview-dataset'));
   const total=empty?0:seed.completeRowCount;
   expect(row.querySelector('.formula-coverage')?.textContent).toContain(String(total));
   expect(summary.querySelector('.formula-coverage')?.textContent).toContain(String(total));
   expect(Array.from(row.querySelectorAll('tbody td'),td=>td.textContent?.trim())).toEqual(Array.from({length:empty?0:seed.sampleLimit},()=>['12.24','true']).flat());
   expect(row.querySelectorAll('tbody tr[data-tone="positive"]').length).toBe(empty?0:seed.sampleLimit);
   expect(row.querySelectorAll('tbody td[data-tone="warning"]').length).toBe(empty?0:seed.sampleLimit);
   const cells=Array.from(summary.querySelectorAll('tbody td'),td=>td.textContent?.trim());
   const labels=Array.from(summary.querySelectorAll('thead th'),th=>th.textContent?.trim());
   const values:Record<string,string>={[renamed?'تعداد اصلاح شده':'تعداد']:String(total),'جمع':empty?'NULL':seed.completeSum,'متن ترکیبی':'تعداد: '+total};
   expect(labels.length).toBe(3);
   expect(cells).toEqual(labels.map(label=>values[label!]));
   expect(route('Preview').length).toBe(before);expect(route('SavedPreview').length).toBe(executions);
  }
  async function verifyFormulaDownloads(revision:string,matrix:PivotResult,tableHeaderRows:number){
   const chartValues=matrix.rows.slice(0,8).map(r=>r.cells.slice(0,6).map(c=>c[0]??''));
   const admission=()=>fixture.debugElement.query(By.directive(IndependentExportJobComponent))?.componentInstance as IndependentExportJobComponent|undefined;
   const editor=requireEditor();
   Object.defineProperty(editor,'independentExportJobsEnabled',{value:true});
   fixture.detectChanges();
   if(!admission())throw new Error('Missing formula export panel');
   expect(admission()!.revision).toBe(revision);
   const blobs:Blob[]=[],filenames:string[]=[];
   const create=URL.createObjectURL.bind(URL);
   const createSpy=spyOn(URL,'createObjectURL').and.callFake((blob:Blob|MediaSource)=>{
    if(blob instanceof Blob)blobs.push(blob);return create(blob);
   });
   const clickSpy=spyOn(HTMLAnchorElement.prototype,'click').and.callFake(function(this:HTMLAnchorElement){
    if(this.download)filenames.push(this.download);
   });
   function press(label:string){
    fixture.detectChanges();
    const button=Array.from(host.querySelectorAll<HTMLButtonElement>('app-independent-export-job button')).find(b=>b.textContent?.trim()===label);
    if(!button||button.disabled)throw new Error('Missing formula export control '+label);
    button.click();fixture.detectChanges();
   }
   async function until(description:string,condition:()=>boolean){
    console.log('[formula export] '+description);
    const deadline=performance.now()+120000;
    do{
     fixture.detectChanges();
     if(admission()?.error||admission()?.job?.status==='Failed')throw new Error(description+': '+(admission()?.error||'job failed'));
     if(condition())return;
     await new Promise<void>(resolve=>setTimeout(resolve,30));
    }while(performance.now()<deadline);
    throw new Error('Timed out: '+description);
   }
   try{
    // The prior export journey starts the worker; this repeat is idempotent and
    // also lets this journey run alone.
    await firstValueFrom(TestBed.inject(HttpClient).post(data.baseUrl+'/Report/IndependentExportJobsFixture/StartWorker',{}));
    for(const [format,label] of [['csv','CSV (ZIP)'],['xlsx','Excel'],['pdf','PDF']] as const){
     const n=blobs.length;
     press(label);
     await until('hosted '+format,()=>admission()?.job?.status==='Succeeded'&&!admission()?.busy);
     const job=admission()!.job!;
     expect(job.format).toBe(format);
     const posted=requests.filter(r=>r.route==='/Report/IndependentExportJobs/'&&r.body).slice(-1)[0]?.body as {reportGuid:string;expectedRevision:string;format:string;inputs:unknown};
     expect(posted?.reportGuid).toBe(seed.reportGuid);expect(posted?.expectedRevision).toBe(revision);
     expect(posted?.format).toBe(format);expect(posted?.inputs).toEqual(editor.exportJobInputs);
     press('دانلود فایل');
     await until('download '+format,()=>filenames.length===n+1&&!admission()?.busy);
     const blob=blobs[n];if(!blob)throw new Error('Missing downloaded formula file');
     expect(filenames[n]).toBe('report-'+job.id.replace(/-/g,'')+'.'+(format==='csv'?'zip':format));
     if(format==='csv'){
      const archive=await fixtureZipText(blob);
      const names=Array.from(archive.keys()).filter(name=>/^block-\d+\.csv$/.test(name));
      expect(names).toEqual(Array.from({length:8},(_,i)=>'block-'+String(i+1).padStart(3,'0')+'.csv'));
      const lines=(n:number)=>archive.get('block-'+String(n).padStart(3,'0')+'.csv')!.trimEnd().split('\r\n');
      expect(lines(1)[1]).toBe('"VISUAL-START"');
      expect(lines(2)[0]).toContain('104');
      expect(lines(2).length).toBe(chartValues.length+2);
      chartValues.forEach((values,i)=>expect(lines(2)[i+2].endsWith(','+values.map(v=>'"'+v+'"').join(','))).toBeTrue());
      expect(lines(3)[0]).toBe('"اختلاف","اختلاف مثبت"');
      expect(lines(3).slice(1)).toEqual(Array.from({length:seed.completeRowCount},()=>'"12.24","true"'));
      expect(lines(4).length).toBe(tableHeaderRows+seed.completeRowCount);
      expect(lines(5).at(-1)).toMatch(/^"جمع کل",.*,"104"$/);
      expect(lines(6).slice(1)).toEqual(['"104","1283.36","تعداد: 104"']);
      expect(lines(7)[1]).toBe('"شکست صفحه"');expect(lines(8)[1]).toBe('"VISUAL-END"');
      expect(archive.get('report-index.csv')?.split('\r\n').filter(l=>l.includes('block-')).length).toBe(8);
     }else if(format==='xlsx'){
      const archive=await fixtureZipText(blob);
      const workbook=new DOMParser().parseFromString(archive.get('xl/workbook.xml')!,'application/xml');
      expect(workbook.getElementsByTagNameNS('*','sheet').length).toBe(9);
      const sheet=(n:number)=>Array.from(new DOMParser().parseFromString(archive.get('xl/worksheets/sheet'+n+'.xml')!,'application/xml').getElementsByTagNameNS('*','row'),
       row=>Array.from(row.getElementsByTagNameNS('*','c'),c=>({value:c.textContent??'',style:c.getAttribute('s')})));
      expect(sheet(2)[1][0].value).toBe('VISUAL-START');
      expect(sheet(3)[0][0].value).toContain('104');
      expect(sheet(3).slice(2).map(row=>row.slice(1).map(c=>c.value))).toEqual(chartValues);
      const computed=sheet(4);
      expect(computed[0].map(c=>c.value).join('|')).toBe('اختلاف|اختلاف مثبت');
      expect(computed.length).toBe(seed.completeRowCount+1);
      expect(computed.slice(1)).toEqual(Array.from({length:seed.completeRowCount},()=>[{value:'12.24',style:'7'},{value:'true',style:'6'}]));
      expect(sheet(5).length).toBe(tableHeaderRows+seed.completeRowCount);
      expect(sheet(6).at(-1)?.[0].value).toBe('جمع کل');
      expect(sheet(6).at(-1)?.at(-1)?.value).toBe('104');
      expect(sheet(7).slice(1).map(row=>row.map(c=>c.value))).toEqual([['104','1283.36','تعداد: 104']]);
      expect(sheet(8)[1][0].value).toBe('شکست صفحه');expect(sheet(9)[1][0].value).toBe('VISUAL-END');
     }else{
      expect(blob.type).toBe('application/pdf');expect(blob.size).toBeGreaterThan(1024);
      expect(await blob.slice(0,5).text()).toBe('%PDF-');
     }
     press('خروجی جدید');
    }
   }finally{
    createSpy.and.callThrough();clickSpy.and.callThrough();
    Object.defineProperty(editor,'independentExportJobsEnabled',{value:false});
    fixture.detectChanges();
   }
  }
  async function runtime(savedRevision?:string){
   await openSaved(seed.reportGuid);click('.open-independent-preview');await settled('expression runtime');
   const e=requireEditor();expect(e.independentExpressionEditorEnabled).toBeFalse();
   if(savedRevision){
    click('.profile-layout-preview');await settled('saved layout with expression UI disabled');
    expect(e.renderedLayout?.revisionGuid).toBe(savedRevision);
    expect(host.querySelector('.layout-formulas')).toBeNull();
    expect(component()).toBeUndefined();
   }
   Object.defineProperty(e,'independentExpressionEditorEnabled',{value:true});
   click('.profile-preview');await settled('expression source sample');
   click('.expression-toggle');click('.expression-reload');await idle('read expression baseline');
   return e;
  }
  try{
   let e=await runtime(),c=editor();
   expect(c.baseline?.revisionGuid).toBe(seed.initialRevisionGuid);expect(c.baseline?.programs).toEqual([]);
   if(c.datasetGuid!==seed.datasetGuid){choose('مجموعه داده فرمول',seed.datasetGuid);await idle('choose query dataset');}
   expect(c.dataset?.rows.length).toBe(seed.sampleLimit);
   const ordinal=c.dataset!.columns[c.dataset!.columns.length-1].ordinal;
   add('اختلاف');
   choose('عملگر یا نوع عبارت','subtract',0);
   choose('عملگر یا نوع عبارت','reference',1);
   reference(0,r=>r.binding?.sourceKind==='field'&&r.binding.field?.ordinal===ordinal,0);
   choose('عملگر یا نوع عبارت','reference',2);
   reference(0,r=>r.binding?.sourceKind==='parameter'&&r.binding.parameterId===seed.sharedParameterId,1);
   add('اختلاف مثبت');choose('نوع نتیجه فرمول','boolean',1);
   choose('عملگر یا نوع عبارت','gt',3);choose('عملگر یا نوع عبارت','reference',4);
   reference(1,r=>r.cellGuid===c.definitions[0].cellGuid,2);
   choose('شرط قالب‌بندی',c.definitions[1].cellGuid,0);
   choose('رنگ قالب‌بندی','warning',0);
   choose('شرط قالب‌بندی',c.definitions[1].cellGuid,1);
   choose('رنگ قالب‌بندی','positive',1);choose('محدوده قالب‌بندی','row',1);
   click('.expression-preview');await idle('row arithmetic sample with conditional formatting');
   expect(c.resultMode).toBe('draft');expect(c.result?.complete).toBeFalse();expect(c.result?.rowsRead).toBe(seed.sampleLimit);
   expect(resultCells()).toEqual(Array.from({length:seed.sampleLimit},()=>['12.24','true']));
   expect(host.querySelectorAll('.expression-result tbody tr[data-tone="positive"]').length).toBe(seed.sampleLimit);
   expect(host.querySelectorAll('.expression-result td[data-tone="warning"]').length).toBe(seed.sampleLimit);
   click('.expression-save');await idle('save row formula');
   const rowRevision=c.baseline?.revisionGuid;
   if(!rowRevision||rowRevision===seed.initialRevisionGuid)throw new Error('Missing row revision');
   const rowProgram=clone(c.savedProgram!);expect(c.dirty).toBeFalse();
   choose('دامنه محاسبه','dataset');await idle('dataset catalog');
   expect(c.definitions).toEqual([]);
   add('تعداد');choose('عملگر یا نوع عبارت','reference',0);
   reference(0,r=>r.binding?.operation==='countRows',0);
   add('جمع');choose('عملگر یا نوع عبارت','reference',1);
   reference(1,r=>r.binding?.operation==='sum'&&r.binding.field?.ordinal===ordinal,1);
   add('متن ترکیبی');choose('نوع نتیجه فرمول','text',2);choose('عملگر یا نوع عبارت','concat',2);
   input('app-independent-expression-editor .node input:not([type=checkbox])','تعداد: ');
   choose('عملگر یا نوع عبارت','toText:number',4);choose('عملگر یا نوع عبارت','reference',5);
   reference(2,r=>r.cellGuid===c.definitions[0].cellGuid,2);
   expect(c.canPreview).toBeTrue();
   click('.expression-preview');await idle('full SQL dataset aggregation and Persian text');assertDataset('draft');
   click('.expression-save');await idle('save dataset formulas without replacing row scope');
   let revision=c.baseline?.revisionGuid;
   if(!revision||revision===rowRevision)throw new Error('Missing dataset revision');
   const saved=clone(c.baseline!.programs);expect(saved.length).toBe(2);
   expect(sameExpressionPrograms(saved.filter(p=>p.scope==='row'),[rowProgram])).toBeTrue();
   expect(route('Save').slice(-1)[0]?.body).toEqual({reportGuid:seed.reportGuid,expectedRevisionGuid:rowRevision,expressions:saved,inputs:e.pivotInputs});
   click('.expression-execute-saved');await idle('saved aggregate execution');assertDataset('saved');
   expect(route('SavedPreview').slice(-1)[0]?.body).toEqual({reportGuid:seed.reportGuid,expectedRevisionGuid:revision,datasetGuid:seed.datasetGuid,scope:'dataset',inputs:e.pivotInputs});
   await checkLayout(revision);
   const fields=e.renderedLayout?.preview.datasets.find(d=>d.datasetGuid===seed.datasetGuid)?.columns;
   if(!fields||fields.length<2)throw new Error('Missing verified visual Pivot fields');
   const measureGuid=createVisualBlock('table',seed.datasetGuid).blockGuid;
   const definition:PivotDefinition={contractVersion:2,datasetGuid:seed.datasetGuid,
    rowDimensions:[pivotField(fields[0])],columnDimensions:[pivotField(fields[fields.length-1])],
    measures:[{measureGuid,label:'تعداد نمودار',operation:'countRows',value:null}],rowSubtotals:false,columnSubtotals:false};
   const pivotState=await firstValueFrom(api.pivotSave(seed.reportGuid,revision,[definition],e.pivotInputs));
   if(!pivotState.revisionGuid)throw new Error('Missing visual Pivot revision');
   const flow:VisualLayout={contractVersion:1,blocks:[
    {...createVisualBlock('text'),text:'VISUAL-START',textStyle:'title'},
    {...createVisualBlock('pivotChart',seed.datasetGuid,measureGuid),chartMode:'stacked'},
    createVisualBlock('rowExpressions',seed.datasetGuid),
    createVisualBlock('table',seed.datasetGuid),
    createVisualBlock('pivot',seed.datasetGuid),
    createVisualBlock('datasetExpressions',seed.datasetGuid),
    createVisualBlock('pageBreak'),
    {...createVisualBlock('signature'),text:'VISUAL-END'}
   ]};
   const visualState=await firstValueFrom(api.visualLayoutSave(seed.reportGuid,pivotState.revisionGuid,flow,e.pivotInputs));
   if(!visualState.revisionGuid)throw new Error('Missing saved visual revision');
   click('.profile-layout-preview');await settled('render saved visual flow');
   expect(e.renderedLayout?.revisionGuid).toBe(visualState.revisionGuid);
   expect(Array.from(host.querySelectorAll('.visual-output-block'),b=>b.getAttribute('data-kind'))).toEqual(flow.blocks.map(b=>b.kind));
   expect(host.querySelector('.rendered-visual')?.textContent).toContain('VISUAL-START');
   expect(host.querySelector('.rendered-visual')?.textContent).toContain('VISUAL-END');
   expect(host.querySelector('app-independent-visual-chart')).not.toBeNull();
   const matrix=e.renderedLayout?.visualPivots?.[0]?.result;
   if(!matrix)throw new Error('Missing saved visual Pivot matrix');
   expect(matrix.sourceRows).toBe(seed.completeRowCount);expect(matrix.grandTotals).toEqual(['104']);
   const tableHeaderRows=e.renderedLayout?.tables[0]?.header.headerRows??1;
   await verifyFormulaDownloads(visualState.revisionGuid,matrix,tableHeaderRows);
   // Restore Quick without deleting the user's formula programs, so all
   // original stale revision, denial and delete assertions run unchanged.
   const quick=await firstValueFrom(api.visualLayoutSave(seed.reportGuid,visualState.revisionGuid,null,e.pivotInputs));
   if(!quick.revisionGuid)throw new Error('Missing reset revision');
   const cleared=await firstValueFrom(api.pivotSave(seed.reportGuid,quick.revisionGuid,[],e.pivotInputs));
   if(!cleared.revisionGuid)throw new Error('Missing restored revision');
   revision=cleared.revisionGuid;
   await checkLayout(revision);
   setRole('102');click('.profile-layout-preview');await settled('denied formula layout',true);
   expect(e.renderedLayout).toBeNull();expect(host.querySelector('.layout-formulas')).toBeNull();setRole('101');
   e.requestClose();fixture.detectChanges();w.closeSaved();fixture.detectChanges();expect(component()).toBeUndefined();
   e=await runtime(revision);c=editor();expect(c.baseline?.revisionGuid).toBe(revision);
   expect(sameExpressionPrograms(c.baseline!.programs,saved)).toBeTrue();
   if(c.scope!=='dataset'){choose('دامنه محاسبه','dataset');await idle('reopen dataset scope');}
   click('.expression-execute-saved');await idle('reopened saved aggregate');assertDataset('saved');
   const drafts=route('Preview').length;
   setRole('102');click('.expression-execute-saved');await idle('wrong role',true);
   expect(c.result).toBeNull();expect(route('SavedPreview').slice(-1)[0]?.status).toBe(400);setRole('101');
   const remote=clone(saved);remote.find(p=>p.scope==='dataset')!.definitions.find(d=>d.label==='تعداد')!.label='تعداد اصلاح شده';
   const changed=await firstValueFrom(api.expressionSave(seed.reportGuid,revision,remote,e.pivotInputs));
   if(!changed.revisionGuid||changed.revisionGuid===revision)throw new Error('Expected remote revision advancement');
   click('.expression-execute-saved');await idle('stale saved revision',true);
   expect(c.result).toBeNull();expect(route('SavedPreview').slice(-1)[0]?.status).toBe(400);
   input('app-independent-expression-editor .definition > label > input','ویرایش همزمان');
   click('.expression-save');await idle('stale write CAS denial',true);
   expect(c.uncertain).toBeTrue();expect(c.canSave).toBeFalse();
   click('.expression-reload');await idle('recover current revision');
   expect(c.baseline?.revisionGuid).toBe(changed.revisionGuid);expect(c.uncertain).toBeFalse();
   click('.expression-execute-saved');await idle('current saved execution');assertDataset('saved');
   await checkLayout(changed.revisionGuid,true);
   const shared=e.parameters.find(p=>p.id===seed.sharedParameterId);
   if(!shared)throw new Error('Missing applied shared parameter');
   e.setRuntimeMode(shared,'value');e.setRuntime(shared,seed.emptyShared);fixture.detectChanges();
   expect(host.querySelector('.layout-formulas')).toBeNull();
   await checkLayout(changed.revisionGuid,true,true);
   click('.profile-preview');await settled('empty filtered source');
   click('.expression-toggle');click('.expression-reload');await idle('reload filtered report');c=editor();
   if(c.scope!=='dataset'){choose('دامنه محاسبه','dataset');await idle('filtered dataset scope');}
   click('.expression-execute-saved');await idle('empty saved aggregate');assertDataset('saved',true);
   expect(route('SavedPreview').slice(-1)[0]?.body).toEqual({reportGuid:seed.reportGuid,expectedRevisionGuid:changed.revisionGuid,datasetGuid:seed.datasetGuid,scope:'dataset',inputs:[{parameterId:seed.sharedParameterId,value:{mode:'value',values:[seed.emptyShared]}}]});
   e.setRuntimeMode(shared,'omit');fixture.detectChanges();await checkLayout(changed.revisionGuid,true);
   click('.expression-toggle');click('.expression-reload');await idle('reload before deletion');c=editor();
   if(c.scope!=='dataset'){choose('دامنه محاسبه','dataset');await idle('delete dataset scope');}
   expect(host.querySelectorAll('.layout-formulas').length).toBe(2);
   click('.expression-delete');click('.expression-delete-confirm');await idle('delete dataset formulas');
   expect(e.renderedLayout).toBeNull();expect(host.querySelector('.layout-formulas')).toBeNull();
   expect(c.baseline?.programs.length).toBe(1);expect(c.baseline?.programs[0].scope).toBe('row');
   choose('دامنه محاسبه','row');await idle('restore row formula');
   click('.expression-execute-saved');await idle('retained row execution');
   expect(resultCells()).toEqual(Array.from({length:seed.sampleLimit},()=>['12.24','true']));
   click('.expression-delete');click('.expression-delete-confirm');await idle('delete row formulas');
   const final=await firstValueFrom(api.layoutOpen(seed.reportGuid,e.pivotInputs));
   expect(final.document?.expressions??[]).toEqual([]);
   expect(final.document?.tables.map(t=>t.table.tableGuid)).toEqual([seed.tableGuid]);
   expect(route('Preview').length).toBe(drafts);expect(c.canExecuteSaved).toBeFalse();
   click('.profile-layout-preview');await settled('original table after formula deletion');
   expect(e.renderedLayout?.tables.map(t=>t.header.layout.tableGuid)).toEqual([seed.tableGuid]);
   expect(e.renderedLayout?.expressions).toBeUndefined();expect(host.querySelector('.layout-formulas')).toBeNull();
  }finally{setRole('101');setExportToken(exportsFixture.token);fixture.destroy();}
 },540000);

});
