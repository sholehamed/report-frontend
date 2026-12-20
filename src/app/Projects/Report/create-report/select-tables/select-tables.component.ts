import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnInit,OnDestroy,inject,ViewChild,TemplateRef} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom,Subscription} from 'rxjs';
import {Router} from '@angular/router';
import type {IndependentSaved} from '../query-designer/independent-report.service';
import {ReportClient,ReportTableClient,ReportCreateFromDesignerCommand,ReportTableInsertRelationsCommand} from '../../../../Services/Report-client';
import type {IndependentQueryStart,IndependentCompositionStart} from '../query-designer/independent-report.service';
import {IndependentDraftWorkspaceComponent} from '../query-designer/independent-draft-workspace.component';
import {CompositionDesignerComponent} from '../query-designer/composition-designer.component';
import {CustomQueryEditorComponent} from '../query-designer/custom-query-editor.component';
import {CustomQueryAuthorService} from '../query-designer/custom-query-author.service';
import {SemanticSourceService,SemanticItem,SemanticPath,SemanticSourceDescriptor,SemanticSourceField} from '../query-designer/semantic-source.service';

@Component({selector:'app-select-tables',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,DialogModule,InputTextModule,CustomQueryEditorComponent,CompositionDesignerComponent,IndependentDraftWorkspaceComponent,NgTemplateOutlet],
providers:[ReportClient,ReportTableClient],templateUrl:'./select-tables.component.html',styleUrl:'./select-tables.component.scss'})
export class SelectTablesComponent implements OnInit,OnDestroy {
    @Input() reportGUID:string|null=null;
    @Input() locked=false;
    // Advanced authoring is suspended in the standard designer; preserve
    // its isolated implementation for existing reports and future reuse.
    @Input() showAdvancedSources=false;
    @Input() inlineIndependent=false;
    @ViewChild('independentWorkspace',{static:true}) independentWorkspace!:TemplateRef<unknown>;
    @Output() independentOpenChange=new EventEmitter<boolean>();
    @Output() manualSource=new EventEmitter<SemanticItem>();
    @Output() sourcesChanged=new EventEmitter<void>();
    @Output() busyChange=new EventEmitter<boolean>();
    @Output() OnCreateReport=new EventEmitter<{guid:string;name:string}>();
    catalogs:SemanticItem[]=[];
    sources:SemanticItem[]=[];
    catalogId='';
    search='';
    loading=false;
    saving=false;
    error='';
    target:SemanticItem|null=null;
    name='';
    rootDialog=false;
    pathDialog=false;
    paths:SemanticPath[]=[];
    pathError='';
    pathLoading=false;
    notice='';
    detailSource:SemanticItem|null=null;
    detail:SemanticSourceDescriptor|null=null;
    detailLoading=false;
    detailError='';
    detailSearch='';
    tableReportName='';
    tableReportFields:string[]=[];
    tableReportError='';
    private detailPending?:Subscription;
    private version=0;
    canAuthorQueries=false;
    canPreviewQueries=false;
    canDesignQueries=false;
    canComposeQueries=false;
    canManageParameters=false;
    canUseTableOptions=false;
    canUseParameterCascades=false;
    canUseQueryOptions=false;
    canUseQueryInputBindings=false;
    canUseViewOptions=false;
    canUseFkSuggestions=false;
    canUseIndependentReports=false;
    canUseIndependentLookups=false;
    canUseIndependentTableLayouts=false;
    independentOpen=false;
    independentStart:IndependentQueryStart|null=null;
    independentCompositionStart:IndependentCompositionStart|null=null;
    independentCatalog='';
    independentCatalogName='';
    compositionOpen=false;
    compositionCatalog='';
    compositionCatalogName='';
    queryEditorOpen=false;
    queryEditorCatalog='';
    queryEditorCatalogName='';
    private authorPending?:Subscription;
    private router=inject(Router,{optional:true});
    constructor(private sourceApi:SemanticSourceService,private reportApi:ReportClient,
        private tableApi:ReportTableClient,private queryApi:CustomQueryAuthorService){}
    ngOnInit(){
        void this.initialize();
        if(!this.showAdvancedSources)return;
        this.authorPending=this.queryApi.access().subscribe({
            next:access=>{this.canAuthorQueries=access?.canAuthor===true&&access.executionAllowed===false;this.canPreviewQueries=this.canAuthorQueries&&access.canPreview===true;this.canDesignQueries=this.canPreviewQueries&&access.canDesign===true;this.canComposeQueries=this.canAuthorQueries&&access.canCompose===true;this.canManageParameters=this.canAuthorQueries&&access.canManageParameters===true;this.canUseTableOptions=this.canManageParameters&&access.canUseTableOptions===true;this.canUseParameterCascades=this.canUseTableOptions&&access.canUseParameterCascades===true;this.canUseQueryOptions=this.canManageParameters&&access.canUseQueryOptions===true;this.canUseQueryInputBindings=this.canUseQueryOptions&&access.canUseQueryInputBindings===true;this.canUseViewOptions=this.canUseTableOptions&&access.canUseViewOptions===true;this.canUseFkSuggestions=this.canUseTableOptions&&access.canUseFkSuggestions===true;this.canUseIndependentReports=this.canPreviewQueries&&(this.canDesignQueries||this.canComposeQueries)&&access.canUseIndependentReports===true;this.canUseIndependentLookups=this.canUseIndependentReports&&access.canUseIndependentLookups===true;this.canUseIndependentTableLayouts=this.canUseIndependentReports&&access.canUseIndependentTableLayouts===true;},
            error:()=>{this.canAuthorQueries=false;this.canPreviewQueries=false;this.canDesignQueries=false;this.canComposeQueries=false;this.canManageParameters=false;this.canUseTableOptions=false;this.canUseParameterCascades=false;this.canUseQueryOptions=false;this.canUseQueryInputBindings=false;this.canUseViewOptions=false;this.canUseFkSuggestions=false;this.canUseIndependentReports=false;this.canUseIndependentLookups=false;this.canUseIndependentTableLayouts=false;this.closeIndependent();}
        });
    }
    ngOnDestroy(){this.version++;this.closeDetails();this.authorPending?.unsubscribe();}
    openQueryEditor(){
        if(!this.showAdvancedSources||!this.canAuthorQueries||!this.catalogId||this.loading||this.saving)return;
        this.queryEditorCatalog=this.catalogId;
        this.queryEditorCatalogName=this.catalogs.find(c=>c.guid===this.catalogId)?.name??'';
        this.queryEditorOpen=true;
    }
    openIndependent(){
        if(!this.showAdvancedSources||!this.canUseIndependentReports||!this.catalogId||this.loading||this.saving||this.locked)return;
        this.independentStart=null;this.independentCompositionStart=null;
        this.independentCatalog=this.catalogId;
        this.independentCatalogName=this.catalogs.find(c=>c.guid===this.catalogId)?.name??'';
        this.independentOpen=true;this.independentOpenChange.emit(true);
    }
    startQueryReport(start:IndependentQueryStart){
        if(!this.queryEditorOpen||!this.canUseIndependentReports||!this.canDesignQueries||this.locked||this.loading||this.saving||
            start.catalogGuid!==this.queryEditorCatalog||start.catalogGuid!==this.catalogId)return;
        this.openIndependent();
        if(!this.independentOpen)return;
        this.independentStart=start;
        this.closeQueryEditor();
    }
    startCompositionReport(start:IndependentCompositionStart){
        if(!this.compositionOpen||!this.canUseIndependentReports||!this.canComposeQueries||this.locked||this.loading||this.saving||
            start.sourceKind!=='composition'||start.catalogGuid!==this.compositionCatalog||start.catalogGuid!==this.catalogId)return;
        this.openIndependent();
        if(!this.independentOpen)return;
        this.independentCompositionStart=start;
        this.closeComposition();
    }
    openSavedAnalyticalReport(saved:IndependentSaved){
        if(!this.independentOpen||!this.canUseIndependentReports||!saved?.guid||!this.router)return;
        this.closeIndependent();
        void this.router.navigate(['/Report/CreateReport',saved.guid],{queryParams:{kind:'independent'}});
    }
    closeIndependent(){const wasOpen=this.independentOpen;this.independentOpen=false;if(wasOpen)this.independentOpenChange.emit(false);this.independentStart=null;this.independentCompositionStart=null;this.independentCatalog='';this.independentCatalogName='';}
    openComposition(){
        if(!this.showAdvancedSources||!this.canComposeQueries||!this.catalogId||this.loading||this.saving||this.locked)return;
        this.compositionCatalog=this.catalogId;
        this.compositionCatalogName=this.catalogs.find(c=>c.guid===this.catalogId)?.name??'';
        this.compositionOpen=true;
    }
    closeComposition(){this.compositionOpen=false;this.compositionCatalog='';this.compositionCatalogName='';}
    closeQueryEditor(){this.queryEditorOpen=false;this.queryEditorCatalog='';this.queryEditorCatalogName='';}
    closeDetails(){
        this.detailPending?.unsubscribe();this.detailPending=undefined;
        this.detailSource=null;this.detail=null;this.detailLoading=false;this.detailError='';this.detailSearch='';
        this.tableReportName='';this.tableReportFields=[];this.tableReportError='';
    }
    toggleDetails(source:SemanticItem){
        if(this.saving)return;
        if(this.detailSource?.guid===source.guid){this.closeDetails();return;}
        this.closeDetails();this.detailSource=source;this.loadDetails();
    }
    loadDetails(){
        const source=this.detailSource;
        if(!source||this.saving)return;
        this.tableReportName='';this.tableReportFields=[];this.tableReportError='';
        this.detailPending?.unsubscribe();this.detail=null;this.detailError='';this.detailLoading=true;
        this.detailPending=this.sourceApi.descriptor(source.guid).subscribe({
            next:data=>{
                this.detailLoading=false;
                if(!data||data.contractVersion!==1||data.guid!==source.guid||typeof data.name!=='string'||
                    !['table','view','query'].includes(data.kind)||!Array.isArray(data.fields)||
                    data.fields.some(f=>!f||typeof f.guid!=='string'||typeof f.name!=='string'||
                        typeof f.fieldType!=='string'||typeof f.available!=='boolean'||
                        !(f.nullable===null||typeof f.nullable==='boolean'))||
                    new Set(data.fields.map(f=>f.guid)).size!==data.fields.length){
                    this.detailError='ساختار اطلاعات منبع معتبر نیست.';return;
                }
                this.detail=data;this.tableReportName=data.name.slice(0,256);
            },
            error:()=>{this.detailLoading=false;this.detailError='دریافت اطلاعات منبع ناموفق بود.';}
        });
    }
    get showTableReport(){
        return this.showAdvancedSources&&this.canDesignQueries&&this.canUseIndependentReports&&(this.detail?.kind==='table'||this.detail?.kind==='view');
    }
    get tableReportCandidates(){
        return (this.detail?.fields??[]).filter(f=>f.available&&['number','text','date','boolean','identifier','guid'].includes(f.fieldType));
    }
    get canCreateTableReport(){
        return this.showTableReport&&!this.saving&&!this.loading&&!this.locked&&!this.independentOpen&&
            !!this.catalogId&&!!this.tableReportName.trim()&&this.tableReportName.trim().length<=256&&
            this.tableReportFields.length>0&&this.tableReportFields.length<=64&&
            new Set(this.tableReportFields).size===this.tableReportFields.length&&
            this.tableReportFields.every(id=>this.tableReportCandidates.some(f=>f.guid===id));
    }
    toggleTableReportField(id:string,checked:boolean){
        if(!this.showTableReport||this.saving||this.locked||!this.tableReportCandidates.some(f=>f.guid===id))return;
        if(!checked)this.tableReportFields=this.tableReportFields.filter(f=>f!==id);
        else if(this.tableReportFields.length<64&&!this.tableReportFields.includes(id))this.tableReportFields=[...this.tableReportFields,id];
    }
    selectAllTableReportFields(){
        if(this.showTableReport&&!this.saving&&!this.locked&&this.tableReportCandidates.length<=64)
            this.tableReportFields=this.tableReportCandidates.map(f=>f.guid);
    }
    async createTableReport(){
        const detail=this.detail;
        if(!detail||!this.canCreateTableReport)return;
        const catalog=this.catalogId,version=this.version,report=this.reportGUID,name=this.tableReportName.trim(),fields=[...this.tableReportFields];
        this.saving=true;this.tableReportError='';
        const current=()=>version===this.version&&catalog===this.catalogId&&this.detail===detail&&this.reportGUID===report;
        try{
            const design=await firstValueFrom(this.queryApi.createTableDesign(name,catalog,detail.guid,fields));
            if(!current())return;
            const guid=(id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)&&id!=='00000000-0000-0000-0000-000000000000';
            if(!design||!guid(design.guid)||!guid(design.revisionGuid)||!guid(design.queryGuid)||design.name!==name||
                design.sourceKind!=='query'||design.runtimeAvailable!==false||!Array.isArray(design.columns)||
                design.columns.length!==fields.length||design.columns.some((c,i)=>!c||c.ordinal!==i+1)||
                !Array.isArray(design.selectedOrdinals)||design.selectedOrdinals.length!==fields.length||
                design.selectedOrdinals.some((n,i)=>n!==i+1))throw new Error('Invalid design');
            this.saving=false;
            if(!this.canUseIndependentReports||!this.canDesignQueries||this.locked)return;
            this.openIndependent();
            if(this.independentOpen)this.independentStart={catalogGuid:catalog,designGuid:design.guid,name,revisionGuid:design.revisionGuid,sampleValues:{}};
        }catch{if(current())this.tableReportError='ساخت گزارش ناموفق بود؛ اتصال، دسترسی و فیلدهای منبع را بررسی کنید.';}
        finally{this.saving=false;}
    }
    get visibleDetailFields():SemanticSourceField[]{
        const term=this.detailSearch.trim().toLocaleLowerCase();
        return (this.detail?.fields??[]).filter(f=>!term||f.name.toLocaleLowerCase().includes(term));
    }
    get detailKind(){
        switch(this.detail?.kind){case 'table':return 'جدول';case 'view':return 'نمای اطلاعاتی';case 'query':return 'کوئری';default:return 'منبع اطلاعاتی';}
    }
    fieldType(field:SemanticSourceField){
        switch(field.fieldType){
            case 'number':return 'عددی';case 'text':return 'متنی';case 'date':return 'تاریخ و زمان';
            case 'boolean':return 'بله / خیر';case 'identifier':case 'guid':return 'شناسه';default:return 'سایر';
        }
    }
    async initialize(){
        this.loading=true;this.error='';
        try{
            this.catalogs=await firstValueFrom(this.sourceApi.catalogs());
            this.catalogId=this.catalogs[0]?.guid??'';
            
            if(this.catalogId)await this.loadSources();else this.loading=false;
        }catch{this.error='دریافت اطلاعات اولیه ناموفق بود.';this.loading=false;}
    }
    async loadSources(){
        this.closeDetails();
        const id=this.catalogId,version=++this.version;
        this.loading=true;this.error='';this.sources=[];
        try{if(id){const data=await firstValueFrom(this.sourceApi.sources(id));if(version===this.version)this.sources=data;}}
        catch{if(version===this.version)this.error='دریافت منابع مجاز ناموفق بود.';}
        finally{if(version===this.version)this.loading=false;}
    }
    get visibleSources(){
        const term=this.search.trim().toLocaleLowerCase();
        return this.sources.filter(s=>!term||[s.name].some(v=>v?.toLocaleLowerCase().includes(term)));
    }
    async loadSelected(){if(this.reportGUID)this.sourcesChanged.emit();}
    async add(source:SemanticItem){
        if(this.locked||this.saving||this.pathLoading||!source.guid)return;
        this.closeDetails();this.target=source;this.error='';this.notice='';
        if(!this.reportGUID){this.name='';this.rootDialog=true;return;}
        this.pathDialog=true;await this.loadPaths();
    }
    async loadPaths(){
        if(!this.reportGUID||!this.target?.guid||this.pathLoading||this.saving)return;
        this.pathLoading=true;this.pathError='';this.paths=[];
        try{this.paths=await firstValueFrom(this.sourceApi.paths(this.reportGUID,this.target.guid));}
        catch{this.pathError='دریافت مسیرهای ارتباطی ناموفق بود.';}
        finally{this.pathLoading=false;}
    }
    async create(){
        const name=this.name.trim(),id=this.target?.guid;
        if(this.locked||this.saving||!id||!name||name.length>256)return;
        this.saving=true;this.busyChange.emit(true);this.error='';
        try{
            const cmd=new ReportCreateFromDesignerCommand();cmd.name=name;cmd.childTableGUID=id;
            const guid=await firstValueFrom(this.reportApi.createFromDesigner(cmd));
            this.reportGUID=guid;this.rootDialog=false;this.OnCreateReport.emit({guid,name});await this.loadSelected();
        }catch{this.error='ایجاد گزارش ناموفق بود.';}
        finally{this.saving=false;this.busyChange.emit(false);}
    }
    manual(){
        if(this.locked||this.saving||this.pathLoading||!this.reportGUID||!this.target)return;
        this.manualSource.emit(this.target);this.pathDialog=false;this.notice='فیلد منبع موجود را به فیلد منبع جدید در نقشه متصل کنید.';
    }
    async choosePath(path:SemanticPath){
        if(this.locked||this.saving||!this.reportGUID||!this.target?.guid||!path.hash)return;
        this.saving=true;this.busyChange.emit(true);this.pathError='';
        try{
            const cmd=new ReportTableInsertRelationsCommand();
            cmd.reportGUID=this.reportGUID;cmd.targetTableGUID=this.target.guid;cmd.hash=path.hash;
            await firstValueFrom(this.tableApi.reportTableInsertRelations(cmd));
            this.pathDialog=false;this.notice='منبع و فیلدهای آن اضافه شدند. ستون‌های خروجی قبلی تغییر نکردند.';await this.loadSelected();
        }catch{this.pathError='افزودن مسیر ارتباطی ناموفق بود؛ مسیرها را بازخوانی کنید.';}
        finally{this.saving=false;this.busyChange.emit(false);}
    }
}
