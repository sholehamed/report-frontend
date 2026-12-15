export interface PrintFontReference{familyId:string;versionId:string}
export interface PrintMargins{topMm:number;rightMm:number;bottomMm:number;leftMm:number}
export type PrintPaper='A3'|'A4'|'A5'|'Letter'|'Legal'|'custom';
export type PrintOrientation='portrait'|'landscape';
export interface IndependentPrintSettings{
 contractVersion:1;font:PrintFontReference|null;paper:PrintPaper;orientation:PrintOrientation;
 margins:PrintMargins;bodySizePt:number;titleSizePt:number;headerSizePt:number;footerSizePt:number;
 customWidthMm:number|null;customHeightMm:number|null;
}
export interface PrintFontDescriptor{
 reference:PrintFontReference;displayName:string;builtIn:boolean;hasBold:boolean;regularSha256:string;boldSha256:string;
}
export interface PrintFontCatalog{fonts:PrintFontDescriptor[]}
export interface PrintFontPreview{
 reference:PrintFontReference;regularFormat:string;regularBase64:string;hasBold:boolean;
 boldFormat:string|null;boldBase64:string|null;
}
export interface PrintPdfPreview{reportGuid:string;revisionGuid:string|null;pdfBase64:string;sampleOnly:boolean}
export const defaultPrintSettings=():IndependentPrintSettings=>({
 contractVersion:1,font:null,paper:'A4',orientation:'landscape',margins:{topMm:10,rightMm:10,bottomMm:10,leftMm:10},
 bodySizePt:10,titleSizePt:15,headerSizePt:10,footerSizePt:10,customWidthMm:null,customHeightMm:null
});
export const fontKey=(r:PrintFontReference|null)=>r?r.familyId+':'+r.versionId:'default';
export const validFontReference=(r:PrintFontReference|null|undefined):r is PrintFontReference=>
 !!r&&typeof r.familyId==='string'&&/^[a-z0-9-]{1,64}$/.test(r.familyId)&&typeof r.versionId==='string'&&/^[0-9a-f]{64}$/.test(r.versionId);
const sizes:Record<string,[number,number]>={A3:[297,420],A4:[210,297],A5:[148,210],Letter:[215.9,279.4],Legal:[215.9,355.6]};
const range=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
export function freezePrintSettings(s:IndependentPrintSettings|null|undefined):IndependentPrintSettings|null{
 if(s==null)return null;
 const bad=()=>new Error('تنظیمات چاپ معتبر نیست.');
 if(s.contractVersion!==1||!s.margins||!['portrait','landscape'].includes(s.orientation)||
    (s.font!==null&&!validFontReference(s.font))||
    ![s.bodySizePt,s.titleSizePt,s.headerSizePt,s.footerSizePt].every(v=>range(v,6,72))||
    ![s.margins.topMm,s.margins.rightMm,s.margins.bottomMm,s.margins.leftMm].every(v=>range(v,0,100)))throw bad();
 let width:number,height:number;
 if(s.paper==='custom'){
  if(!range(s.customWidthMm,50,1000)||!range(s.customHeightMm,50,1000))throw bad();
  width=s.customWidthMm;height=s.customHeightMm;
 }else{
  if(!Object.prototype.hasOwnProperty.call(sizes,s.paper)||s.customWidthMm!=null||s.customHeightMm!=null)throw bad();
  [width,height]=sizes[s.paper];
 }
 if((s.orientation==='portrait'&&width>height)||(s.orientation==='landscape'&&width<height))[width,height]=[height,width];
 if(width-s.margins.leftMm-s.margins.rightMm<25||height-s.margins.topMm-s.margins.bottomMm<25)throw bad();
 return {contractVersion:1,font:s.font?{familyId:s.font.familyId,versionId:s.font.versionId}:null,
  paper:s.paper,orientation:s.orientation,margins:{topMm:s.margins.topMm,rightMm:s.margins.rightMm,bottomMm:s.margins.bottomMm,leftMm:s.margins.leftMm},
  bodySizePt:s.bodySizePt,titleSizePt:s.titleSizePt,headerSizePt:s.headerSizePt,footerSizePt:s.footerSizePt,
  customWidthMm:s.customWidthMm??null,customHeightMm:s.customHeightMm??null};
}
export const samePrintSettings=(a:IndependentPrintSettings|null,b:IndependentPrintSettings|null)=>
 JSON.stringify(freezePrintSettings(a))===JSON.stringify(freezePrintSettings(b));

export function decodePrintBytes(value:string,maxChars:number):Uint8Array{
 if(typeof value!=='string'||!value.length||value.length>maxChars||value.length%4!==0||
   !/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw new Error('فایل پیش‌نمایش معتبر نیست.');
 const raw=atob(value),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}

const hash=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export function freezePrintFontCatalog(value:PrintFontCatalog):PrintFontDescriptor[]{
 if(!Array.isArray(value?.fonts))throw new Error('invalid font catalog');
 const seen=new Set<string>();
 return value.fonts.map(f=>{
  if(!f||!validFontReference(f.reference)||typeof f.displayName!=='string'||!f.displayName.trim()||
     typeof f.builtIn!=='boolean'||typeof f.hasBold!=='boolean'||!hash(f.regularSha256)||
     (f.hasBold?!hash(f.boldSha256):f.boldSha256!=='')||
     (f.builtIn?(!f.hasBold||f.reference.familyId.startsWith('custom-')):
       !/^custom-[0-9a-f]{32}$/.test(f.reference.familyId)))throw new Error('invalid font descriptor');
  const key=fontKey(f.reference);
  if(seen.has(key))throw new Error('duplicate font version');seen.add(key);
  return {...f,reference:{...f.reference}};
 });
}
export function decodeFontPreview(response:PrintFontPreview,descriptor:PrintFontDescriptor){
 const allowed=(format:string|null)=>descriptor.builtIn?format==='woff2':format==='ttf'||format==='otf';
 if(!response||!validFontReference(response.reference)||fontKey(response.reference)!==fontKey(descriptor.reference)||
    response.hasBold!==descriptor.hasBold||!allowed(response.regularFormat)||
    (response.hasBold?!allowed(response.boldFormat):(response.boldFormat!==null||response.boldBase64!==null))||
    typeof response.regularBase64!=='string'||(response.hasBold&&typeof response.boldBase64!=='string')||
    response.regularBase64.length+(response.boldBase64?.length??0)>32_000_000)throw new Error('invalid font preview');
 const decode=(value:string,format:string)=>{
  const bytes=decodePrintBytes(value,32_000_000);
  const magic=Array.from(bytes.slice(0,4)).join(',');
  const expected=format==='woff2'?'119,79,70,50':format==='ttf'?'0,1,0,0':'79,84,84,79';
  if(magic!==expected)throw new Error('invalid font signature');
  return bytes;
 };
 return {regular:decode(response.regularBase64,response.regularFormat),
  bold:response.hasBold?decode(response.boldBase64!,response.boldFormat!):null};
}
