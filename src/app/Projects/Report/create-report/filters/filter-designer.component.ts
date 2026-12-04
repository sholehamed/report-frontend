import {DropdownOptionsPipe} from '../../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {Component,Input,Output,EventEmitter,OnInit,HostListener} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {firstValueFrom} from 'rxjs';
import {FieldTransformation} from '../output-design/field-expression';
import {FilterExpressionComponent} from './filter-expression.component';
import {ConditionTreeComponent} from './condition-tree.component';
import {ReportFilterService,FilterDesign,FilterDocument,FilterField,RuntimeFilter,FilterControl,newGroup,newId,allowedControls,controlOperators,operators,effectiveFilterType,validTransformedRules} from './report-filter.service';
@Component({selector:'app-filter-designer',standalone:true,imports:[DropdownComponent,DropdownOptionsPipe,PanelModule,FormsModule,ButtonModule,InputTextModule,ConditionTreeComponent,FilterExpressionComponent],templateUrl:'./filter-designer.component.html',styleUrl:'./filter-designer.component.scss'})
export class FilterDesignerComponent implements OnInit{
 @Input({required:true}) reportGuid!:string;
 @Output() dirtyChange=new EventEmitter<boolean>();
 document:FilterDocument={root:newGroup(),filters:[]};baseline='';revision='';fields:FilterField[]=[];
 loading=true;saving=false;error='';message='';tab:'fixed'|'runtime'='fixed';
 constructor(private api:ReportFilterService){}
 ngOnInit(){void this.load();}
 @HostListener('window:beforeunload',['$event']) beforeUnload(e:BeforeUnloadEvent){if(this.dirty){e.preventDefault();e.returnValue='';}}
 get dirty(){return !!this.revision&&JSON.stringify(this.document)!==this.baseline;}
 get editable(){return !!this.revision&&!this.loading&&!this.saving;}
 get lookupLabels(){return this.fields.filter(f=>f.type!=='other');}
 get valid(){return validTransformedRules(this.document.root,this.fields)&&this.document.filters.every(f=>(!f.transformations?.length||(!!this.type(f)&&this.controls(f).some(c=>c.value===f.control)&&controlOperators(f.control).includes(f.operator)))&&!!f.label.trim()&&(!['select','multi'].includes(f.control)||!!f.lookupLabelFieldGuid&&this.lookupLabels.some(x=>x.guid===f.lookupLabelFieldGuid)||f.options.length>0&&f.options.every(o=>!!o.label.trim()&&!!o.value.trim())));}
 changeOptionMode(f:RuntimeFilter,mode:string){f.options=[];f.lookupLabelFieldGuid=mode==='lookup'?f.fieldGuid:null;this.changed();}
 get filterable(){return this.fields.filter(f=>allowedControls(f.type).length>0);}
 private accept(r:FilterDesign){this.document=structuredClone(r.document);this.baseline=JSON.stringify(this.document);this.revision=r.revision;this.fields=r.fields;this.dirtyChange.emit(false);}
 async load(){this.loading=true;this.error='';try{this.accept(await firstValueFrom(this.api.design(this.reportGuid)));}catch(e:any){this.error='دریافت تنظیمات شروط ناموفق بود.';}finally{this.loading=false;}}
 changed(){this.message='';this.dirtyChange.emit(this.dirty);}
 reset(){if(!this.editable)return;this.document=JSON.parse(this.baseline);this.error='';this.changed();}
 field(f:RuntimeFilter){return this.fields.find(x=>x.guid===f.fieldGuid);}
 type(f:RuntimeFilter){return effectiveFilterType(this.field(f)?.type??'other',f.transformations);}
 controls(f:RuntimeFilter){return allowedControls(this.type(f)??'other');}
 applyTransformations(f:RuntimeFilter,steps:FieldTransformation[]|null){f.transformations=steps;const old=f.control;const choices=this.controls(f);if(!choices.some(c=>c.value===old)){this.changeControl(f,choices[0]?.value??'text');return;}if(!f.lookupLabelFieldGuid)f.options=[];this.changed();}
 ops(f:RuntimeFilter){return controlOperators(f.control).map(value=>({value,label:operators.find(o=>o.value===value)?.label??'در فهرست'}));}
 add(){const source=this.filterable[0];if(!source||!this.editable||this.document.filters.length>=40)return;const control=allowedControls(source.type)[0].value;this.document.filters.push({guid:newId(),fieldGuid:source.guid,label:source.label,control,operator:controlOperators(control)[0],options:[]});this.changed();}
 changeField(f:RuntimeFilter,id:string){f.fieldGuid=id;if(f.transformations?.length)f.transformations=null;f.label=this.field(f)?.label??'';this.changeControl(f,this.controls(f)[0]?.value??'text');}
 changeControl(f:RuntimeFilter,control:FilterControl){f.control=control;f.operator=controlOperators(control)[0];f.options=[];f.lookupLabelFieldGuid=null;this.changed();}
 remove(i:number){this.document.filters.splice(i,1);this.changed();}
 move(i:number,delta:number){const list=this.document.filters,j=i+delta;if(j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];this.changed();}
 async save(){if(!this.editable||!this.dirty||!this.valid)return;this.saving=true;this.error='';try{this.accept(await firstValueFrom(this.api.save(this.reportGuid,this.revision,structuredClone(this.document))));this.message='شروط و فیلترها ذخیره شدند.';}catch(e:any){this.error='ذخیره ناموفق بود؛ تنظیمات را بررسی کنید.';}finally{this.saving=false;}}
}
