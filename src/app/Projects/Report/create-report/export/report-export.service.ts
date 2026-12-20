import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {RuntimeValue} from '../filters/report-filter.service';
import {ExportPdfData} from './report-pdf';
export type ExportFormat='xlsx'|'csv'|'pdf';
export function safeName(name:string,format:ExportFormat):string{
 const clean=name.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'_').trim().replace(/^\.+|\.+$/g,'').slice(0,100);
 return (clean||'report')+'.'+format;
}
export function attachmentName(header:string|null,fallback:string,format:ExportFormat):string{
 let name=fallback;
 if(header){
  const encoded=/filename\*=UTF-8''([^;]+)/i.exec(header);
  if(encoded){try{name=decodeURIComponent(encoded[1].trim());}catch{}}
  else{const simple=/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(header);if(simple)name=(simple[1]??simple[2]).trim();}
 }
 return safeName(name.replace(new RegExp('\\.'+format+'$','i'),''),format);
}
export function saveBlob(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;
 try{document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
export async function exportError(error:any):Promise<string>{
 let body=error?.error;
 if(body instanceof Blob){try{body=JSON.parse(await body.text());}catch{body=null;}}
 const detail=body?.detail??body?.title;
 return typeof detail==='string'&&detail?detail:error instanceof Error?error.message:'دریافت خروجی ناموفق بود؛ حجم داده و دسترسی گزارش را بررسی کنید.';
}
@Injectable({providedIn:'root'})
export class ReportExportService{
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report';}
 file(id:string,format:'xlsx'|'csv',filters:RuntimeValue[],savedPivotRevision?:string){
  return this.http.post(this.url+'/Export/'+encodeURIComponent(id)+'/'+format,{filters,...(savedPivotRevision?{savedPivotRevision}:{})},{observe:'response',responseType:'blob'});
 }
 pdf(id:string,filters:RuntimeValue[],savedPivotRevision?:string,includeCharts?:boolean,includePrintFont?:boolean){return this.http.post<ExportPdfData>(this.url+'/ExportPdfData/'+encodeURIComponent(id),{filters,...(savedPivotRevision?{savedPivotRevision}:{}),...(includeCharts!==undefined?{includeCharts}:{}),...(includePrintFont!==undefined?{includePrintFont}:{})});}
}
