import {Component,Input,Output,EventEmitter} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {FilterRule,FilterField,allowedOperators,newGroup,newRule,valueCount} from './report-filter.service';

@Component({selector:'app-condition-tree',standalone:true,imports:[FormsModule,ButtonModule,InputTextModule],templateUrl:'./condition-tree.component.html',styleUrl:'./condition-tree.component.scss'})
export class ConditionTreeComponent {
 @Input({required:true}) node!:FilterRule;
 @Input() fields:FilterField[]=[];
 @Input() depth=0;
 @Input() disabled=false;
 @Output() changed=new EventEmitter<void>();
 @Output() removed=new EventEmitter<void>();
 get field(){return this.fields.find(f=>f.guid===this.node.fieldGuid);}
 get options(){return allowedOperators(this.field?.type??'other');}
 get legacy(){return this.node.operator?.startsWith('legacy:');}
 get count(){return valueCount(this.node.operator);}
 get inputType(){return this.legacy?'text':this.field?.type==='date'?'date':this.field?.type==='number'?'number':'text';}
 addGroup(){if(this.depth<5){this.node.children!.push(newGroup());this.changed.emit();}}
 addRule(){if(this.fields.length){this.node.children!.push(newRule(this.fields[0]));this.changed.emit();}}
 removeChild(i:number){this.node.children!.splice(i,1);this.changed.emit();}
 changeField(id:string){this.node.fieldGuid=id;this.changeOperator(this.options[0]?.value??'isNull');}
 changeOperator(op:string){this.node.operator=op;this.node.values=Array.from({length:valueCount(op)},()=> '');this.changed.emit();}
 setValue(i:number,value:unknown){this.node.values![i]=value==null?'':String(value);this.changed.emit();}
}
