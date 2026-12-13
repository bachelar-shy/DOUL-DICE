import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Disposable PostgreSQL verification module for PRJ-G11 atomic weekly allocation copy.
// Coordinator invokes checkStaffingCopyPg({pool, people, phases, creator, member, project}) inside
// a disposable Postgres fixture (same contract as mono-classification-pg.mjs).
export async function checkStaffingCopyPg({pool,people,phases,creator,member,project}){
 const op=()=>randomUUID();
 const phase=await phases.create(creator,project,{name:'Staffing copy phase',forecast_start:'2026-12-01',forecast_finish:'2027-01-31'},op());
 const s1=await people.create(creator,project,{phase_id:phase.id,person_id:member,work_date:'2026-12-08',kind:'allocation',minutes:180,note:'Tue copy src',reason:'Seed source 1'},op());
 const s2=await people.create(creator,project,{phase_id:phase.id,person_id:member,work_date:'2026-12-10',kind:'allocation',minutes:120,note:'Thu copy src',reason:'Seed source 2'},op());
 // Seed actual timesheet entry on target date to prove weekly copy never mutates actual work.
 const actual=await people.create(member,project,{phase_id:phase.id,person_id:member,work_date:'2026-12-15',kind:'actual',minutes:90,note:'Own actual',reason:'Seed actual'},op());
 const req={
  phase_id:phase.id,person_id:member,
  source_week_start:'2026-12-07',
  target_week_starts:['2026-12-14','2026-12-21'],
  expected_sources:[{id:s1.id,expected_revision:s1.revision},{id:s2.id,expected_revision:s2.revision}],
  reason:'Atomic multi-week copy fixture'
 };
 // Non-manager denied (403).
 await assert.rejects(people.copyWeek(member,project,req,op()),{status:403});
 // Stale source revision denied (409).
 await assert.rejects(people.copyWeek(creator,project,{...req,expected_sources:[{id:s1.id,expected_revision:9},{id:s2.id,expected_revision:s2.revision}]},op()),{status:409});
 // Atomic multi-week copy succeeds, keeps sources unchanged, keeps actual untouched, and replays idempotently.
 const copyOp=op();
 const copied=await people.copyWeek(creator,project,req,copyOp);
 assert.equal(copied.targets.length,4);
 assert.deepEqual(copied.targets.map(t=>[t.work_date,t.minutes,t.state]),[
  ['2026-12-15',180,'planned'],['2026-12-17',120,'planned'],
  ['2026-12-22',180,'planned'],['2026-12-24',120,'planned']
 ]);
 assert.deepEqual(await people.copyWeek(creator,project,req,copyOp),copied);
 await assert.rejects(people.copyWeek(creator,project,{...req,reason:'Altered replay'},copyOp),{status:409});
 // Source allocations remain unchanged (still revision 1, planned).
 for(const s of [s1,s2]){
  const hist=await people.history(creator,project,s.id);
  assert.equal(hist.items.length,1);assert.equal(hist.items[0].state,'planned');
 }
 // Actual timesheet remains untouched.
 const actualHist=await people.history(member,project,actual.id);
 assert.equal(actualHist.items.length,1);assert.equal(actualHist.items[0].state,'draft');
 // Overlap on target week rolls back atomically with zero partial inserts (2026-12-28 clean, 2026-12-21 overlaps).
 const countBefore=(await pool.query("SELECT count(*)::int AS n FROM dice_project_execution.work_versions WHERE project_id=$1",[project])).rows[0].n;
 await assert.rejects(people.copyWeek(creator,project,{...req,target_week_starts:['2026-12-28','2026-12-21']},op()),{status:409});
 const countAfter=(await pool.query("SELECT count(*)::int AS n FROM dice_project_execution.work_versions WHERE project_id=$1",[project])).rows[0].n;
 assert.equal(countAfter,countBefore);
 // Out-of-phase target rejected (422) with zero writes.
 await assert.rejects(people.copyWeek(creator,project,{...req,target_week_starts:['2027-02-01']},op()),{status:422});
 console.log('PASS PRJ_G11_STAFFING_COPY_DB atomic multi-week copy, source/actual preservation, idempotent replay, overlap rollback and phase bounds');
}
