import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnInit,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {DialogModule} from 'primeng/dialog';
import {firstValueFrom} from 'rxjs';
import {SemanticSourceService,DiagramNode} from './semantic-source.service';
import type {SourceField} from '../output-design/output-design.service';
import {FilterExpressionComponent} from '../filters/filter-expression.component';
import {FieldTransformation,effectiveSourceField} from '../output-design/field-expression';
import {RelatedSelection,RelatedCondition,RelatedSort,emptySelection,relationFields,sortableFields,otherFields,valueOps,columnOps,fixedCount,newCondition,validSelection,selectionPayload,opLabel} from './related-selection';

@Component({selector:'app-related-selection-editor',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,FormsModule,ButtonModule,DialogModule,FilterExpressionComponent],
templateUrl:'./related-selection-editor.component.html',styleUrl:'./related-selection-editor.component.scss'})
export class RelatedSelectionEditorComponent implements OnInit,OnDestroy{
 @Input({required:true}) reportId!:string;@Input({required:true}) node!:DiagramNode;
 @Input({required:true}) root!:string;@Input({required:true}) fields!:SourceField[];
 @Input() mode:'inner'|'left'='inner';@Input() parentTitle='';
 @Output() closed=new EventEmitter<boolean>();
 draft:RelatedSelection=emptySelection();revision='';loading=true;saving=false;error='';limited=false;
 private version=0;readonly opLabel=opLabel;
 constructor(private api:SemanticSourceService){}
 ngOnInit(){void this.load();}
 ngOnDestroy(){this.version++;}
 get allowed(){return relationFields(this.fields,this.root,this.node.parentGuid??this.root,this.node.guid);}
 get sortFields(){return sortableFields(this.allowed,this.root,this.node.guid);}
 field(id:string){return this.allowed.find(f=>f.guid===id);}
 label(f:SourceField){return (f.sourceLabel||f.sourceName)+' — '+f.name;}
 effective(c:RelatedCondition){return effectiveSourceField(this.field(c.fieldGuid),c.transformations);}
 others(c:RelatedCondition){return this.allowed.filter(f=>{const left=this.field(c.fieldGuid);return !!left&&(f.reportTableGuid??this.root)!==(left.reportTableGuid??this.root);});}
 changeSortField(s:RelatedSort,id:string){s.fieldGuid=id;s.transformations=null;}
 changeOther(c:RelatedCondition,id:string){c.otherFieldGuid=id;c.otherTransformations=null;}
 applyCondition(c:RelatedCondition,steps:FieldTransformation[]|null){c.transformations=steps;this.changeOperator(c,this.ops(c).includes(c.operator)?c.operator:this.ops(c)[0]);}
 applyOther(c:RelatedCondition,steps:FieldTransformation[]|null){c.otherTransformations=steps;}
 ops(c:RelatedCondition){return c.otherFieldGuid===null?valueOps(this.effective(c)):columnOps(this.effective(c));}
 get valid(){return !!this.revision&&(!this.limited||this.draft.limit!==null)&&validSelection(this.draft,this.fields,this.root,this.node.parentGuid??this.root,this.node.guid);}
 async load(){
  const v=++this.version;this.loading=true;this.revision='';this.error='';
  try{const data=await firstValueFrom(this.api.relatedSelection(this.reportId,this.node.guid));if(v!==this.version)return;
   this.revision=data.revision;this.draft=structuredClone(data.selection);this.limited=this.draft.limit!==null;
  }catch{if(v===this.version)this.error='دریافت تنظیمات ناموفق بود. ممکن است به برخی فیلدهای این ارتباط دسترسی نداشته باشید.';}
  finally{if(v===this.version)this.loading=false;}
 }
 setLimited(value:boolean){this.limited=value;if(value){this.draft.limit=1;this.addSort();}else{this.draft.limit=null;this.draft.sort=[];}}
 addSort(){const f=this.sortFields.find(f=>!this.draft.sort.some(s=>s.fieldGuid===f.guid));if(f&&this.draft.sort.length<10)this.draft.sort.push({fieldGuid:f.guid,direction:'desc'});}
 sortDropdownOptions(i:number){return this.sortFields.map(f=>({value:f.guid,label:f.name,disabled:this.sortUsed(f.guid,i)}));}
 operatorDropdownOptions(c:RelatedCondition){return this.ops(c).map(op=>({value:op,label:this.opLabel(op)}));}
 sortUsed(id:string,i:number){return this.draft.sort.some((s,j)=>j!==i&&s.fieldGuid===id);}
 moveSort(i:number,delta:number){const j=i+delta;if(j<0||j>=this.draft.sort.length)return;[this.draft.sort[i],this.draft.sort[j]]=[this.draft.sort[j],this.draft.sort[i]];}
 addCondition(){if(this.allowed.length&&this.draft.conditions.length<40)this.draft.conditions.push(newCondition(this.allowed.find(f=>f.reportTableGuid===this.node.guid)??this.allowed[0]));}
 changeField(i:number,id:string){const f=this.field(id);if(f)this.draft.conditions[i]=newCondition(f);}
 changeKind(c:RelatedCondition,column:boolean){
  if(column){const candidates=this.others(c);const f=candidates.find(x=>x.fieldType===this.effective(c)?.fieldType)??candidates[0];if(!f)return;c.otherFieldGuid=f.guid;c.otherTransformations=null;c.values=null;c.operator='eq';}
  else{c.otherFieldGuid=null;c.otherTransformations=null;c.operator=valueOps(this.effective(c))[0];c.values=Array(fixedCount(c.operator)).fill('');}
 }
 changeOperator(c:RelatedCondition,op:string){c.operator=op;if(c.otherFieldGuid===null)c.values=Array(fixedCount(op)).fill('');}
 inputType(c:RelatedCondition){return this.effective(c)?.fieldType==='date'?'date':'text';}
 setValue(c:RelatedCondition,i:number,v:string){if(c.values)c.values[i]=v;}
 clear(){this.draft=emptySelection();this.limited=false;}
 async save(){
  if(!this.valid||this.loading||this.saving)return;const v=this.version;this.saving=true;this.error='';
  try{await firstValueFrom(this.api.saveRelatedSelection(this.reportId,this.node.guid,this.revision,selectionPayload(this.draft,this.fields)));if(v===this.version)this.closed.emit(true);}
  catch{if(v===this.version)this.error='ذخیره انجام نشد. سازگاری فیلدها، دسترسی و نسخه نقشه را بررسی کنید. برای دریافت نسخه جدید، بازخوانی کنید.';}
  finally{if(v===this.version)this.saving=false;}
 }
 cancel(){if(!this.saving)this.closed.emit(false);}
}
