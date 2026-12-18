import {reportUiFeatures} from '../../../../../environments/report-ui-features';
import {IndependentVisualLayoutComponent} from './independent-visual-layout.component';
import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {Observable,Subscription} from 'rxjs';
import {IndependentReportPreview,IndependentReportService} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import {IndependentLayoutState,IndependentLayoutDocument,IndependentTableDesign,emptyLayout,freezeLayoutState,freezeLayoutDocument,sameLayout} from './independent-layout';
import {IndependentPrintWorkspaceComponent} from './independent-print-workspace.component';
import {ReportTableDesignerComponent} from './report-table-designer.component';

@Component({selector:'app-independent-layout-workspace',standalone:true,imports:[ReportTableDesignerComponent,IndependentPrintWorkspaceComponent,IndependentVisualLayoutComponent],
 templateUrl:'./independent-layout-workspace.component.html',styleUrl:'./independent-layout-workspace.component.scss'})
export class IndependentLayoutWorkspaceComponent implements OnInit,OnDestroy{
 @Input({required:true}) preview!:IndependentReportPreview;
 @Input({required:true}) inputs:ParameterInput[]=[];
 @Output() close=new EventEmitter<void>();
 printOpen=false;
 readonly visualEnabled=reportUiFeatures.independentVisualLayoutEnabled;
 visualOpen=false;
 get canOpenVisual(){return this.visualEnabled&&this.editable&&!this.dirty&&!this.editing&&!this.printOpen&&!this.visualOpen;}
 openVisual(){if(this.canOpenVisual)this.visualOpen=true;}
 closeVisual(){this.visualOpen=false;this.baseline=null;this.draft=emptyLayout();this.reload();}

 get canOpenPrint(){return this.editable&&!this.dirty&&!this.editing&&!this.printOpen&&!this.visualOpen;}
 openPrint(){if(this.canOpenPrint)this.printOpen=true;}
 closePrint(){this.printOpen=false;this.baseline=null;this.draft=emptyLayout();this.reload();}
 baseline:IndependentLayoutState|null=null;
 draft:IndependentLayoutDocument=emptyLayout();
 remote:IndependentLayoutState|null=null;
 editing:string|null=null;
 busy=false;uncertain=false;confirmClose=false;error='';notice='';
 private sent:IndependentLayoutDocument|null=null;
 private frozenInputs:ParameterInput[]=[];
 private pending?:Subscription;
 private destroyed=false;
 constructor(private api:IndependentReportService){}
 ngOnInit(){this.frozenInputs=JSON.parse(JSON.stringify(this.inputs));this.reload();}
 ngOnDestroy(){this.destroyed=true;this.pending?.unsubscribe();}
 get dirty(){return !!this.baseline&&!sameLayout(this.draft,this.baseline.document??emptyLayout());}
 get canSave(){return !!this.baseline&&this.dirty&&!this.busy&&!this.editing&&!this.uncertain&&!this.remote&&!this.confirmClose;}
 get editable(){return !!this.baseline&&!this.busy&&!this.uncertain&&!this.remote&&!this.confirmClose;}
 get editingDataset(){return this.preview.datasets.find(d=>d.datasetGuid===this.editing);}
 get initialDesign(){return this.draft.tables.find(t=>t.table.datasetGuid===this.editing)??null;}
 hasDesign(datasetGuid:string){return this.draft.tables.some(t=>t.table.datasetGuid===datasetGuid);}
 private run(request:Observable<IndependentLayoutState>,accept:(state:IndependentLayoutState)=>void,failed:()=>void){
  if(this.busy||this.destroyed)return;
  this.busy=true;this.error='';this.notice='';
  this.pending=request.subscribe({
   next:value=>{if(this.destroyed)return;this.busy=false;try{accept(freezeLayoutState(this.preview,value));}catch{failed();}},
   error:()=>{if(!this.destroyed){this.busy=false;failed();}}
  });
 }
 private adopt(state:IndependentLayoutState){
  this.baseline=state;this.draft=freezeLayoutDocument(this.preview,state.document??emptyLayout());
  this.remote=null;this.uncertain=false;this.sent=null;this.editing=null;
 }
 reload(){
  if(this.busy||this.editing||this.confirmClose||this.remote||(!this.uncertain&&this.dirty))return;
  this.run(this.api.layoutOpen(this.preview.guid,this.frozenInputs),state=>{
   if(!this.uncertain){this.adopt(state);return;}
   if(this.sent&&state.revisionGuid!==null&&state.document&&sameLayout(state.document,this.sent)){
    this.adopt(state);this.notice='طرح در سرور ثبت شده است.';return;
   }
   if(this.baseline&&state.revisionGuid===this.baseline.revisionGuid&&sameLayout(state.document??emptyLayout(),this.baseline.document??emptyLayout())){
    this.baseline=state;this.uncertain=false;this.sent=null;this.notice='نسخه سرور تغییر نکرده است؛ می‌توانید دوباره ذخیره کنید.';return;
   }
   this.remote=state;this.error='نسخه سرور تغییر کرده است. قبل از ادامه یکی از دو گزینه را انتخاب کنید.';
  },()=>{this.error='بازخوانی طرح ناموفق بود. تغییرات محلی حفظ شده‌اند.';});
 }
 edit(datasetGuid:string){
  if(!this.editable||this.editing||!this.preview.datasets.some(d=>d.datasetGuid===datasetGuid))return;
  this.editing=datasetGuid;this.error='';this.notice='';
 }
 cancelEdit(){if(!this.busy)this.editing=null;}
 apply(design:IndependentTableDesign|null){
  if(!this.editable||!this.editing||!design||design.table.datasetGuid!==this.editing)return;
  try{
   const tables=[...this.draft.tables],index=tables.findIndex(t=>t.table.datasetGuid===this.editing);
   if(index<0)tables.push(design);else tables[index]=design;
   this.draft=freezeLayoutDocument(this.preview,{contractVersion:1,tables});this.editing=null;this.error='';
  }catch{this.error='ساختار جدول معتبر نیست.';}
 }
 remove(datasetGuid:string){
  if(!this.editable||this.editing)return;
  this.draft=freezeLayoutDocument(this.preview,{contractVersion:1,tables:this.draft.tables.filter(t=>t.table.datasetGuid!==datasetGuid)});
 }
 save(){
  if(!this.canSave||!this.baseline)return;
  const expected=this.baseline.revisionGuid;
  const sent=freezeLayoutDocument(this.preview,this.draft);this.sent=sent;
  const fail=()=>{this.uncertain=true;this.error='نتیجه ذخیره قطعی نیست یا نسخه تغییر کرده است. ابتدا بازخوانی و بررسی نتیجه را انجام دهید؛ طرح محلی حفظ شده است.';};
  this.run(this.api.layoutSave(this.preview.guid,expected,sent,this.frozenInputs),state=>{
   if(!state.document||!state.revisionGuid||state.revisionGuid===expected||!sameLayout(state.document,sent))throw new Error('invalid save response');
   this.adopt(state);this.notice='طرح گزارش ذخیره شد.';
  },fail);
 }
 acceptRemote(){
  if(!this.remote||this.busy)return;
  this.adopt(this.remote);this.error='';this.notice='نسخه سرور جایگزین پیش‌نویس شد.';
 }
 retainLocal(){
  if(!this.remote||this.busy)return;
  this.baseline=this.remote;this.remote=null;this.uncertain=false;this.sent=null;this.error='';
  this.notice='طرح محلی حفظ شد. ذخیره بعدی کل طرح نسخه جدید سرور را جایگزین خواهد کرد.';
 }
 requestClose(){
  if(this.busy)return;
  if(this.dirty||this.editing||this.uncertain||this.remote){this.confirmClose=true;return;}
  this.close.emit();
 }
 confirmExit(){if(!this.busy&&this.confirmClose)this.close.emit();}
}
