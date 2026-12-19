import {Component,Input,OnChanges,OnDestroy,OnInit} from '@angular/core';
import {Router,RouterLink} from '@angular/router';
import {ButtonModule} from 'primeng/button';
import {PanelModule} from 'primeng/panel';
import {Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {CustomQueryAuthorService,CustomQueryAuthorAccess} from '../../create-report/query-designer/custom-query-author.service';
import {IndependentReportService,IndependentReportItem,IndependentSaved} from '../../create-report/query-designer/independent-report.service';
import {SemanticSourceService,SemanticItem} from '../../create-report/query-designer/semantic-source.service';
import {IndependentDraftWorkspaceComponent} from '../../create-report/query-designer/independent-draft-workspace.component';

const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const validItems=(items:unknown):items is SemanticItem[]=>Array.isArray(items)&&items.every(x=>guid(x?.guid)&&typeof x?.name==='string'&&x.name.trim().length>0&&x.name.length<=256)&&new Set(items.map(x=>x.guid)).size===items.length;

@Component({
 selector:'app-analytical-reports',standalone:true,
 imports:[RouterLink,ButtonModule,PanelModule,DropdownComponent,IndependentDraftWorkspaceComponent],
 templateUrl:'./analytical-reports.component.html',
 styles:[`
 :host{display:block}.library,.catalog-picker{display:grid;gap:1rem;min-width:0}
 .heading,.actions,.report-row,.pagination{display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap}
 .heading h2{font-size:1.15rem;margin:0}.report-row{padding:.75rem;border-bottom:1px solid var(--p-content-border-color,#ddd)}
 .error{color:var(--p-red-500,#dc2626)}.muted{color:var(--p-text-muted-color,#64748b)}
 .report-row strong{overflow-wrap:anywhere;min-width:0}.pagination{justify-content:center}
 `]
})
export class AnalyticalReportsComponent implements OnInit,OnChanges,OnDestroy{
 @Input() reportGuid='';
 @Input() create=false;
 access:CustomQueryAuthorAccess|null=null;
 items:IndependentReportItem[]=[];catalogs:SemanticItem[]=[];catalogGuid='';
 page=1;hasMore=false;busy=false;accessReady=false;error='';
 private accessRequest?:Subscription;
 private pending?:Subscription;
 constructor(private author:CustomQueryAuthorService,private api:IndependentReportService,
  private sources:SemanticSourceService,private router:Router){}
 get canDesign(){return this.access?.canAuthor===true&&this.access.executionAllowed===false&&this.access.canPreview===true&&this.access.canDesign===true;}
 get canCompose(){return this.access?.canAuthor===true&&this.access.executionAllowed===false&&this.access.canPreview===true&&this.access.canCompose===true;}
 get available(){return this.access?.canUseIndependentReports===true&&(this.canDesign||this.canCompose);}
 get catalogName(){return this.catalogs.find(c=>c.guid===this.catalogGuid)?.name??'';}
 ngOnInit(){
  this.accessRequest=this.author.access().subscribe({next:a=>{this.access=a;this.accessReady=true;this.loadMode();},
   error:()=>{this.accessReady=true;this.error='دسترسی گزارش‌های تحلیلی دریافت نشد.';}});
 }
 ngOnChanges(){if(this.accessReady)this.loadMode();}
 ngOnDestroy(){this.pending?.unsubscribe();this.accessRequest?.unsubscribe();}
 private loadMode(){
  this.pending?.unsubscribe();this.busy=false;this.items=[];this.catalogs=[];this.catalogGuid='';this.error='';
  if(!this.available)return;
  if(this.reportGuid){if(!guid(this.reportGuid)||this.create)this.error='مسیر گزارش معتبر نیست.';return;}
  if(this.create)this.loadCatalogs();else this.load(1);
 }
 load(page=1){
  if(!this.available||this.create||this.reportGuid||this.busy||!Number.isInteger(page)||page<1||page>100000)return;
  this.busy=true;this.error='';
  this.pending=this.api.list(page).subscribe({next:p=>{
   this.busy=false;
   if(p?.page!==page||typeof p.hasMore!=='boolean'||!validItems(p.items)||p.items.length>50){this.items=[];this.hasMore=false;this.error='فهرست گزارش‌ها معتبر نیست.';return;}
   this.items=p.items;this.page=page;this.hasMore=p.hasMore;
  },error:()=>{this.busy=false;this.items=[];this.hasMore=false;this.error='دریافت گزارش‌های تحلیلی ناموفق بود.';}});
 }
 loadCatalogs(){
  if(!this.available||!this.create||this.reportGuid||this.busy||this.catalogGuid)return;
  this.busy=true;this.error='';
  this.pending=this.sources.catalogs().subscribe({next:items=>{
   this.busy=false;if(!validItems(items)){this.error='فهرست مجموعه اطلاعات معتبر نیست.';return;}
   this.catalogs=items;
  },error:()=>{this.busy=false;this.error='دریافت مجموعه اطلاعات ناموفق بود.';}});
 }
 chooseCatalog(id:unknown){
  if(this.busy||this.catalogGuid||!this.create||!this.available)return;
  this.catalogGuid=this.catalogs.find(c=>c.guid===id)?.guid??'';
 }
 back(){void this.router.navigate(['/Report/Reports'],{queryParams:{kind:'analytics'}});}
 saved(report:IndependentSaved){
  if(this.available&&guid(report?.guid))void this.router.navigate(['/Report/Reports'],{queryParams:{kind:'analytics',report:report.guid}});
 }
}
