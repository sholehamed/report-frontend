/// <reference types="jasmine" />
import {parentOptions} from './category-hierarchy';
describe('category parent choices',()=>{
    const rows=[{guid:'a',title:'A'},{guid:'b',parentGuid:'a',title:'B'},{guid:'c',parentGuid:'b',title:'C'},{guid:'d',title:'D'}];
    it('excludes self and descendants',()=>expect(parentOptions(rows,'b').map(x=>x.guid)).toEqual(['a','d']));
    it('offers all valid parents for creation',()=>expect(parentOptions(rows).length).toBe(4));
    it('excludes broken and cyclic paths',()=>expect(parentOptions([{guid:'a',parentGuid:'b'},{guid:'b',parentGuid:'a'},{guid:'c',parentGuid:'missing'}]).length).toBe(0));
});
