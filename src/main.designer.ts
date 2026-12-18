import {Component,InjectionToken,inject,OnInit} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {provideAnimationsAsync} from '@angular/platform-browser/animations/async';
import {provideHttpClient,withInterceptors,HttpInterceptorFn} from '@angular/common/http';
import {providePrimeNG} from 'primeng/config';
import Aura from '@primeng/themes/aura';
import {ConfirmationService,MessageService} from 'primeng/api';
import {DateAdapter,MAT_DATE_FORMATS,MAT_DATE_LOCALE} from '@angular/material/core';
import {throwError} from 'rxjs';
import {MaterialPersianDateAdapter,PERSIAN_DATE_FORMATS} from './tools/material.persian-date.adapter';
import {Report_BASE_URL} from './app/Services/Report-client';
import {API_BASE_URL} from './app/Services/api-client';
import {CustomQueryAuthorAccess,CustomQueryAuthorService} from './app/Projects/Report/create-report/query-designer/custom-query-author.service';
import {IndependentDraftWorkspaceComponent} from './app/Projects/Report/create-report/query-designer/independent-draft-workspace.component';
import {CustomQueryEditorComponent} from './app/Projects/Report/create-report/query-designer/custom-query-editor.component';
import {CompositionDesignerComponent} from './app/Projects/Report/create-report/query-designer/composition-designer.component';
import {environment} from './environments/environment';
import {reportUiFeatures} from './environments/report-ui-features';

interface DesignerSession {
  baseUrl:string; catalogGuid:string; printEnabled:boolean;
  exportToken?:string; pivotExport:boolean;
}
const SESSION=new InjectionToken<DesignerSession>('Local disposable designer session');
const loopback=(host:string)=>host==='127.0.0.1'||host==='localhost';

@Component({selector:'app-root',standalone:true,
  imports:[IndependentDraftWorkspaceComponent,CustomQueryEditorComponent,CompositionDesignerComponent],
  template:`
  <main dir="rtl" class="demo">
   <header>
    <div><h1>محیط آزمایشی گزارش‌ساز</h1>
     <p>موتور واقعی · داده‌های آزمایشی مستقل · تغییرات این جلسه پس از خروج حذف می‌شوند.</p></div>
    @if(!session.printEnabled){<small>چاپ PDF و خروجی کامل نیازمند ابزارهای چاپ نصب‌شده است.</small>}
    @else if(!session.exportToken){<small>پیش‌نمایش PDF فعال است؛ ابزار ادغام PDF برای خروجی کامل لازم است.</small>}
   </header>
   @if(error){<p role="alert">{{error}}</p>}
   @if(access;as a){
    @if(mode==='menu'){
     <nav aria-label="انتخاب ابزار دیزاینر">
      <button (click)="mode='query'" [disabled]="!a.canAuthor">مدیریت کوئری SQL</button>
      <button (click)="mode='composition'" [disabled]="!a.canCompose">طراحی گزارش ترکیبی</button>
      <button (click)="mode='independent'" [disabled]="!a.canUseIndependentReports">طراحی گزارش چند مجموعه داده</button>
     </nav>
     <p>گزارش چند مجموعه داده را باز کنید و از «دریافت / بازخوانی فهرست» یک نمونه ذخیره‌شده را انتخاب کنید.</p>
    }
    @if(mode==='query'){
     <app-custom-query-editor [catalogGuid]="session.catalogGuid" catalogName="داده آزمایشی"
      [previewEnabled]="a.canPreview===true" [designEnabled]="a.canDesign===true"
      [parametersEnabled]="a.canManageParameters===true" [tableOptionsEnabled]="a.canUseTableOptions===true"
      [viewOptionsEnabled]="a.canUseViewOptions===true" [fkSuggestionsEnabled]="a.canUseFkSuggestions===true"
      [cascadesEnabled]="a.canUseParameterCascades===true" [queryOptionsEnabled]="a.canUseQueryOptions===true"
      [queryInputBindingsEnabled]="a.canUseQueryInputBindings===true" (close)="mode='menu'"/>
    }
    @if(mode==='composition'){
     <app-composition-designer [catalogGuid]="session.catalogGuid" catalogName="داده آزمایشی"
      [parametersEnabled]="a.canManageParameters===true" [tableOptionsEnabled]="a.canUseTableOptions===true"
      [viewOptionsEnabled]="a.canUseViewOptions===true" [fkSuggestionsEnabled]="a.canUseFkSuggestions===true"
      [cascadesEnabled]="a.canUseParameterCascades===true" [queryOptionsEnabled]="a.canUseQueryOptions===true"
      [queryInputBindingsEnabled]="a.canUseQueryInputBindings===true" (close)="mode='menu'"/>
    }
    @if(mode==='independent'){
     <app-independent-draft-workspace [catalogGuid]="session.catalogGuid" catalogName="داده آزمایشی"
      [enabled]="a.canUseIndependentReports===true" [queryEnabled]="a.canDesign===true"
      [compositionEnabled]="a.canCompose===true" [independentLookupsEnabled]="a.canUseIndependentLookups===true"
      [independentTableLayoutsEnabled]="a.canUseIndependentTableLayouts===true"
      [tableOptionsEnabled]="a.canUseTableOptions===true" [viewOptionsEnabled]="a.canUseViewOptions===true"
      [cascadesEnabled]="a.canUseParameterCascades===true" [queryOptionsEnabled]="a.canUseQueryOptions===true"
      [queryInputBindingsEnabled]="a.canUseQueryInputBindings===true" (close)="mode='menu'"/>
    }
   }@else if(!error){<p>در حال بررسی دسترسی‌های موتور گزارش‌ساز...</p>}
  </main>`,styles:[`
   .demo{max-width:1600px;margin:0 auto;padding:1rem}
   header{background:var(--p-content-background,#fff);border:1px solid var(--p-content-border-color,#ddd);padding:1rem;border-radius:.5rem;margin-bottom:1rem}
   h1{font-size:1.35rem;margin:0 0 .45rem}p{line-height:1.8}
   nav{display:flex;flex-wrap:wrap;gap:.75rem}
   nav button{border:1px solid var(--p-content-border-color,#ddd);border-radius:.5rem;padding:1rem;background:var(--p-content-background,#fff);color:inherit;cursor:pointer}
   nav button:disabled{opacity:.55;cursor:default}
  `]})
class DesignerPlaygroundComponent implements OnInit{
  readonly session=inject(SESSION);
  private readonly api=inject(CustomQueryAuthorService);
  access:CustomQueryAuthorAccess|null=null;
  error='';
  mode:'menu'|'query'|'composition'|'independent'='menu';
  ngOnInit(){
    this.api.access().subscribe({next:a=>{
      if(a.canAuthor!==true||a.canUseIndependentReports!==true){
        this.error='موتور آزمایشی فعال نیست یا دسترسی آن تأیید نشد.';return;
      }
      this.access=a;
    },error:()=>this.error='اتصال به موتور آزمایشی برقرار نشد؛ وضعیت start:designer را بررسی کنید.'});
  }
}

async function launch(){
  if(!loopback(location.hostname)||location.port!=='9876')throw new Error('Loopback-only designer');
  const response=await fetch('/__designer_session',{cache:'no-store'});
  if(!response.ok)throw new Error('Designer fixture not ready');
  const session=await response.json() as DesignerSession;
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(session.baseUrl)||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session.catalogGuid))
     throw new Error('Invalid local fixture');
  environment.devUrl=session.baseUrl;environment.apiUrl=session.baseUrl;
  reportUiFeatures.catalogConnectionsEnabled=false;
  reportUiFeatures.independentPivotPreviewEnabled=true;
  reportUiFeatures.independentExpressionEditorEnabled=true;
  reportUiFeatures.independentVisualLayoutEnabled=true;
  reportUiFeatures.independentExportJobsEnabled=!!session.exportToken;
  reportUiFeatures.independentPivotExportEnabled=!!session.exportToken&&session.pivotExport;
  const auth:HttpInterceptorFn=(req,next)=>{
    if(!req.url.startsWith(session.baseUrl+'/Report/'))return throwError(()=>new Error('Only local fixture requests are allowed'));
    const signed=req.url.startsWith(session.baseUrl+'/Report/IndependentExportJobs')||
      req.url.startsWith(session.baseUrl+'/Report/IndependentPivotExports');
    if(signed&&!session.exportToken)return throwError(()=>new Error('Native export tools not configured'));
    const token=signed?session.exportToken:'report-local-demo:demo-admin';
    return next(req.clone({setHeaders:{Authorization:'Bearer '+token,UserRole:'101'}}));
  };
  await bootstrapApplication(DesignerPlaygroundComponent,{providers:[
    {provide:SESSION,useValue:session},
    {provide:Report_BASE_URL,useValue:session.baseUrl},
    {provide:API_BASE_URL,useValue:session.baseUrl},
    provideHttpClient(withInterceptors([auth])),provideAnimationsAsync(),
    providePrimeNG({theme:{preset:Aura,options:{darkModeSelector:'.app-dark'}}}),
    {provide:DateAdapter,useClass:MaterialPersianDateAdapter,deps:[MAT_DATE_LOCALE]},
    {provide:MAT_DATE_FORMATS,useValue:PERSIAN_DATE_FORMATS},MessageService,ConfirmationService
  ]});
}
void launch().catch(()=>{
  const root=document.querySelector('app-root');
  if(root)root.textContent='جلسه آزمایشی آماده نیست. دستور npm run start:designer را اجرا کنید.';
});
