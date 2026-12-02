import {Component,Input,Output,EventEmitter,OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {DialogModule} from 'primeng/dialog';
import {firstValueFrom} from 'rxjs';
import {OutputDesignService,OutputDesign,OutputField,FieldCase,OutputMode,diffFields} from './output-design.service';

@Component({selector:'app-output-design',standalone:true,imports:[FormsModule,ButtonModule,InputTextModule,DialogModule],templateUrl:'./output-design.component.html',styleUrl:'./output-design.component.scss'})
export class OutputDesignComponent implements OnInit {
    @Input({required:true}) reportGuid!:string;
    @Output() dirtyChange=new EventEmitter<boolean>();
    rows:OutputField[]=[];
    baseline:OutputField[]=[];
    hiddenActiveCount=0;
    loading=true;saving=false;error='';message='';search='';source='';activeOnly=false;
    editing:OutputField|null=null;
    caseDraft:FieldCase={branches:[],else:''};
    caseVisible=false;
    readonly modes:{value:OutputMode;label:string}[]=[
        {value:'raw',label:'مقدار اصلی'},{value:'group',label:'گروه‌بندی'},
        {value:'count',label:'COUNT · تعداد غیرخالی'},{value:'countDistinct',label:'COUNT DISTINCT · تعداد یکتا'},
        {value:'sum',label:'SUM · مجموع'},{value:'avg',label:'AVG · میانگین'},{value:'min',label:'MIN · کمینه'},{value:'max',label:'MAX · بیشینه'}
    ];
    readonly operators=[{value:'eq',label:'مساوی'},{value:'ne',label:'نامساوی'},{value:'gt',label:'بزرگ‌تر'},{value:'gte',label:'بزرگ‌تر یا مساوی'},{value:'lt',label:'کوچک‌تر'},{value:'lte',label:'کوچک‌تر یا مساوی'},{value:'isNull',label:'خالی (NULL)'},{value:'isNotNull',label:'غیرخالی'}];
    constructor(private api:OutputDesignService){}
    ngOnInit(){void this.load();}
    private accept(data:OutputDesign){
        this.rows=structuredClone(data.fields);this.baseline=structuredClone(data.fields);this.hiddenActiveCount=data.hiddenActiveCount;this.changed();
    }
    async load(){
        this.loading=true;this.error='';
        try{this.accept(await firstValueFrom(this.api.get(this.reportGuid)));}
        catch{this.error='دریافت ستون‌های گزارش ناموفق بود.';}
        finally{this.loading=false;}
    }
    get dirty(){return diffFields(this.rows,this.baseline).length>0;}
    get activeCount(){return this.rows.filter(r=>r.isActive).length;}
    get aggregateCount(){return this.rows.filter(r=>r.isActive&&!['raw','group'].includes(r.mode)).length;}
    get grouped(){return this.aggregateCount>0||this.rows.some(r=>r.isActive&&r.mode==='group');}
    get sources(){return [...new Set(this.rows.map(r=>r.sourceName))];}
    get visible(){
        const q=this.search.trim().toLocaleLowerCase();
        return this.rows.filter(r=>(!this.activeOnly||r.isActive)&&(!this.source||r.sourceName===this.source)&&(!q||[r.name,r.enName,r.label??'',r.fieldType].some(v=>v.toLocaleLowerCase().includes(q))));
    }
    numeric(row:OutputField){return !row.case&&/^(tinyint|smallint|int|bigint|decimal|numeric|money|smallmoney|real|float)$/i.test(row.fieldType.split('(')[0]);}
    availableModes(row:OutputField){return this.modes.filter(m=>!['sum','avg'].includes(m.value)||this.numeric(row));}
    changed(){this.message='';this.dirtyChange.emit(this.dirty);}
    reset(){this.rows=structuredClone(this.baseline);this.error='';this.changed();}
    move(row:OutputField,direction:number){
        const active=this.rows.filter(r=>r.isActive);
        const index=active.indexOf(row),other=active[index+direction];if(index<0||!other)return;
        const a=this.rows.indexOf(row),b=this.rows.indexOf(other);
        [this.rows[a],this.rows[b]]=[this.rows[b],this.rows[a]];
        this.rows.forEach((r,i)=>r.gorder=i+1);this.changed();
    }
    toggleVisible(value:boolean){this.visible.forEach(r=>r.isActive=value);this.changed();}
    editCase(row:OutputField){this.editing=row;this.caseDraft=structuredClone(row.case??{branches:[{operator:'eq',value:'',then:''}],else:''});this.caseVisible=true;}
    addBranch(){if(this.caseDraft.branches.length<20)this.caseDraft.branches.push({operator:'eq',value:'',then:''});}
    removeBranch(i:number){if(this.caseDraft.branches.length>1)this.caseDraft.branches.splice(i,1);}
    applyCase(){if(!this.editing||!this.caseDraft.branches.length)return;this.editing.case=structuredClone(this.caseDraft);if(['sum','avg'].includes(this.editing.mode))this.editing.mode='raw';this.caseVisible=false;this.changed();}
    clearCase(){if(this.editing){this.editing.case=null;this.caseVisible=false;this.changed();}}
    async save(){
        if(this.saving||!this.dirty)return;
        const payload=diffFields(this.rows,this.baseline);this.saving=true;this.error='';
        try{this.accept(await firstValueFrom(this.api.save(this.reportGuid,payload)));this.message='تنظیمات ستون‌ها ذخیره شد.';}
        catch(e:any){this.error=typeof e?.error?.detail==='string'?e.error.detail:'ذخیره تنظیمات ناموفق بود؛ تغییرات حفظ شدند.';}
        finally{this.saving=false;}
    }
}
