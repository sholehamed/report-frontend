import {Component,Input,Output,EventEmitter,OnInit,HostListener} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {DialogModule} from 'primeng/dialog';
import {firstValueFrom} from 'rxjs';
import {OutputDesignService,OutputDesign,SourceField,OutputColumn,FieldCase,OutputMode,columnsChanged,copyColumns,createColumn,groupSourceFields,sourceInstanceKey} from './output-design.service';

@Component({selector:'app-output-design',standalone:true,imports:[FormsModule,ButtonModule,InputTextModule,DialogModule],templateUrl:'./output-design.component.html',styleUrl:'./output-design.component.scss'})
export class OutputDesignComponent implements OnInit {
    @Input({required:true}) reportGuid!:string;
    @Output() dirtyChange=new EventEmitter<boolean>();
    fields:SourceField[]=[];
    columns:OutputColumn[]=[];
    baseline:OutputColumn[]=[];
    revision='';
    hiddenColumnCount=0;
    loading=true;saving=false;error='';message='';search='';source='';
    selectedField='';
    newMode:OutputMode='raw';
    editingId='';
    caseDraft:FieldCase={branches:[],else:''};
    caseVisible=false;
    readonly modes:{value:OutputMode;label:string}[]=[
        {value:'raw',label:'مقدار اصلی'},{value:'group',label:'گروه‌بندی · GROUP BY'},
        {value:'count',label:'COUNT · تعداد غیرخالی'},{value:'countDistinct',label:'COUNT DISTINCT · تعداد یکتا'},
        {value:'countRows',label:'COUNT(*) · تعداد ردیف‌ها'},
        {value:'sum',label:'SUM · مجموع'},{value:'avg',label:'AVG · میانگین'},{value:'min',label:'MIN · کمینه'},{value:'max',label:'MAX · بیشینه'}
    ];
    readonly operators=[{value:'eq',label:'مساوی'},{value:'ne',label:'نامساوی'},{value:'gt',label:'بزرگ‌تر'},{value:'gte',label:'بزرگ‌تر یا مساوی'},{value:'lt',label:'کوچک‌تر'},{value:'lte',label:'کوچک‌تر یا مساوی'},{value:'isNull',label:'خالی (NULL)'},{value:'isNotNull',label:'غیرخالی'}];
    constructor(private api:OutputDesignService){}
    ngOnInit(){void this.load();}
    @HostListener('window:beforeunload',['$event']) beforeUnload(event:BeforeUnloadEvent){if(this.dirty){event.preventDefault();event.returnValue='';}}
    private accept(data:OutputDesign){
        this.fields=data.fields;this.columns=copyColumns(data.columns);this.baseline=copyColumns(data.columns);
        this.revision=data.revision;this.hiddenColumnCount=data.hiddenColumnCount;
        if(!this.fields.some(f=>f.guid===this.selectedField))this.selectedField=this.fields[0]?.guid??'';
        if(this.source&&!this.sources.some(s=>s.id===this.source))this.source='';
        this.ensureVisibleSelection();this.changed();
    }
    async load(){
        if(this.saving)return;
        this.loading=true;this.error='';
        try{this.accept(await firstValueFrom(this.api.get(this.reportGuid)));}
        catch{this.error='دریافت ستون‌های گزارش ناموفق بود.';}
        finally{this.loading=false;}
    }
    get dirty(){return columnsChanged(this.columns,this.baseline);}
    get aggregateCount(){return this.columns.filter(c=>!['raw','group'].includes(c.mode)).length;}
    get grouped(){return this.aggregateCount>0||this.columns.some(c=>c.mode==='group');}
    get sources(){return groupSourceFields(this.fields);}
    get visibleGroups(){return groupSourceFields(this.visibleFields);}
    changeSourceFilter(id:string){this.source=id;this.ensureVisibleSelection();}
    ensureVisibleSelection(){if(!this.visibleFields.some(f=>f.guid===this.selectedField))this.selectField(this.visibleFields[0]?.guid??'');}
    get visibleFields(){
        const q=this.search.trim().toLocaleLowerCase();
        return this.fields.filter(f=>(!this.source||sourceInstanceKey(f)===this.source)&&(!q||[f.name,f.enName,f.fieldType,f.sourceName,f.sourceLabel??'',f.sourceAlias??''].some(v=>v.toLocaleLowerCase().includes(q))));
    }
    get editable(){return !this.loading&&!this.saving&&!this.hiddenColumnCount&&!!this.revision;}
    get valid(){return this.columns.every(c=>!!c.label.trim()&&c.label.trim().length<=256);}
    get editing(){return this.columns.find(c=>c.guid===this.editingId);}
    field(id:string){return this.fields.find(f=>f.guid===id);}
    numeric(field:SourceField|undefined){return !!field&&/^(tinyint|smallint|int|bigint|decimal|numeric|money|smallmoney|real|float)$/i.test(field.fieldType.split('(')[0]);}
    availableModes(id:string,definition:FieldCase|null=null){return this.modes.filter(m=>(!['sum','avg'].includes(m.value)||(!definition&&this.numeric(this.field(id))))&&(!definition||m.value!=='countRows'));}
    changed(){this.message='';this.dirtyChange.emit(this.dirty);}
    reset(){this.columns=copyColumns(this.baseline);this.error='';this.caseVisible=false;this.changed();}
    selectField(id:string){this.selectedField=id;if(!this.availableModes(id).some(m=>m.value===this.newMode))this.newMode='raw';}
    private newId(){
        if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
        const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
        const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
        return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
    }
    add(id=this.selectedField,mode=this.newMode){
        const field=this.field(id);if(!field||!this.editable||this.columns.length>=500)return;
        if(!this.availableModes(id).some(m=>m.value===mode))return;
        this.columns.push(createColumn(field,this.newId(),mode));this.changed();
    }
    duplicate(c:OutputColumn){if(!this.editable||this.columns.length>=500)return;const copy=structuredClone(c);copy.guid=this.newId();copy.label=(c.label+' (۲)').slice(0,256);this.columns.splice(this.columns.indexOf(c)+1,0,copy);this.changed();}
    remove(c:OutputColumn){if(!this.editable)return;this.columns=this.columns.filter(x=>x.guid!==c.guid);this.changed();}
    move(i:number,delta:number){const j=i+delta;if(!this.editable||j<0||j>=this.columns.length)return;[this.columns[i],this.columns[j]]=[this.columns[j],this.columns[i]];this.changed();}
    changeSource(c:OutputColumn,id:string){c.reportFieldGuid=id;c.caseDefinition=null;if(!this.availableModes(id).some(m=>m.value===c.mode))c.mode='raw';this.changed();}
    changeMode(c:OutputColumn,mode:OutputMode){c.mode=mode;this.changed();}
    editCase(c:OutputColumn){if(!this.editable||c.mode==='countRows')return;this.editingId=c.guid;this.caseDraft=structuredClone(c.caseDefinition??{branches:[{operator:'eq',value:'',then:''}],else:''});this.caseVisible=true;}
    addBranch(){if(this.caseDraft.branches.length<20)this.caseDraft.branches.push({operator:'eq',value:'',then:''});}
    removeBranch(i:number){if(this.caseDraft.branches.length>1)this.caseDraft.branches.splice(i,1);}
    applyCase(saveAll=false){
        const c=this.editing;if(!c||!this.editable||!this.caseDraft.branches.length)return;
        c.caseDefinition=structuredClone(this.caseDraft);if(['sum','avg'].includes(c.mode))c.mode='raw';
        this.caseVisible=false;this.changed();if(saveAll)void this.save();
    }
    clearCase(){const c=this.editing;if(c&&this.editable){c.caseDefinition=null;this.caseVisible=false;this.changed();}}
    async save(){
        if(!this.editable||!this.dirty||!this.valid)return;
        this.saving=true;this.error='';
        try{
            const saved=await firstValueFrom(this.api.save(this.reportGuid,this.revision,copyColumns(this.columns)));
            this.accept(saved);this.message='ستون‌ها و تنظیمات CASE در سرور ذخیره شدند.';
        }
        catch(e:any){this.error=typeof e?.error?.detail==='string'?e.error.detail:'ذخیره ناموفق بود؛ تغییرات حفظ شدند.';}
        finally{this.saving=false;}
    }
}
