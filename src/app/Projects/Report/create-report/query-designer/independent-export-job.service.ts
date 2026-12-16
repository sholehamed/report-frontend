import {Inject,Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {map} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import type {ParameterInput} from './parameter-profile.service';

export type JobFormat='csv'|'xlsx'|'pdf';
export type JobStatus='Queued'|'Running'|'Succeeded'|'Failed'|'Cancelled'|'Expired';
export interface ExportJobRequest {
 reportGuid:string;expectedRevision:string|null;format:JobFormat;idempotencyKey:string;inputs:ParameterInput[];
}
export interface ExportJobView {
 id:string;status:JobStatus;revision:number;format:JobFormat;created:string;updated:string;canDownload:boolean;
}
const statuses:readonly JobStatus[]=['Queued','Running','Succeeded','Failed','Cancelled','Expired'];
const formats:readonly JobFormat[]=['csv','xlsx','pdf'];
export const jobGuid=(value:unknown):value is string=>typeof value==='string'&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
export const jobActive=(job:ExportJobView)=>job.status==='Queued'||job.status==='Running';
export function verifiedJob(value:ExportJobView,id?:string,format?:JobFormat):ExportJobView{
 if(!value||!jobGuid(value.id)||(id&&value.id.toLowerCase()!==id.toLowerCase())||
 !statuses.includes(value.status)||!formats.includes(value.format)||(format&&value.format!==format)||
 !Number.isSafeInteger(value.revision)||value.revision<1||typeof value.canDownload!=='boolean'||
 (value.canDownload&&value.status!=='Succeeded')||typeof value.created!=='string'||typeof value.updated!=='string'||
 !Number.isFinite(Date.parse(value.created))||!Number.isFinite(Date.parse(value.updated)))
  throw new Error('Invalid export job response');
 return {id:value.id,status:value.status,revision:value.revision,format:value.format,
  created:value.created,updated:value.updated,canDownload:value.canDownload};
}
@Injectable({providedIn:'root'})
export class IndependentExportJobService{
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/IndependentExportJobs';}
 private path(id:string){if(!jobGuid(id))throw new Error('Invalid export job id');return this.url+'/'+encodeURIComponent(id);}
 enqueue(request:ExportJobRequest){
  if(!jobGuid(request.reportGuid)||!jobGuid(request.idempotencyKey)||
   (request.expectedRevision!==null&&!jobGuid(request.expectedRevision))||!formats.includes(request.format))
   throw new Error('Invalid export job request');
  // Explicit allowlist and detached payload; no client-supplied identity or definition stamp.
  const body={reportGuid:request.reportGuid,expectedRevision:request.expectedRevision,format:request.format,
   idempotencyKey:request.idempotencyKey,inputs:structuredClone(request.inputs)};
  return this.http.post<ExportJobView>(this.url+'/',body).pipe(map(v=>verifiedJob(v,undefined,body.format)));
 }
 status(id:string){return this.http.get<ExportJobView>(this.path(id)).pipe(map(v=>verifiedJob(v,id)));}
 cancel(job:ExportJobView){
  if(!jobActive(job)||!Number.isSafeInteger(job.revision)||job.revision<1)throw new Error('Invalid cancellation');
  return this.http.post<ExportJobView>(this.path(job.id)+'/Cancel',{revision:job.revision})
   .pipe(map(v=>verifiedJob(v,job.id,job.format)));
 }
 download(job:ExportJobView){
  if(job.status!=='Succeeded'||!job.canDownload)throw new Error('Export unavailable');
  return this.http.get(this.path(job.id)+'/Download',{responseType:'blob'}).pipe(map(blob=>{
   const mime={csv:'application/zip',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'}[job.format];
   if(!blob.size||blob.type.toLowerCase().split(';')[0]!==mime)throw new Error('Invalid export file');
   return {blob,name:'report-'+job.id.replace(/-/g,'')+'.'+(job.format==='csv'?'zip':job.format)};
  }));
 }
}
