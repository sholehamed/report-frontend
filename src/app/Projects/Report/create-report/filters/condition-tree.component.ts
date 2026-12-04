import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {FilterExpressionComponent} from './filter-expression.component';
import {FieldTransformation} from '../output-design/field-expression';
import {FilterRule,FilterField,allowedOperators,newGroup,newRule,valueCount,effectiveFilterType} from './report-filter.service';

@Component({selector:'app-condition-tree',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,FormsModule,ButtonModule,InputTextModule,FilterExpressionComponent],templateUrl:'./condition-tree.component.html',styleUrl:'./condition-tree.component.scss'})
export class ConditionTreeComponent {
 @Input({required:true}) node!:FilterRule;
 @Input() fields:FilterField[]=[];
 @Input() depth=0;
 @Input() disabled=false;
 @Output() changed=new EventEmitter<void>();
 @Output() removed=new EventEmitter<void>();
 get field(){return this.fields.find(f=>f.guid===this.node.fieldGuid);}
 get effectiveType(){return effectiveFilterType(this.field?.type??'other',this.node.transformations);}
 get options(){return allowedOperators(this.effectiveType??'other');}
 get legacy(){return this.node.operator?.startsWith('legacy:');}
 get count(){return valueCount(this.node.operator);}
 get inputType(){return this.legacy?'text':this.effectiveType==='date'?'date':this.effectiveType==='number'?'number':'text';}
 addGroup(){if(this.depth<5){this.node.children!.push(newGroup());this.changed.emit();}}
 addRule(){if(this.fields.length){this.node.children!.push(newRule(this.fields[0]));this.changed.emit();}}
 removeChild(i:number){this.node.children!.splice(i,1);this.changed.emit();}
 changeField(id:string){this.node.fieldGuid=id;if(this.node.transformations?.length)this.node.transformations=null;this.changeOperator(this.options[0]?.value??'isNull');}
 applyTransformations(steps:FieldTransformation[]|null){this.node.transformations=steps;this.changeOperator(this.options.some(o=>o.value===this.node.operator)?this.node.operator!:this.options[0]?.value??'isNull');}
 changeOperator(op:string){this.node.operator=op;this.node.values=Array.from({length:valueCount(op)},()=> '');this.changed.emit();}
 setValue(i:number,value:unknown){this.node.values![i]=value==null?'':String(value);this.changed.emit();}
}
