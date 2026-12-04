/// <reference types="jasmine" />
import {CreateTableRelationCommand,UpdateTableRelationCommand,TableRelationFindAllDTO} from '../../../Services/Report-client';
import {newJoinCondition,setJoinKind,setJoinSide,completeJoinCondition} from './join-condition.model';
describe('Join conditions',()=>{
 it('preserves literal conditions through generated client serialization',()=>{
  const condition=newJoinCondition();condition.column='Type';condition.values=['10'];
  const command=new CreateTableRelationCommand({conditions:[condition]});
  expect(command.toJSON().conditions).toEqual([condition]);
  const saved=TableRelationFindAllDTO.fromJS({conditions:[condition]});
  expect(saved.conditions?.[0].values).toEqual(['10']);
  const update=new UpdateTableRelationCommand({conditions:[],applyToExistingReports:true});
  expect(update.toJSON().applyToExistingReports).toBeTrue();expect(update.toJSON().conditions).toEqual([]);
 });
 it('switches sides and validates composite column references',()=>{
  const condition=newJoinCondition();condition.column='Org';
  setJoinKind(condition,'column');condition.otherColumn='Org';
  expect(completeJoinCondition(condition,['Org'],['Org'])).toBeTrue();
  setJoinSide(condition,'src');expect(condition.otherSide).toBe('dest');
  expect(completeJoinCondition(condition,['Org'],['Org'])).toBeFalse();
 });
});
describe('RPT-25 registered relation transformations',()=>{
 it('serializes both transformation chains and clears stale operands on side changes',()=>{
  const c=newJoinCondition();c.column='Birth';setJoinKind(c,'column');c.otherColumn='Year';
  c.transformations=[{function:'left',arguments:{length:'4'}},{function:'toInteger',arguments:{}}];
  c.otherTransformations=[{function:'toInteger',arguments:{}}];
  const cmd=new CreateTableRelationCommand({conditions:[c]});
  expect(cmd.toJSON().conditions[0].transformations).toEqual(c.transformations);
  expect(TableRelationFindAllDTO.fromJS({conditions:[c]}).conditions?.[0].otherTransformations).toEqual(c.otherTransformations);
  setJoinSide(c,'src');expect(c.transformations).toBeNull();expect(c.otherTransformations).toBeNull();
 });
});
