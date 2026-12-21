import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { apply, execute, read, readApprovedAbsences, workplaceToday } from '../src/domain.mjs';
import { createAttendanceLeaveReader, createLeaveHandler } from '../src/api.mjs';
import { postgresStore } from '../src/store.mjs';
import { ORIGIN, TODAY, WORK_DATE, state, grant, selection, harness } from './fixtures.mjs';

const body=(unit='day',from=WORK_DATE,to=from)=>({type:'annual',selection:selection(unit,from,to)});
const command=(s,actor,action,params,today=TODAY)=>apply(s,actor,action,params,today);
const identify=row=>({requestId:row.id,version:row.version});
function draft(s,params=body()) { return command(s,'employee','draft',params); }
function submit(s,row) { return command(s,'employee','submit',identify(row)); }
function approve(s,row) { return command(s,'reviewer','approve',identify(row)); }
const balance=(s,today=TODAY)=>read(s,'employee','self',{},today).balances[0];

test('V01 draft survives unregistered schedule or balance without pretending zero',()=>{
  const s=state(); const d=draft(s);
  assert.equal(balance(s).availableMinutes,null);
  assert.throws(()=>submit(s,d),/balance_unregistered/);
  delete s.schedules.employee;
  assert.throws(()=>submit(s,d),/schedule_unregistered/);
  assert.deepEqual(s.requests,[d]);
});

test('V02 half-day reservations and V07 cancellation restore original lot exactly once',()=>{
  const s=state(); const opening=command(s,'owner','grant',grant());
  const r=submit(s,draft(s,body('pm')));
  assert.equal(r.minutes,240);
  assert.equal(balance(s).confirmedMinutes,3840);
  assert.equal(balance(s).reservedMinutes,240);
  assert.equal(balance(s).availableMinutes,3600);
  let approved=approve(s,r);
  assert.equal(approved.allocations[0].lotId,opening.id);
  assert.equal(balance(s).confirmedMinutes,3600);
  assert.equal(balance(s).reservedMinutes,0);
  assert.equal(readApprovedAbsences(s,'employee',WORK_DATE,WORK_DATE)[0].startMinute,780);
  const cancelledPending=command(s,'employee','requestCancel',identify(approved));
  assert.equal(readApprovedAbsences(s,'employee',WORK_DATE,WORK_DATE).length,1);
  approved=command(s,'reviewer','reject',identify(cancelledPending));
  assert.equal(balance(s).availableMinutes,3600);
  const retry=command(s,'employee','requestCancel',identify(approved));
  const decision=execute(s,'reviewer','approve',identify(retry),'cancel-decision',TODAY);
  assert.equal(decision.result.state,'cancelled');
  assert.equal(execute(s,'reviewer','approve',identify(retry),'cancel-decision',TODAY).replayed,true);
  assert.equal(s.journal.filter(item=>item.action==='cancelled').length,1);
  assert.equal(balance(s).availableMinutes,3840);
  assert.deepEqual(readApprovedAbsences(s,'employee',WORK_DATE,WORK_DATE),[]);
});

test('V03 concurrent drafts can reserve a one-day balance only once via API',async()=>{
  const {api}=harness();
  assert.equal((await api('/grant',{actor:'owner',body:grant(480)})).status,200);
  const rows=await Promise.all([api('/draft',{body:body()}),api('/draft',{body:body('day','2026-12-22')})]);
  const submitted=await Promise.all(rows.map(row=>api('/submit',{body:identify(row.data.result)})));
  assert.deepEqual(submitted.map(r=>r.status).sort(),[200,409]);
  assert.equal(submitted.find(r=>r.status===409).data.error,'insufficient_balance');
  assert.equal((await api('/self')).data.balances[0].availableMinutes,0);
});

test('V04 hours exclude lunch, holidays and weekend, and detect overlaps across types',()=>{
  const s=state(); command(s,'owner','grant',grant());
  const holidayRange=read(s,'employee','preview',body('day','2026-12-24','2026-12-27'),TODAY);
  assert.equal(holidayRange.minutes,480);
  assert.deepEqual([...new Set(holidayRange.slots.map(slot=>slot.day))],['2026-12-24']);
  const hourly={type:'annual',selection:{...selection('hour'),startMinute:660,endMinute:840}};
  const r=submit(s,draft(s,hourly));
  assert.equal(r.minutes,120);
  const unpaid=draft(s,{...body('pm'),type:'unpaid'});
  assert.throws(()=>submit(s,unpaid),/overlap/);
  assert.throws(()=>dateOnlyInvalid(s),/invalid_date/);
});
function dateOnlyInvalid(s) { return draft(s,body('day','2026-02-30')); }

test('V05 return/reject/withdraw each free a reservation and retain audit',()=>{
  const s=state(); command(s,'owner','grant',grant(480));
  let r=submit(s,draft(s));
  r=command(s,'reviewer','return',identify(r)); assert.equal(balance(s).availableMinutes,480);
  r=submit(s,r);
  command(s,'reviewer','reject',identify(r)); assert.equal(balance(s).availableMinutes,480);
  r=submit(s,draft(s));
  command(s,'employee','withdraw',identify(r)); assert.equal(balance(s).availableMinutes,480);
  assert.deepEqual(s.journal.filter(j=>['rejected','withdrawn'].includes(j.action)).map(j=>j.action),['rejected','withdrawn']);
});

test('V06 amendment reserves only difference and restores original after rejection',()=>{
  const s=state(); command(s,'owner','grant',grant(480));
  const original=approve(s,submit(s,draft(s,body('pm'))));
  let change=submit(s,draft(s,{...body(),parentId:original.id}));
  assert.equal(balance(s).confirmedMinutes,240);
  assert.equal(balance(s).reservedMinutes,240);
  assert.throws(()=>command(s,'employee','requestCancel',identify(original)),/change_pending/);
  command(s,'reviewer','reject',identify(change));
  assert.equal(balance(s).availableMinutes,240);
  assert.equal(readApprovedAbsences(s,'employee',WORK_DATE,WORK_DATE).length,1);
  change=submit(s,draft(s,{...body(),parentId:original.id}));
  approve(s,change);
  assert.equal(balance(s).confirmedMinutes,0);
  assert.equal(readApprovedAbsences(s,'employee',WORK_DATE,WORK_DATE).length,2);
});

test('V08 changed schedule cannot approve; cross-year deductions preserve exact sources',()=>{
  const s=state();
  const g0=command(s,'owner','grant',grant());
  const g1=command(s,'owner','grant',grant(3840,2027));
  const r=submit(s,draft(s,body('day','2026-12-31','2027-01-04')));
  assert.equal(r.minutes,960);
  assert.deepEqual(r.allocations.map(it=>it.lotId),[g0.id,g1.id]);
  s.schedules.employee.revision='s2';
  assert.throws(()=>approve(s,r),/reconfirmation_required/);
  const fresh=submit(s,command(s,'reviewer','return',identify(r)));
  assert.equal(approve(s,fresh).minutes,960);
});

test('V09 reviewer reassignment, self-review and private team fields',()=>{
  const s=state(); command(s,'owner','grant',grant());
  const r=submit(s,draft(s,body('am')));
  s.employees.employee.approvers=['outsider','employee'];
  assert.throws(()=>approve(s,r),/forbidden/);
  assert.throws(()=>command(s,'employee','approve',identify(r)),/forbidden/);
  assert.throws(()=>read(s,'peer','admin',{employee:'employee'},TODAY),/forbidden/);
  command(s,'outsider','approve',identify(r));
  assert.deepEqual(Object.keys(read(s,'peer','team',{from:WORK_DATE,to:WORK_DATE},TODAY)[0]).sort(),
    ['day','employee','endMinute','requestId','startMinute','timeZone','version']);
  assert.deepEqual(read(s,'outsider','team',{from:WORK_DATE,to:WORK_DATE},TODAY),[]);
});

test('V10 old approval replay cannot revive cancelled absence and reader is explicit',async()=>{
  const s=state(); command(s,'owner','grant',grant());
  const r=submit(s,draft(s));
  const a=execute(s,'reviewer','approve',identify(r),'old-approval',TODAY).result;
  approve(s,command(s,'employee','requestCancel',identify(a)));
  assert.equal(execute(s,'reviewer','approve',identify(r),'old-approval',TODAY).replayed,true);
  const store={read:(_,operation)=>operation(s),write:()=>assert.fail('attendance integration wrote')};
  const reader=createAttendanceLeaveReader({enabled:true,store,allowRead:ctx=>ctx.authorized});
  const args={tenant:'tenant',employee:'employee',from:WORK_DATE,to:WORK_DATE};
  await assert.rejects(()=>reader({authorized:false},args),/forbidden/);
  assert.deepEqual(await reader({authorized:true},args),[]);
});

test('administrator can accrue each month once and transfer capped expiring lots',()=>{
  const s=state();
  assert.throws(()=>command(s,'employee','grant',grant()),/forbidden/);
  command(s,'owner','grant',grant(1600));
  const accrual={employee:'employee',type:'annual',period:'2026-11'};
  const earned=command(s,'owner','accrual',accrual);
  assert.equal(earned.minutes,320);
  assert.throws(()=>command(s,'owner','accrual',accrual),/grant_exists/);
  const transfer={employee:'employee',type:'annual',fromYear:2026};
  assert.throws(()=>command(s,'owner','carryover',transfer),/carryover_unavailable/);
  const carried=command(s,'owner','carryover',transfer,'2027-01-01');
  assert.equal(carried.minutes,960);
  assert.equal(balance(s,'2027-01-01').availableMinutes,960);
  assert.throws(()=>command(s,'owner','carryover',transfer,'2027-01-01'),/carryover_exists/);
  assert.equal(balance(s,'2027-04-01').availableMinutes,null);
  assert.equal(s.transfers[0].allocations.reduce((sum,a)=>sum+a.minutes,0),960);
});

test('HTTP mount is default off, identity/CSRF scoped, predictable static paths',async()=>{
  const {api,handler}=harness();
  const disabled=createLeaveHandler();
  assert.equal((await disabled(new Request(ORIGIN+'/workplace/leave'))).status,404);
  assert.equal(await handler(new Request(ORIGIN+'/workplace/attendance')),null);
  assert.equal((await api('/self',{actor:null})).status,401);
  assert.equal((await api('/draft',{body:body(),csrf:'wrong'})).status,403);
  assert.equal((await api('/draft',{body:body(),origin:'https://else.invalid'})).status,403);
  assert.equal((await api('/admin?employee=employee',{actor:'peer'})).status,403);
  const req=path=>new Request(ORIGIN+path,{headers:{'x-fixture-actor':'employee'}});
  const html=await handler(req('/workplace/leave'));
  assert.equal(html.status,200);
  assert.match(html.headers.get('content-security-policy'),/script-src 'self'/);
  assert.match(await html.text(),/내 휴가/);
  assert.equal((await handler(req('/workplace/leave/nope'))).status,404);
  assert.equal((await handler(req('/workplace/leave/i18n.mjs'))).status,200);
});

test('PostgreSQL store describes one transaction, parameter binding and rollback on error',async()=>{
  const commands=[];
  let released=false;
  const client={
    async query(sql,args=[]) {
      commands.push({sql,args});
      return {rows:[{state:state()}],rowCount:1};
    },
    release(){released=true},
  };
  const store=postgresStore({connect:async()=>client});
  const result=await store.write('tenant',s=>s.schemaVersion);
  assert.equal(result,1); assert.equal(released,true);
  assert.match(commands[2].sql,/FOR UPDATE/);
  assert.deepEqual(commands[2].args,['tenant']);
  assert.equal(commands.at(-1).sql,'COMMIT');
  await assert.rejects(()=>store.write('tenant',()=>{throw Error('fixture');}),/fixture/);
  assert.equal(commands.at(-1).sql,'ROLLBACK');
  assert.equal(workplaceToday(new Date('2026-12-20T18:00:00Z')),'2026-12-21');
});

test('migration owns only Leave names and rollback never destroys records',async()=>{
  const migration=await readFile(new URL('../sql/001-expand.sql',import.meta.url),'utf8');
  const grants=await readFile(new URL('../sql/002-runtime-grants.sql',import.meta.url),'utf8');
  const rollback=await readFile(new URL('../sql/002-runtime-rollback.sql',import.meta.url),'utf8');
  for (const sql of [migration,grants,rollback]) {
    assert.doesNotMatch(sql,/\b(?:DROP|TRUNCATE|DELETE FROM|attendance\.)\b/i);
  }
  assert.match(migration,/CREATE TABLE IF NOT EXISTS dice_leave\.tenant_state/);
  assert.match(grants,/TO dice_leave_runtime/);
  assert.match(rollback,/REVOKE UPDATE/);
});
