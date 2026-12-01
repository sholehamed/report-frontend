/// <reference types="jasmine" />
import { PermissionDraft, categoryOf, matchesSearch } from './permission-draft';
describe('Field permission draft', () => {
    it('isolates selections per role and catalog', () => {
        const d = new PermissionDraft();
        d.toggle('r1','c1',['a','b'],true);
        d.toggle('r2','c1',['c'],true);
        d.toggle('r1','c2',['d'],true);
        d.toggle('r1','c1',['a'],false);
        expect(d.export('r1','c1').fieldGuids).toEqual(['b']);
        expect(d.export('r2','c1').fieldGuids).toEqual(['c']);
        expect(d.export('r1','c2').fieldGuids).toEqual(['d']);
        d.clear('r1','c1');
        expect(d.selected('r1','c1').size).toBe(0);
        expect(d.selected('r2','c1').size).toBe(1);
    });
    it('deduplicates selections and does not save an incomplete scope', () => {
        const d = new PermissionDraft();
        d.toggle('r','c',['a','a'],true);
        d.toggle('','c',['a'],true);
        expect(d.selected('r','c').size).toBe(1);
        expect(d.selected('','c').size).toBe(0);
    });
    it('supports category metadata and text filters', () => {
        const table = {guid:'t',name:'کارمند',enName:'Employee',schema:'HR',categoryGUID:'g'};
        expect(categoryOf(table)).toBe('g');
        expect(categoryOf({...table,categoryGUID:undefined})).toBe('');
        expect(matchesSearch(' employee ',table.name,table.enName)).toBeTrue();
        expect(matchesSearch('مالی',table.name,table.enName)).toBeFalse();
    });
});
