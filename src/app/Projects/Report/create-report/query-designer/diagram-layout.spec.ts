/// <reference types="jasmine" />
import {autoLayout,mergeLayout,edgePath,filterNodeFields} from './diagram-layout';
import {DiagramNode} from './semantic-source.service';
describe('Semantic diagram layout',()=>{
 const node=(guid:string,parentGuid:string|null,level:number):DiagramNode=>({guid,parentGuid,level,title:'منبع',path:'منبع',isRoot:parentGuid===null,hasFields:true,parentFieldGuid:null,childFieldGuid:null,parentFieldTitle:null,childFieldTitle:null,conditionCount:0});
 it('keeps distinct instances and restores valid coordinates',()=>{
  const nodes=[node('root',null,1),node('a','root',2),node('b','root',2)];
  const layout=autoLayout(nodes);expect(layout['a'].x).toBe(layout['b'].x);expect(layout['a'].y).not.toBe(layout['b'].y);
  const merged=mergeLayout(nodes,{a:{x:120,y:22},b:{x:-1,y:0}});expect(merged['a']).toEqual({x:120,y:22});expect(merged['b']).toEqual(layout['b']);
  expect(edgePath(layout['root'],layout['a'])).not.toEqual(edgePath(layout['root'],layout['b']));
 });
});

describe('Resizable nodes',()=>{it('keeps bounded dimensions and connects to the actual right edge',()=>{const n:DiagramNode={guid:'r',parentGuid:null,level:1,title:'منبع',path:'منبع',isRoot:true,hasFields:true,parentFieldGuid:null,childFieldGuid:null,parentFieldTitle:null,childFieldTitle:null,conditionCount:0};expect(mergeLayout([n],{r:{x:0,y:0,width:500,height:400}})['r']).toEqual({x:0,y:0,width:500,height:400});expect(mergeLayout([n],{r:{x:0,y:0,width:50,height:5000}})['r']).toEqual({x:0,y:0});expect(edgePath({x:0,y:0,width:500},{x:600,y:0})).toContain('M 500 ');});});

describe('Field anchors',()=>{it('uses visible field offsets instead of default node boundary points',()=>{expect(edgePath({x:0,y:10},{x:350,y:20},248,248,105,145)).toContain('M 360 115');expect(edgePath({x:0,y:10},{x:350,y:20},248,248,105,145)).toMatch(/350 165$/);});});

describe('RPT-21 per-source field search',()=>{
 it('matches Persian labels, normalizes keyboard variants and leaves other source instances unchanged',()=>{
  const a=[{name:'نام'},{name:'کد ملی'},{name:'نوع استخدام'}],b=[{name:'کد ملی'},{name:'تاریخ انتصاب'}];
  const queries:Record<string,string>={a:'كد ملي',b:''};
  expect(filterNodeFields(a,queries['a'])).toEqual([a[1]]);
  expect(filterNodeFields(b,queries['b'])).toEqual(b);
  expect(filterNodeFields(a,'نوع‌استخدام')).toEqual([a[2]]);
  expect(filterNodeFields(a,'')).toEqual(a);
  expect(a.length).toBe(3);
  expect(filterNodeFields(b,'پرسنل')).toEqual([]);
 });
});
