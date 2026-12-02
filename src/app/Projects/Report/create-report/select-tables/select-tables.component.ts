import {Component,Input,Output,EventEmitter,OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom} from 'rxjs';
import {SqlDatabaseClient,SqlDatabaseFindAllDTO,TableFindAllDTO,ReportClient,ReportTableClient,ReportTableFindByReportDTO,TableRelationClient,TableRelationGetRelationsDTO,ReportCreateFromDesignerCommand,ReportTableInsertRelationsCommand} from '../../../../Services/Report-client';
import {DesignerSourcesService} from './designer-sources.service';

@Component({selector:'app-select-tables',standalone:true,imports:[FormsModule,ButtonModule,DialogModule,InputTextModule],
providers:[SqlDatabaseClient,ReportClient,ReportTableClient,TableRelationClient],templateUrl:'./select-tables.component.html',styleUrl:'./select-tables.component.scss'})
export class SelectTablesComponent implements OnInit {
    @Input() reportGUID:string|null=null;
    @Output() OnCreateReport=new EventEmitter<{guid:string;name:string}>();
    catalogs:SqlDatabaseFindAllDTO[]=[];
    sources:TableFindAllDTO[]=[];
    selectedSources:ReportTableFindByReportDTO[]=[];
    catalogId='';
    search='';
    loading=false;
    selectedLoading=false;
    saving=false;
    error='';
    target:TableFindAllDTO|null=null;
    name='';
    rootDialog=false;
    pathDialog=false;
    paths:TableRelationGetRelationsDTO[]=[];
    pathError='';
    pathLoading=false;
    notice='';
    private version=0;
    constructor(private catalogsApi:SqlDatabaseClient,private sourceApi:DesignerSourcesService,private reportApi:ReportClient,
        private tableApi:ReportTableClient,private relationApi:TableRelationClient){}
    ngOnInit(){void this.initialize();}
    async initialize(){
        this.loading=true;this.error='';
        try{
            this.catalogs=await firstValueFrom(this.catalogsApi.sqlDatabaseFindAll());
            this.catalogId=this.catalogs[0]?.guid??'';
            if(this.reportGUID)await this.loadSelected();
            if(this.catalogId)await this.loadSources();else this.loading=false;
        }catch{this.error='دریافت اطلاعات اولیه ناموفق بود.';this.loading=false;}
    }
    async loadSources(){
        const id=this.catalogId,version=++this.version;
        this.loading=true;this.error='';this.sources=[];
        try{if(id){const data=await firstValueFrom(this.sourceApi.read(id));if(version===this.version)this.sources=data;}}
        catch{if(version===this.version)this.error='دریافت منابع مجاز ناموفق بود.';}
        finally{if(version===this.version)this.loading=false;}
    }
    get visibleSources(){
        const term=this.search.trim().toLocaleLowerCase();
        return this.sources.filter(s=>!term||[s.name,s.enName,s.schema].some(v=>v?.toLocaleLowerCase().includes(term)));
    }
    async loadSelected(){
        if(!this.reportGUID)return;
        this.selectedLoading=true;
        try{this.selectedSources=await firstValueFrom(this.tableApi.reportTableFindByReport(this.reportGUID));}
        catch{this.error='دریافت منابع اضافه‌شده گزارش ناموفق بود.';}
        finally{this.selectedLoading=false;}
    }
    async add(source:TableFindAllDTO){
        if(this.saving||!source.guid)return;
        this.target=source;this.error='';this.notice='';
        if(!this.reportGUID){this.name='';this.rootDialog=true;return;}
        this.pathDialog=true;await this.loadPaths();
    }
    async loadPaths(){
        if(!this.reportGUID||!this.target?.guid||this.pathLoading||this.saving)return;
        this.pathLoading=true;this.pathError='';this.paths=[];
        try{this.paths=await firstValueFrom(this.relationApi.tableRelationGetRelations(this.reportGUID,this.target.guid));}
        catch(e:any){let detail='';try{detail=JSON.parse(e?.response??'{}').detail??'';}catch{}this.pathError=detail||'دریافت مسیرهای ارتباطی ناموفق بود.';}
        finally{this.pathLoading=false;}
    }
    async create(){
        const name=this.name.trim(),id=this.target?.guid;
        if(this.saving||!id||!name||name.length>256)return;
        this.saving=true;this.error='';
        try{
            const cmd=new ReportCreateFromDesignerCommand();cmd.name=name;cmd.childTableGUID=id;
            const guid=await firstValueFrom(this.reportApi.createFromDesigner(cmd));
            this.reportGUID=guid;this.rootDialog=false;this.OnCreateReport.emit({guid,name});await this.loadSelected();
        }catch{this.error='ایجاد گزارش ناموفق بود.';}
        finally{this.saving=false;}
    }
    async choosePath(path:TableRelationGetRelationsDTO){
        if(this.saving||!this.reportGUID||!this.target?.guid||!path.hash)return;
        this.saving=true;this.pathError='';
        try{
            const cmd=new ReportTableInsertRelationsCommand();
            cmd.reportGUID=this.reportGUID;cmd.targetTableGUID=this.target.guid;cmd.hash=path.hash;
            await firstValueFrom(this.tableApi.reportTableInsertRelations(cmd));
            this.pathDialog=false;this.notice='منبع و فیلدهای آن اضافه شدند. ستون‌های خروجی قبلی تغییر نکردند.';await this.loadSelected();
        }catch(e:any){let detail='';try{detail=JSON.parse(e?.response??'{}').detail??'';}catch{}this.pathError=detail||'افزودن مسیر ارتباطی ناموفق بود؛ مسیرها را بازخوانی کنید.';}
        finally{this.saving=false;}
    }
}
