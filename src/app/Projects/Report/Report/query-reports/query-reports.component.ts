import {Component,Input,OnChanges,OnDestroy} from '@angular/core';
import {Router,RouterLink} from '@angular/router';
import {ButtonModule} from 'primeng/button';
import {PanelModule} from 'primeng/panel';
import {Subscription} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {CustomQueryEditorComponent} from '../../create-report/query-designer/custom-query-editor.component';
import {CustomQueryAuthorAccess,CustomQueryAuthorService} from '../../create-report/query-designer/custom-query-author.service';
import {SemanticItem,SemanticSourceService} from '../../create-report/query-designer/semantic-source.service';
import {IndependentDraftWorkspaceComponent} from '../../create-report/query-designer/independent-draft-workspace.component';
import type {IndependentQueryStart,IndependentSaved} from '../../create-report/query-designer/independent-report.service';
import {AnalyticalReportsComponent} from '../analytical-reports/analytical-reports.component';

@Component({selector:'app-query-reports',standalone:true,imports:[RouterLink,ButtonModule,PanelModule,DropdownComponent,CustomQueryEditorComponent,IndependentDraftWorkspaceComponent,AnalyticalReportsComponent],
 templateUrl:'./query-reports.component.html'})
export class QueryReportsComponent implements OnChanges,OnDestroy{
 @Input() viewOnly=false;
 @Input() reportGuid:string|null=null;
 access:CustomQueryAuthorAccess|null=null;
 catalogs:SemanticItem[]=[];catalogGuid='';loading=false;ready=false;error='';
 editorOpen=false;start:IndependentQueryStart|null=null;
 private accessPending?:Subscription;
 private catalogsPending?:Subscription;
 constructor(private author:CustomQueryAuthorService,private sources:SemanticSourceService,private router:Router){}
 get canAuthor(){return this.access?.canAuthor===true&&this.access.executionAllowed===false;}
 get canPreview(){return this.canAuthor&&this.access?.canPreview===true;}
 get canDesign(){return this.canPreview&&this.access?.canDesign===true;}
 get canStart(){return this.canDesign&&this.access?.canUseIndependentReports===true;}
 get parameters(){return this.canDesign&&this.access?.canManageParameters===true;}
 get tableOptions(){return this.parameters&&this.access?.canUseTableOptions===true;}
 get queryOptions(){return this.parameters&&this.access?.canUseQueryOptions===true;}
 get catalogName(){return this.catalogs.find(c=>c.guid===this.catalogGuid)?.name??'';}
 ngOnChanges(){if(!this.reportGuid&&!this.ready&&!this.loading)this.load();}
 ngOnDestroy(){this.accessPending?.unsubscribe();this.catalogsPending?.unsubscribe();}
 load(){
  this.accessPending?.unsubscribe();this.catalogsPending?.unsubscribe();this.access=null;this.catalogs=[];this.catalogGuid='';this.ready=false;this.loading=true;this.error='';
  this.accessPending=this.author.access().subscribe({next:a=>{
   this.access=a;
   if(!this.canAuthor){this.loading=false;this.ready=true;return;}
   this.catalogsPending=this.sources.catalogs().subscribe({next:items=>{
    this.catalogs=items;this.catalogGuid=items[0]?.guid??'';this.loading=false;this.ready=true;
   },error:()=>{this.loading=false;this.ready=true;this.error='دریافت مجموعه‌های اطلاعاتی ناموفق بود.';}});
  },error:()=>{this.loading=false;this.ready=true;this.error='دسترسی به گزارش کوئری دریافت نشد.';}});
 }
 changeCatalog(id:unknown){if(!this.editorOpen&&!this.start)this.catalogGuid=this.catalogs.find(c=>c.guid===id)?.guid??'';}
 openEditor(){if(this.canAuthor&&this.catalogGuid&&!this.loading)this.editorOpen=true;}
 closeEditor(){this.editorOpen=false;}
 startReport(value:IndependentQueryStart){
  if(!this.editorOpen||!this.canStart||value.catalogGuid!==this.catalogGuid)return;
  this.start=value;this.editorOpen=false;
 }
 closeDraft(){this.start=null;this.editorOpen=true;}
 reportSaved(value:IndependentSaved){
  if(!this.start||!value?.guid)return;
  this.start=null;this.editorOpen=false;
  void this.router.navigate(['/Report/Reports'],{queryParams:{kind:'query',report:value.guid}});
 }
}
