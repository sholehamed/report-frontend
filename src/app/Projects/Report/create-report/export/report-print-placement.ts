export type PrintBlockKind='title'|'header'|'summary'|'logo'|'footer'|'pageNumber';
export type PrintBand='header'|'footer';
export interface ReportPrintBlock {kind:PrintBlockKind;x:number;y:number;width:number;height:number}
export interface ReportPrintPlacement {headerHeightMm:number;footerHeightMm:number;blocks:ReportPrintBlock[]}
export const printBlockKinds:PrintBlockKind[]=['title','header','summary','logo','footer','pageNumber'];
export const printBlockLabels:Record<PrintBlockKind,string>={title:'عنوان',header:'متن سربرگ',summary:'خلاصه / بخش ستون‌ها',logo:'لوگو',footer:'متن پابرگ',pageNumber:'شماره صفحه'};
export const printBand=(kind:PrintBlockKind):PrintBand=>kind==='footer'||kind==='pageNumber'?'footer':'header';
export function defaultPrintPlacement():ReportPrintPlacement{
 return {headerHeightMm:45,footerHeightMm:18,blocks:[
  {kind:'logo',x:0,y:0,width:22,height:100},{kind:'title',x:24,y:0,width:76,height:40},
  {kind:'header',x:24,y:42,width:76,height:28},{kind:'summary',x:24,y:72,width:76,height:28},
  {kind:'footer',x:0,y:0,width:70,height:100},{kind:'pageNumber',x:72,y:0,width:28,height:100}
 ]};
}
const inside=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
export function placementConflicts(value:ReportPrintPlacement):Set<PrintBlockKind>{
 const conflicts=new Set<PrintBlockKind>();
 for(let i=0;i<value.blocks.length;i++)for(let j=i+1;j<value.blocks.length;j++){
  const a=value.blocks[i],b=value.blocks[j];
  if(printBand(a.kind)===printBand(b.kind)&&a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height){
   conflicts.add(a.kind);conflicts.add(b.kind);
  }
 }
 return conflicts;
}
export function validPrintPlacement(value:ReportPrintPlacement):boolean{
 return !!value&&inside(value.headerHeightMm,35,70)&&inside(value.footerHeightMm,12,35)&&Array.isArray(value.blocks)&&
  value.blocks.length===printBlockKinds.length&&value.blocks.every(b=>!!b&&printBlockKinds.includes(b.kind)&&inside(b.x,0,100)&&inside(b.y,0,100)&&
    inside(b.width,8,100)&&inside(b.height,10,100)&&b.x+b.width<=100&&b.y+b.height<=100)&&
  new Set(value.blocks.map(b=>b.kind)).size===printBlockKinds.length&&placementConflicts(value).size===0;
}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(n)));
export function updatePrintBlock(value:ReportPrintPlacement,kind:PrintBlockKind,change:Partial<Omit<ReportPrintBlock,'kind'>>):ReportPrintPlacement{
 return {...value,blocks:value.blocks.map(block=>{
  if(block.kind!==kind)return block;
  const n=(v:number|undefined,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
  const x=clamp(n(change.x,block.x),0,100-(change.x!==undefined?block.width:8)),y=clamp(n(change.y,block.y),0,100-(change.y!==undefined?block.height:10));
  return {kind,x,y,width:clamp(n(change.width,block.width),8,100-x),height:clamp(n(change.height,block.height),10,100-y)};
 })};
}
export function printBlockRect(block:ReportPrintBlock,width:number,height:number,left=0,top=0){
 return {x:left+width*block.x/100,y:top+height*block.y/100,width:width*block.width/100,height:height*block.height/100};
}
