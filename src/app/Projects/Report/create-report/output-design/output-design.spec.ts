/// <reference types="jasmine" />
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting,HttpTestingController} from '@angular/common/http/testing';
import {firstValueFrom} from 'rxjs';
import {Report_BASE_URL} from '../../../../Services/Report-client';
import {SourceField,OutputDesign,OutputDesignService,columnsChanged,copyColumns,createColumn,groupSourceFields} from './output-design.service';
describe('Independent report output columns',()=>{
    const field:SourceField={guid:'source',fieldGuid:'physical',reportTableGuid:null,sourceName:'Root',name:'Amount',enName:'Amount',fieldType:'int'};
    it('creates independent columns from one source and copies CASE without mutating baseline',()=>{
        const sum=createColumn(field,'a','sum'),avg=createColumn(field,'b','avg');
        expect(sum.reportFieldGuid).toBe(avg.reportFieldGuid);expect(sum.guid).not.toBe(avg.guid);
        const old=[sum,avg],next=copyColumns(old);next[0].caseDefinition={branches:[{operator:'eq',value:'1',then:'A'}],else:'B'};
        expect(columnsChanged(next,old)).toBeTrue();expect(old[0].caseDefinition).toBeNull();
        expect(columnsChanged([avg],old)).toBeTrue();
    });
    it('keeps repeated physical sources separate by report table instance and labels new columns',()=>{
        const gender={...field,guid:'rf1',fieldGuid:'same-field',reportTableGuid:'join1',sourceName:'پرسنل / جنسیت (ثابت) [Sabet]',sourceLabel:'جنسیت (ثابت)',sourceAlias:'Sabet',name:'عنوان'};
        const employment={...gender,guid:'rf2',reportTableGuid:'join2',sourceName:'پرسنل / استخدام (ثابت) [Sabet_1]',sourceLabel:'استخدام (ثابت)',sourceAlias:'Sabet_1'};
        const groups=groupSourceFields([gender,employment]);
        expect(groups.map(g=>g.id)).toEqual(['join1','join2']);
        expect(createColumn(gender,'c1').label).toContain('جنسیت');
        expect(createColumn(employment,'c2').reportFieldGuid).toBe('rf2');
        expect(groupSourceFields([gender,{...employment,sourceName:gender.sourceName}]).length).toBe(2);
    });
    it('sends CASE and independent ids then restores them from GET',async()=>{
        const base='http://127.0.0.1:1006',url=base+'/Report/Report/Designer/Output';
        TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:Report_BASE_URL,useValue:base}]});
        const api=TestBed.inject(OutputDesignService),http=TestBed.inject(HttpTestingController);
        const a=createColumn(field,'a','group');a.caseDefinition={branches:[{operator:'eq',value:'1',then:'فعال'}],else:'سایر'};
        const columns=[a,createColumn(field,'b','countDistinct')];
        const response:OutputDesign={reportGuid:'report',reportName:'Test',revision:'new',fields:[field],columns,hiddenColumnCount:0};
        const saved=firstValueFrom(api.save('report','old',columns));const put=http.expectOne(url);
        expect(put.request.body).toEqual({reportGuid:'report',revision:'old',columns});
        put.flush(response);expect((await saved).columns[0].caseDefinition?.branches[0].then).toBe('فعال');
        const loaded=firstValueFrom(api.get('report'));http.expectOne(url+'/report').flush(response);
        expect((await loaded).columns[0].caseDefinition?.else).toBe('سایر');http.verify();
    });
});
