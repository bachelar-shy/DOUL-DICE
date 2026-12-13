import assert from 'node:assert/strict';
import {ownTaskBadgeCounts} from '../services/tasks/badge-counts.mjs';
// Transaction-local synthetic rows. Rolled back before the ordinary fixture
// starts; no production identities or tasks and no permanent fixture changes.
export async function checkTaskBadgeCounts({pool,actor,member,other,project,category,general,now,pass}){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  async function add(owner,cat,due,status='active',deleted=false){
   await c.query("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,due_at,status,completed_at,deleted_at,delete_reason) VALUES($1,$2,$2,'Badge boundary fixture','action',$3,$4,CASE WHEN $4='done' THEN $5::timestamptz END,CASE WHEN $6 THEN $5::timestamptz END,CASE WHEN $6 THEN 'Fixture deleted' END)",[cat,owner,due,status,now.toISOString(),deleted])
  }
  const prior=new Date(+now-1).toISOString(),same=now.toISOString();
  await add(member,general,prior);
  await add(member,general,same);
  await add(member,general,'2026-12-06T16:59:59.999Z');
  await add(member,general,'2026-12-06T17:00:00.000Z');
  await add(member,general,prior,'hold');
  await add(member,general,prior,'done');
  await add(member,general,prior,'active',true);
  await add(member,category,prior);
  await add(other,general,prior);
  assert.deepEqual(await ownTaskBadgeCounts(c,member,now),{overdue:2,due_today_or_overdue:4,day:'2026-12-06',zone:'Asia/Ho_Chi_Minh'});
  assert.equal((await ownTaskBadgeCounts(c,actor,now)).overdue,0);
  assert.equal((await ownTaskBadgeCounts(c,other,now)).overdue,1);
  await c.query('UPDATE dice_tasks.projects SET archived_at=$2 WHERE id=$1',[project,now.toISOString()]);
  assert.equal((await ownTaskBadgeCounts(c,member,now)).overdue,1);
  await c.query('UPDATE dice_tasks.projects SET archived_at=NULL WHERE id=$1',[project]);
  await c.query('DELETE FROM dice_tasks.project_members WHERE project_id=$1 AND user_id=$2',[project,member]);
  assert.equal((await ownTaskBadgeCounts(c,member,now)).due_today_or_overdue,3);
  await c.query('ROLLBACK');
 }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 pass('own task badge aggregate, precise Vietnam day boundary, archived/revoked project, no cross-owner or completed/deleted/hold count');
}
