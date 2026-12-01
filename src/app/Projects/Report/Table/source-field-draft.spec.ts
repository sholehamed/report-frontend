/// <reference types="jasmine" />
import { buildColumnDraft, selectedPayload } from './source-field-draft';
import type { SqlSourceInfo } from './source-metadata.service';
describe('Source field draft',()=>{
    const info:SqlSourceInfo={objectType:'Table',schema:'dbo',name:'Employee',requiresOrgLocation:false,columns:[
        {columnName:'Id',dataType:'int',isPrimaryKey:true},
        {columnName:'Name',dataType:'nvarchar',isPrimaryKey:false}
    ],registeredFields:[{guid:'id',columnName:'Name',label:'نام قبلی'}]};
    it('prefills labels and preserves registered fields',()=>{
        const rows=buildColumnDraft(info);
        expect(rows[0].label).toBe('Id');
        expect(rows[1].registered).toBeTrue();
        expect(rows[1].label).toBe('نام قبلی');
        rows[0].selected=false;
        rows[1].label=' نام جدید ';
        expect(selectedPayload(rows)).toEqual([{columnName:'Name',label:'نام جدید'}]);
        expect(buildColumnDraft(info,rows)[1].label).toBe(' نام جدید ');
    });
});
