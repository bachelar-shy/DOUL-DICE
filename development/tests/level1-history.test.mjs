import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taskHistory} from '../services/tasks/level1-history.mjs';
const base={id:'task-a',revision:'1',title:'Initial',status:'active',due_at:new Date('2026-12-07T08:00Z'),planned_on:'2026-12-07',updated_at:new Date('2026-12-06T03:00Z'),unrelated:'must-not-serialize'};
test('versioned initial state and exact changes are whitelisted',()=>{
 const start=taskHistory({after:base});
 assert.equal(start.history_version,1);assert.equal(start.initial.title,'Initial');assert.equal(start.initial.due_at,'2026-12-07T08:00:00.000Z');assert.equal(start.initial.unrelated,undefined);
 const next={...base,revision:'2',title:'Edited',planned_on:'2026-12-08'};
 const audit=taskHistory({before:base,after:next});
 assert.deepEqual(audit.changes,{title:{before:'Initial',after:'Edited'},planned_on:{before:'2026-12-07',after:'2026-12-08'}});
 assert.equal(audit.operation_at,'2026-12-06T03:00:00.000Z');
});
test('assignment state records are independent of execution completion',()=>{
 const a={id:'a',state:'pending',revision:'1'},b={...a,state:'accepted',revision:'2'};
 const audit=taskHistory({before:base,after:{...base,revision:'2'},assignmentBefore:a,assignmentAfter:b});
 assert.deepEqual(audit.changes,{});assert.deepEqual(audit.assignment.changes.state,{before:'pending',after:'accepted'});
 assert.equal(audit.assignment.changes.revision.after,'2');
});
test('identity and revision discontinuities rejected',()=>{
 assert.throws(()=>taskHistory({before:base,after:{...base,id:'different',revision:2}}),/identity/);
 assert.throws(()=>taskHistory({before:base,after:{...base,revision:3}}),/revision/);
 assert.throws(()=>taskHistory({after:{...base,revision:4}}),/revision/);
});
