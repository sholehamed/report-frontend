/// <reference types="jasmine" />
import {OutputField,diffFields} from './output-design.service';
describe('Output design draft',()=>{
    const field:OutputField={guid:'r',fieldGuid:'f',reportTableGuid:null,sourceName:'Root',name:'Amount',enName:'Amount',fieldType:'int',isActive:true,gorder:1,mode:'raw',label:null,case:null};
    it('sends only changed output rows and preserves the saved baseline',()=>{
        const old=[field],next=structuredClone(old);
        expect(diffFields(next,old)).toEqual([]);
        next[0].mode='sum';next[0].label='مجموع';
        expect(diffFields(next,old)).toEqual([{guid:'r',isActive:true,gorder:1,mode:'sum',label:'مجموع',case:null}]);
        expect(old[0].mode).toBe('raw');
    });
});
