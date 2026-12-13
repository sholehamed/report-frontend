/// <reference types="jasmine" />
import {cascadeOrder,ancestorIds,descendantIds} from './parameter-cascade';
import {ParameterDefinition} from './parameter-profile.service';

describe('RPT-34E.4D2 mixed parameter graph',()=>{
 const node=(id:string):ParameterDefinition=>({
  id,key:id,type:'integer',cardinality:'single',required:true,valueSource:'free',options:[],default:null,bindings:[],
  presentation:{label:id,control:'number',order:0,group:null,help:null,visibility:'visible'}
 });
 const query=(id:string,parent:string):ParameterDefinition=>({...node(id),valueSource:'query',
  querySource:{queryGuid:'q',revisionGuid:'r',valueOrdinal:1,type:'integer'},
  queryBindings:[{parentParameterId:parent,sqlParameter:'@parent'}]});
 const table=(id:string,parent:string):ParameterDefinition=>({...node(id),valueSource:'table',
  tableSource:{tableGuid:'t',fieldGuid:'value',type:'integer'},dependencies:[{parentParameterId:parent,matchFieldGuid:'match'}]});
 it('orders a mixed graph and includes only transitive ancestors and descendants',()=>{
  const graph=[query('leaf','table'),table('table','middle'),query('middle','root'),node('root'),node('other')];
  expect(cascadeOrder(graph)?.map(x=>x.id)).toEqual(['root','middle','table','leaf','other']);
  expect([...ancestorIds(graph,'leaf')]).toEqual(['table','middle','root']);
  expect([...descendantIds(graph,'root')]).toEqual(['middle','table','leaf']);
  expect([...descendantIds(graph,'other')]).toEqual([]);
 });
 it('rejects mixed cycles, self edges and missing parents',()=>{
  expect(cascadeOrder([query('q','t'),table('t','q')])).toBeNull();
  expect(cascadeOrder([query('q','q')])).toBeNull();
  expect(cascadeOrder([query('q','missing')])).toBeNull();
 });
 it('allows one parent to supply multiple distinct query inputs, but not duplicate or reserved names',()=>{
  const root=node('root'),q=query('q','root');
  q.queryBindings!.push({parentParameterId:'root',sqlParameter:'@second'});
  expect(cascadeOrder([q,root])?.map(x=>x.id)).toEqual(['root','q']);
  expect([...ancestorIds([q,root],'q')]).toEqual(['root']);
  q.queryBindings![1].sqlParameter='@PARENT';expect(cascadeOrder([q,root])).toBeNull();
  q.queryBindings![1].sqlParameter='@CurrentOrgLocationGUID';expect(cascadeOrder([q,root])).toBeNull();
  q.queryBindings![1].sqlParameter='raw SQL';expect(cascadeOrder([q,root])).toBeNull();
 });
 it('rejects mixed descriptors, missing pinned source, non-null defaults and excessive edges',()=>{
  const root=node('root'),q=query('q','root');
  expect(cascadeOrder([{...q,dependencies:[{parentParameterId:'root',matchFieldGuid:'m'}]},root])).toBeNull();
  expect(cascadeOrder([{...q,querySource:null},root])).toBeNull();
  expect(cascadeOrder([{...q,default:{mode:'value',values:['0']}},root])).toBeNull();
  expect(cascadeOrder([{...q,queryBindings:Array.from({length:9},(_,i)=>({parentParameterId:'root',sqlParameter:'@p'+i}))},root])).toBeNull();
  expect(cascadeOrder([{...node('free'),queryBindings:q.queryBindings},root])).toBeNull();
 });
 it('supports text parents in both query and table lookup graphs',()=>{
  const root={...node('root'),type:'text' as const};
  expect(cascadeOrder([query('q','root'),root])?.map(x=>x.id)).toEqual(['root','q']);
  expect(cascadeOrder([table('t','root'),root])?.map(x=>x.id)).toEqual(['root','t']);
 });
});
