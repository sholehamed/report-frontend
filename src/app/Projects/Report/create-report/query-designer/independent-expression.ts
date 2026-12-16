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
export interface ExpressionDefinition {cellGuid:string;label:string;valueType:ExpressionType;expression:LayoutExpression}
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
  if(!f||!label(f.kind)||f.kind==='reference'||f.kind==='literal'||kinds.has(f.kind)||!Array.isArray(f.operands)||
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
export function verifiedExpressionPreview(value:ExpressionPreview,reportGuid:string,program:ExpressionProgram):ExpressionPreview{
 if(!value||value.reportGuid!==reportGuid||value.datasetGuid!==program.datasetGuid||value.scope!==program.scope||
 typeof value.complete!=='boolean'||typeof value.hasMore!=='boolean'||!Number.isInteger(value.rowsRead)||value.rowsRead<0||value.rowsRead>10000||
 (!value.complete&&value.rowsRead>100)||(program.bindings.some(b=>b.sourceKind==='aggregate')&&!value.complete)||
 (value.complete&&value.hasMore!==(value.rowsRead>100))||(!value.complete&&!value.hasMore)||
 !Array.isArray(value.rows)||!Array.isArray(value.values))throw invalid();
 verifySymbols(value.symbols,program);
 const verifyCells=(cells:ExpressionValue[])=>{
  if(!Array.isArray(cells)||cells.length!==program.definitions.length)throw invalid();
  const ids=new Set<string>();
  for(const c of cells){
   const d=program.definitions.find(x=>x.cellGuid===c?.cellGuid);
   if(!d||ids.has(c.cellGuid)||c.valueType!==d.valueType||
    !(c.value===null||typeof c.value==='string'&&c.value.length<=4096)||
    (c.valueType==='boolean'&&c.value!==null&&!['true','false'].includes(c.value))||
    (c.valueType==='number'&&c.value!==null&&(c.value.length>128||! /^-?[0-9]+(?:\.[0-9]{1,6})?$/.test(c.value))))throw invalid();
   ids.add(c.cellGuid);
  }
 };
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
