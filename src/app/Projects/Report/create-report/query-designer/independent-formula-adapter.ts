import {validFormula,type FormulaKind,type ReportFormula,type SourceField} from '../output-design/output-design.service';
import type {ExpressionBinding,ExpressionCatalog,ExpressionDefinition,ExpressionType,LayoutExpression} from './independent-expression';

const rowKinds:readonly FormulaKind[]=['concat','add','subtract','multiply','divide'];
export interface CommonFormulaDraft {primary:string;formula:ReportFormula}
const typeFor=(kind:FormulaKind):ExpressionType=>kind==='concat'?'text':'number';
const sameField=(a:ExpressionBinding['field'],b:ExpressionBinding['field'])=>!!a&&!!b&&
 a.ordinal===b.ordinal&&a.sqlType===b.sqlType&&a.maxLength===b.maxLength&&a.precision===b.precision&&a.scale===b.scale&&a.nullable===b.nullable;
export function commonFormulaFields(catalog:ExpressionCatalog,sourceName:string):SourceField[]{
 return catalog.fields.filter(f=>catalog.scope==='row'?f.valueType==='number'||f.valueType==='text':f.aggregates.includes('sum')).map(f=>({
  guid:String(f.field.ordinal),reportTableGuid:catalog.datasetGuid,sourceName,name:f.label,fieldType:catalog.scope==='dataset'?'number':f.valueType!
 }));
}
export function commonFormulaKinds(catalog:ExpressionCatalog):FormulaKind[]{
 const supports=(kind:string,t:ExpressionType)=>catalog.functions.some(f=>f.kind===kind&&f.resultType===t&&
  f.operands.length===2&&f.operands.every(o=>o===t));
 if(catalog.scope==='dataset'){
  if(!catalog.fields.some(f=>f.aggregates.includes('sum'))||!supports('divide','number'))return [];
  return supports('multiply','number')?['ratio','percentRatio']:['ratio'];
 }
 return rowKinds.filter(kind=>catalog.fields.some(f=>f.valueType===typeFor(kind))&&supports(kind,typeFor(kind)));
}
export function validCommonFormula(catalog:ExpressionCatalog,draft:CommonFormulaDraft):boolean{
 const f=draft.formula,fields=commonFormulaFields(catalog,'');
 return commonFormulaKinds(catalog).includes(f.kind)&&!f.primaryTransformations?.length&&!f.otherTransformations?.length&&
  validFormula(f,fields.find(x=>x.guid===draft.primary),fields);
}
// Only supported field-to-field and sum-ratio formulas are translated. No SQL, client-side evaluation or new persisted format.
export function compileCommonFormula(catalog:ExpressionCatalog,draft:CommonFormulaDraft,existing:ExpressionBinding[],newGuid:()=>string){
 if(!validCommonFormula(catalog,draft))throw Error('Invalid common formula');
 const bindings=[...existing],aggregate=catalog.scope==='dataset';
 const ref=(id:string):LayoutExpression=>{
  const field=catalog.fields.find(f=>String(f.field.ordinal)===id)!.field;
  let binding=bindings.find(b=>b.sourceKind===(aggregate?'aggregate':'field')&&(!aggregate||b.operation==='sum')&&sameField(b.field,field));
  if(!binding){binding={symbolGuid:newGuid(),sourceKind:aggregate?'aggregate':'field',field:structuredClone(field),...(aggregate?{operation:'sum' as const}:{})};bindings.push(binding);}
  return {kind:'reference',referenceGuid:binding.symbolGuid};
 };
 const f=draft.formula,left=ref(draft.primary),right=ref(f.otherFieldGuid!);
 let expression:LayoutExpression;
 if(f.kind==='concat'){
  const separator=f.separator??' ';
  expression={kind:'concat',left:separator===''?left:{kind:'concat',left,right:{kind:'literal',literalType:'text',literal:separator}},right};
 }else if(f.kind==='ratio'||f.kind==='percentRatio'){
  const ratio:LayoutExpression={kind:'divide',left,right};
  expression=f.kind==='ratio'?ratio:{kind:'multiply',left:ratio,right:{kind:'literal',literalType:'number',literal:'100'}};
 }else expression={kind:f.kind as 'add'|'subtract'|'multiply'|'divide',left,right};
 return {valueType:typeFor(f.kind),expression,bindings};
}
// Re-open simple saved formulas in the same editor; never flatten a more complex AST.
export function readCommonFormula(catalog:ExpressionCatalog,d:ExpressionDefinition,bindings:ExpressionBinding[]):CommonFormulaDraft|null{
 let node=d.expression,kind=node.kind as FormulaKind;
 if(catalog.scope==='dataset'){
  if(node.kind==='multiply'&&node.left?.kind==='divide'&&node.right?.kind==='literal'&&node.right.literalType==='number'&&node.right.literal==='100'){
   kind='percentRatio';node=node.left;
  }else if(node.kind==='divide')kind='ratio';
 }
 if(!commonFormulaKinds(catalog).includes(kind)||d.valueType!==typeFor(kind))return null;
 const fieldId=(n:LayoutExpression|null|undefined)=>{
  if(n?.kind!=='reference')return null;
  const binding=bindings.find(b=>b.symbolGuid===n.referenceGuid&&(catalog.scope==='row'?b.sourceKind==='field':b.sourceKind==='aggregate'&&b.operation==='sum'));
  const field=catalog.fields.find(f=>sameField(f.field,binding?.field));
  return field?String(field.field.ordinal):null;
 };
 let left=node.left,separator='';
 if(kind==='concat'&&left?.kind==='concat'){
  const literal=left.right;
  if(literal?.kind!=='literal'||literal.literalType!=='text'||typeof literal.literal!=='string')return null;
  separator=literal.literal;left=left.left;
 }
 const primary=fieldId(left),other=fieldId(node.right);
 if(primary===null||other===null)return null;
 const draft:CommonFormulaDraft={primary,formula:{kind,otherFieldGuid:other,conditions:[],...(kind==='concat'?{separator}:{})}};
 return validCommonFormula(catalog,draft)?draft:null;
}
