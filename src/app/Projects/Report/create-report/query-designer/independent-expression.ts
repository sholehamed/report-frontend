import type {IndependentLayoutState} from './independent-layout';
import type {IndependentReportPreview} from './independent-report.service';
import type {TableLayoutField} from './report-table-layout';

export type ExpressionScope='row'|'dataset';
export type ExpressionType='number'|'text'|'boolean';
export type ExpressionAggregate='countRows'|'count'|'sum'|'avg'|'min'|'max';
export type ExpressionSource='field'|'parameter'|'aggregate';
export type ExpressionKind='reference'|'literal'|'add'|'subtract'|'multiply'|'divide'|'lt'|'lte'|'gt'|'gte'|'equal'|'notEqual'|'and'|'or'|'not'|'if'|'coalesce'|'upper'|'lower'|'trim'|'length'|'concat'|'contains'|'replace'|'substring'|'toText'|'formatNumber'|'formatPercent';
export interface LayoutExpression {
 kind:ExpressionKind;referenceGuid?:string|null;literalType?:ExpressionType|null;literal?:string|null;
 left?:LayoutExpression|null;right?:LayoutExpression|null;else?:LayoutExpression|null;
}
export type ExpressionTone='positive'|'warning'|'negative'|'emphasis';
export interface ExpressionConditionalFormat {conditionCellGuid:string;tone:ExpressionTone;wholeRow:boolean}
export interface ExpressionDefinition {cellGuid:string;label:string;valueType:ExpressionType;expression:LayoutExpression;conditionalFormat?:ExpressionConditionalFormat|null}
export interface ExpressionBinding {symbolGuid:string;sourceKind:ExpressionSource;field?:TableLayoutField|null;parameterId?:string|null;operation?:ExpressionAggregate|null}
export interface ExpressionProgram {contractVersion:1;datasetGuid:string;scope:ExpressionScope;bindings:ExpressionBinding[];definitions:ExpressionDefinition[]}
export interface ExpressionBindingInfo {symbolGuid:string;sourceKind:ExpressionSource;valueType:ExpressionType;label:string}
export interface ExpressionFieldOption {field:TableLayoutField;label:string;valueType:ExpressionType|null;aggregates:ExpressionAggregate[]}
export interface ExpressionParameterOption {parameterId:string;label:string;valueType:ExpressionType}
export interface ExpressionFunctionOption {kind:ExpressionKind;operands:(ExpressionType|'T')[];resultType:ExpressionType|'T'}
export interface ExpressionCatalog {reportGuid:string;datasetGuid:string;scope:ExpressionScope;fields:ExpressionFieldOption[];parameters:ExpressionParameterOption[];datasetAggregates:ExpressionAggregate[];functions:ExpressionFunctionOption[];maxSymbols:number;maxDefinitions:number;maxNodes:number;maxDepth:number;maxTextLength:number}
export interface ExpressionValidation {reportGuid:string;program:ExpressionProgram;symbols:ExpressionBindingInfo[];requiresComplete:boolean}
export interface ExpressionValue {cellGuid:string;valueType:ExpressionType;value:string|null}
export interface ExpressionPreview {reportGuid:string;datasetGuid:string;scope:ExpressionScope;complete:boolean;rowsRead:number;hasMore:boolean;symbols:ExpressionBindingInfo[];rows:ExpressionValue[][];values:ExpressionValue[]}
export interface SavedExpressionPreview {reportGuid:string;revisionGuid:string;result:ExpressionPreview}

const invalid=()=>new Error('ساختار پاسخ فرمول گزارش معتبر نیست.');
export const expressionGuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const types=['number','text','boolean'];
const sameField=(a:TableLayoutField,b:TableLayoutField)=>!!a&&!!b&&a.ordinal===b.ordinal&&a.sqlType===b.sqlType&&a.maxLength===b.maxLength&&a.precision===b.precision&&a.scale===b.scale&&a.nullable===b.nullable;
const label=(v:unknown)=>typeof v==='string'&&!!v.trim()&&v.length<=4096;
const operations=['count','sum','avg','min','max'];
const functionKinds=new Set<string>(['add','subtract','multiply','divide','lt','lte','gt','gte','equal','notEqual','and','or','not','if','coalesce','upper','lower','trim','length','concat','contains','replace','substring','toText','formatNumber','formatPercent']);

export function verifiedExpressionCatalog(value:ExpressionCatalog,reportGuid:string,datasetGuid:string,scope:ExpressionScope,fields:TableLayoutField[]):ExpressionCatalog{
 if(!value||value.reportGuid!==reportGuid||value.datasetGuid!==datasetGuid||value.scope!==scope||
 !Array.isArray(value.fields)||value.fields.length!==fields.length||fields.length>64||
 !Array.isArray(value.parameters)||value.parameters.length>256||!Array.isArray(value.functions)||value.functions.length>64||
 !Array.isArray(value.datasetAggregates)||value.datasetAggregates.length!==1||value.datasetAggregates[0]!=='countRows'||
 value.maxSymbols!==256||value.maxDefinitions!==64||value.maxNodes!==512||value.maxDepth!==12||value.maxTextLength!==4096)throw invalid();
 const ids=new Set<string>(),kinds=new Set<string>();
 value.fields.forEach((f,i)=>{
  if(!f||!sameField(f.field,fields[i])||!label(f.label)||!(f.valueType===null||types.includes(f.valueType))||
   (scope==='dataset'&&f.valueType!==null)||!Array.isArray(f.aggregates)||!f.aggregates.includes('count')||
   f.aggregates.some(a=>!operations.includes(a))||new Set(f.aggregates).size!==f.aggregates.length)throw invalid();
 });
 for(const p of value.parameters){
  if(!p||!expressionGuid(p.parameterId)||ids.has(p.parameterId)||!label(p.label)||!types.includes(p.valueType))throw invalid();
  ids.add(p.parameterId);
 }
 for(const f of value.functions){
  if(!f||!functionKinds.has(f.kind)||kinds.has(f.kind)||!Array.isArray(f.operands)||
   f.operands.length<1||f.operands.length>3||![...types,'T'].includes(f.resultType)||f.operands.some(t=>![...types,'T'].includes(t)))throw invalid();
  kinds.add(f.kind);
 }
 return structuredClone(value);
}
function verifySymbols(symbols:ExpressionBindingInfo[],program:ExpressionProgram){
 if(!Array.isArray(symbols)||symbols.length!==program.bindings.length)throw invalid();
 const ids=new Set<string>();
 for(const symbol of symbols){
  const binding=program.bindings.find(b=>b.symbolGuid===symbol?.symbolGuid);
  if(!binding||ids.has(symbol.symbolGuid)||symbol.sourceKind!==binding.sourceKind||!types.includes(symbol.valueType)||
   !label(symbol.label)||(binding.sourceKind==='aggregate'&&symbol.valueType!=='number'))throw invalid();
  ids.add(symbol.symbolGuid);
 }
}
// Cells may arrive in evaluation order. Only display verified values in definition order.
export type ExpressionColumn=Pick<ExpressionDefinition,'cellGuid'|'label'|'valueType'|'conditionalFormat'>;
export const expressionTones:ExpressionTone[]=['positive','warning','negative','emphasis'];

// Validate all references together, including forward references; never accept arbitrary CSS.
export function verifiedExpressionFormats(columns:ExpressionColumn[]):ExpressionColumn[]{
 let rowRules=0;
 return columns.map(({cellGuid,label,valueType,conditionalFormat:f})=>{
  const result:ExpressionColumn={cellGuid,label,valueType};
  if(f!=null){
   if(!expressionGuid(f.conditionCellGuid)||!expressionTones.includes(f.tone)||typeof f.wholeRow!=='boolean'||
    !columns.some(c=>c.cellGuid===f.conditionCellGuid&&c.valueType==='boolean')||(f.wholeRow&&++rowRules>1))throw invalid();
   result.conditionalFormat={conditionCellGuid:f.conditionCellGuid,tone:f.tone,wholeRow:f.wholeRow};
  }
  return result;
 });
}
export function expressionFormatTone(row:ExpressionValue[],column:ExpressionColumn|undefined,wholeRow=false):ExpressionTone|null{
 const f=column?.conditionalFormat;
 return f&&f.wholeRow===wholeRow&&row.some(c=>c.cellGuid===f.conditionCellGuid&&c.valueType==='boolean'&&c.value==='true')?f.tone:null;
}
export function expressionRowTone(row:ExpressionValue[],columns:ExpressionColumn[]):ExpressionTone|null{
 return expressionFormatTone(row,columns.find(c=>c.conditionalFormat?.wholeRow),true);
}
function formatKey(column:ExpressionColumn){const f=column.conditionalFormat;return f?JSON.stringify([f.conditionCellGuid,f.tone,f.wholeRow]):null;}
export function orderedExpressionCells(cells:ExpressionValue[],columns:ExpressionColumn[]):ExpressionValue[]{
 if(!Array.isArray(cells)||cells.length!==columns.length)throw invalid();
 const byId=new Map(cells.map(cell=>[cell.cellGuid,cell] as const));
 if(byId.size!==columns.length)throw invalid();
 return columns.map(({cellGuid,valueType})=>{
  const c=byId.get(cellGuid);byId.delete(cellGuid);
  if(!c||c.valueType!==valueType||
   !(c.value===null||typeof c.value==='string'&&c.value.length<=4096)||
   (valueType==='boolean'&&c.value!==null&&!['true','false'].includes(c.value))||
   (valueType==='number'&&c.value!==null&&(c.value.length>128||! /^-?[0-9]+(?:\.[0-9]{1,6})?$/.test(c.value))))throw invalid();
  return {cellGuid,valueType,value:c.value};
 });
}

export function verifiedExpressionPreview(value:ExpressionPreview,reportGuid:string,program:ExpressionProgram):ExpressionPreview{
 if(!value||value.reportGuid!==reportGuid||value.datasetGuid!==program.datasetGuid||value.scope!==program.scope||
 typeof value.complete!=='boolean'||typeof value.hasMore!=='boolean'||!Number.isInteger(value.rowsRead)||value.rowsRead<0||value.rowsRead>10000||
 (!value.complete&&value.rowsRead>100)||(program.bindings.some(b=>b.sourceKind==='aggregate')&&!value.complete)||
 (value.complete&&value.hasMore!==(value.rowsRead>100))||(!value.complete&&!value.hasMore)||
 !Array.isArray(value.rows)||!Array.isArray(value.values))throw invalid();
 verifySymbols(value.symbols,program);
 const verifyCells=(cells:ExpressionValue[])=>orderedExpressionCells(cells,program.definitions);
 if(program.scope==='row'){
  if(value.values.length!==0||value.rows.length!==Math.min(value.rowsRead,100))throw invalid();
  value.rows.forEach(verifyCells);
 }else{
  if(value.rows.length!==0)throw invalid();
  verifyCells(value.values);
 }
 return structuredClone(value);
}
export function verifiedSavedExpression(value:SavedExpressionPreview,reportGuid:string,revisionGuid:string,program:ExpressionProgram):ExpressionPreview{
 if(!value||value.reportGuid!==reportGuid||value.revisionGuid!==revisionGuid)throw invalid();
 return verifiedExpressionPreview(value.result,reportGuid,program);
}


// The server may trim labels and return cells in dependency order. Compare semantic
// fields independently of order and optional null serialization, without evaluating.
function canonicalNode(node:LayoutExpression,depth=1,budget={count:0}):unknown{
 if(!node||depth>12||++budget.count>512)throw invalid();
 if(node.kind==='reference'){
  if(!expressionGuid(node.referenceGuid)||node.literalType!=null||node.literal!=null||node.left!=null||node.right!=null||node.else!=null)throw invalid();
  return {kind:node.kind,referenceGuid:node.referenceGuid};
 }
 if(node.kind==='literal'){
  if(!node.literalType||!types.includes(node.literalType)||node.referenceGuid!=null||node.left!=null||node.right!=null||node.else!=null||
   !(node.literal==null||typeof node.literal==='string'&&node.literal.length<=4096))throw invalid();
  return {kind:node.kind,literalType:node.literalType,literal:node.literal??null};
 }
 if(!functionKinds.has(node.kind)||node.referenceGuid!=null||node.literalType!=null||node.literal!=null)throw invalid();
 const arity=['not','upper','lower','trim','length','toText'].includes(node.kind)?1:['if','replace','substring'].includes(node.kind)?3:2;
 if(!node.left||(arity===1?node.right!=null:!node.right)||(arity===3?!node.else:node.else!=null))throw invalid();
 return {kind:node.kind,left:canonicalNode(node.left,depth+1,budget),
  ...(arity>=2?{right:canonicalNode(node.right!,depth+1,budget)}:{}),
  ...(arity===3?{else:canonicalNode(node.else!,depth+1,budget)}:{})};
}
function bindingKey(b:ExpressionBinding){
 if(!b||!expressionGuid(b.symbolGuid)||!['field','parameter','aggregate'].includes(b.sourceKind))throw invalid();
 const f=b.field;
 return JSON.stringify({symbolGuid:b.symbolGuid,sourceKind:b.sourceKind,
  field:f?{ordinal:f.ordinal,sqlType:f.sqlType,maxLength:f.maxLength,precision:f.precision,scale:f.scale,nullable:f.nullable}:null,
  parameterId:b.parameterId??null,operation:b.operation??null});
}
export function verifiedExpressionValidation(value:ExpressionValidation,reportGuid:string,requested:ExpressionProgram):ExpressionValidation{
 const p=value?.program;
 if(!p||value.reportGuid!==reportGuid||p.contractVersion!==1||p.datasetGuid!==requested.datasetGuid||p.scope!==requested.scope||
  !Array.isArray(p.bindings)||p.bindings.length!==requested.bindings.length||p.bindings.length>256||
  !Array.isArray(p.definitions)||p.definitions.length!==requested.definitions.length||p.definitions.length<1||p.definitions.length>64||
  value.requiresComplete!==requested.bindings.some(b=>b.sourceKind==='aggregate'))throw invalid();
 verifySymbols(value.symbols,requested);
 verifiedExpressionFormats(p.definitions);verifiedExpressionFormats(requested.definitions);
 const expectedBindings=new Set(requested.bindings.map(bindingKey));
 for(const b of p.bindings)if(!expectedBindings.delete(bindingKey(b)))throw invalid();
 if(expectedBindings.size)throw invalid();
 const expected=new Map(requested.definitions.map(d=>[d.cellGuid,d]));
 const actualBudget={count:0},expectedBudget={count:0};
 for(const d of p.definitions){
  const original=expected.get(d?.cellGuid);
  if(!original||!expressionGuid(d.cellGuid)||!types.includes(d.valueType)||d.valueType!==original.valueType||
   d.label!==original.label.trim()||formatKey(d)!==formatKey(original)||JSON.stringify(canonicalNode(d.expression,1,actualBudget))!==JSON.stringify(canonicalNode(original.expression,1,expectedBudget)))throw invalid();
  expected.delete(d.cellGuid);
 }
 if(expected.size)throw invalid();
 return structuredClone(value);
}


export interface ExpressionBaseline {revisionGuid:string|null;programs:ExpressionProgram[]}
export function sameExpressionPrograms(a:ExpressionProgram[],b:ExpressionProgram[]):boolean{
 try{
  const key=(programs:ExpressionProgram[])=>programs.map(p=>JSON.stringify({
   datasetGuid:p.datasetGuid,scope:p.scope,contractVersion:p.contractVersion,
   bindings:p.bindings.map(bindingKey).sort(),
   definitions:p.definitions.map(d=>JSON.stringify({cellGuid:d.cellGuid,label:d.label.trim(),valueType:d.valueType,conditionalFormat:formatKey(d),expression:canonicalNode(d.expression)})).sort()
  })).sort();
  return JSON.stringify(key(a))===JSON.stringify(key(b));
 }catch{return false;}
}

// Verify the whole expression section before any CAS write. Other layout
// sections remain server-owned; never reconstruct or submit them here.
export function readExpressionBaseline(preview:IndependentReportPreview,state:IndependentLayoutState):ExpressionBaseline{
 if(!state||state.reportGuid!==preview.guid)throw invalid();
 if(state.revisionGuid===null&&state.document===null)return {revisionGuid:null,programs:[]};
 if(!expressionGuid(state.revisionGuid)||!state.document||state.document.contractVersion!==1||!Array.isArray(state.document.tables))throw invalid();
 const programs=state.document.expressions??[];
 if(!Array.isArray(programs)||programs.length>2*preview.datasets.length||programs.length>16)throw invalid();
 const scopes=new Set<string>(),allCells=new Set<string>();
 for(const p of programs){
  if(!p||p.contractVersion!==1||!expressionGuid(p.datasetGuid)||!['row','dataset'].includes(p.scope)||
   !Array.isArray(p.bindings)||p.bindings.length>256||!Array.isArray(p.definitions)||!p.definitions.length||p.definitions.length>64)throw invalid();
  const dataset=preview.datasets.find(d=>d.datasetGuid===p.datasetGuid),scope=p.datasetGuid+':'+p.scope;
  if(!dataset||scopes.has(scope))throw invalid();scopes.add(scope);
  const known=new Set<string>(),keys=new Set<string>(),used=new Set<string>();
  for(const b of p.bindings){
   bindingKey(b);
   const k=JSON.stringify([b.sourceKind,b.field?.ordinal??null,b.parameterId??null,b.operation??null]);
   if(known.has(b.symbolGuid)||keys.has(k))throw invalid();
   if(b.field&&!dataset.columns.some(c=>sameField(c,b.field!)))throw invalid();
   if(b.sourceKind==='field'&&(p.scope!=='row'||!b.field||b.parameterId!=null||b.operation!=null))throw invalid();
   if(b.sourceKind==='parameter'&&(!expressionGuid(b.parameterId)||b.field!=null||b.operation!=null))throw invalid();
   if(b.sourceKind==='aggregate'&&(b.parameterId!=null||!b.operation||
    (b.operation==='countRows'?b.field!=null:!b.field||!operations.includes(b.operation))))throw invalid();
   known.add(b.symbolGuid);keys.add(k);
  }
  const budget={count:0};
  const visit=(n:LayoutExpression)=>{
   if(n.kind==='reference'){if(!n.referenceGuid||!known.has(n.referenceGuid))throw invalid();used.add(n.referenceGuid);}
   for(const child of [n.left,n.right,n.else])if(child)visit(child);
  };
  for(const d of p.definitions){
   if(!d||!expressionGuid(d.cellGuid)||known.has(d.cellGuid)||allCells.has(d.cellGuid)||!types.includes(d.valueType)||
    typeof d.label!=='string'||!d.label.trim()||d.label.length>256)throw invalid();
   canonicalNode(d.expression,1,budget);visit(d.expression);
   known.add(d.cellGuid);allCells.add(d.cellGuid);
   if(allCells.size>256)throw invalid();
  }
  verifiedExpressionFormats(p.definitions);
  // Existing server programs may contain unused bindings. Preserve them on
  // other scopes; the draft editor prunes its own unused bindings.
 }
 return {revisionGuid:state.revisionGuid,programs:structuredClone(programs)};
}
