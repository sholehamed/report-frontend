import type {TableLayoutField} from './report-table-layout';
import type {IndependentLayoutDocument,IndependentLayoutState} from './independent-layout';

// Wire contract for RPT-38f. The server alone validates types, binding scope,
// references, limits and exact arithmetic. Numeric values remain strings.
export type ExpressionScope='row'|'dataset';
export type ExpressionValueType='number'|'text'|'boolean';
export type ExpressionAggregate='count'|'sum'|'avg'|'min'|'max'|'countRows';
export type ExpressionSourceKind='field'|'parameter'|'aggregate';
export type ExpressionFunctionKind='add'|'subtract'|'multiply'|'divide'|'lt'|'lte'|'gt'|'gte'|
 'equal'|'notEqual'|'and'|'or'|'not'|'if'|'coalesce'|'upper'|'lower'|'trim'|'length'|
 'concat'|'contains'|'replace'|'substring'|'toText'|'formatNumber'|'formatPercent';
export interface LayoutExpression{
 kind:'reference'|'literal'|ExpressionFunctionKind;
 referenceGuid?:string|null;literalType?:ExpressionValueType|null;literal?:string|null;
 left?:LayoutExpression|null;right?:LayoutExpression|null;else?:LayoutExpression|null;
}
export interface ExpressionDefinition{cellGuid:string;label:string;valueType:ExpressionValueType;expression:LayoutExpression}
export interface ExpressionBinding{
 symbolGuid:string;sourceKind:ExpressionSourceKind;field?:TableLayoutField|null;
 parameterId?:string|null;operation?:ExpressionAggregate|null;
}
export interface ExpressionProgram{
 contractVersion:1;datasetGuid:string;scope:ExpressionScope;
 bindings:ExpressionBinding[];definitions:ExpressionDefinition[];
}
export interface ExpressionFieldOption{field:TableLayoutField;label:string;valueType:ExpressionValueType|null;aggregates:ExpressionAggregate[]}
export interface ExpressionParameterOption{parameterId:string;label:string;valueType:ExpressionValueType}
export interface ExpressionFunctionOption{kind:ExpressionFunctionKind;operands:(ExpressionValueType|'T')[];resultType:ExpressionValueType|'T'}
export interface ExpressionCatalog{
 reportGuid:string;datasetGuid:string;scope:ExpressionScope;fields:ExpressionFieldOption[];
 parameters:ExpressionParameterOption[];datasetAggregates:ExpressionAggregate[];functions:ExpressionFunctionOption[];
 maxSymbols:number;maxDefinitions:number;maxNodes:number;maxDepth:number;maxTextLength:number;
}
export interface ExpressionBindingInfo{symbolGuid:string;sourceKind:ExpressionSourceKind;valueType:ExpressionValueType;label:string}
export interface ExpressionValidation{reportGuid:string;program:ExpressionProgram;symbols:ExpressionBindingInfo[];requiresComplete:boolean}
export interface ExpressionValue{cellGuid:string;valueType:ExpressionValueType;value:string|null}
export interface ExpressionPreview{
 reportGuid:string;datasetGuid:string;scope:ExpressionScope;complete:boolean;rowsRead:number;hasMore:boolean;
 symbols:ExpressionBindingInfo[];rows:ExpressionValue[][];values:ExpressionValue[];
}
export interface SavedExpressionPreview{reportGuid:string;revisionGuid:string;result:ExpressionPreview}
export interface ExpressionLayoutDocument extends IndependentLayoutDocument{expressions?:ExpressionProgram[]|null}
export interface ExpressionLayoutState extends IndependentLayoutState{document:ExpressionLayoutDocument|null}
