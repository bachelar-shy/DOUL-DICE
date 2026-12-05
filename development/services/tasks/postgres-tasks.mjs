// Native PostgreSQL Tasks v1. No legacy Task database or account mapping.
// All actor IDs come from the verified DICE session, never from request data.
import {createHash,randomUUID} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {authorizeTaskSource} from '../postgres-messages.mjs';
import {nativeView,taskSources,maskTask} from './native-view.mjs';
import {preferenceOperations,mutatePreference,prepareDelete,consumeDelete} from './task-preferences.mjs';
import {recurrenceDates} from './recurrence-dates.mjs';
import {createTaskDraftAnalyzer} from './task-drafts.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid task request');
const denied=()=>fail(403,'Task access unavailable');
const missing=()=>fail(404,'Task not found');
const conflict=()=>fail(409,'Task changed; refresh and retry');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=v=>{if(typeof v!=='string'||!UUID.test(v))throw bad();return v.toLowerCase()};
const str=(v,max,min=1)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max||v.includes('\0'))throw bad();return v.trim()};
const choice=(v,values)=>{if(!values.includes(v))throw bad();return v};
const object=v=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v};
const rev=v=>{if(!Number.isSafeInteger(v)||v<1)throw bad();return v};
const num=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0)throw Error('Task revision out of range');return n};
const iso=v=>v==null?null:new Date(v).toISOString();
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const atLocal=(date)=>new Date(date.getTime()+7*3600000).toISOString().slice(0,16);
function localDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v))throw bad();
 const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw bad();return v
}
function instant(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)?$/.test(v))throw bad();
 localDate(v.slice(0,10));const [h,m]=v.slice(11,16).split(':').map(Number);if(h>23||m>59)throw bad();
 const n=new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(v)?v:v+'+07:00');
 if(!Number.isFinite(+n))throw bad();return n
}
function future(v,now){const d=instant(v);if(+d<=+now||+d>+now+366*86400000)throw fail(400,'Deadline must be in the next year');return d}
function deadline(d,now){
 const p=choice(d.preset,['2','4','6','today','tomorrow','custom']);
 if(p==='custom')return future(d.custom,now);
 if(['2','4','6'].includes(p))return new Date(+now+Number(p)*3600000);
 const day=atLocal(new Date(+now+(p==='tomorrow'?86400000:0))).slice(0,10);
 return future(day+'T17:30',now);
}
async function account(c,id){
 const {rows:[r]}=await c.query('SELECT u.id,u.name,e.role FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id WHERE u.id=$1 AND e.enabled=1 FOR SHARE OF e',[id]);
 if(!r)throw denied();return r
}
async function projectAccess(c,project,actor,{write=false}={}){
 if(project===null)return;
 const {rows:[p]}=await c.query('SELECT p.archived_at FROM dice_tasks.projects p JOIN dice_tasks.project_members m ON m.project_id=p.id WHERE p.id=$1 AND m.user_id=$2 FOR SHARE OF p,m',[project,actor]);
 if(!p||(write&&p.archived_at))throw denied()
}
async function category(c,id,actor,{write=false}={}){
 const {rows:[r]}=await c.query('SELECT * FROM dice_tasks.categories WHERE id=$1 FOR SHARE',[uuid(id)]);
 if(!r||(write&&!r.enabled))throw denied();await projectAccess(c,r.project_id,actor,{write});return r
}
async function item(c,id,actor,{write=false,allowDeleted=false,participant=true}={}){
 const {rows:[r]}=await c.query('SELECT i.*,i.planned_on::text AS planned_on,cat.project_id FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id WHERE i.id=$1 FOR '+(write?'UPDATE OF i':'SHARE OF i'),[uuid(id)]);
 if(!r||(!allowDeleted&&r.deleted_at))throw missing();
 await projectAccess(c,r.project_id,actor,{write});
 const {rows:[a]}=await c.query('SELECT * FROM dice_tasks.assignments WHERE item_id=$1'+(write?' FOR UPDATE':''),[r.id]);
 // Only owner/requester may read full records. Project colleagues get summary-only list.
 if(r.owner_id!==actor&&(!participant||a?.requester_id!==actor))throw missing();
 if(write&&(await taskSources(c,r.id,actor)).restricted)throw denied();
 return {...r,assignment:a||null}
}
async function deadlineEvent(c,id,actor,kind,due,assignmentId=null,reason=null){
 await c.query('INSERT INTO dice_tasks.deadline_events(item_id,assignment_id,kind,due_at,actor_id,reason) VALUES($1,$2,$3,$4,$5,$6)',[id,assignmentId,kind,due,actor,reason])
}
async function event(c,row,actor,kind,details={}){
 await c.query('INSERT INTO dice_tasks.events(item_id,revision,actor_id,kind,details) VALUES($1,$2,$3,$4,$5)',[row.id,row.revision,actor,kind,JSON.stringify(details)])
}
async function bump(c,ids){
 // Same durable stream as DICE messaging. Commit with the task, no separate outbox platform.
 for(const id of [...new Set(ids)].sort())await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[id])
}
async function audience(c,row){
 const ids=[row.owner_id,row.created_by];if(row.assignment)ids.push(row.assignment.requester_id,row.assignment.assignee_id);
 if(row.visibility==='project'&&row.project_id){
  const {rows}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles p ON p.user_id=m.user_id WHERE m.project_id=$1 AND p.enabled=1',[row.project_id]);ids.push(...rows.map(x=>x.user_id))
 }
 return ids
}
async function touch(c,row,actor,kind,details={},patch={}){
 const entries=Object.entries(patch);
 // patch keys are static server-side names, not derived from request keys.
 const allowed=['title','category_id','visibility','kind','counterparty','status','priority','planned_on','due_at','completed_at'];
 if(entries.some(([key])=>!allowed.includes(key)))throw Error('Invalid internal patch');
 const {rows:[next]}=await c.query('UPDATE dice_tasks.items SET revision=revision+1,updated_at=clock_timestamp()'+entries.map(([k],i)=>','+k+'=$'+(i+2)).join('')+' WHERE id=$1 RETURNING *',[row.id,...entries.map(([,v])=>v)]);
 await event(c,next,actor,kind,details);await bump(c,await audience(c,{...row,...next}));
 return next
}
async function receipt(c,actor,op,key,fp){
 const {rows:[r]}=await c.query('SELECT fingerprint,item_id FROM dice_tasks.command_receipts WHERE actor_id=$1 AND operation=$2 AND request_id=$3',[actor,op,key]);
 if(r&&r.fingerprint!==fp)throw fail(409,'Request ID was already used for different data');return r?.item_id||null
}
async function saveReceipt(c,actor,op,key,fp,id){await c.query('INSERT INTO dice_tasks.command_receipts(actor_id,operation,request_id,fingerprint,item_id) VALUES($1,$2,$3,$4,$5)',[actor,op,key,fp,id])}
function assignmentDto(a,row){return a?{id:a.id,item_id:a.item_id,requester:a.requester_id,assignee:a.assignee_id,state:a.state,requested_due:iso(a.requested_due),committed_due:iso(a.committed_due),proposed_due:iso(a.proposed_due),proposal_note:a.proposal_note,revision:num(a.revision),action_status:row.status}:null}
function dto(r,now){
 return {id:r.id,category:r.category_id,project_id:r.project_id,category_name:r.category_name,user:r.owner_id,user_name:r.owner_name,created_by:r.created_by,title:r.title,task_type:r.kind,visibility:r.visibility,actor:r.counterparty,status:r.status,display_status:r.status==='active'&&+new Date(r.due_at)<+now?'overdue':r.status,due:iso(r.due_at),task_priority:r.priority,planned_on:r.planned_on?String(r.planned_on).slice(0,10):null,completed_at:iso(r.completed_at),deleted_at:iso(r.deleted_at),revision:num(r.revision),created_at:iso(r.created_at),updated_at:iso(r.updated_at)}
}
async function fullItem(c,row,actor,now){
 const {rows:[names]}=await c.query('SELECT u.name AS owner_name,cat.name AS category_name FROM public.users u,dice_tasks.categories cat WHERE u.id=$1 AND cat.id=$2',[row.owner_id,row.category_id]);
 const out=dto({...row,...names},now);
 const {rows:subtasks}=await c.query('SELECT id,title,position,done FROM dice_tasks.subtasks WHERE item_id=$1 AND deleted_at IS NULL ORDER BY position',[row.id]);
 const {rows:comments}=await c.query('SELECT c.id,c.author_id,u.name AS author_name,c.body AS text,c.created_at FROM dice_tasks.comments c JOIN public.users u ON u.id=c.author_id WHERE c.item_id=$1 ORDER BY c.created_at,c.id LIMIT 200',[row.id]);
 const {rows:events}=await c.query('SELECT kind,revision,actor_id,details,recorded_at AS at FROM dice_tasks.events WHERE item_id=$1 ORDER BY revision DESC LIMIT 200',[row.id]);
 const {rows:deadlines}=await c.query('SELECT id,kind,due_at,actor_id,reason,created_at FROM dice_tasks.deadline_events WHERE item_id=$1 ORDER BY id',[row.id]);
 const source=await taskSources(c,row.id,actor);
 const assignment=assignmentDto(row.assignment,row);
 if(source.restricted)return {task:maskTask(out),assignment:assignment?{...assignment,proposal_note:null}:null,subtasks:[],comments:[],events:[],deadlines:deadlines.map(({reason,...d})=>d),sources:[]};
 return {task:{...out,delete_reason:row.delete_reason,source_linked:source.linked},assignment,subtasks,comments,events,deadlines,sources:source.sources}
}
function sources(raw){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>10)throw bad();
 const links=raw.map(v=>{object(v);if(!Number.isSafeInteger(v.revision)||v.revision<0)throw bad();return {roomId:str(v.roomId,200),messageId:str(v.messageId,200),revision:v.revision}});
 if(new Set(links.map(x=>x.messageId)).size!==links.length||new Set(links.map(x=>x.roomId)).size>1)throw bad();return links
}
const admin=actor=>{if(actor.role!=='super_admin')throw denied()};
export function createPostgresTasks(pool,{clock=()=>new Date(),draftProvider=null}={}){
 if(!pool||typeof pool.connect!=='function')throw Error('PostgreSQL pool required');
 const transaction=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 let service;const analyzer=createTaskDraftAnalyzer({provider:draftProvider,catalog:actor=>service.catalog(actor),clock});
 service=Object.freeze({
  draftEnabled:!!analyzer,
  async analyzeDraft(actor,data){if(!analyzer)throw fail(404,'Not found');return analyzer(actor,data)},
  async ready(){const {rows:[r]}=await pool.query("SELECT to_regclass('dice_tasks.schema_version') IS NOT NULL AS exists");if(!r?.exists)return false;return (await pool.query('SELECT version FROM dice_tasks.schema_version ORDER BY version')).rows.map(x=>x.version).join(',')==='1,2'},
  async catalog(actor){return transaction(async c=>{
   const me=await account(c,actor);
   const {rows:categories}=await c.query('SELECT cat.id,cat.name,cat.project_id FROM dice_tasks.categories cat LEFT JOIN dice_tasks.projects p ON p.id=cat.project_id WHERE cat.enabled AND (cat.project_id IS NULL OR (p.archived_at IS NULL AND EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=p.id AND m.user_id=$1))) ORDER BY cat.name,cat.id',[actor]);
   return {me,categories}
  })},
  async list(actor){return transaction(async c=>{
   await account(c,actor);const now=clock();
   const {rows}=await c.query("SELECT i.*,i.planned_on::text AS planned_on,cat.name AS category_name,cat.project_id,u.name AS owner_name,a.requester_id FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id JOIN public.users u ON u.id=i.owner_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id WHERE i.deleted_at IS NULL AND (cat.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=cat.project_id AND m.user_id=$1)) AND (i.owner_id=$1 OR a.requester_id=$1 OR i.visibility='project') ORDER BY i.due_at,i.id LIMIT 501",[actor]);
   const out=[];for(const r of rows.slice(0,500)){
    if(r.owner_id===actor||r.requester_id===actor){const source=await taskSources(c,r.id,actor);out.push(source.restricted?maskTask(dto(r,now)):dto(r,now))}
    else out.push({id:r.id,project_id:r.project_id,category:r.category_id,category_name:r.category_name,user:r.owner_id,user_name:r.owner_name,title:r.title,status:r.status,due:iso(r.due_at),summary_only:true})
   }return {rows:out,more:rows.length>500}
  })},
  async view(actor,query){return transaction(async c=>nativeView(c,actor,await account(c,actor),clock(),query,dto))},
  async previewRecurrence(actor,data){object(data);return transaction(async c=>{
   await account(c,actor);const row=await item(c,data.source_id,actor);
   if(row.owner_id!==actor||row.assignment||row.status==='done'||(await taskSources(c,row.id,actor)).linked)throw denied();
   if(num(row.revision)!==rev(data.expected_revision))throw conflict();
   await category(c,row.category_id,actor,{write:true});
   if(data.mode!=='batch')throw bad();
   return {preview_dates:recurrenceDates(data,clock())}
  })},
  async detail(actor,id){return transaction(async c=>{await account(c,actor);return fullItem(c,await item(c,id,actor,{allowDeleted:true}),actor,clock())})},
  async adminProjects(actor){return transaction(async c=>{admin(await account(c,actor));
   const {rows:projects}=await c.query('SELECT id,code,name,archived_at,revision FROM dice_tasks.projects ORDER BY name,id');
   const {rows:accounts}=await c.query('SELECT u.id,u.name,e.enabled FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id ORDER BY u.name,u.id');
   const {rows:members}=await c.query('SELECT m.project_id,m.user_id,m.role,u.name FROM dice_tasks.project_members m JOIN public.users u ON u.id=m.user_id ORDER BY u.name,u.id');
   return {projects:projects.map(p=>({...p,revision:num(p.revision),members:members.filter(m=>m.project_id===p.id)})),accounts:accounts.map(a=>({...a,enabled:Number(a.enabled)===1}))}
  })},
  async createProject(actor,data){object(data);const code=str(data.code,80),name=str(data.name,200);
   if(!Array.isArray(data.members)||data.members.length>200)throw bad();
   const members=[...new Set(data.members.map(x=>str(x,100)))];
   return transaction(async c=>{admin(await account(c,actor));
    const ids=[...new Set([actor,...members])].sort();for(const id of ids)await account(c,id);
    const {rows:[p]}=await c.query('INSERT INTO dice_tasks.projects(code,name,created_by) VALUES($1,$2,$3) RETURNING *',[code,name,actor]);
    for(const id of ids)await c.query('INSERT INTO dice_tasks.project_members(project_id,user_id,role,added_by) VALUES($1,$2,$3,$4)',[p.id,id,id===actor?'manager':'member',actor]);
    const {rows:[cat]}=await c.query('INSERT INTO dice_tasks.categories(project_id,name) VALUES($1,$2) RETURNING id',[p.id,name]);
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'project_created',p.id,JSON.stringify({members:ids})]);await bump(c,ids);
    return {project_id:p.id,category_id:cat.id,revision:num(p.revision)}
   })
  },
  async setProjectMembership(actor,data){object(data);const project=uuid(data.project_id),user=str(data.user_id,100),revision=rev(data.expected_revision);
   if(typeof data.enabled!=='boolean'||user===actor)throw bad();
   return transaction(async c=>{admin(await account(c,actor));
    const {rows:[p]}=await c.query('SELECT * FROM dice_tasks.projects WHERE id=$1 FOR UPDATE',[project]);if(!p||p.archived_at)throw missing();if(num(p.revision)!==revision)throw conflict();
    if(data.enabled){await account(c,user);await c.query("INSERT INTO dice_tasks.project_members(project_id,user_id,role,added_by) VALUES($1,$2,'member',$3) ON CONFLICT DO NOTHING",[project,user,actor])}
    else await c.query('DELETE FROM dice_tasks.project_members WHERE project_id=$1 AND user_id=$2',[project,user]);
    await c.query('UPDATE dice_tasks.projects SET revision=revision+1 WHERE id=$1',[project]);
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'membership_changed',project,JSON.stringify({user,enabled:data.enabled})]);await bump(c,[actor,user]);return {revision:revision+1}
   })
  },
  async command(actor,operation,data,rawSources){
   object(data);
   if(operation==='create'){
    const key=uuid(data.create_request_id),title=str(data.title,300),catId=uuid(data.category),kind=choice(data.task_type,['action','followup']),visibility=choice(data.visibility??'private',['private','project']),counterparty=str(data.actor??'',100,0),assigned=data.assign_employee?str(data.assign_employee,100):null,links=sources(rawSources);
    if(assigned&&(kind!=='followup'||assigned===actor||data.promise_due))throw bad();
    if(links.length&&visibility==='project')throw fail(400,'Message-linked work must be private in v1');
    const fp=digest({title,catId,kind,visibility,counterparty,assigned,links,preset:data.preset,custom:data.custom??null,requested_due:data.requested_due??null,promise_due:data.promise_due??null});
    return transaction(async c=>{
     const me=await account(c,actor);if(assigned)admin(me);
     // Lock the actor row for create idempotency, including concurrent retries.
     await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
     const old=await receipt(c,actor,'create',key,fp);if(old){await item(c,old,actor);return {created_task_id:old,replayed:true}}
     const now=clock(),cat=await category(c,catId,actor,{write:true});
     if(visibility==='project'&&!cat.project_id)throw bad();
     if(assigned){await account(c,assigned);await projectAccess(c,cat.project_id,assigned,{write:true})}
     for(const link of links){await authorizeTaskSource(c,link.roomId,actor,link.messageId,{expectedRevision:link.revision});if(assigned)await authorizeTaskSource(c,link.roomId,assigned,link.messageId,{expectedRevision:link.revision})}
     const due=assigned?future(data.requested_due,now):deadline(data,now);
     const requested=!assigned&&kind==='followup'&&data.requested_due?future(data.requested_due,now):null;
     const promise=!assigned&&kind==='followup'&&data.promise_due?future(data.promise_due,now):null;
     const owner=assigned??actor;
     const {rows:[r]}=await c.query('INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,counterparty,due_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[catId,owner,actor,title,assigned?'action':kind,visibility,counterparty,due]);
     let a=null;
     if(assigned){({rows:[a]}=await c.query("INSERT INTO dice_tasks.assignments(item_id,requester_id,assignee_id,state,requested_due) VALUES($1,$2,$3,'pending',$4) RETURNING *",[r.id,actor,assigned,due]));await deadlineEvent(c,r.id,actor,'requested',due,a.id)}
     else {await deadlineEvent(c,r.id,actor,kind==='followup'?'check':'execution',due);if(requested)await deadlineEvent(c,r.id,actor,'requested',requested);if(promise)await deadlineEvent(c,r.id,actor,'committed',promise)}
     for(const link of links)await c.query('INSERT INTO dice_tasks.message_links(item_id,room_id,message_id,edit_revision,linked_by) VALUES($1,$2,$3,$4,$5)',[r.id,link.roomId,link.messageId,link.revision||null,actor]);
     await event(c,r,actor,'created',{assignment_id:a?.id??null});await saveReceipt(c,actor,'create',key,fp,r.id);await bump(c,await audience(c,{...r,project_id:cat.project_id,assignment:a}));
     return {created_task_id:r.id,replayed:false}
    })
   }
   if(rawSources!==undefined)throw bad();
   if(operation==='recurrence_create'){
    const key=uuid(data.series_request_id),sourceId=uuid(data.source_id),expected=rev(data.expected_revision);
    const fp=digest({sourceId,expected,first_due:data.first_due,frequency:data.frequency,count:data.count,preview_dates:data.preview_dates});
    return transaction(async c=>{
     await account(c,actor);await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
     const old=await receipt(c,actor,'recurrence_create',key,fp);if(old){await item(c,old,actor);return {created_task_id:old,replayed:true}}
     const row=await item(c,sourceId,actor,{write:true});
     if(row.owner_id!==actor||row.assignment||row.status==='done'||(await taskSources(c,row.id,actor)).linked)throw denied();
     if(num(row.revision)!==expected)throw conflict();
     await category(c,row.category_id,actor,{write:true});
     const dates=recurrenceDates(data,clock());if(JSON.stringify(dates)!==JSON.stringify(data.preview_dates))throw fail(409,'Review dates before creating');
     const created=[];
     for(const [i,slot] of dates.entries()){
      const due=instant(slot),{rows:[r]}=await c.query('INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,counterparty,priority,due_at) VALUES($1,$2,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[row.category_id,actor,row.title,row.kind,row.visibility,row.counterparty,row.priority,due]);
      await deadlineEvent(c,r.id,actor,row.kind==='followup'?'check':'execution',due);
      await event(c,r,actor,'recurrence_created',{source_id:row.id,series_request_id:key,occurrence:i+1,frequency:data.frequency});created.push(r.id)
     }
     await saveReceipt(c,actor,'recurrence_create',key,fp,created[0]);await bump(c,await audience(c,row));
     return {created_task_id:created[0],created_ids:created,replayed:false}
    })
   }
   if(preferenceOperations.has(operation))return transaction(async c=>{await account(c,actor);return mutatePreference(c,actor,operation,data,{item,category,bump})});
   if(['delete_prepare','delete_task'].includes(operation))return transaction(async c=>{
    await account(c,actor);const row=await item(c,data.id,actor,{write:true});if(row.owner_id!==actor)throw denied();if(num(row.revision)!==rev(data.expected_revision))throw conflict();
    if(operation==='delete_prepare')return prepareDelete(c,row,actor);
    const note=await consumeDelete(c,row,actor,data);
    const {rows:[next]}=await c.query('UPDATE dice_tasks.items SET deleted_at=clock_timestamp(),delete_reason=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING *',[row.id,note]);
    await event(c,next,actor,'deleted',{reason:note});await bump(c,await audience(c,row));return {id:row.id,revision:num(next.revision)}
   });
   if(['assignment_accept','assignment_propose','assignment_decide'].includes(operation))return transaction(async c=>{
    await account(c,actor);const aid=uuid(data.assignment_id),expected=rev(data.assignment_revision);
    const {rows:[lookup]}=await c.query('SELECT item_id FROM dice_tasks.assignments WHERE id=$1',[aid]);if(!lookup)throw missing();
    const row=await item(c,lookup.item_id,actor,{write:true}),a=row.assignment;if(!a||a.id!==aid)throw missing();if(num(a.revision)!==expected)throw conflict();if(row.status==='done')throw conflict();
    await account(c,a.requester_id);await account(c,a.assignee_id);await projectAccess(c,row.project_id,a.requester_id,{write:true});await projectAccess(c,row.project_id,a.assignee_id,{write:true});
    const now=clock(),patch={};let nextState;
    if(operation==='assignment_accept'){
     if(actor!==a.assignee_id||a.state!=='pending')throw denied();
     if(+new Date(a.requested_due)<=+now)throw conflict();
     nextState='accepted';patch.due_at=a.requested_due;
     await c.query("UPDATE dice_tasks.assignments SET state='accepted',committed_due=requested_due,revision=revision+1 WHERE id=$1",[aid]);
     await deadlineEvent(c,row.id,actor,'committed',a.requested_due,aid)
    }else if(operation==='assignment_propose'){
     if(actor!==a.assignee_id||!['pending','accepted'].includes(a.state))throw denied();
     const due=future(data.due,now),note=str(data.note,500);nextState='proposed';
     await c.query("UPDATE dice_tasks.assignments SET previous_state=state,state='proposed',proposed_due=$2,proposal_note=$3,revision=revision+1 WHERE id=$1",[aid,due,note]);await deadlineEvent(c,row.id,actor,'proposed',due,aid,note)
    }else{
     if(actor!==a.requester_id||a.state!=='proposed'||typeof data.approve!=='boolean')throw denied();
     if(data.approve&&+new Date(a.proposed_due)<=+now)throw conflict();
     nextState=data.approve?'accepted':a.previous_state;
     await c.query('UPDATE dice_tasks.assignments SET state=$2,committed_due=CASE WHEN $3 THEN proposed_due ELSE committed_due END,proposed_due=NULL,proposal_note=NULL,previous_state=NULL,revision=revision+1 WHERE id=$1',[aid,nextState,data.approve]);
     if(data.approve)patch.due_at=a.proposed_due;
     await deadlineEvent(c,row.id,actor,data.approve?'committed':'rejected',data.approve?a.proposed_due:null,aid,a.proposal_note)
    }
    const result=await touch(c,row,actor,operation,{assignment_id:aid,state:nextState},patch);return {id:row.id,revision:num(result.revision),assignment_revision:expected+1}
   });
   const supported=['recheck','classify','edit_task','priority_set','plan_set','extend','hold','resume','done','reopen','subtask_add','subtask_check','subtask_delete','reply_add'];
   if(!supported.includes(operation))throw fail(400,'Task operation not implemented in PostgreSQL v1');
   return transaction(async c=>{
    await account(c,actor);
    // Reply retries are idempotent before checking task revision.
    const key=operation==='reply_add'?uuid(data.request_id):null;
    if(key)await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
    const row=await item(c,data.id,actor,{write:true});
    if(operation!=='reply_add'&&row.owner_id!==actor)throw denied();
    if(operation!=='reply_add'&&num(row.revision)!==rev(data.expected_revision))throw conflict();
    const now=clock(),patch={},details={};
    if(row.status==='done'&&!['reopen','reply_add'].includes(operation))throw conflict();
    if(operation==='edit_task'){
     if(row.assignment&&data.category!==undefined&&data.category!==row.category_id)throw bad();
     patch.title=str(data.title,300);
     if(row.kind==='followup'&&!row.assignment){
      if(data.actor!==undefined)patch.counterparty=str(data.actor,100,0);
      // New values append history, never silently erase old commitments.
      for(const [field,k] of [['requested_due','requested'],['promise_due','committed']])if(data[field]){
       const due=instant(data[field]);
       const {rows:[old]}=await c.query('SELECT due_at FROM dice_tasks.deadline_events WHERE item_id=$1 AND kind=$2 ORDER BY id DESC LIMIT 1',[row.id,k]);
       if(iso(old?.due_at)!==iso(due)){await deadlineEvent(c,row.id,actor,k,future(data[field],now))}
      }
     }
     if(data.category!==undefined){const cat=await category(c,data.category,actor,{write:true});if(cat.project_id!==row.project_id)throw fail(400,'Cross-project move not implemented');patch.category_id=cat.id}
    }else if(operation==='classify'){
     if(row.assignment)throw conflict();patch.kind=choice(data.task_type,['action','followup']);if(patch.kind===row.kind)throw conflict();
     patch.counterparty=patch.kind==='followup'?str(data.actor??'',100,0):'';
     if(patch.kind==='followup'){if(data.requested_due)await deadlineEvent(c,row.id,actor,'requested',future(data.requested_due,now));if(data.promise_due)await deadlineEvent(c,row.id,actor,'committed',future(data.promise_due,now))}
     await deadlineEvent(c,row.id,actor,patch.kind==='followup'?'check':'execution',row.due_at)
    }else if(operation==='recheck'){
     if(row.kind!=='followup'||row.assignment)throw conflict();
     details.outcome=choice(data.outcome,['waiting','delayed']);details.reason=str(data.note??'',500,0);
     patch.due_at=deadline(data,now);await deadlineEvent(c,row.id,actor,'check',patch.due_at,null,details.reason);
    }else if(operation==='priority_set')patch.priority=choice(data.priority,['low','normal','high']);
    else if(operation==='plan_set')patch.planned_on=data.planned_on===null?null:localDate(data.planned_on);
    else if(operation==='extend'){
     if(row.assignment)throw fail(409,'Use assignment deadline negotiation');
     patch.due_at=deadline(data,now);const note=str(data.note||data.reason,500);await deadlineEvent(c,row.id,actor,row.kind==='followup'?'check':'execution',patch.due_at,null,note);details.reason=note
    }else if(operation==='hold'){
     if(row.status!=='active')throw conflict();patch.status='hold';details.reason=str(data.note||data.reason,500)
    }else if(operation==='resume'){if(row.status!=='hold')throw conflict();patch.status='active'}
    else if(operation==='done'){
     if(row.assignment?.state!==undefined&&row.assignment.state!=='accepted')throw conflict();
     if(+new Date(row.due_at)<+now)details.reason=str(data.note||data.reason,500);
     patch.status='done';patch.completed_at=now
    }else if(operation==='reopen'){if(row.status!=='done')throw conflict();patch.status='active';patch.completed_at=null}
    else if(operation==='subtask_add'){
     const title=str(data.title,300),{rows:[s]}=await c.query('INSERT INTO dice_tasks.subtasks(item_id,title,position) SELECT $1,$2,COALESCE(max(position),0)+1 FROM dice_tasks.subtasks WHERE item_id=$1 RETURNING id',[row.id,title]);details.subtask_id=s.id
    }else if(operation==='subtask_check'||operation==='subtask_delete'){
     const sid=uuid(data.subtask_id);if(operation==='subtask_check'&&typeof data.checked!=='boolean')throw bad();
     const result=operation==='subtask_check'?await c.query('UPDATE dice_tasks.subtasks SET done=$3 WHERE id=$1 AND item_id=$2 AND deleted_at IS NULL',[sid,row.id,data.checked]):await c.query('UPDATE dice_tasks.subtasks SET deleted_at=clock_timestamp() WHERE id=$1 AND item_id=$2 AND deleted_at IS NULL',[sid,row.id]);if(!result.rowCount)throw missing();details.subtask_id=sid
    }else if(operation==='reply_add'){
     const body=str(data.text,1500),fp=digest({id:row.id,body});
     if(await receipt(c,actor,'reply_add',key,fp))return {id:row.id,replayed:true,revision:num(row.revision)};
     await c.query('INSERT INTO dice_tasks.comments(item_id,author_id,request_id,body) VALUES($1,$2,$3,$4)',[row.id,actor,key,body]);await saveReceipt(c,actor,'reply_add',key,fp,row.id)
    }
    const next=await touch(c,row,actor,operation,details,patch);return {id:next.id,revision:num(next.revision)}
   })
  }
 });return service
}
