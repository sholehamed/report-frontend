export type PivotFormulaKind='measure'|'constant'|'add'|'subtract'|'multiply'|'divide';
export interface PivotFormula{kind:PivotFormulaKind;measureGuid?:string|null;constant?:string|null;left?:PivotFormula|null;right?:PivotFormula|null}
export const formulaKinds:{value:PivotFormulaKind;label:string}[]=[
 {value:'measure',label:'مقدار محاسباتی'},{value:'constant',label:'عدد ثابت'},
 {value:'add',label:'جمع (+)'},{value:'subtract',label:'تفریق (−)'},
 {value:'multiply',label:'ضرب (×)'},{value:'divide',label:'تقسیم (÷)'}];
export const formulaBinary=(kind:PivotFormulaKind)=>['add','subtract','multiply','divide'].includes(kind);
export function newFormula(kind:PivotFormulaKind):PivotFormula{
 if(kind==='measure')return {kind,measureGuid:null};
 if(kind==='constant')return {kind,constant:'1'};
 return {kind,left:{kind:'measure',measureGuid:null},right:{kind:'measure',measureGuid:null}};
}
const invalid=()=>new Error('فرمول محاسباتی معتبر نیست.');
export function freezeFormula(node:PivotFormula|null|undefined,baseIds:ReadonlySet<string>):PivotFormula{
 let count=0;
 function visit(n:PivotFormula|null|undefined,depth:number):PivotFormula{
  if(!n||depth>8||++count>32)throw invalid();
  if(n.kind==='measure'){
   if(typeof n.measureGuid!=='string'||!baseIds.has(n.measureGuid)||n.constant!=null||n.left!=null||n.right!=null)throw invalid();
   return {kind:n.kind,measureGuid:n.measureGuid};
  }
  if(n.kind==='constant'){
   const v=n.constant;
   if(typeof v!=='string'||v.trim()!==v||! /^-?[0-9]+(?:\.[0-9]{1,8})?$/.test(v)||v.replace(/[-.]/g,'').length>28||
    n.measureGuid!=null||n.left!=null||n.right!=null)throw invalid();
   return {kind:n.kind,constant:v};
  }
  if(!formulaBinary(n.kind)||n.measureGuid!=null||n.constant!=null)throw invalid();
  return {kind:n.kind,left:visit(n.left,depth+1),right:visit(n.right,depth+1)};
 }
 return visit(node,1);
}
export function formulaSize(n:PivotFormula|null|undefined):number{return n?1+formulaSize(n.left)+formulaSize(n.right):0;}
export function formulaLabel(n:PivotFormula|null|undefined,label:(id:string)=>string):string{
 if(!n)return '؟';
 if(n.kind==='measure')return n.measureGuid?label(n.measureGuid)||'مقدار نامعتبر':'؟';
 if(n.kind==='constant')return n.constant||'؟';
 const symbol={add:'+',subtract:'−',multiply:'×',divide:'÷'}[n.kind];
 return '('+formulaLabel(n.left,label)+' '+symbol+' '+formulaLabel(n.right,label)+')';
}
