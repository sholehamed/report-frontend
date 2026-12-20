import {type PrintFontReference,validFontReference} from '../query-designer/independent-print-settings';
import {type ReportPrintPlacement,validPrintPlacement} from './report-print-placement';
import {type ReportExcelTemplate,validExcelTemplate} from './report-excel-template';
export type PrintAlignment='left'|'center'|'right';
export interface ReportPrintLayout {titleAlignment:PrintAlignment;headerAlignment:PrintAlignment;footerAlignment:PrintAlignment;logoAlignment:PrintAlignment;titleSize:number;bodySize:number;titleColor:string;logoPng?:string|null}
export const defaultPrintLayout=():ReportPrintLayout=>({titleAlignment:'right',headerAlignment:'right',footerAlignment:'right',logoAlignment:'left',titleSize:23,bodySize:16,titleColor:'#153d40',logoPng:null});
export type ChartPlacement='none'|'before'|'after';
export interface ReportPrintTemplate {
 paper:'auto'|'A4'|'A3'|'A2';orientation:'portrait'|'landscape';marginMm:number;
 title:string;headerText:string;footerText:string;headerColor:string;showSummary:boolean;showPageNumbers:boolean;layout?:ReportPrintLayout|null;chartPlacement?:ChartPlacement|null;font?:PrintFontReference|null;elementPlacement?:ReportPrintPlacement|null;excel?:ReportExcelTemplate|null;
}
export const defaultPrintTemplate=():ReportPrintTemplate=>({paper:'auto',orientation:'landscape',marginMm:9,title:'',headerText:'',footerText:'',headerColor:'#176e69',showSummary:true,showPageNumbers:true});
const MAX_LOGO_BYTES=65536;
const PNG_PREFIX='data:image/png;base64,';
export function validPrintLogo(value:string|null|undefined):boolean{
 if(value==null)return true;
 if(typeof value!=='string'||!value.startsWith(PNG_PREFIX)||value.length>PNG_PREFIX.length+Math.ceil(MAX_LOGO_BYTES/3)*4)return false;
 try{
  const encoded=value.slice(PNG_PREFIX.length),bytes=atob(encoded);
  if(bytes.length<33||bytes.length>MAX_LOGO_BYTES||btoa(bytes)!==encoded)return false;
  if(![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((v,i)=>bytes.charCodeAt(i)===v))return false;
  const read=(i:number)=>bytes.charCodeAt(i)*16777216+bytes.charCodeAt(i+1)*65536+bytes.charCodeAt(i+2)*256+bytes.charCodeAt(i+3);
  const w=read(16),h=read(20);
  if(w<=0||w>384||h<=0||h>192)return false;
  let offset=8,hasData=false;
  while(offset+12<=bytes.length){
   const length=read(offset),kind=bytes.slice(offset+4,offset+8),end=offset+12+length;
   if(end>bytes.length)return false;
   if(kind==='IDAT'&&length>0)hasData=true;
   if(kind==='IEND')return length===0&&hasData&&end===bytes.length;
   offset=end;
  }
  return false;
 }catch{return false;}
}
export function validPrintLayout(layout:ReportPrintLayout):boolean{
 const align=['left','center','right'];
 return !!layout&&[layout.titleAlignment,layout.headerAlignment,layout.footerAlignment,layout.logoAlignment].every(a=>align.includes(a))&&
   Number.isInteger(layout.titleSize)&&layout.titleSize>=18&&layout.titleSize<=32&&Number.isInteger(layout.bodySize)&&layout.bodySize>=12&&layout.bodySize<=20&&
   /^#[a-f0-9]{6}$/i.test(layout.titleColor)&&validPrintLogo(layout.logoPng);
}
// Decode a bounded local raster file and re-encode it as a small, static, same-origin data URL.
// Do not preserve original metadata or accept arbitrary image URLs.
export async function normalizePrintLogo(file:File):Promise<string>{
 if(!['image/png','image/jpeg'].includes(file.type)||file.size>2*1024*1024||!file.size)throw new Error('Invalid image');
 const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
 const png=bytes.length===8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 const jpg=bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(file.type==='image/png'?!png:!jpg)throw new Error('Invalid image');
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width>4096||bitmap.height>4096)throw new Error('Invalid image');
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,384/bitmap.width,192/bitmap.height);
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  for(let attempt=0;attempt<6;attempt++){
   const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Invalid image');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const url=canvas.toDataURL('image/png');
   if(validPrintLogo(url))return url;
   canvas.width=Math.max(1,Math.floor(canvas.width*.7));canvas.height=Math.max(1,Math.floor(canvas.height*.7));
  }
  throw new Error('Invalid image');
 }finally{bitmap.close();}
}
export function validPrintTemplate(t:ReportPrintTemplate):boolean{
 const validText=(v:string,max:number)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(v);
 return !!t&&['auto','A4','A3','A2'].includes(t.paper)&&['portrait','landscape'].includes(t.orientation)&&
  (t.paper!=='auto'||t.orientation==='landscape')&&Number.isInteger(t.marginMm)&&t.marginMm>=6&&t.marginMm<=20&&
  validText(t.title,160)&&validText(t.headerText,160)&&validText(t.footerText,120)&&/^#[a-f0-9]{6}$/i.test(t.headerColor)&&
  typeof t.showSummary==='boolean'&&typeof t.showPageNumbers==='boolean'&&(t.layout==null||validPrintLayout(t.layout))&&(t.chartPlacement==null||['none','before','after'].includes(t.chartPlacement))&&(t.font==null||validFontReference(t.font))&&(t.elementPlacement==null||validPrintPlacement(t.elementPlacement))&&(t.excel==null||validExcelTemplate(t.excel));
}
export function printHeaderInk(color:string):string {
 const channels=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
 const luminance=channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
 return luminance>0.179?'#000000':'#ffffff';
}
export function printPaper(t:ReportPrintTemplate|null|undefined,needed:number,pivot:boolean){
 const size=t&&t.paper!=='auto'?t.paper:pivot&&needed>1684?'A2':pivot&&needed>1190?'A3':'A4';
 const paper=size==='A2'?{w:2380,h:1684,ptW:1683.78,ptH:1190.55}:size==='A3'?{w:1684,h:1190,ptW:1190.55,ptH:841.89}:{w:1190,h:842,ptW:841.89,ptH:595.28};
 return t?.orientation==='portrait'?{w:paper.h,h:paper.w,ptW:paper.ptH,ptH:paper.ptW}:paper;
}
