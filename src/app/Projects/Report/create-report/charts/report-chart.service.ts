import {Injectable,Inject} from '@angular/core';
import {HttpClient,HttpParams} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';

import {RuntimeValue} from '../filters/report-filter.service';
import type {LegacyPivotRequest} from '../report-viewer/report-preview.service';
export type ChartKind='bar'|'horizontal'|'line'|'pie'|'doughnut'|'stacked'|'kpi';
export interface ChartDefinition {guid:string;title:string;type:ChartKind;dimensionGuid:string|null;measureGuids:string[];showLegend:boolean;showValues:boolean;pivotMeasureGuid?:string|null;pivotTranspose?:boolean}
export interface ChartColumn {outputGuid:string;name:string;persianName:string;isNumeric:boolean}
export interface ChartDesign {revision:string;columns:ChartColumn[];charts:ChartDefinition[];hiddenColumnCount?:number;savedPivot?:LegacyPivotRequest|null}
export interface ChartSeries {label:string;values:(number|null)[]}
export interface ChartData {definition:ChartDefinition;labels:string[];series:ChartSeries[];error:string|null}
export const chartKinds:{value:ChartKind;label:string;icon:string}[]=[
    {value:'bar',label:'ستونی',icon:'pi pi-chart-bar'},{value:'horizontal',label:'میله‌ای',icon:'pi pi-bars'},
    {value:'line',label:'خطی',icon:'pi pi-chart-line'},{value:'pie',label:'دایره‌ای',icon:'pi pi-chart-pie'},
    {value:'doughnut',label:'حلقه‌ای',icon:'pi pi-circle'},{value:'stacked',label:'انباشته',icon:'pi pi-chart-bar'},
    {value:'kpi',label:'شاخص عددی',icon:'pi pi-calculator'}
];
export const pivotChartKinds:ChartKind[]=['bar','horizontal','stacked','line'];
export function validChart(c:ChartDefinition,columns:ChartColumn[],pivot?:LegacyPivotRequest|null):boolean{
    if(c.pivotMeasureGuid)return !!c.title.trim()&&c.title.trim().length<=256&&pivotChartKinds.includes(c.type)&&
        c.dimensionGuid===null&&c.measureGuids.length===0&&!!pivot?.measures.some(m=>m.measureGuid===c.pivotMeasureGuid);
    if(c.pivotTranspose)return false;
    const single=['pie','doughnut','kpi'].includes(c.type);
    return !!c.title.trim()&&c.title.trim().length<=256&&c.measureGuids.length>0&&c.measureGuids.length<=8&&
        (!single||c.measureGuids.length===1)&&new Set(c.measureGuids).size===c.measureGuids.length&&
        (c.type==='kpi'?c.dimensionGuid===null:columns.some(x=>x.outputGuid===c.dimensionGuid))&&
        c.measureGuids.every(id=>id!==c.dimensionGuid&&columns.some(x=>x.outputGuid===id&&x.isNumeric));
}
export function normalizeChart(c:ChartDefinition,kind:ChartKind):void{
    c.type=kind;
    if(c.pivotMeasureGuid){c.dimensionGuid=null;c.measureGuids=[];return;}
    if(kind==='kpi')c.dimensionGuid=null;
    if(['pie','doughnut','kpi'].includes(kind))c.measureGuids=c.measureGuids.slice(0,1);
}
export function newChartId():string{
    if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
    const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
    const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
    return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
@Injectable({providedIn:'root'})
export class ReportChartService {
    constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
    private get url(){return this.base.replace(/\/$/,'')+'/Report/Report';}
    design(id:string){return this.http.get<ChartDesign>(this.url+'/ChartDesign/'+encodeURIComponent(id));}
    save(id:string,revision:string,charts:ChartDefinition[]){return this.http.put<ChartDesign>(this.url+'/ChartDesign',{reportGuid:id,revision,charts});}
    preview(id:string,chart:ChartDefinition,filters?:RuntimeValue[]){return this.http.post<ChartData>(this.url+'/ChartPreview/'+encodeURIComponent(id),{...chart,...(filters?{filters}:{})});}
    read(id:string,chartId?:string|null,filters?:RuntimeValue[]){if(filters)return this.http.post<ChartData[]>(this.url+'/Charts/'+encodeURIComponent(id),{chartGuid:chartId??null,filters});return this.http.get<ChartData[]>(this.url+'/Charts/'+encodeURIComponent(id),{params:chartId?new HttpParams().set('chartGuid',chartId):new HttpParams()});}
}
