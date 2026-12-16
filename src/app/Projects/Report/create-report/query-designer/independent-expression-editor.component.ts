import {Component,Input,OnChanges,OnDestroy,SimpleChanges} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputTextModule} from 'primeng/inputtext';
import {Subscription,switchMap} from 'rxjs';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';
import {IndependentReportService,IndependentReportPreview} from './independent-report.service';
import type {ParameterInput} from './parameter-profile.service';
import {ExpressionBinding,ExpressionCatalog,ExpressionDefinition,ExpressionKind,ExpressionPreview,ExpressionProgram,ExpressionScope,ExpressionType,LayoutExpression,verifiedExpressionCatalog,verifiedExpressionPreview,verifiedExpressionValidation} from './independent-expression';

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
 imports:[FormsModule,NgTemplateOutlet,PanelModule,ButtonModule,InputTextModule,DropdownComponent],
 templateUrl:'./independent-expression-editor.component.html',
 styles:[`
 .editor,.definition,.node{display:grid;gap:.65rem;min-width:0}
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
 open=false;datasetGuid:string|null=null;scope:ExpressionScope='row';
 catalog:ExpressionCatalog|null=null;definitions:ExpressionDefinition[]=[];bindings:ExpressionBinding[]=[];
 result:ExpressionPreview|null=null;busy=false;error='';
 readonly scopes=[{value:'row',label:'هر ردیف'},{value:'dataset',label:'کل مجموعه داده'}];
 readonly valueTypes=types.map(value=>({value,label:names[value]}));
 readonly booleanOptions=[{value:'true',label:'درست'},{value:'false',label:'نادرست'}];
 readonly operandSlots=slots;
 private request?:Subscription;private epoch=0;
 constructor(private api:IndependentReportService){}
 get datasets(){return this.preview?.datasets??[];}
 get dataset(){return this.datasets.find(d=>d.datasetGuid===this.datasetGuid);}
 get locked(){return this.disabled||this.busy;}
 ngOnChanges(c:SimpleChanges){
  if(c['preview']||c['inputs']){this.reset();this.open=false;this.datasetGuid=null;}
  else if(c['disabled']&&this.disabled)this.invalidate();
 }
 ngOnDestroy(){this.reset();}
 private invalidate(){this.epoch++;this.request?.unsubscribe();this.request=undefined;this.result=null;this.busy=false;this.error='';}
 private reset(){this.invalidate();this.catalog=null;this.definitions=[];this.bindings=[];}
 toggle(){if(this.disabled)return;this.reset();this.open=!this.open;this.datasetGuid=null;this.scope='row';}
 chooseDataset(id:unknown){if(this.locked||this.definitions.length||typeof id!=='string'||!this.datasets.some(d=>d.datasetGuid===id))return;
  this.reset();this.datasetGuid=id;this.loadCatalog();}
 chooseScope(value:unknown){if(this.locked||this.definitions.length||(value!=='row'&&value!=='dataset')||value===this.scope)return;
  this.reset();this.scope=value;if(this.dataset)this.loadCatalog();}
 loadCatalog(){
  if(this.locked||!this.dataset||this.definitions.length)return;
  this.invalidate();this.catalog=null;this.busy=true;const epoch=this.epoch,dataset=this.dataset,report=this.preview.guid,scope=this.scope;
  const fields=dataset.columns.map(c=>({ordinal:c.ordinal,sqlType:c.sqlType,maxLength:c.maxLength,precision:c.precision,scale:c.scale,nullable:c.nullable}));
  this.request=this.api.expressionCatalog(report,dataset.datasetGuid,scope,this.inputs).subscribe({
   next:v=>{if(epoch!==this.epoch)return;try{this.catalog=verifiedExpressionCatalog(v,report,dataset.datasetGuid,scope,fields);}catch{this.error='کاتالوگ فرمول معتبر نیست.';}},
   error:()=>{if(epoch===this.epoch){this.error='دریافت کاتالوگ فرمول ناموفق بود.';this.busy=false;}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 addDefinition(){if(this.locked||!this.catalog||this.definitions.length>=this.catalog.maxDefinitions)return;
  this.invalidate();this.definitions.push({cellGuid:newGuid(),label:'فرمول '+(this.definitions.length+1),valueType:'number',expression:literal('number')});}
 removeDefinition(d:ExpressionDefinition){
  if(this.locked||!this.definitions.includes(d))return;this.invalidate();this.definitions=this.definitions.filter(x=>x!==d);
 }
 clear(){if(this.locked)return;this.invalidate();this.definitions=[];this.bindings=[];}
 setLabel(d:ExpressionDefinition,v:string){if(this.locked||!this.definitions.includes(d))return;this.invalidate();d.label=v;}
 setType(d:ExpressionDefinition,v:unknown){
  if(this.locked||!this.definitions.includes(d)||!types.includes(v as ExpressionType)||v===d.valueType)return;
  this.invalidate();d.valueType=v as ExpressionType;d.expression=literal(d.valueType);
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
  const bindings=this.bindings.filter(b=>used.has(b.symbolGuid));
  if(bindings.length>this.catalog.maxSymbols)throw Error('Too many symbols');
  return structuredClone({contractVersion:1,datasetGuid:this.datasetGuid,scope:this.scope,bindings,definitions:this.definitions});
 }
 get canPreview(){if(this.locked)return false;try{void this.program;return true;}catch{return false;}}
 generate(){
  if(!this.canPreview)return;
  const program=this.program,report=this.preview.guid,inputs=structuredClone(this.inputs);
  this.invalidate();this.busy=true;const epoch=this.epoch;
  this.request=this.api.expressionValidate(report,program,inputs).pipe(switchMap(v=>{
   const canonical=verifiedExpressionValidation(v,report,program);
   return this.api.expressionPreview(report,canonical.program,inputs);
  })).subscribe({
   next:v=>{if(epoch!==this.epoch)return;try{this.result=verifiedExpressionPreview(v,report,program);}catch{this.error='پاسخ پیش‌نمایش فرمول معتبر نیست.';}},
   error:()=>{if(epoch===this.epoch){this.busy=false;this.error='اعتبارسنجی یا پیش‌نمایش فرمول ناموفق بود.';}},
   complete:()=>{if(epoch===this.epoch)this.busy=false;}
  });
 }
 display(row:{cellGuid:string;value:string|null}[],id:string){const value=row.find(c=>c.cellGuid===id)?.value;return value===null?'NULL':value===''?'متن خالی':value??'—';}
}
