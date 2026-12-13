import test from 'node:test';
import assert from 'node:assert/strict';
import {plannedTeamItem} from '../services/project-execution/team-plan-math.mjs';
test('team fee plan derives minutes or percent with exact integer rounding and bounds',()=>{
 const base={person_id:'p',rate:'25000',budget:'8100000'};
 assert.deepEqual(plannedTeamItem({...base,mode:'basis_points',amount:1000}),{person_id:'p',mode:'basis_points',amount:1000,planned_minutes:1944,budget_minor:'810000'});
 assert.equal(plannedTeamItem({...base,mode:'minutes',amount:1944}).budget_minor,'810000');
 assert.throws(()=>plannedTeamItem({...base,mode:'basis_points',amount:10001}));
 assert.throws(()=>plannedTeamItem({...base,rate:'0',mode:'minutes',amount:1}));
 assert.throws(()=>plannedTeamItem({...base,mode:'minutes',amount:99999}));
});
