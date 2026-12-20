import {type PrintFontDescriptor,type PrintFontPreview,type PrintFontReference,decodeFontPreview,freezePrintFontCatalog,fontKey,validFontReference} from '../query-designer/independent-print-settings';

export interface ReportPrintFontPayload {descriptor:PrintFontDescriptor;font:PrintFontPreview}
export interface LoadedReportPrintFont {family:string;release():void}
let sequence=0;
export const defaultReportFontFamily='Vazir, Arial, sans-serif';

export function validatePrintFontPayload(payload:ReportPrintFontPayload|null|undefined,reference:PrintFontReference){
 if(!validFontReference(reference)||!payload)throw new Error('فونت قالب چاپ در دسترس نیست.');
 const descriptor=freezePrintFontCatalog({fonts:[payload.descriptor]})[0];
 if(fontKey(descriptor.reference)!==fontKey(reference))throw new Error('نسخه فونت قالب چاپ معتبر نیست.');
 return decodeFontPreview(payload.font,descriptor);
}
export async function loadReportPrintFont(payload:ReportPrintFontPayload|null|undefined,reference:PrintFontReference,signal?:AbortSignal):Promise<LoadedReportPrintFont>{
 const check=()=>{if(signal?.aborted)throw new DOMException('Aborted','AbortError');};
 check();
 const bytes=validatePrintFontPayload(payload,reference);
 const family='ReportPrint_'+reference.versionId.slice(0,16)+'_'+(++sequence);
 const faces=[new FontFace(family,new Uint8Array(bytes.regular).buffer,{weight:'400'})];
 if(bytes.bold)faces.push(new FontFace(family,new Uint8Array(bytes.bold).buffer,{weight:'700'}));
 const loaded=await Promise.all(faces.map(face=>face.load()));
 check();
 try{for(const face of loaded)document.fonts.add(face);}
 catch(e){for(const face of loaded)document.fonts.delete(face);throw e;}
 return {family:family+', '+defaultReportFontFamily,release(){for(const face of loaded)document.fonts.delete(face);}};
}
