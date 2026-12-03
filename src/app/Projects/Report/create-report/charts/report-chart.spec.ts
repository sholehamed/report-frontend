/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {ChartDefinition,ChartColumn,ReportChartService,validChart,normalizeChart} from './report-chart.service';
describe('Report chart contract',()=>{
 const cols:ChartColumn[]=[{outputGuid:'d',name:'col_d',persianName:'Gender',isNumeric:false},{outputGuid:'m',name:'col_m',persianName:'Count',isNumeric:true}];
 const chart:ChartDefinition={guid:'c',title:'Gender',type:'pie',dimensionGuid:'d',measureGuids:['m'],showLegend:true,showValues:true};
 it('requires numeric measure and stable output IDs',()=>{expect(validChart(chart,cols)).toBeTrue();expect(validChart({...chart,measureGuids:['d']},cols)).toBeFalse();const k={...chart};normalizeChart(k,'kpi');expect(k.dimensionGuid).toBeNull();expect(validChart(k,cols)).toBeTrue();});
 it('reads widget by report and chart id without grid pagination',async()=>{
 const base='http://127.0.0.1:1006';TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
 const http=TestBed.inject(HttpTestingController);const promise=firstValueFrom(TestBed.inject(ReportChartService).read('r','c'));
 const req=http.expectOne(base+'/Report/Report/Charts/r?chartGuid=c');req.flush([{definition:chart,labels:['A'],series:[{label:'Count',values:[150]}],error:null}]);expect((await promise)[0].series[0].values[0]).toBe(150);http.verify();
 });
});
