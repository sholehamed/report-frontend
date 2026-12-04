import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom} from 'rxjs';
import {ReportClient,ReportTableClient,ReportCreateFromDesignerCommand,ReportTableInsertRelationsCommand} from '../../../../Services/Report-client';
import {SemanticSourceService,SemanticItem,SemanticPath} from '../query-designer/semantic-source.service';

@Component({selector:'app-select-tables',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,DialogModule,InputTextModule],
providers:[ReportClient,ReportTableClient],templateUrl:'./select-tables.component.html',styleUrl:'./select-tables.component.scss'})
export class SelectTablesComponent implements OnInit {
    @Input() reportGUID:string|null=null;
    @Input() locked=false;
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
    private version=0;
    constructor(private sourceApi:SemanticSourceService,private reportApi:ReportClient,
        private tableApi:ReportTableClient){}
    ngOnInit(){void this.initialize();}
    async initialize(){
        this.loading=true;this.error='';
        try{
            this.catalogs=await firstValueFrom(this.sourceApi.catalogs());
            this.catalogId=this.catalogs[0]?.guid??'';
            
            if(this.catalogId)await this.loadSources();else this.loading=false;
        }catch{this.error='دریافت اطلاعات اولیه ناموفق بود.';this.loading=false;}
    }
    async loadSources(){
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
        this.target=source;this.error='';this.notice='';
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
