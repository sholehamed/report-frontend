import {Component,EventEmitter,Output,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Subscription,switchMap,map} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {FormulaOperandsComponent} from '../output-design/formula-operands.component';
import {formulaKinds} from '../output-design/output-design.service';
import {commonFormulaFields,commonFormulaKinds,compileCommonFormula,readCommonFormula,validCommonFormula,type CommonFormulaDraft} from './independent-formula-adapter';
import {IndependentReportService,IndependentReportPreview} from './independent-report.service';
import type {IndependentLayoutState} from './independent-layout';
import type {ParameterInput} from './parameter-profile.service';
import {ExpressionBinding,ExpressionCatalog,ExpressionDefinition,ExpressionKind,ExpressionPreview,ExpressionProgram,ExpressionScope,ExpressionType,LayoutExpression,verifiedExpressionCatalog,verifiedExpressionPreview,verifiedExpressionValidation,verifiedSavedExpression,ExpressionBaseline,readExpressionBaseline,sameExpressionPrograms,ExpressionTone,expressionTones,verifiedExpressionFormats,expressionFormatTone,expressionRowTone} from './independent-expression';

type Option={value:string;label:string};
type ReferenceOption=Option&{type:ExpressionType;binding?:Omit<ExpressionBinding,'symbolGuid'>;cellGuid?:string};
type FunctionOption=Option&{kind:ExpressionKind;operands:ExpressionType[]};
type Slot='left'|'right'|'else';
const slots:Slot[]=['left','right','else'];
const types:ExpressionType[]=['number','text','boolean'];
const names:Record<string,string>={number:'عدد',text:'متن',boolean:'منطقی',literal:'مقدار ثابت',reference:'ارجاع',
 add:'جمع',subtract:'تفریق',multiply:'ضرب',divide:'تقسیم',lt:'کوچک‌تر',lte:'کوچک‌تر یا مساوی',gt:'بزرگ‌تر',gte:'بزرگ‌تر یا مساوی',
 equal:'برابر',notEqual:'نابرابر',and:'و',or:'یا',not:'نقیض',if:'شرط',coalesce:'جایگزین NULL',upper:'حروف بزرگ',lower:'حروف کوچک',
 trim:'حذف فاصله ابتدا و انتها',length:'طول متن',concat:'ترکیب متن',contains:'شامل',replace:'جایگزینی متن',substring:'بخشی از متن',
 toText:'تبدیل به متن',formatNumber:'قالب عدد',formatPercent:'قالب درصد',countRows:'تعداد ردیف',count:'تعداد',sum:'جمع',avg:'میانگین',min:'کمینه',max:'بیشینه'};
function newGuid(){
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
const literal=(t:ExpressionType):LayoutExpression=>({kind:'literal',literalType:t,literal:t==='number'?'0':t==='boolean'?'false':''});
const bindingKey=(b:Omit<ExpressionBinding,'symbolGuid'>)=>JSON.stringify([b.sourceKind,b.field?.ordinal??null,b.parameterId??null,b.operation??null]);

@Component({selector:'app-independent-expression-editor',standalone:true,
 imports:[FormsModule,NgTemplateOutlet,PanelModule,ButtonModule,InputTextModule,DropdownComponent,FormulaOperandsComponent],
 templateUrl:'./independent-expression-editor.component.html',styleUrls:['./expression-format.css'],
 styles:[`
 .editor,.definition,.node{display:grid;gap:.65rem;min-width:0}
 .definition[hidden]{display:none}
 .definition,.node{border:1px solid var(--p-content-border-color,#aaa);border-radius:.5rem;padding:.65rem}
 .actions{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
 .node{margin-block:.25rem}.operand{border-inline-start:2px solid var(--p-content-border-color,#aaa);padding-inline-start:.5rem;min-width:0}
 .muted{opacity:.8}.error{color:var(--p-red-500,#b42318)}.scroll{overflow:auto}
 table{border-collapse:collapse;width:100%}td,th{padding:.5rem;text-align:start;border-bottom:1px solid var(--p-content-border-color,#aaa)}
 input:not([type=checkbox]){max-width:100%;width:100%} label{display:grid;gap:.35rem}
 `]})
export class IndependentExpressionEditorComponent implements OnChanges,OnDestroy{
 @Input({required:true}) preview!:IndependentReportPreview;
 @Input({required:true}) inputs:ParameterInput[]=[];
 @Input() disabled=false;
 @Input() guided=false;
 @Output() layoutRevision=new EventEmitter<string|null>();
 open=false;datasetGuid:string|null=null;scope:ExpressionScope='row';
 quick:{cellGuid:string|null;label:string;draft:CommonFormulaDraft}|null=null;
 readonly advancedCells=new Set<string>();
 catalog:ExpressionCatalog|null=null;definitions:ExpressionDefinition[]=[];bindings:ExpressionBinding[]=[];
 result:ExpressionPreview|null=null;resultMode:'draft'|'saved'|null=null;busy=false;error='';
 baseline:ExpressionBaseline|null=null;uncertain=false;confirmDelete=false;notice='';
 readonly scopes=[{value:'row',label:'هر ردیف'},{value:'dataset',label:'کل مجموعه داده'}];
 readonly valueTypes=types.map(value=>({value,label:names[value]}));
 readonly booleanOptions=[{value:'true',label:'درست'},{value:'false',label:'نادرست'}];
 readonly operandSlots=slots;
 readonly formatTones:Option[]=[{value:'positive',label:'موفقیت (سبز)'},{value:'warning',label:'هشدار (زرد)'},{value:'negative',label:'خطا (قرمز)'},{value:'emphasis',label:'تأکید (آبی)'}];
 readonly formatTargets:Option[]=[{value:'cell',label:'سلول فرمول'},{value:'row',label:'کل ردیف نتیجه فرمول'}];
 readonly formatTone=expressionFormatTone;
 rowTone(row:Parameters<typeof expressionRowTone>[0]){return expressionRowTone(row,this.definitions);}
 get formatConditions():Option[]{return [{value:'none',label:'بدون قالب‌بندی شرطی'},...this.definitions.filter(d=>d.valueType==='boolean').map(d=>({value:d.cellGuid,label:d.label}))];}
 setFormatCondition(d:ExpressionDefinition,value:unknown){
  if(this.locked||!this.definitions.includes(d))return;
  if(value==='none'){this.invalidate();delete d.conditionalFormat;return;}
  if(typeof value!=='string'||!this.definitions.some(c=>c.cellGuid===value&&c.valueType==='boolean'))return;
  this.invalidate();d.conditionalFormat={conditionCellGuid:value,tone:d.conditionalFormat?.tone??'warning',wholeRow:d.conditionalFormat?.wholeRow??false};
 }
 setFormatTone(d:ExpressionDefinition,value:unknown){
  if(this.locked||!this.definitions.includes(d)||!d.conditionalFormat||!expressionTones.includes(value as ExpressionTone))return;
  this.invalidate();d.conditionalFormat={...d.conditionalFormat,tone:value as ExpressionTone};
 }
 setFormatTarget(d:ExpressionDefinition,value:unknown){
  if(this.locked||!this.definitions.includes(d)||!d.conditionalFormat||(value!=='cell'&&value!=='row')||
   (value==='row'&&this.definitions.some(c=>c!==d&&c.conditionalFormat?.wholeRow)))return;
  this.invalidate();d.conditionalFormat={...d.conditionalFormat,wholeRow:value==='row'};
 }
 formatTargetOptions(d:ExpressionDefinition){return this.definitions.some(c=>c!==d&&c.conditionalFormat?.wholeRow)?this.formatTargets.slice(0,1):this.formatTargets;}
 private clearFormatsUsing(id:string){for(const d of this.definitions)if(d.conditionalFormat?.conditionCellGuid===id)delete d.conditionalFormat;}

 private request?:Subscription;private epoch=0;
 constructor(private api:IndependentReportService){}
 get datasets(){return this.preview?.datasets??[];}
 get dataset(){return this.datasets.find(d=>d.datasetGuid===this.datasetGuid);}
 get locked(){return this.disabled||this.busy||this.uncertain;}
 get savedProgram(){return this.baseline?.programs.find(p=>p.datasetGuid===this.datasetGuid&&p.scope===this.scope);}
 get dirty(){
  if(!this.baseline||!this.datasetGuid||!this.catalog)return false;
  if(!this.definitions.length)return !!this.savedProgram;
  try{return !this.savedProgram||!sameExpressionPrograms([this.program],[this.savedProgram]);}catch{return true;}
 }
 get canSwitch(){return !this.quick&&!this.locked&&(this.baseline?!this.dirty:!this.definitions.length);}
 get canReload(){return !this.quick&&!this.disabled&&!this.busy;}
 get canSave(){return !!this.baseline&&this.dirty&&this.canPreview;}
 get canDelete(){return !this.quick&&!this.locked&&!!this.savedProgram;}
 get canExecuteSaved(){return !this.locked&&!!this.baseline?.revisionGuid&&!!this.savedProgram&&!this.dirty&&this.canPreview;}
 ngOnChanges(c:SimpleChanges){
  if(c['preview']||c['inputs']){this.reset();this.resetStorage();this.open=false;this.datasetGuid=null;}
  else if(c['disabled']&&this.disabled)this.invalidate();
 }
 ngOnDestroy(){this.reset();this.resetStorage();}
 private invalidate(){this.epoch++;this.request?.unsubscribe();this.request=undefined;this.result=null;this.resultMode=null;this.busy=false;this.error='';}
 private reset(){this.invalidate();this.quick=null;this.advancedCells.clear();this.catalog=null;this.definitions=[];this.bindings=[];this.confirmDelete=false;this.notice='';}
 private resetStorage(){this.baseline=null;this.uncertain=false;this.confirmDelete=false;this.notice='';}
 private restoreSelected(){this.advancedCells.clear();const p=this.savedProgram;this.definitions=p?structuredClone(p.definitions):[];this.bindings=p?structuredClone(p.bindings):[];this.confirmDelete=false;}
 toggle(){if(this.disabled||this.busy)return;this.reset();this.resetStorage();this.open=!this.open;this.datasetGuid=null;this.scope='row';if(this.open&&this.guided)this.reloadSaved();}
 chooseDataset(id:unknown){if(!this.canSwitch||typeof id!=='string'||id===this.datasetGuid||!this.datasets.some(d=>d.datasetGuid===id))return;
  this.reset();this.datasetGuid=id;this.loadCatalog();}
 chooseScope(value:unknown){if(!this.canSwitch||(value!=='row'&&value!=='dataset')||value===this.scope)return;
  this.reset();this.scope=value;if(this.dataset)this.loadCatalog();}
 loadCatalog(){
  if(this.locked||!this.dataset||this.definitions.length)return;
  this.invalidate();this.catalog=null;this.busy=true;const epoch=this.epoch,dataset=this.dataset,report=this.preview.guid,scope=this.scope;
  const fields=dataset.columns.map(c=>({ordinal:c.ordinal,sqlType:c.sqlType,maxLength:c.maxLength,precision:c.precision,scale:c.scale,nullable:c.nullable}));
  this.request=this.api.expressionCatalog(report,dataset.datasetGuid,scope,this.inputs).subscribe({
   next:v=>{if(epoch!==this.epoch)return;try{this.catalog=verifiedExpressionCatalog(v,report,dataset.datasetGuid,scope,fields);this.restoreSelected();}catch{this.error='کاتالوگ فرمول معتبر نیست.';}},
   error:()=>{if(epoch===this.epoch){this.error='دریافت کاتالوگ فرمول ناموفق بود.';this.busy=false;}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 get quickFields(){return this.catalog?commonFormulaFields(this.catalog,this.dataset?.label??''):[];}
 get quickKinds(){return this.catalog?commonFormulaKinds(this.catalog):[];}
 get canAddQuick(){return !this.locked&&!this.quick&&!!this.catalog&&this.quickKinds.length>0&&this.definitions.length<this.catalog.maxDefinitions;}
 get canApplyQuick(){return !this.locked&&!!this.quick&&!!this.catalog&&!!this.quick.label.trim()&&this.quick.label.trim().length<=256&&
  validCommonFormula(this.catalog,this.quick.draft);}
 quickDraft(d:ExpressionDefinition){return this.catalog?readCommonFormula(this.catalog,d,this.bindings):null;}
 quickSummary(draft:CommonFormulaDraft){
  const fields=this.quickFields;
  return (formulaKinds.find(k=>k.value===draft.formula.kind)?.label??'محاسبه')+' · '+(fields.find(f=>f.guid===draft.primary)?.name??'')+' / '+(fields.find(f=>f.guid===draft.formula.otherFieldGuid)?.name??'');
 }
 showAdvanced(d:ExpressionDefinition){if(!this.locked&&!this.quick&&this.definitions.includes(d))this.advancedCells.add(d.cellGuid);}
 showSimple(d:ExpressionDefinition){if(!this.locked&&!this.quick&&this.quickDraft(d))this.advancedCells.delete(d.cellGuid);}
 openQuick(d?:ExpressionDefinition){
  if(this.locked||this.quick||!this.catalog)return;
  if(d){
   if(!this.definitions.includes(d))return;
   const draft=this.quickDraft(d);if(!draft)return;
   this.quick={cellGuid:d.cellGuid,label:d.label,draft};return;
  }
  if(!this.canAddQuick)return;
  const kind=this.quickKinds[0],field=this.quickFields.find(f=>f.fieldType===(kind==='concat'?'text':'number'));
  this.quick={cellGuid:null,label:'',draft:{primary:field?.guid??'',formula:{kind,otherFieldGuid:null,conditions:[],...(kind==='concat'?{separator:' '}: {})}}};
 }
 cancelQuick(){if(!this.busy)this.quick=null;}
 applyQuick(){
  if(!this.canApplyQuick||!this.quick||!this.catalog)return;
  const q=this.quick,original=this.definitions.find(d=>d.cellGuid===q.cellGuid);
  if(q.cellGuid&&!original||!original&&this.definitions.length>=this.catalog.maxDefinitions)return;
  const next=compileCommonFormula(this.catalog,q.draft,this.bindings,newGuid);
  const size=(n:LayoutExpression):number=>1+slots.reduce((total,s)=>total+(n[s]?size(n[s]!):0),0);
  if(this.definitions.reduce((total,d)=>total+(d===original?0:size(d.expression)),0)+size(next.expression)>this.catalog.maxNodes)return;
  this.invalidate();
  if(original){original.label=q.label.trim();original.valueType=next.valueType;original.expression=next.expression;}
  else this.definitions.push({cellGuid:newGuid(),label:q.label.trim(),valueType:next.valueType,expression:next.expression});
  this.bindings=next.bindings;if(original)this.advancedCells.delete(original.cellGuid);this.quick=null;
 }
 addDefinition(){if(this.quick||this.locked||!this.catalog||this.definitions.length>=this.catalog.maxDefinitions)return;
  this.invalidate();const cellGuid=newGuid();this.advancedCells.add(cellGuid);this.definitions.push({cellGuid,label:'فرمول '+(this.definitions.length+1),valueType:'number',expression:literal('number')});}
 removeDefinition(d:ExpressionDefinition){
  if(this.quick||this.locked||!this.definitions.includes(d))return;this.invalidate();this.definitions=this.definitions.filter(x=>x!==d);this.advancedCells.delete(d.cellGuid);this.clearFormatsUsing(d.cellGuid);
 }
 clear(){if(this.quick||this.locked)return;this.invalidate();this.definitions=[];this.bindings=[];this.advancedCells.clear();}
 setLabel(d:ExpressionDefinition,v:string){if(this.locked||!this.definitions.includes(d))return;this.invalidate();d.label=v;}
 setType(d:ExpressionDefinition,v:unknown){
  if(this.locked||!this.definitions.includes(d)||!types.includes(v as ExpressionType)||v===d.valueType)return;
  this.invalidate();if(v!=='boolean')this.clearFormatsUsing(d.cellGuid);d.valueType=v as ExpressionType;d.expression=literal(d.valueType);
 }
 functionOptions(t:ExpressionType):FunctionOption[]{
  const result:FunctionOption[]=[];
  for(const f of this.catalog?.functions??[]){
   const generic=f.operands.includes('T')||f.resultType==='T';
   for(const g of generic?types:[t]){
    if((f.resultType==='T'?g:f.resultType)!==t)continue;
    const operands=f.operands.map(x=>x==='T'?g:x);
    result.push({value:f.kind+(generic?':'+g:''),kind:f.kind,operands,label:(names[f.kind]??f.kind)+(generic?' — '+names[g]:'')});
   }
  }
  return result;
 }
 nodeType(node:LayoutExpression,d:ExpressionDefinition):ExpressionType|null{
  if(node.kind==='literal')return node.literalType??null;
  if(node.kind==='reference')return node.referenceGuid?this.references(d).find(r=>this.referenceGuid(r)===node.referenceGuid)?.type??null:null;
  const childTypes=slots.map(s=>node[s]?this.nodeType(node[s]!,d):null);
  for(const t of types)if(this.functionOptions(t).some(f=>f.kind===node.kind&&f.operands.every((v,i)=>childTypes[i]===v)))return t;
  return null;
 }
 functionFor(node:LayoutExpression,d:ExpressionDefinition,t:ExpressionType):FunctionOption|undefined{
  const options=this.functionOptions(t).filter(f=>f.kind===node.kind);
  const childTypes=slots.map(s=>node[s]?this.nodeType(node[s]!,d):null);
  return options.find(f=>f.operands.every((v,i)=>childTypes[i]===v))??options.find(f=>f.operands.every((v,i)=>childTypes[i]===null||childTypes[i]===v))??options[0];
 }
 kindValue(node:LayoutExpression,d:ExpressionDefinition,t:ExpressionType){return node.kind==='literal'||node.kind==='reference'?node.kind:this.functionFor(node,d,t)?.value??node.kind;}
 kindOptions(t:ExpressionType,depth:number):Option[]{
  return [{value:'literal',label:names['literal']},{value:'reference',label:names['reference']},...(depth<(this.catalog?.maxDepth??12)?this.functionOptions(t):[])];
 }
 references(d:ExpressionDefinition):ReferenceOption[]{
  const result:ReferenceOption[]=[];const c=this.catalog;
  if(!c)return result;
  const add=(label:string,type:ExpressionType,binding:Omit<ExpressionBinding,'symbolGuid'>)=>result.push({value:bindingKey(binding),label,type,binding});
  for(const f of c.fields){
   if(c.scope==='row'&&f.valueType)add('فیلد: '+f.label,f.valueType,{sourceKind:'field',field:f.field});
   for(const op of f.aggregates)add(names[op]+' — '+f.label,'number',{sourceKind:'aggregate',field:f.field,operation:op});
  }
  for(const p of c.parameters)add('پارامتر: '+p.label,p.valueType,{sourceKind:'parameter',parameterId:p.parameterId});
  for(const op of c.datasetAggregates)add(names[op],'number',{sourceKind:'aggregate',operation:op});
  for(const cell of this.definitions.slice(0,this.definitions.indexOf(d)))result.push({value:'cell:'+cell.cellGuid,label:'فرمول: '+cell.label,type:cell.valueType,cellGuid:cell.cellGuid});
  return result;
 }
 referenceOptions(d:ExpressionDefinition,t:ExpressionType){return this.references(d).filter(r=>r.type===t);}
 private referenceGuid(r:ReferenceOption){return r.cellGuid??this.bindings.find(b=>bindingKey(b)===r.value)?.symbolGuid;}
 referenceValue(node:LayoutExpression,d:ExpressionDefinition){return node.referenceGuid?this.references(d).find(r=>this.referenceGuid(r)===node.referenceGuid)?.value??null:null;}
 private replace(d:ExpressionDefinition,target:LayoutExpression,replacement:LayoutExpression){
  if(this.locked||!this.definitions.includes(d))return false;
  let found=false;
  const visit=(node:LayoutExpression):LayoutExpression=>{
   if(node===target){found=true;return replacement;}
   const copy={...node};for(const slot of slots)if(node[slot])copy[slot]=visit(node[slot]!);return copy;
  };
  const expression=visit(d.expression);
  const size=(n:LayoutExpression):number=>1+slots.reduce((sum,s)=>sum+(n[s]?size(n[s]!):0),0);
  const total=this.definitions.reduce((sum,x)=>sum+size(x===d?expression:x.expression),0);
  if(!found||total>(this.catalog?.maxNodes??512))return false;
  this.invalidate();d.expression=expression;return true;
 }
 changeKind(d:ExpressionDefinition,node:LayoutExpression,t:ExpressionType,value:unknown,depth:number){
  if(this.locked||value===this.kindValue(node,d,t))return;
  if(value==='literal'){this.replace(d,node,literal(t));return;}
  if(value==='reference'){this.replace(d,node,{kind:'reference'});return;}
  const f=this.functionOptions(t).find(x=>x.value===value);
  if(!f||depth>=(this.catalog?.maxDepth??12))return;
  const next:LayoutExpression={kind:f.kind};f.operands.forEach((v,i)=>next[slots[i]]=literal(v));this.replace(d,node,next);
 }
 changeReference(d:ExpressionDefinition,node:LayoutExpression,t:ExpressionType,value:unknown){
  if(this.locked||node.kind!=='reference')return;
  const r=this.referenceOptions(d,t).find(x=>x.value===value);if(!r)return;
  let id=this.referenceGuid(r);
  const binding=!id&&r.binding?{...structuredClone(r.binding),symbolGuid:newGuid()}:undefined;
  id=id??binding?.symbolGuid;if(!id)return;
  if(this.replace(d,node,{kind:'reference',referenceGuid:id})&&binding)this.bindings.push(binding);
 }
 changeLiteral(d:ExpressionDefinition,node:LayoutExpression,v:string|null){
  if(this.locked||node.kind!=='literal'||(v!==null&&(typeof v!=='string'||v.length>(this.catalog?.maxTextLength??4096))))return;
  this.replace(d,node,{kind:'literal',literalType:node.literalType,literal:v});
 }
 get program():ExpressionProgram{
  if(!this.catalog||!this.datasetGuid||!this.definitions.length)throw Error('Missing expression');
  const used=new Set<string>();let count=0;
  const visit=(n:LayoutExpression,depth:number)=>{
   if(depth>this.catalog!.maxDepth||++count>this.catalog!.maxNodes)throw Error('Invalid size');
   if(n.kind==='reference'){if(!n.referenceGuid)throw Error('Missing reference');used.add(n.referenceGuid);}
   if(n.kind==='literal'&&n.literal!=null){
    if(n.literalType==='number'&&!/^-?[0-9]+(?:\.[0-9]{1,8})?$/.test(n.literal))throw Error('Invalid decimal');
    if(n.literalType==='boolean'&&!['true','false'].includes(n.literal))throw Error('Invalid boolean');
   }
   for(const s of slots)if(n[s])visit(n[s]!,depth+1);
  };
  for(const d of this.definitions){if(!d.label.trim()||d.label.trim().length>256||this.nodeType(d.expression,d)!==d.valueType)throw Error('Invalid definition');visit(d.expression,1);}
  verifiedExpressionFormats(this.definitions);
  const bindings=this.bindings.filter(b=>used.has(b.symbolGuid));
  if(bindings.length>this.catalog.maxSymbols)throw Error('Too many symbols');
  return structuredClone({contractVersion:1,datasetGuid:this.datasetGuid,scope:this.scope,bindings,definitions:this.definitions});
 }
 get canPreview(){if(this.quick||this.locked)return false;try{void this.program;return true;}catch{return false;}}
 generate(){
  if(!this.canPreview)return;
  const program=this.program,report=this.preview.guid,inputs=structuredClone(this.inputs);
  this.invalidate();this.busy=true;const epoch=this.epoch;
  this.request=this.api.expressionValidate(report,program,inputs).pipe(switchMap(v=>{
   const canonical=verifiedExpressionValidation(v,report,program);
   return this.api.expressionPreview(report,canonical.program,inputs);
  })).subscribe({
   next:v=>{if(epoch!==this.epoch)return;try{this.result=verifiedExpressionPreview(v,report,program);this.resultMode='draft';}catch{this.error='پاسخ پیش‌نمایش فرمول معتبر نیست.';}},
   error:()=>{if(epoch===this.epoch){this.busy=false;this.error='اعتبارسنجی یا پیش‌نمایش فرمول ناموفق بود.';}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }

 reloadSaved(){
  if(!this.canReload)return;
  this.invalidate();this.busy=true;this.uncertain=true;this.confirmDelete=false;this.notice='';
  const epoch=this.epoch,report=this.preview,inputs=structuredClone(this.inputs);
  let loaded=false;
  const subscription=new Subscription();this.request=subscription;
  subscription.add(this.api.layoutOpen(report.guid,inputs).subscribe({
   next:v=>{
    if(epoch!==this.epoch)return;
    try{
     this.baseline=readExpressionBaseline(report,v);
     this.layoutRevision.emit(this.baseline.revisionGuid);
     this.definitions=[];this.bindings=[];this.catalog=null;
     if(!this.datasetGuid){const first=this.baseline.programs[0];this.datasetGuid=first?.datasetGuid??this.datasets[0]?.datasetGuid??null;this.scope=first?.scope??'row';}
     this.uncertain=false;loaded=true;this.notice='نسخه ذخیره‌شده بازخوانی شد.';
    }catch{this.layoutRevision.emit(null);this.error='ساختار نسخه ذخیره‌شده معتبر نیست.';}
   },
   error:()=>{if(epoch===this.epoch){this.busy=false;this.layoutRevision.emit(null);this.error='بازخوانی طرح ناموفق بود.';}},
   complete:()=>{if(epoch!==this.epoch)return;this.busy=false;if(loaded&&this.datasetGuid)this.loadCatalog();}
  }));
 }
 discardDraft(){if(this.quick||this.locked||!this.baseline||!this.catalog)return;this.invalidate();this.restoreSelected();this.notice='تغییرات محلی کنار گذاشته شد.';}
 save(){
  if(!this.canSave)return;
  const program=this.program,report=this.preview.guid,inputs=structuredClone(this.inputs),revision=this.baseline!.revisionGuid;
  const others=this.baseline!.programs.filter(p=>p.datasetGuid!==program.datasetGuid||p.scope!==program.scope);
  this.invalidate();this.busy=true;this.confirmDelete=false;this.notice='';
  const epoch=this.epoch;
  this.request=this.api.expressionValidate(report,program,inputs).pipe(switchMap(v=>{
   const canonical=verifiedExpressionValidation(v,report,program).program;
   const next=[...structuredClone(others),canonical];
   // Once the write is dispatched, any ambiguous response requires a fresh read.
   this.uncertain=true;this.layoutRevision.emit(null);
   return this.api.expressionSave(report,revision,next,inputs).pipe(map(state=>({state,next})));
  })).subscribe({
   next:v=>{if(epoch===this.epoch)this.acceptSave(v.state,v.next,revision);},
   error:()=>{if(epoch===this.epoch){this.busy=false;this.error=this.uncertain?'ذخیره تأیید نشد؛ نسخه را مجدداً دریافت کنید.':'اعتبارسنجی فرمول ناموفق بود.';}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 deleteSaved(){
  if(!this.canDelete||!this.confirmDelete)return;
  const revision=this.baseline!.revisionGuid,report=this.preview.guid,inputs=structuredClone(this.inputs);
  const next=structuredClone(this.baseline!.programs.filter(p=>p.datasetGuid!==this.datasetGuid||p.scope!==this.scope));
  this.invalidate();this.busy=true;this.uncertain=true;this.confirmDelete=false;this.notice='';
  const epoch=this.epoch;
  this.layoutRevision.emit(null);
  this.request=this.api.expressionSave(report,revision,next,inputs).subscribe({
   next:v=>{if(epoch===this.epoch)this.acceptSave(v,next,revision);},
   error:()=>{if(epoch===this.epoch){this.busy=false;this.error='حذف تأیید نشد؛ نسخه را مجدداً دریافت کنید.';}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 private acceptSave(state:IndependentLayoutState,expected:ExpressionProgram[],previous:string|null){
  try{
   const next=readExpressionBaseline(this.preview,state);
   if(!next.revisionGuid||next.revisionGuid===previous||!sameExpressionPrograms(next.programs,expected))throw Error('Invalid save response');
   this.baseline=next;this.restoreSelected();this.uncertain=false;this.notice='نسخه جدید طرح تأیید شد.';
  }catch{this.error='پاسخ ذخیره معتبر نیست؛ نسخه را مجدداً دریافت کنید.';this.uncertain=true;}
 }
 executeSaved(){
  if(!this.canExecuteSaved)return;
  const p=structuredClone(this.savedProgram!),revision=this.baseline!.revisionGuid!,report=this.preview.guid;
  this.invalidate();this.busy=true;const epoch=this.epoch;
  this.request=this.api.savedExpressionPreview(report,revision,p.datasetGuid,p.scope,structuredClone(this.inputs)).subscribe({
   next:v=>{if(epoch!==this.epoch)return;try{this.result=verifiedSavedExpression(v,report,revision,p);this.resultMode='saved';}catch{this.layoutRevision.emit(null);this.error='پاسخ اجرای نسخه ذخیره‌شده معتبر نیست.';}},
   error:()=>{if(epoch===this.epoch){this.busy=false;this.layoutRevision.emit(null);this.error='اجرای نسخه ذخیره‌شده ناموفق بود؛ نسخه را بررسی کنید.';}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 display(row:{cellGuid:string;value:string|null}[],id:string){const value=row.find(c=>c.cellGuid===id)?.value;return value===null?'NULL':value===''?'متن خالی':value??'—';}
}
