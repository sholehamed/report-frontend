/// <reference types="jasmine" />
import {autoLayout,mergeLayout,edgePath} from './diagram-layout';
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

describe('Field anchors',()=>{it('uses visible field offsets instead of default node boundary points',()=>{expect(edgePath({x:0,y:10},{x:350,y:20},248,248,105,145)).toContain('M 256 115');expect(edgePath({x:0,y:10},{x:350,y:20},248,248,105,145)).toMatch(/350 165$/);});});
