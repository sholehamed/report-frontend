import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnInit,HostListener} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {DialogModule} from 'primeng/dialog';
import {DragDropModule,CdkDragDrop,moveItemInArray} from '@angular/cdk/drag-drop';
import {DiagramCanvasComponent} from '../query-designer/diagram-canvas.component';
import {DiagramNode,SemanticItem} from '../query-designer/semantic-source.service';
import {firstValueFrom} from 'rxjs';
import {FilterExpressionComponent} from '../filters/filter-expression.component';
import {FieldTransformation,effectiveSourceField,expressionFunction,allowedFunctions,newTransformation,transformedType,normalizeTransformations,transformationLabel,expressionTypeLabel} from './field-expression';
import {OutputDesignService,OutputDesign,SourceField,OutputColumn,FieldCase,OutputMode,columnsChanged,copyColumns,createColumn,groupSourceFields,sourceInstanceKey,AggregateCondition,SortDirection,isAggregate,numericResult,sortableResult,nextSortPriority,validSort,validAggregateCondition,normalizeNumber,ReportFormula,FormulaKind,FormulaCondition,formulaKinds,conditionalFormula,needsNumericPrimary,formulaOperators,validFormula,normalizeFormulaValue,setPlainSelection,isPlainColumn,changeFormulaKindDraft,formulaConditionInputType} from './output-design.service';

@Component({selector:'app-output-design',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,InputTextModule,DialogModule,DragDropModule,DiagramCanvasComponent,FilterExpressionComponent],templateUrl:'./output-design.component.html',styleUrl:'./output-design.component.scss'})
export class OutputDesignComponent implements OnInit {
    @Input({required:true}) reportGuid!:string;
    @Input() sourceBusy=false;
    @Input() manualSource:SemanticItem|null=null;
    @Output() manualCancelled=new EventEmitter<void>();
    @Output() manualDetached=new EventEmitter<SemanticItem>();
    nodes:DiagramNode[]=[];
    diagramBusy=false;
    setDiagramBusy(value:boolean){this.diagramBusy=value;this.dirtyChange.emit(this.dirty||this.diagramBusy);}
    private loadVersion=0;
    toggleAllPlain(event:{ids:string[];checked:boolean}){
        if(!this.editable)return;
        const fields=this.fields.filter(f=>event.ids.includes(f.guid));
        const next=setPlainSelection(this.columns,fields,event.checked,()=>this.newId());
        if(!next){this.error='حداکثر ۵۰۰ ستون خروجی قابل انتخاب است.';return;}
        this.columns=next;this.changed();
    }
    togglePlain(id:string){this.toggleAllPlain({ids:[id],checked:!this.columns.some(c=>c.reportFieldGuid===id&&isPlainColumn(c))});}
    drop(event:CdkDragDrop<OutputColumn[]>){if(!this.editable)return;moveItemInArray(this.columns,event.previousIndex,event.currentIndex);this.changed();}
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
    aggregateVisible=false;
    formulaVisible=false;
    expressionVisible=false;expressionId='';expressionDraft:FieldTransformation[]=[];
    readonly expressionFunction=expressionFunction;readonly transformationLabel=transformationLabel;readonly expressionTypeLabel=expressionTypeLabel;
    get expressionColumn(){return this.columns.find(c=>c.guid===this.expressionId);}
    get expressionField(){return this.field(this.expressionColumn?.reportFieldGuid??'');}
    get expressionResult(){return transformedType(this.expressionField?.fieldType,this.expressionDraft);}
    functionsAt(i:number){const type=transformedType(this.expressionField?.fieldType,this.expressionDraft.slice(0,i));return type?allowedFunctions(type):[];}
    get expressionValid(){const c=this.expressionColumn;return !!c&&this.expressionResult!==null&&(!c.caseDefinition||JSON.stringify(normalizeTransformations(this.expressionDraft))===JSON.stringify(c.transformations??[]))&&this.availableModes(c.reportFieldGuid,c.caseDefinition,this.expressionDraft).some(m=>m.value===c.mode);}
    canTransform(c:OutputColumn){return this.editable&&!c.caseDefinition&&c.mode!=='formula'&&c.mode!=='countRows'&&!this.hasAggregateConditions(c)&&(!!c.transformations?.length||allowedFunctions(transformedType(this.field(c.reportFieldGuid)?.fieldType,null)??'other').length>0);}
    editExpression(c:OutputColumn){if(!this.canTransform(c))return;this.expressionId=c.guid;this.expressionDraft=structuredClone(c.transformations??[]);this.expressionVisible=true;}
    addTransformation(){const choices=this.functionsAt(this.expressionDraft.length);if(choices.length&&this.expressionDraft.length<8)this.expressionDraft.push(newTransformation(choices[0].id));}
    changeTransformation(i:number,id:string){if(this.functionsAt(i).some(f=>f.id===id))this.expressionDraft[i]=newTransformation(id);}
    removeTransformation(i:number){this.expressionDraft.splice(i,1);}
    moveTransformation(i:number,delta:number){const j=i+delta;if(j<0||j>=this.expressionDraft.length)return;[this.expressionDraft[i],this.expressionDraft[j]]=[this.expressionDraft[j],this.expressionDraft[i]];}
    applyExpression(){const c=this.expressionColumn;if(!c||!this.canTransform(c)||!this.expressionValid)return;c.transformations=this.expressionDraft.length?normalizeTransformations(this.expressionDraft):null;this.expressionVisible=false;this.changed();}
    formulaEditingId='';
    formulaPrimary='';
    formulaDraft:ReportFormula={kind:'add',otherFieldGuid:null,conditions:[]};
    readonly formulaKinds=formulaKinds;
    get conditionOperators(){return [...this.aggregateOperators,{value:'contains',label:'شامل'},{value:'starts',label:'شروع با'},{value:'ends',label:'پایان با'}];}
    aggregateEditingId='';
    aggregateDraft:AggregateCondition[]=[];
    readonly aggregateOperators=[{value:'gt',label:'بیشتر از'},{value:'gte',label:'حداقل'},{value:'lt',label:'کمتر از'},{value:'lte',label:'حداکثر'},{value:'eq',label:'مساوی'},{value:'ne',label:'نامساوی'},{value:'between',label:'بین دو مقدار'},{value:'isNull',label:'بدون مقدار'},{value:'isNotNull',label:'دارای مقدار'}];
    readonly modes:{value:OutputMode;label:string}[]=[
        {value:'raw',label:'مقدار اصلی'},{value:'group',label:'گروه‌بندی'},
        {value:'count',label:'تعداد دارای مقدار'},{value:'countDistinct',label:'تعداد یکتا'},
        {value:'countRows',label:'تعداد ردیف‌ها'},
        {value:'sum',label:'مجموع'},{value:'avg',label:'میانگین'},{value:'min',label:'کمینه'},{value:'max',label:'بیشینه'}
    ];
    readonly operators=[{value:'eq',label:'مساوی'},{value:'ne',label:'نامساوی'},{value:'gt',label:'بزرگ‌تر'},{value:'gte',label:'بزرگ‌تر یا مساوی'},{value:'lt',label:'کوچک‌تر'},{value:'lte',label:'کوچک‌تر یا مساوی'},{value:'isNull',label:'بدون مقدار'},{value:'isNotNull',label:'غیرخالی'}];
    constructor(private api:OutputDesignService){}
    ngOnInit(){void this.load();}
    @HostListener('window:beforeunload',['$event']) beforeUnload(event:BeforeUnloadEvent){if(this.dirty){event.preventDefault();event.returnValue='';}}
    private accept(data:OutputDesign){
        this.nodes=data.nodes??[];this.fields=data.fields;this.columns=copyColumns(data.columns);this.baseline=copyColumns(data.columns);
        this.revision=data.revision;this.hiddenColumnCount=data.hiddenColumnCount;
        if(!this.fields.some(f=>f.guid===this.selectedField))this.selectedField=this.fields[0]?.guid??'';
        if(this.source&&!this.sources.some(s=>s.id===this.source))this.source='';
        this.ensureVisibleSelection();this.changed();
    }
    async load(){
        if(this.saving)return;
        const version=++this.loadVersion;this.loading=true;this.error='';
        try{const data=await firstValueFrom(this.api.get(this.reportGuid));if(version===this.loadVersion)this.accept(data);}
        catch{if(version===this.loadVersion)this.error='دریافت ستون‌های گزارش ناموفق بود.';}
        finally{if(version===this.loadVersion)this.loading=false;}
    }
    get dirty(){return columnsChanged(this.columns,this.baseline);}
    get aggregateCount(){return this.columns.filter(c=>isAggregate(c)).length;}
    get grouped(){return this.aggregateCount>0||this.columns.some(c=>c.mode==='group');}
    get sources(){return groupSourceFields(this.fields);}
    get visibleGroups(){return groupSourceFields(this.visibleFields);}
    changeSourceFilter(id:string){this.source=id;this.ensureVisibleSelection();}
    ensureVisibleSelection(){if(!this.visibleFields.some(f=>f.guid===this.selectedField))this.selectField(this.visibleFields[0]?.guid??'');}
    get visibleFields(){
        const q=this.search.trim().toLocaleLowerCase();
        return this.fields.filter(f=>(!this.source||sourceInstanceKey(f)===this.source)&&(!q||[f.name,f.enName??'',f.fieldType,f.sourceName,f.sourceLabel??'',f.sourceAlias??''].some(v=>v.toLocaleLowerCase().includes(q))));
    }
    get editable(){return !this.sourceBusy&&!this.diagramBusy&&!this.loading&&!this.saving&&!this.hiddenColumnCount&&!!this.revision;}
    get sortValid(){return validSort(this.columns);}
    get valid(){return this.sortValid&&this.columns.every(c=>!!c.label?.trim()&&c.label.trim().length<=256&&(c.mode!=='formula'||validFormula(c.formula,this.field(c.reportFieldGuid),this.fields))&&(!c.transformations?.length||(c.mode!=='formula'&&c.mode!=='countRows'&&transformedType(this.field(c.reportFieldGuid)?.fieldType,c.transformations)!==null&&this.availableModes(c.reportFieldGuid,c.caseDefinition,c.transformations).some(m=>m.value===c.mode)))&&(!c.sortDirection||this.canSort(c))&&(!(c.aggregateConditions?.length)||this.isAggregate(c)&&c.aggregateConditions.length<=20&&c.aggregateConditions.every(a=>validAggregateCondition(a,this.numericResult(c)))));}
    get formulaEditing(){return this.columns.find(c=>c.guid===this.formulaEditingId);}
    get formulaConditional(){return conditionalFormula(this.formulaDraft.kind);}
    get formulaDescription(){return formulaKinds.find(k=>k.value===this.formulaDraft.kind)?.description??'';}
    get formulaPrimaryFields(){return this.fields;}
    get formulaNumericFields(){return this.fields;}
    get formulaValid(){return validFormula(this.formulaDraft,this.field(this.formulaPrimary),this.fields);}
    formulaLabel(c:OutputColumn){return formulaKinds.find(k=>k.value===c.formula?.kind)?.label??'محاسبه پیشرفته';}
    editFormula(c:OutputColumn){if(!this.editable||this.hasAggregateConditions(c))return;this.formulaEditingId=c.guid;this.formulaPrimary=c.reportFieldGuid;this.formulaDraft=structuredClone(c.formula??{kind:'countWhere',otherFieldGuid:null,conditions:[],primaryTransformations:c.transformations??null});this.formulaVisible=true;}
    changeFormulaKind(kind:FormulaKind){
        this.formulaDraft=changeFormulaKindDraft(this.formulaDraft,kind);
        if(!this.formulaPrimaryFields.some(f=>f.guid===this.formulaPrimary))this.changeFormulaPrimary(this.formulaPrimaryFields[0]?.guid??'');
    }
    formulaInputType(c:FormulaCondition){return formulaConditionInputType(this.field(c.fieldGuid),c);}
    formulaConditionField(c:FormulaCondition){return effectiveSourceField(this.field(c.fieldGuid),c.transformations);}
    changeFormulaPrimary(id:string){this.formulaPrimary=id;this.formulaDraft.primaryTransformations=null;}
    changeFormulaOther(id:string|null){this.formulaDraft.otherFieldGuid=id;this.formulaDraft.otherTransformations=null;}
    applyFormulaCondition(c:FormulaCondition,steps:FieldTransformation[]|null){c.transformations=steps;this.changeFormulaOperator(c,this.formulaChoices(c).some(o=>o.value===c.operator)?c.operator:'isNotNull');}
    formulaChoices(c:FormulaCondition){return this.conditionOperators.filter(o=>formulaOperators(this.formulaConditionField(c)).includes(o.value));}
    addFormulaCondition(){if(this.formulaDraft.conditions.length<20){const f=this.field(this.formulaPrimary)??this.fields[0];if(f)this.formulaDraft.conditions.push({fieldGuid:f.guid,operator:'isNotNull',values:[]});}}
    changeFormulaField(c:FormulaCondition,id:string){c.fieldGuid=id;c.transformations=null;c.operator='isNotNull';c.values=[];}
    changeFormulaOperator(c:FormulaCondition,op:string){c.operator=op;c.values=['isNull','isNotNull'].includes(op)?[]:op==='between'?['','']:[''];}
    setFormulaValue(c:FormulaCondition,i:number,value:string){c.values[i]=value;}
    removeFormulaCondition(i:number){this.formulaDraft.conditions.splice(i,1);}
    applyFormula(){
        const c=this.formulaEditing;if(!c||!this.editable||!this.formulaValid)return;
        c.reportFieldGuid=this.formulaPrimary;c.mode='formula';c.caseDefinition=null;c.transformations=null;
        c.formula={...structuredClone(this.formulaDraft),conditions:this.formulaDraft.conditions.map(a=>({...a,values:a.values.map(v=>normalizeFormulaValue(this.formulaConditionField(a),v))}))};
        this.formulaVisible=false;this.changed();
    }
    get sortedColumns(){return this.columns.filter(c=>c.sortDirection).slice().sort((a,b)=>(a.sortPriority??501)-(b.sortPriority??501));}
    isAggregate(c:OutputColumn){return isAggregate(c);}
    numericResult(c:OutputColumn){return numericResult(c,this.field(c.reportFieldGuid));}
    canSort(c:OutputColumn){return sortableResult(c,this.field(c.reportFieldGuid));}
    hasAggregateConditions(c:OutputColumn){return !!c.aggregateConditions?.length;}
    setSort(c:OutputColumn,direction:SortDirection|''){
        if(!this.editable)return;
        if(!direction){c.sortDirection=null;c.sortPriority=null;}
        else if(this.canSort(c)){if(!c.sortDirection)c.sortPriority=nextSortPriority(this.columns);c.sortDirection=direction;}
        this.changed();
    }
    setPriority(c:OutputColumn,value:number|null){if(this.editable&&c.sortDirection){c.sortPriority=value;this.changed();}}
    get aggregateEditing(){return this.columns.find(c=>c.guid===this.aggregateEditingId);}
    get aggregateNumeric(){return !!this.aggregateEditing&&this.numericResult(this.aggregateEditing);}
    get aggregateChoices(){return this.aggregateOperators.filter(o=>this.aggregateNumeric||['isNull','isNotNull'].includes(o.value));}
    get aggregateValid(){return this.aggregateDraft.every(c=>validAggregateCondition(c,this.aggregateNumeric));}
    editAggregate(c:OutputColumn){if(!this.editable||!this.isAggregate(c))return;this.aggregateEditingId=c.guid;this.aggregateDraft=structuredClone(c.aggregateConditions??[]);this.aggregateVisible=true;}
    addAggregate(){if(this.aggregateDraft.length<20)this.aggregateDraft.push(this.aggregateNumeric?{operator:'gt',values:['']}:{operator:'isNotNull',values:[]});}
    changeAggregateOperator(c:AggregateCondition,operator:string){c.operator=operator;c.values=['isNull','isNotNull'].includes(operator)?[]:operator==='between'?[c.values[0]??'',c.values[1]??'']:[c.values[0]??''];}
    setAggregateValue(c:AggregateCondition,index:number,value:string){c.values[index]=value;}
    removeAggregate(i:number){this.aggregateDraft.splice(i,1);}
    applyAggregate(){const c=this.aggregateEditing;if(!c||!this.editable||!this.aggregateValid)return;c.aggregateConditions=this.aggregateDraft.map(a=>({operator:a.operator,values:a.values.map(normalizeNumber)}));this.aggregateVisible=false;this.changed();}
    get editing(){return this.columns.find(c=>c.guid===this.editingId);}
    field(id:string){return this.fields.find(f=>f.guid===id);}
    numeric(field:SourceField|undefined){return !!field&&(field.fieldType==='number'||/^(tinyint|smallint|int|bigint|decimal|numeric|money|smallmoney|real|float)$/i.test(field.fieldType.split('(')[0]));}
    availableModes(id:string,definition:FieldCase|null=null,steps:FieldTransformation[]|null=null){const type=steps?.length?transformedType(this.field(id)?.fieldType,steps):null;return this.modes.filter(m=>(!['sum','avg'].includes(m.value)||(!definition&&(steps?.length?type==='number':this.numeric(this.field(id)))))&&(!definition||m.value!=='countRows')&&(!steps?.length||m.value!=='countRows'));}
    changed(){this.message='';this.dirtyChange.emit(this.dirty||this.diagramBusy);}
    reset(){this.columns=copyColumns(this.baseline);this.error='';this.caseVisible=false;this.aggregateVisible=false;this.formulaVisible=false;this.expressionVisible=false;this.changed();}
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
    duplicate(c:OutputColumn){if(!this.editable||this.columns.length>=500)return;const copy=structuredClone(c);copy.guid=this.newId();copy.sortDirection=null;copy.sortPriority=null;copy.aggregateConditions=null;copy.label=(c.label+' (۲)').slice(0,256);this.columns.splice(this.columns.indexOf(c)+1,0,copy);this.changed();}
    remove(c:OutputColumn){if(!this.editable)return;this.columns=this.columns.filter(x=>x.guid!==c.guid);this.changed();}
    move(i:number,delta:number){const j=i+delta;if(!this.editable||j<0||j>=this.columns.length)return;[this.columns[i],this.columns[j]]=[this.columns[j],this.columns[i]];this.changed();}
    changeSource(c:OutputColumn,id:string){if(c.mode==='formula'||this.hasAggregateConditions(c)||c.transformations?.length)return;c.reportFieldGuid=id;c.caseDefinition=null;if(!this.availableModes(id).some(m=>m.value===c.mode))c.mode='raw';if(!this.canSort(c)){c.sortDirection=null;c.sortPriority=null;}this.changed();}
    changeMode(c:OutputColumn,mode:OutputMode){if(this.hasAggregateConditions(c)||mode==='formula'||!this.availableModes(c.reportFieldGuid,c.caseDefinition,c.transformations??null).some(m=>m.value===mode))return;c.mode=mode;c.formula=null;if(!this.canSort(c)){c.sortDirection=null;c.sortPriority=null;}this.changed();}
    editCase(c:OutputColumn){if(!this.editable||c.mode==='countRows'||c.mode==='formula'||this.hasAggregateConditions(c))return;this.editingId=c.guid;this.caseDraft=structuredClone(c.caseDefinition??{branches:[{operator:'eq',value:'',then:''}],else:''});this.caseVisible=true;}
    get caseOperators(){const c=this.editing;if(!c?.transformations?.length)return this.operators;const type=transformedType(this.field(c.reportFieldGuid)?.fieldType,c.transformations);return this.operators.filter(o=>['eq','ne','isNull','isNotNull'].includes(o.value)||type==='number'||type==='date');}
    addBranch(){if(this.caseDraft.branches.length<20)this.caseDraft.branches.push({operator:'eq',value:'',then:''});}
    removeBranch(i:number){if(this.caseDraft.branches.length>1)this.caseDraft.branches.splice(i,1);}
    applyCase(saveAll=false){
        const c=this.editing;if(!c||!this.editable||!this.caseDraft.branches.length||this.caseDraft.branches.some(b=>!this.caseOperators.some(o=>o.value===b.operator)))return;
        c.caseDefinition=structuredClone(this.caseDraft);if(['sum','avg'].includes(c.mode))c.mode='raw';
        this.caseVisible=false;this.changed();if(saveAll)void this.save();
    }
    clearCase(){const c=this.editing;if(c&&this.editable){c.caseDefinition=null;if(!this.canSort(c)){c.sortDirection=null;c.sortPriority=null;}this.caseVisible=false;this.changed();}}
    async save(){
        if(!this.editable||!this.dirty||!this.valid)return;
        this.saving=true;this.error='';
        try{
            const saved=await firstValueFrom(this.api.save(this.reportGuid,this.revision,copyColumns(this.columns)));
            this.accept(saved);this.message='ستون‌ها و مقادیر شرطی در سرور ذخیره شدند.';
        }
        catch(e:any){this.error='ذخیره ناموفق بود؛ عنوان، نوع محاسبه و شروط ستون‌ها را بررسی کنید. تغییرات حفظ شدند.';}
        finally{this.saving=false;}
    }
}
