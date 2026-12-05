import {createHash} from 'node:crypto';
import {ruleDates} from './recurrence-rule-dates.mjs';
import {taskHistory} from './level1-history.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid recurrence rule request');
const id=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw bad();return v.toLowerCase()};
const revision=v=>{if(!Number.isSafeInteger(v)||v<1)throw bad();return v};
const utc=v=>new Date(v+':00+07:00');
async function audit(c,owner,kind,rule,details){
 await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[owner,kind,rule.id,JSON.stringify(details)]);
}
async function eligible(c,row,owner,{category,taskSources}){
 if(row.owner_id!==owner||row.assignment||row.requesterCheck||row.deleted_at||row.visibility!=='private'||(await taskSources(c,row.id,owner)).linked)throw fail(403,'Task access unavailable');
 return category(c,row.category_id,owner,{write:true})
}
export async function saveRule(c,actor,d,now,deps){
 const ruleId=id(d.rule_id),source=id(d.source_id),expected=revision(d.expected_revision);
 const fingerprint=createHash('sha256').update(JSON.stringify([source,expected,d.first_due,d.last_due,d.frequency,d.preview_dates])).digest('hex');
 await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
 const {rows:[old]}=await c.query('SELECT owner_id,fingerprint,revision FROM dice_tasks.recurrence_rules WHERE id=$1',[ruleId]);
 if(old){if(old.owner_id!==actor)throw fail(404,'Task not found');if(old.fingerprint!==fingerprint)throw fail(409,'Request ID was already used for different data');return {id:ruleId,revision:Number(old.revision),replayed:true}}
 const row=await deps.item(c,source,actor,{write:true});
 await eligible(c,row,actor,deps);
 if(row.status==='done'||Number(row.revision)!==expected)throw fail(409,'Task changed; refresh and retry');
 const dates=ruleDates(d,now);
 if(JSON.stringify(dates)!==JSON.stringify(d.preview_dates))throw fail(409,'Review dates before creating');
 const {rows:[rule]}=await c.query('INSERT INTO dice_tasks.recurrence_rules(id,owner_id,source_id,source_revision,category_id,title,kind,counterparty,priority,frequency,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',[ruleId,actor,row.id,row.revision,row.category_id,row.title,row.kind,row.counterparty,row.priority,d.frequency,fingerprint]);
 await c.query('INSERT INTO dice_tasks.recurrence_slots(rule_id,due_at) SELECT $1,unnest($2::timestamptz[])',[ruleId,dates.map(utc)]);
 await audit(c,actor,'recurrence_rule_created',rule,{source_id:row.id,source_revision:expected,count:dates.length,revision:1});
 await deps.bump(c,[actor]);return {id:ruleId,revision:1,replayed:false}
}
export async function changeRule(c,actor,d,deps){
 const ruleId=id(d.id),expected=revision(d.expected_revision);
 if(!['active','paused','stopped'].includes(d.state))throw bad();
 const {rows:[r]}=await c.query('SELECT * FROM dice_tasks.recurrence_rules WHERE id=$1 AND owner_id=$2 FOR UPDATE',[ruleId,actor]);
 if(!r)throw fail(404,'Task not found');
 if(Number(r.revision)!==expected)throw fail(409,'Task changed; refresh and retry');
 if(!({active:['paused','stopped'],paused:['active','stopped']})[r.state]?.includes(d.state))throw fail(409,'Invalid recurrence state transition');
 if(d.state==='active'){
  const source=await deps.item(c,r.source_id,actor,{write:true});await eligible(c,source,actor,deps);
  if(source.category_id!==r.category_id)throw fail(409,'Recurrence source changed category');
 }
 await c.query('UPDATE dice_tasks.recurrence_rules SET state=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1',[r.id,d.state]);
 await audit(c,actor,'recurrence_rule_state',r,{before:r.state,after:d.state,revision:expected+1,actor_kind:'user'});
 await deps.bump(c,[actor]);return {id:r.id,revision:expected+1}
}
export async function visibleRules(c,actor,categoryIds){
 const {rows}=await c.query("SELECT r.id,r.title,r.state,r.revision,r.category_id,r.frequency,(SELECT count(*)::int FROM dice_tasks.recurrence_slots s WHERE s.rule_id=r.id) AS count,(SELECT count(*)::int FROM dice_tasks.recurrence_slots s WHERE s.rule_id=r.id AND s.item_id IS NOT NULL) AS generated,(SELECT min(s.due_at) FROM dice_tasks.recurrence_slots s WHERE s.rule_id=r.id AND s.item_id IS NULL) AS next_due FROM dice_tasks.recurrence_rules r WHERE r.owner_id=$1 AND r.category_id=ANY($2::uuid[]) ORDER BY r.created_at DESC,r.id LIMIT 100",[actor,categoryIds]);
 return rows.map(r=>({...r,revision:Number(r.revision),accessible:true}))
}
// Process one rule under a transaction. Every generated slot and task, audit,
// deadline and notification commits atomically. Multiple workers can race safely.
export async function materializeRule(c,now,deps){
 const {rows:[r]}=await c.query("SELECT r.* FROM dice_tasks.recurrence_rules r WHERE r.state='active' AND EXISTS(SELECT 1 FROM dice_tasks.recurrence_slots s WHERE s.rule_id=r.id AND s.item_id IS NULL AND s.due_at<=$1) ORDER BY (SELECT min(s.due_at) FROM dice_tasks.recurrence_slots s WHERE s.rule_id=r.id AND s.item_id IS NULL),r.id LIMIT 1 FOR UPDATE OF r SKIP LOCKED",[new Date(+now+86400000)]);
 if(!r)return {processed:false,created:0};
 try{
  await deps.account(c,r.owner_id);
  const source=await deps.item(c,r.source_id,r.owner_id,{write:true});
  await eligible(c,source,r.owner_id,deps);
  if(source.category_id!==r.category_id)throw fail(403,'Task access unavailable');
 }catch(e){
  if(![403,404].includes(e.status))throw e;
  await c.query("UPDATE dice_tasks.recurrence_rules SET state='paused',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1",[r.id]);
  await audit(c,r.owner_id,'recurrence_rule_state',r,{before:'active',after:'paused',reason:'source_or_access_unavailable',actor_kind:'scheduler'});
  await deps.bump(c,[r.owner_id]);return {processed:true,created:0,paused:true}
 }
 const {rows:slots}=await c.query('SELECT due_at FROM dice_tasks.recurrence_slots WHERE rule_id=$1 AND item_id IS NULL AND due_at<=$2 ORDER BY due_at LIMIT 12',[r.id,new Date(+now+86400000)]);
 for(const slot of slots){
  const {rows:[task]}=await c.query("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,counterparty,priority,due_at) VALUES($1,$2,$2,$3,$4,'private',$5,$6,$7) RETURNING *",[r.category_id,r.owner_id,r.title,r.kind,r.counterparty,r.priority,slot.due_at]);
  await deps.deadlineEvent(c,task.id,r.owner_id,r.kind==='followup'?'check':'execution',slot.due_at);
  await deps.event(c,task,r.owner_id,'recurrence_generated',{rule_id:r.id,source_id:r.source_id,source_revision:Number(r.source_revision),actor_kind:'scheduler',...taskHistory({after:task})});
  await c.query('UPDATE dice_tasks.recurrence_slots SET item_id=$3,generated_at=clock_timestamp() WHERE rule_id=$1 AND due_at=$2',[r.id,slot.due_at,task.id])
 }
 const {rows:[pending]}=await c.query('SELECT count(*)::int AS n FROM dice_tasks.recurrence_slots WHERE rule_id=$1 AND item_id IS NULL',[r.id]);
 await c.query("UPDATE dice_tasks.recurrence_rules SET state=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1",[r.id,pending.n?'active':'complete']);
 await audit(c,r.owner_id,'recurrence_generated',r,{count:slots.length,remaining:pending.n,actor_kind:'scheduler'});
 await deps.bump(c,[r.owner_id]);return {processed:true,created:slots.length}
}
