import type {VisualLayout} from './independent-visual-layout';
import {Injectable,Inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {map,Observable} from 'rxjs';
import {type ExportPdfData,renderReportPdfSections} from '../export/report-pdf';
import type {ReportPrintFontPayload} from '../export/report-print-font';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {CustomQueryVerifiedColumn} from './custom-query-author.service';
import {ParameterDocument,ParameterInput,ParameterLookupPage,ParameterTarget,QueryLookupInput,QueryLookupInputCatalog,ParameterQueryColumns} from './parameter-profile.service';

import type {PivotDefinition,PivotResult,SavedPivotPreview} from './independent-pivot';
import type {IndependentLayoutDocument,IndependentLayoutState} from './independent-layout';
import type {ExpressionScope,ExpressionProgram,ExpressionCatalog,ExpressionValidation,ExpressionPreview,SavedExpressionPreview} from './independent-expression';

import type {IndependentPrintSettings,PrintFontReference,PrintFontCatalog,PrintFontPreview,PrintPdfPreview} from './independent-print-settings';
import type {IndependentLayoutPreview} from './independent-layout-preview';

export type PivotExportFormat='csv'|'xlsx'|'pdf';
interface QueryBrowserPdfData{reportGuid:string;revisionGuid:string|null;title:string;sections:{data:ExportPdfData;chartOnly:boolean}[];printSettings:IndependentPrintSettings|null;printFont:ReportPrintFontPayload|null}
const pivotExportMime:Record<PivotExportFormat,string>={csv:'text/csv',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'};
const pivotExportGuid=(v:unknown):v is string=>typeof v==='string'&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';

export type IndependentSourceKind='query'|'composition';
// Client-only handoff. The capture endpoint still resolves and authorizes the
// pinned design; sample values never become saved parameter defaults.
export interface IndependentQueryStart {
 sourceKind?:'query';catalogGuid:string;designGuid:string;name:string;revisionGuid:string;sampleValues:Record<string,string|null>;
}
// Composition targets use separate server-assigned binding identities per source.
export interface IndependentCompositionStart {
 sourceKind:'composition';catalogGuid:string;designGuid:string;name:string;
}
export type IndependentReportStart=IndependentQueryStart|IndependentCompositionStart;
export interface IndependentDatasetReference {
 datasetGuid:string;label:string;sourceKind:IndependentSourceKind;designGuid:string;
}
export interface IndependentDatasetManifest {contractVersion:1;datasets:IndependentDatasetReference[]}
export interface IndependentDraftTarget {datasetGuid:string;target:ParameterTarget}
export interface IndependentDraft {
 draftGuid:string;expiresAt:string;catalogGuid:string;manifest:IndependentDatasetManifest;
 targets:IndependentDraftTarget[];metadataVerified:false;executionAllowed:false;
}
export interface IndependentDatasetSchema {datasetGuid:string;columns:CustomQueryVerifiedColumn[]}
export interface IndependentValidation {schemas:IndependentDatasetSchema[];metadataVerified:true;executionAllowed:false}
export interface IndependentSaved extends IndependentValidation {guid:string;name:string}
export interface IndependentReportItem {guid:string;name:string}
export interface IndependentReportPage {page:number;hasMore:boolean;items:IndependentReportItem[]}
export interface IndependentSavedDefinition {
 guid:string;name:string;catalogGuid:string;manifest:IndependentDatasetManifest;targets:IndependentDraftTarget[];
 parameters:ParameterDocument;metadataVerified:false;executionAllowed:false;
}
export interface IndependentDatasetPreview {
 datasetGuid:string;label:string;columns:CustomQueryVerifiedColumn[];rows:(string|null)[][];hasMore:boolean;previewLimit:100;
}
export interface IndependentQueryPage {
 reportGuid:string;revisionGuid:string|null;page:number;pageSize:number;totalRows:number;headers:string[];rows:(string|null)[][];
}
export interface IndependentReportPreview {
 guid:string;name:string;datasets:IndependentDatasetPreview[];
 metadataVerified:true;previewLimitPerDataset:100;totalPreviewLimit:800;
}

@Injectable({providedIn:'root'})
export class IndependentReportService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer/IndependentReports';}

 capture(manifest:IndependentDatasetManifest){
  return this.http.post<IndependentDraft>(this.url+'/Draft/Capture',{manifest});
 }
 readDraft(draftGuid:string){
  return this.http.post<IndependentDraft>(this.url+'/Draft/Read',{draftGuid});
 }
 discard(draftGuid:string){
  return this.http.post<boolean>(this.url+'/Draft/Discard',{draftGuid});
 }
 validate(draftGuid:string,document:ParameterDocument,sampleInputs?:ParameterInput[]|null){
  return this.http.post<IndependentValidation>(this.url+'/Draft/Validate',
   {draftGuid,document,...(sampleInputs!==undefined?{sampleInputs}:{})});
 }
 draftOptions(draftGuid:string,document:ParameterDocument,parameterId:string,page=1,search?:string,inputs?:ParameterInput[]|null){
  return this.http.post<ParameterLookupPage>(this.url+'/Draft/Options',
   {draftGuid,document,parameterId,page,...(search!==undefined?{search}:{}),...(inputs!==undefined?{inputs}:{})});
 }
 querySourceInputs(draftGuid:string,queryGuid:string,revisionGuid:string){
  return this.http.post<QueryLookupInputCatalog>(this.url+'/Draft/QuerySourceInputs',{draftGuid,queryGuid,revisionGuid});
 }
 querySourceColumns(draftGuid:string,queryGuid:string,revisionGuid:string){
  return this.http.post<ParameterQueryColumns>(this.url+'/Draft/QuerySourceColumns',{draftGuid,queryGuid,revisionGuid});
 }
 boundQuerySourceColumns(draftGuid:string,queryGuid:string,revisionGuid:string,sampleInputs:QueryLookupInput[]){
  return this.http.post<ParameterQueryColumns>(this.url+'/Draft/BoundQuerySourceColumns',{draftGuid,queryGuid,revisionGuid,sampleInputs});
 }
 create(draftGuid:string,name:string,document:ParameterDocument,sampleInputs?:ParameterInput[]|null){
  return this.http.post<IndependentSaved>(this.url+'/Create',
   {draftGuid,name,document,...(sampleInputs!==undefined?{sampleInputs}:{})});
 }
 list(page=1){
  return this.http.post<IndependentReportPage>(this.url+'/List',{page});
 }
 definition(reportGuid:string){
  return this.http.post<IndependentSavedDefinition>(this.url+'/Definition',{reportGuid});
 }
 options(reportGuid:string,parameterId:string,page=1,search?:string,inputs?:ParameterInput[]|null){
  return this.http.post<ParameterLookupPage>(this.url+'/Options',
   {reportGuid,parameterId,page,...(search!==undefined?{search}:{}),...(inputs!==undefined?{inputs}:{})});
 }
 layoutOpen(reportGuid:string,inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutState>(this.url+'/Layout/Open',{reportGuid,inputs});
 }
 layoutSave(reportGuid:string,expectedRevisionGuid:string|null,document:IndependentLayoutDocument,inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutState>(this.url+'/Layout/Save',{reportGuid,expectedRevisionGuid,document,inputs});
 }
 visualLayoutSave(reportGuid:string,expectedRevisionGuid:string|null,visualLayout:VisualLayout|null,inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutState>(this.url+'/Layout/Visual/Save',{reportGuid,expectedRevisionGuid,
   visualLayout:structuredClone(visualLayout),inputs:structuredClone(inputs)});
 }
 layoutPreview(reportGuid:string,inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutPreview>(this.url+'/Layout/Preview',{reportGuid,inputs});
 }
 printSave(reportGuid:string,expectedRevisionGuid:string|null,settings:IndependentPrintSettings|null,inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutState>(this.url+'/Print/Save',{reportGuid,expectedRevisionGuid,settings,inputs});
 }
 printFonts(reportGuid:string,inputs:ParameterInput[]){
  return this.http.post<PrintFontCatalog>(this.url+'/Print/Fonts',{reportGuid,inputs});
 }
 printFontPreview(reportGuid:string,reference:PrintFontReference,inputs:ParameterInput[]){
  return this.http.post<PrintFontPreview>(this.url+'/Print/FontPreview',{reportGuid,reference,inputs});
 }
 printPdfPreview(reportGuid:string,expectedRevisionGuid:string|null,settings:IndependentPrintSettings|null,inputs:ParameterInput[]){
  return this.http.post<PrintPdfPreview>(this.url+'/Print/PdfPreview',{reportGuid,expectedRevisionGuid,settings,inputs});
 }
 expressionCatalog(reportGuid:string,datasetGuid:string,scope:ExpressionScope,inputs:ParameterInput[]){
  return this.http.post<ExpressionCatalog>(this.url+'/Expressions/Catalog',{reportGuid,datasetGuid,scope,inputs:structuredClone(inputs)});
 }
 expressionValidate(reportGuid:string,program:ExpressionProgram,inputs:ParameterInput[]){
  return this.http.post<ExpressionValidation>(this.url+'/Expressions/Validate',{reportGuid,program:structuredClone(program),inputs:structuredClone(inputs)});
 }
 expressionPreview(reportGuid:string,program:ExpressionProgram,inputs:ParameterInput[]){
  return this.http.post<ExpressionPreview>(this.url+'/Expressions/Preview',{reportGuid,program:structuredClone(program),inputs:structuredClone(inputs)});
 }
 expressionSave(reportGuid:string,expectedRevisionGuid:string|null,expressions:ExpressionProgram[],inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutState>(this.url+'/Expressions/Save',{reportGuid,expectedRevisionGuid,expressions:structuredClone(expressions),inputs:structuredClone(inputs)});
 }
 savedExpressionPreview(reportGuid:string,expectedRevisionGuid:string,datasetGuid:string,scope:ExpressionScope,inputs:ParameterInput[]){
  return this.http.post<SavedExpressionPreview>(this.url+'/Expressions/SavedPreview',{reportGuid,expectedRevisionGuid,datasetGuid,scope,inputs:structuredClone(inputs)});
 }
 pivotSave(reportGuid:string,expectedRevisionGuid:string|null,pivots:PivotDefinition[],inputs:ParameterInput[]){
  return this.http.post<IndependentLayoutState>(this.url+'/Pivot/Save',{reportGuid,expectedRevisionGuid,pivots:structuredClone(pivots),inputs:structuredClone(inputs)});
 }
 savedPivotPreview(reportGuid:string,expectedRevisionGuid:string,datasetGuid:string,inputs:ParameterInput[]){
  return this.http.post<SavedPivotPreview>(this.url+'/Pivot/SavedPreview',{reportGuid,expectedRevisionGuid,datasetGuid,inputs:structuredClone(inputs)});
 }
 pivotDownload(reportGuid:string,expectedRevisionGuid:string,datasetGuid:string,format:PivotExportFormat,inputs:ParameterInput[]){
  if(![reportGuid,expectedRevisionGuid,datasetGuid].every(pivotExportGuid)||!['csv','xlsx','pdf'].includes(format))
   throw new Error('Invalid saved pivot export request');
  const body={reportGuid,expectedRevisionGuid,datasetGuid,format,inputs:structuredClone(inputs)};
  const url=this.base.replace(/\/$/,'')+'/Report/IndependentPivotExports/Download';
  return this.http.post(url,body,{responseType:'blob'}).pipe(map(blob=>{
   if(!(blob instanceof Blob)||blob.size<1||blob.size>24_000_000||
    blob.type.toLowerCase().split(';')[0].trim()!==pivotExportMime[format])throw new Error('Invalid pivot export file');
   return {blob,name:'pivot-'+reportGuid.replace(/-/g,'').toLowerCase()+'.'+format};
  }));
 }
 queryPage(reportGuid:string,expectedRevisionGuid:string|null,inputs:ParameterInput[],page:number,pageSize:number){
  return this.http.post<IndependentQueryPage>(this.base.replace(/\/$/,'')+'/Report/IndependentQueryExports/Download',
   {reportGuid,expectedRevisionGuid,format:'page',inputs:structuredClone(inputs),page,pageSize});
 }
 queryDownload(reportGuid:string,expectedRevisionGuid:string|null,format:PivotExportFormat,inputs:ParameterInput[]){
  if(!pivotExportGuid(reportGuid)||(expectedRevisionGuid!==null&&!pivotExportGuid(expectedRevisionGuid))||!['csv','xlsx','pdf'].includes(format))
   throw new Error('Invalid query export request');
  const body={reportGuid,expectedRevisionGuid,format,inputs:structuredClone(inputs)};
  const url=this.base.replace(/\/$/,'')+'/Report/IndependentQueryExports/Download';
  if(format==='pdf'){
   // Keep authorization, input and revision pinning on the existing endpoint;
   // only the browser PDF rendering mechanism changes.
   return new Observable<{blob:Blob;name:string}>(observer=>{
    const abort=new AbortController();
    const subscription=this.http.post<QueryBrowserPdfData>(url,{...body,clientPdf:true}).subscribe({
     next:async data=>{
      try{
       if(data?.reportGuid!==reportGuid||data.revisionGuid!==expectedRevisionGuid||typeof data.title!=='string'||
        !Array.isArray(data.sections)||!data.sections.length||data.sections.length>100)throw new Error('ساختار داده PDF معتبر نیست.');
       const parts=data.sections.map(section=>({...section.data,independentPrintSettings:data.printSettings,
        printFont:data.printFont,chartOnly:section.chartOnly===true}));
       const blob=await renderReportPdfSections(parts,abort.signal);
       if(observer.closed)return;
       observer.next({blob,name:'report-'+reportGuid.replace(/-/g,'').toLowerCase()+'.pdf'});observer.complete();
      }catch(error){if(!observer.closed)observer.error(error);}
     },error:error=>observer.error(error)
    });
    return ()=>{abort.abort();subscription.unsubscribe();};
   });
  }
  return this.http.post(url,body,{responseType:'blob'}).pipe(map(blob=>{
   const mime=format==='csv'?'application/zip':pivotExportMime[format];
   if(!(blob instanceof Blob)||blob.size<1||blob.type.toLowerCase().split(';')[0].trim()!==mime)
    throw new Error('Invalid report export file');
   return {blob,name:'report-'+reportGuid.replace(/-/g,'').toLowerCase()+'.'+(format==='csv'?'zip':format)};
  }));
 }
 advancedPivotPreview(reportGuid:string,definition:PivotDefinition,inputs:ParameterInput[]){
  return this.http.post<PivotResult>(this.url+'/Pivot/AdvancedPreview',{reportGuid,definition:structuredClone(definition),inputs:structuredClone(inputs)});
 }
 preview(reportGuid:string,inputs?:ParameterInput[]|null){
  return this.http.post<IndependentReportPreview>(this.url+'/Preview',{reportGuid,...(inputs!==undefined?{inputs}:{})});
 }
}
