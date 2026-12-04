import {DropdownOptionsPipe} from '../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../Shared/Components/dropdown/dropdown.component';
import {Component,OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom} from 'rxjs';
import {SqlDatabaseClient,SqlDatabaseFindAllDTO,TableClient,TableFindAllDTO,TableRelationClient,TableRelationFindAllDTO,CreateTableRelationCommand,UpdateTableRelationCommand,JoinCondition} from '../../../Services/Report-client';
import {SourceMetadataService,SourceColumn} from '../Table/source-metadata.service';

import {FilterExpressionComponent} from '../create-report/filters/filter-expression.component';
import {FieldTransformation,transformedType} from '../create-report/output-design/field-expression';
import {newJoinCondition,joinOperators,setJoinKind,setJoinSide,setJoinOperator,completeJoinCondition,describeJoinCondition} from './join-condition.model';

interface Side {catalog:string;table:string;key:string;tables:TableFindAllDTO[];columns:SourceColumn[];loading:boolean;version:number;error:string}
const blank=():Side=>({catalog:'',table:'',key:'',tables:[],columns:[],loading:false,version:0,error:''});
@Component({selector:'app-source-relations',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,InputTextModule,FilterExpressionComponent],
providers:[SqlDatabaseClient,TableClient,TableRelationClient],templateUrl:'./source-relations.component.html',styleUrl:'./source-relations.component.scss'})
export class SourceRelationsComponent implements OnInit {
    catalogs:SqlDatabaseFindAllDTO[]=[];relations:TableRelationFindAllDTO[]=[];
    src=blank();dest=blank();editing='';search='';loading=true;saving=false;error='';message='';
    conditions:JoinCondition[]=[];
    applyToExistingReports=false;
    original:{src:string;dest:string;srcKey:string;destKey:string}|null=null;
    readonly operators=joinOperators;
    readonly changeKind=setJoinKind;
    readonly changeSide=setJoinSide;
    readonly changeOperator=setJoinOperator;
    readonly describe=describeJoinCondition;
    get samePrimary(){return !!this.original&&this.original.src===this.src.table&&this.original.dest===this.dest.table&&this.original.srcKey===this.src.key&&this.original.destKey===this.dest.key;}
    get conditionReady(){return this.conditions.every(c=>completeJoinCondition(c,this.src.columns.map(f=>f.columnName),this.dest.columns.map(f=>f.columnName))&&this.expressionReady(c));}
    columnDropdownOptions(columns:SourceColumn[],showPk:boolean){return [{value:'',label:'انتخاب ستون'},...columns.map(f=>({value:f.columnName,label:f.columnName+' ('+f.dataType+')'+(showPk&&f.isPrimaryKey?' · PK':'')}))];}
    columnsFor(side:'src'|'dest'){return side==='src'?this.src.columns:this.dest.columns;}
    columnType(side:'src'|'dest'|null,column:string|null){return this.columnsFor(side==='src'?'src':'dest').find(f=>f.columnName===column)?.dataType??'other';}
    expressionReady(c:JoinCondition){
        if(!c.transformations?.length&&!c.otherTransformations?.length)return true;
        const left=transformedType(this.columnType(c.side,c.column),c.transformations);
        const right=transformedType(this.columnType(c.otherSide,c.otherColumn),c.otherTransformations);
        if(!left||left==='other')return false;
        if(c.kind==='column'&&left!==right)return false;
        return ['eq','ne','isNull','isNotNull'].includes(c.operator)||left==='number'||left==='date';
    }
    changeColumn(c:JoinCondition,column:string,other=false){if(other){c.otherColumn=column;c.otherTransformations=null;}else{c.column=column;c.transformations=null;}}
    applyTransform(c:JoinCondition,steps:FieldTransformation[]|null,other=false){if(other)c.otherTransformations=steps;else c.transformations=steps;this.changeOperator(c,'eq');}
    addCondition(){if(this.conditions.length<40)this.conditions.push(newJoinCondition());}
    removeCondition(i:number){this.conditions.splice(i,1);}
    operatorsFor(c:JoinCondition){return this.operators.filter(o=>c.kind==='value'||!['isNull','isNotNull'].includes(o.id));}
    setValue(c:JoinCondition,v:unknown){c.values=[String(v??'')];}
    private cache=new Map<string,TableFindAllDTO[]>();
    constructor(private catalogApi:SqlDatabaseClient,private tableApi:TableClient,private relationApi:TableRelationClient,private metadata:SourceMetadataService){}
    ngOnInit(){void this.load();}
    async load(){
        this.reset();this.loading=true;this.error='';
        try{[this.catalogs,this.relations]=await Promise.all([firstValueFrom(this.catalogApi.sqlDatabaseFindAll()),firstValueFrom(this.relationApi.tableRelationFindAll())]);
            this.src.catalog=this.catalogs[0]?.guid??'';this.dest.catalog=this.src.catalog;
            await Promise.all([this.loadTables(this.src),this.loadTables(this.dest)]);
        }catch{this.error='دریافت کاتالوگ‌ها یا روابط ناموفق بود.';}finally{this.loading=false;}
    }
    private async tables(id:string){if(!id)return [];const cached=this.cache.get(id);if(cached)return cached;
        const rows=await firstValueFrom(this.tableApi.tableFindAll(id));this.cache.set(id,rows);return rows;}
    async loadTables(side:Side){
        const version=++side.version;side.loading=true;side.error='';side.table='';side.key='';side.columns=[];side.tables=[];
        try{const tables=await this.tables(side.catalog);if(version===side.version)side.tables=tables;}
        catch{if(version===side.version)side.error='دریافت منابع ناموفق بود.';}
        finally{if(version===side.version)side.loading=false;}
    }
    async loadColumns(side:Side,key=''){
        const version=++side.version;side.key='';side.columns=[];side.error='';side.loading=true;
        try{const table=side.tables.find(t=>t.guid===side.table);
            if(table){const data=await firstValueFrom(this.metadata.inspect(side.catalog,table.schema||'dbo',table.enName||'',table.guid));
                if(version===side.version){side.columns=data.columns;if(data.columns.some(c=>c.columnName===key))side.key=key;}}
        }catch{if(version===side.version)side.error='خواندن ستون‌های واقعی منبع ناموفق بود.';}
        finally{if(version===side.version)side.loading=false;}
    }
    get visible(){const q=this.search.trim().toLocaleLowerCase();return this.relations.filter(r=>!q||[r.srcTableName,r.destTableName,r.srcKey,r.destKey].some(v=>v?.toLocaleLowerCase().includes(q)));}
    get valid(){return !this.loading&&!this.saving&&!this.src.loading&&!this.dest.loading&&!!this.src.table&&!!this.dest.table&&!!this.src.key&&!!this.dest.key&&!(this.src.table===this.dest.table&&this.src.key===this.dest.key)&&this.conditionReady&&(!this.applyToExistingReports||this.samePrimary);}
    async edit(row:TableRelationFindAllDTO){
        if(this.saving||this.loading)return;
        this.editing=row.guid??'';this.conditions=structuredClone(row.conditions??[]);this.applyToExistingReports=false;this.original={src:row.srcTableGUID??'',dest:row.destTableGUID??'',srcKey:row.srcKey??'',destKey:row.destKey??''};this.error='';this.message='';this.loading=true;
        try{
            // Only on edit, locate the two saved source IDs in registered catalogs.
            let left=false,right=false;
            for(const catalog of this.catalogs){
                const id=catalog.guid??'',tables=await this.tables(id);
                if(!left&&tables.some(t=>t.guid===row.srcTableGUID)){this.src.catalog=id;this.src.tables=tables;this.src.table=row.srcTableGUID??'';left=true;}
                if(!right&&tables.some(t=>t.guid===row.destTableGUID)){this.dest.catalog=id;this.dest.tables=tables;this.dest.table=row.destTableGUID??'';right=true;}
                if(left&&right)break;
            }
            if(!left||!right)throw new Error('Source missing');
            await Promise.all([this.loadColumns(this.src,row.srcKey),this.loadColumns(this.dest,row.destKey)]);
        }catch{this.error='منابع این رابطه قابل ویرایش نیستند؛ وضعیت ثبت منابع را بررسی کنید.';}
        finally{this.loading=false;}
    }
    reset(){this.editing='';this.conditions=[];this.applyToExistingReports=false;this.original=null;this.src.table='';this.src.key='';this.src.columns=[];this.dest.table='';this.dest.key='';this.dest.columns=[];this.error='';}
    async save(){
        if(!this.valid)return;
        this.saving=true;this.error='';this.message='';
        try{
            const values={srcTableGUID:this.src.table,destTableGUID:this.dest.table,srcKey:this.src.key,destKey:this.dest.key,conditions:structuredClone(this.conditions)};
            if(this.editing){const cmd=new UpdateTableRelationCommand();Object.assign(cmd,values,{guid:this.editing,applyToExistingReports:this.applyToExistingReports});await firstValueFrom(this.relationApi.updateTableRelation(cmd));}
            else {const cmd=new CreateTableRelationCommand();Object.assign(cmd,values);await firstValueFrom(this.relationApi.createTableRelation(cmd));}
            this.message='رابطه ثبت شد.';this.reset();
            try{this.relations=await firstValueFrom(this.relationApi.tableRelationFindAll());}catch{this.error='رابطه ذخیره شد، ولی بازخوانی لیست ناموفق بود.';}
        }catch(e:any){let detail='';try{detail=JSON.parse(e?.response??'{}').detail??'';}catch{}this.error=detail||e?.error?.detail||'ثبت رابطه ناموفق بود. نوع داده و تکراری نبودن رابطه را بررسی کنید.';}
        finally{this.saving=false;}
    }
}
