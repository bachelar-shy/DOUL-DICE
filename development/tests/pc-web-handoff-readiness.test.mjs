import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
import {createMailTaskHandoffs} from '../services/mail/task-handoffs.mjs';
import {createMailCalendarHandoffs} from '../services/mail/calendar-handoffs.mjs';
import {mailHandoffStoreReady} from '../services/mail/handoff-readiness.mjs';
const stores=['dice_mail.task_handoffs','dice_mail.calendar_handoffs'];
const uuid='00000000-0000-4000-8000-000000000001';
const actor='fixture-owner';
function fixture(ready={}){
 const reads=[],writes=[];
 const pool={async query(sql,params){
  assert.match(sql,/has_schema_privilege/);assert.match(sql,/has_table_privilege/);assert.match(sql,/'SELECT'/);assert.match(sql,/'INSERT'/);
  assert.ok(stores.includes(params[0]));reads.push(params[0]);const result=ready[params[0]];
  if(result instanceof Error)throw result;return {rows:[{ok:result===undefined?true:result}]};
 }};
 const noWrite=()=>{writes.push('unexpected');throw Error('Unexpected work before readiness')};
 const shared={mailLinks:{assertLinkedSource:noWrite},assertProjectAccess:noWrite};
 const nativeTasks={async createReviewedTask(actor,data,sources,guard){await guard.before(pool,{});noWrite()}};
 const calendar={ready:async()=>true,async createReviewedEvent(actor,calendarId,data,op,guard){await guard.before(pool,{});noWrite()}};
 const mail={ready:async()=>true};
 const task=createMailTaskHandoffs(pool,{...shared,nativeTasks});
 const events=createMailCalendarHandoffs(pool,{...shared,calendar,authorizeEventSource:noWrite});
 return {pool,reads,writes,task,events,router:(opts={})=>createPhase2Routes({calendar,mail,schemaCheck:async()=>true,mailTaskHandoffs:task,mailCalendarHandoffs:events,...opts})};
}
test('configured handoff routes require explicit readiness adapters',()=>{
 assert.throws(()=>fixture().router({mailTaskHandoffs:{}}),/schema gate required/);
 assert.throws(()=>fixture().router({mailCalendarHandoffs:{}}),/schema gate required/);
});
test('all provisioned handoff stores pass the startup gate',async()=>{const f=fixture();assert.equal(await f.router().ready(),true);assert.deepEqual(f.reads,[stores[1],stores[0]])});
test('missing Calendar handoff store prevents server startup',async()=>{const f=fixture({[stores[1]]:false});assert.equal(await f.router().ready(),false);assert.deepEqual(f.reads,[stores[1]])});
test('missing Tasks handoff store prevents server startup',async()=>{const f=fixture({[stores[0]]:false});assert.equal(await f.router().ready(),false);assert.deepEqual(f.reads,[stores[1],stores[0]])});
test('disabled optional handoffs need no schema',async()=>{const f=fixture({[stores[0]]:false,[stores[1]]:false});const r=f.router({mailTaskHandoffs:null,mailCalendarHandoffs:null});assert.equal(await r.ready(),true);assert.equal(r.capabilities.mail_task_handoff,false);assert.equal(r.capabilities.mail_calendar_handoff,false);assert.deepEqual(f.reads,[])});
test('missing relation and permission failures are not readiness',async()=>{for(const code of ['42501','42P01','3F000']){const f=fixture({[stores[0]]:Object.assign(Error('unavailable'),{code})});assert.equal(await f.task.ready(),false);assert.equal(await f.router().ready(),false)}});
test('unexpected connection failure is surfaced, not silently swallowed',async()=>{const e=Object.assign(Error('offline'),{code:'08006'});const f=fixture({[stores[1]]:e});await assert.rejects(f.router().ready(),err=>err===e)});
test('request-time gate refuses Mail Task creation before any write',async()=>{const f=fixture({[stores[0]]:false});await assert.rejects(f.task.create(actor,uuid,uuid,{confirm:true,acknowledgeExisting:true,task_type:'action',source_version:1,relation_revision:1,project_revision:1,category:uuid,title:'fixture',due:'2026-12-14T09:00:00+07:00'},uuid),{status:503});assert.deepEqual(f.writes,[])});
test('request-time gate refuses Mail Calendar creation before any write',async()=>{const f=fixture({[stores[1]]:false});await assert.rejects(f.events.create(actor,uuid,uuid,{confirm:true,source_version:1,relation_revision:1,project_revision:1,calendar_id:uuid,title:'fixture',time:{allDay:false,zone:'Asia/Bangkok',startsAt:'2026-12-14T09:00:00+07:00',endsAt:'2026-12-14T10:00:00+07:00'}},uuid),{status:503});assert.deepEqual(f.writes,[])});
test('readiness helper rejects unknown relation names',async()=>{await assert.rejects(mailHandoffStoreReady(fixture().pool,'public.users'),/Unknown Mail handoff store/)});
