/// <reference types="jasmine" />
import { buildColumnDraft, selectedPayload } from './source-field-draft';
import {filterMode,filterEnabled,eligibleColumns,validSystemFilters,systemFilterPayload} from './source-system-filters';
import {CreateTableCommand,UpdateTableCommand,TableFindByIdDTO} from '../../../Services/Report-client';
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

describe('Source system filters',()=>{
 const info:SqlSourceInfo={objectType:'View',schema:'dbo',name:'Employees',requiresOrgLocation:false,columns:[{columnName:'Archived',dataType:'FlagAlias',systemTypeId:104,isPrimaryKey:false},{columnName:'Location',dataType:'uniqueidentifier',systemTypeId:36,isPrimaryKey:false},{columnName:'Name',dataType:'nvarchar',systemTypeId:231,isPrimaryKey:false}]};
 it('keeps auto as null and validates actual SQL system types',()=>{
  expect(filterMode(undefined)).toBe('auto');expect(filterEnabled('auto')).toBeNull();expect(filterEnabled('off')).toBeFalse();
  expect(eligibleColumns(info,'bit').map(c=>c.columnName)).toEqual(['Archived']);
  expect(validSystemFilters(info,{enableOrgLocationFilter:true,orgLocationColumn:'Name'})).toBeFalse();
  expect(validSystemFilters(info,{enableSoftDeleteFilter:true,softDeleteColumn:'Archived',enableOrgLocationFilter:true,orgLocationColumn:'Location'})).toBeTrue();
 });
 it('round-trips explicit settings and resetting to automatic through generated DTOs',()=>{
  const existing=TableFindByIdDTO.fromJS({enableSoftDeleteFilter:true,softDeleteColumn:'Archived',enableOrgLocationFilter:false});
  expect(existing.softDeleteColumn).toBe('Archived');expect(existing.enableOrgLocationFilter).toBeFalse();
  const created=new CreateTableCommand(systemFilterPayload(existing)).toJSON();
  expect(created.enableSoftDeleteFilter).toBeTrue();expect(created.softDeleteColumn).toBe('Archived');
  const update=new UpdateTableCommand({...systemFilterPayload({enableSoftDeleteFilter:null,softDeleteColumn:'Archived',enableOrgLocationFilter:false}),updateSystemFilters:true}).toJSON();
  expect(update.updateSystemFilters).toBeTrue();expect(update.enableSoftDeleteFilter).toBeNull();expect(update.softDeleteColumn).toBeNull();expect(update.enableOrgLocationFilter).toBeFalse();
 });
});
