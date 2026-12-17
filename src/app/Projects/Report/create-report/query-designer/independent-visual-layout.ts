import type {IndependentReportPreview} from './independent-report.service';
import type {IndependentLayoutState,IndependentTableDesign} from './independent-layout';
import {freezeLayoutState} from './independent-layout';
import {freezePrintSettings,IndependentPrintSettings} from './independent-print-settings';

export type VisualBlockKind='text'|'table'|'divider'|'spacer'|'pageBreak'|'signature';
export type VisualAlignment='start'|'center'|'end';
export type VisualTextStyle='title'|'body';
export interface VisualBlock{
 blockGuid:string;kind:VisualBlockKind;datasetGuid:string|null;text:string|null;
 textStyle:VisualTextStyle|null;alignment:VisualAlignment|null;heightMm:number|null;
}
export interface VisualLayout{contractVersion:1;blocks:VisualBlock[]}
export interface VisualState{
 revisionGuid:string|null;visual:VisualLayout|null;tables:IndependentTableDesign[];print:IndependentPrintSettings|null;
}
export const visualLabels:Record<VisualBlockKind,string>={text:'متن',table:'جدول',divider:'خط جداکننده',spacer:'فاصله',pageBreak:'شکست صفحه',signature:'محل امضا'};
const invalid=()=>new Error('چیدمان بصری معتبر نیست.');
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
function id(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}

export function freezeVisual(preview:IndependentReportPreview,value:VisualLayout|null|undefined):VisualLayout|null{
 if(value==null)return null;
 if(value.contractVersion!==1||!Array.isArray(value.blocks)||value.blocks.length<1||value.blocks.length>64)throw invalid();
 const ids=new Set<string>();let total=0;
 const blocks=value.blocks.map(b=>{
  if(!b||!guid(b.blockGuid)||ids.has(b.blockGuid.toLowerCase()))throw invalid();
  const blockGuid=b.blockGuid.toLowerCase(),datasetGuid=b.datasetGuid??null;
  ids.add(blockGuid);
  let text:string|null=null;
  const textStyle=b.textStyle??null,alignment=b.alignment??null,heightMm=b.heightMm??null;
  if(b.kind==='text'||b.kind==='signature'){
   if(datasetGuid!==null||heightMm!==null||typeof b.text!=='string'||b.text.length>2000||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(b.text)||
    (textStyle!=='title'&&textStyle!=='body')||(alignment!=='start'&&alignment!=='center'&&alignment!=='end')||
    (b.kind==='signature'&&textStyle!=='body'))throw invalid();
   text=b.text.trim().replace(/\r\n?/g,'\n');
   total+=text.length;if(!text.length||total>24000)throw invalid();
  }else if(b.kind==='table'){
   if(!guid(datasetGuid)||!preview.datasets.some(d=>d.datasetGuid.toLowerCase()===datasetGuid.toLowerCase())||
    b.text!=null||textStyle!==null||alignment!==null||heightMm!==null)throw invalid();
  }else if(b.kind==='spacer'){
   if(datasetGuid!==null||b.text!=null||textStyle!==null||alignment!==null||heightMm===null||!Number.isInteger(heightMm)||heightMm<4||heightMm>120)throw invalid();
  }else if(b.kind==='divider'||b.kind==='pageBreak'){
   if(datasetGuid!==null||b.text!=null||textStyle!==null||alignment!==null||heightMm!==null)throw invalid();
  }else throw invalid();
  return {blockGuid,kind:b.kind,datasetGuid:datasetGuid?.toLowerCase()??null,text,textStyle,alignment,heightMm};
 });
 return {contractVersion:1,blocks};
}
export function readVisualState(preview:IndependentReportPreview,state:IndependentLayoutState):VisualState{
 const base=freezeLayoutState(preview,state);
 return {revisionGuid:base.revisionGuid,visual:freezeVisual(preview,state.document?.visualLayout),
  tables:base.document?.tables??[],print:freezePrintSettings(state.document?.printSettings)};
}
export const sameVisual=(a:VisualLayout|null,b:VisualLayout|null)=>JSON.stringify(a)===JSON.stringify(b);
export function createVisualBlock(kind:VisualBlockKind,datasetGuid:string|null=null):VisualBlock{
 const base:VisualBlock={blockGuid:id(),kind,datasetGuid:null,text:null,textStyle:null,alignment:null,heightMm:null};
 switch(kind){
  case 'text':return {...base,text:'متن گزارش',textStyle:'body',alignment:'start'};
  case 'signature':return {...base,text:'نام و امضا',textStyle:'body',alignment:'end'};
  case 'table':return {...base,datasetGuid};
  case 'spacer':return {...base,heightMm:12};
  default:return base;
 }
}
export function quickVisual(preview:IndependentReportPreview):VisualLayout{
 const title={...createVisualBlock('text'),text:preview.name,textStyle:'title' as const,alignment:'center' as const};
 return freezeVisual(preview,{contractVersion:1,blocks:[title,...preview.datasets.map(d=>createVisualBlock('table',d.datasetGuid))]})!;
}
export function copyVisualBlock(block:VisualBlock):VisualBlock{return {...block,blockGuid:id()};}
