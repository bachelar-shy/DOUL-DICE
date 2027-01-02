// Native PostgreSQL Tasks v1. No legacy Task database or account mapping.
// All actor IDs come from the verified DICE session, never from request data.
import {savePersonalOrder} from './personal-order.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {authorizeTaskSource} from '../postgres-messages.mjs';
import {nativeView,ownedActiveOrderRows,taskSources,maskTask} from './native-view.mjs';
import {preferenceOperations,mutatePreference,prepareDelete,consumeDelete} from './task-preferences.mjs';
import {recurrenceDates} from './recurrence-dates.mjs';
import {createTaskDraftAnalyzer} from './task-drafts.mjs';
import {taskHistory} from './level1-history.mjs';
import {ruleDates} from './recurrence-rule-dates.mjs';
import {saveRule,changeRule,materializeRule} from './recurrence-rules.mjs';
import {captureSourceFiles,sourceFileVersions} from './source-file-versions.mjs';
import {createRequesterCheck,requesterCheckLink} from './requester-checks.mjs';
import {duplicateDraftHints} from './draft-duplicates.mjs';
import {replayTaskHistory} from './history-replay.mjs';
import {taskDescription} from './task-description.mjs';
import {createProjectRegistry,projectAccount as account,assertProjectAccess as projectAccess,projectAdmin as admin,categoryManager,bumpProjectUsers as bump,listMemberProjects} from '../projects/registry.mjs';
import {createProjectService} from '../projects/overview.mjs';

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
async function category(c,id,actor,{write=false}={}){
 const {rows:[r]}=await c.query('SELECT * FROM dice_tasks.categories WHERE id=$1 FOR SHARE',[uuid(id)]);
 if(!r||(write&&!r.enabled))throw denied();await projectAccess(c,r.project_id,actor,{write});return r
}
async function item(c,id,actor,{write=false,allowDeleted=false,participant=true}={}){
 const {rows:[r]}=await c.query('SELECT i.*,i.planned_on::text AS planned_on,cat.project_id,p.archived_at AS project_archived_at FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.projects p ON p.id=cat.project_id WHERE i.id=$1 FOR '+(write?'UPDATE OF i':'SHARE OF i'),[uuid(id)]);
 if(!r||(!allowDeleted&&r.deleted_at))throw missing();
 await projectAccess(c,r.project_id,actor,{write});
 const {rows:[a]}=await c.query('SELECT * FROM dice_tasks.assignments WHERE item_id=$1'+(write?' FOR UPDATE':''),[r.id]);
 // Only owner/requester may read full records. Project colleagues get summary-only list.
 if(r.owner_id!==actor&&(!participant||a?.requester_id!==actor))throw missing();
 if(write&&(await taskSources(c,r.id,actor)).restricted)throw denied();
 return {...r,assignment:a||null,requesterCheck:await requesterCheckLink(c,r.id)}
}
async function deadlineEvent(c,id,actor,kind,due,assignmentId=null,reason=null){
 await c.query('INSERT INTO dice_tasks.deadline_events(item_id,assignment_id,kind,due_at,actor_id,reason) VALUES($1,$2,$3,$4,$5,$6)',[id,assignmentId,kind,due,actor,reason])
}
async function event(c,row,actor,kind,details={}){
 await c.query('INSERT INTO dice_tasks.events(item_id,revision,actor_id,kind,details) VALUES($1,$2,$3,$4,$5)',[row.id,row.revision,actor,kind,JSON.stringify(details)])
}
async function audience(c,row){
 const ids=[row.owner_id,row.created_by];if(row.assignment)ids.push(row.assignment.requester_id,row.assignment.assignee_id);
 if(row.visibility==='project'&&row.project_id){
  const {rows}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles p ON p.user_id=m.user_id WHERE m.project_id=$1 AND p.enabled=1',[row.project_id]);ids.push(...rows.map(x=>x.user_id))
 }
 return ids
}
async function touch(c,row,actor,kind,details={},patch={},assignmentAfter=undefined){
 const entries=Object.entries(patch);
 // patch keys are static server-side names, not derived from request keys.
 const allowed=['title','description','category_id','visibility','kind','counterparty','status','priority','planned_on','due_at','completed_at'];
 if(entries.some(([key])=>!allowed.includes(key)))throw Error('Invalid internal patch');
 const {rows:[next]}=await c.query('UPDATE dice_tasks.items SET revision=revision+1,updated_at=clock_timestamp()'+entries.map(([k],i)=>','+k+'=$'+(i+2)).join('')+' WHERE id=$1 RETURNING *,planned_on::text AS planned_on',[row.id,...entries.map(([,v])=>v)]);
 await event(c,next,actor,kind,{...details,...taskHistory({before:row,after:next,assignmentBefore:row.assignment,assignmentAfter})});await bump(c,await audience(c,{...row,...next}));
 return next
}
async function receipt(c,actor,op,key,fp){
 const {rows:[r]}=await c.query('SELECT fingerprint,item_id FROM dice_tasks.command_receipts WHERE actor_id=$1 AND operation=$2 AND request_id=$3',[actor,op,key]);
 if(r&&r.fingerprint!==fp)throw fail(409,'Request ID was already used for different data');return r?.item_id||null
}
async function saveReceipt(c,actor,op,key,fp,id){await c.query('INSERT INTO dice_tasks.command_receipts(actor_id,operation,request_id,fingerprint,item_id) VALUES($1,$2,$3,$4,$5)',[actor,op,key,fp,id])}
function assignmentDto(a,row){return a?{id:a.id,item_id:a.item_id,requester:a.requester_id,assignee:a.assignee_id,state:a.state,requested_due:iso(a.requested_due),committed_due:iso(a.committed_due),proposed_due:iso(a.proposed_due),proposal_note:a.proposal_note,revision:num(a.revision),action_status:row.status}:null}
function dto(r,now,{includeDescription=false}={}){
 return {id:r.id,category:r.category_id,project_id:r.project_id,project_archived:!!r.project_archived_at,category_name:r.category_name,user:r.owner_id,user_name:r.owner_name,created_by:r.created_by,title:r.title,...(includeDescription?{description:r.description??''}:{}),task_type:r.kind,visibility:r.visibility,actor:r.counterparty,status:r.status,display_status:r.status==='active'&&+new Date(r.due_at)<+now?'overdue':r.status,due:iso(r.due_at),task_priority:r.priority,planned_on:r.planned_on?String(r.planned_on).slice(0,10):null,completed_at:iso(r.completed_at),deleted_at:iso(r.deleted_at),revision:num(r.revision),created_at:iso(r.created_at),updated_at:iso(r.updated_at)}
}
async function fullItem(c,row,actor,now){
 const {rows:[names]}=await c.query('SELECT u.name AS owner_name,cat.name AS category_name FROM public.users u,dice_tasks.categories cat WHERE u.id=$1 AND cat.id=$2',[row.owner_id,row.category_id]);
 const out=dto({...row,...names},now,{includeDescription:true});
 const {rows:subtasks}=await c.query('SELECT id,title,position,done FROM dice_tasks.subtasks WHERE item_id=$1 AND deleted_at IS NULL ORDER BY position',[row.id]);
 const {rows:comments}=await c.query('SELECT c.id,c.author_id,u.name AS author_name,c.body AS text,c.created_at FROM dice_tasks.comments c JOIN public.users u ON u.id=c.author_id WHERE c.item_id=$1 ORDER BY c.created_at,c.id LIMIT 200',[row.id]);
 const {rows:events}=await c.query('SELECT seq::text AS event_id,kind,revision,actor_id,details,recorded_at AS at FROM dice_tasks.events WHERE item_id=$1 ORDER BY revision DESC LIMIT 200',[row.id]);
 const {rows:deadlines}=await c.query('SELECT id,kind,due_at,actor_id,reason,created_at FROM dice_tasks.deadline_events WHERE item_id=$1 ORDER BY id',[row.id]);
 const source=await taskSources(c,row.id,actor);
 const assignment=assignmentDto(row.assignment,row);
 if(source.restricted)return {task:maskTask(out),assignment:assignment?{...assignment,proposal_note:null}:null,subtasks:[],comments:[],events:[],deadlines:deadlines.map(({reason,...d})=>d),sources:[],source_files:[]};
 const replay=replayTaskHistory(events);
 const current=taskHistory({after:{...row,revision:1}}).initial;
 const same=replay.complete&&replay.revision===num(row.revision)&&Object.keys(current).every(k=>JSON.stringify(current[k])===JSON.stringify(replay.state[k]));
 const history_integrity={complete:!!same,revision:num(row.revision),checked_events:events.length,issues:replay.complete&&!same?[{reason:'current_state_mismatch'}]:replay.issues};
 return {task:{...out,delete_reason:row.delete_reason,source_linked:source.linked},history_integrity,assignment,requester_check:row.requesterCheck?{assignment_id:row.requesterCheck.assignment_id,action_item_id:row.requesterCheck.action_item_id,state:row.requesterCheck.state,action_status:row.requesterCheck.action_status,requested_due:iso(row.requesterCheck.requested_due),committed_due:iso(row.requesterCheck.committed_due)}:null,subtasks,comments,events,deadlines,sources:source.sources,source_files:await sourceFileVersions(c,row.id,actor,source.sources)}
}
function sources(raw){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>10)throw bad();
 const links=raw.map(v=>{object(v);if(!Number.isSafeInteger(v.revision)||v.revision<0)throw bad();return {roomId:str(v.roomId,200),messageId:str(v.messageId,200),revision:v.revision}});
 if(new Set(links.map(x=>x.messageId)).size!==links.length||new Set(links.map(x=>x.roomId)).size>1)throw bad();return links
}
export function createPostgresTasks(pool,{clock=()=>new Date(),draftProvider=null,recurrenceScheduler=false,aiStatus=null,projectLinks=false,projectAdapters={}}={}){
 if(!pool||typeof pool.connect!=='function')throw Error('PostgreSQL pool required');
 const transaction=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const projectRegistry=createProjectService(pool,{registry:createProjectRegistry(pool),messengerLinks:projectLinks,adapters:projectAdapters});
 let service;const analyzer=createTaskDraftAnalyzer({provider:draftProvider,catalog:actor=>service.catalog(actor),clock});
 const ruleDeps={account,category,item,taskSources,bump,deadlineEvent,event};
 let timer=null,inflight=null;
 const tick=()=>{if(inflight)return inflight;inflight=(async()=>{let created=0,processed=0;for(let i=0;i<4;i++){const r=await transaction(c=>materializeRule(c,clock(),ruleDeps));if(!r.processed)break;processed++;created+=r.created}return {created,processed}})().finally(()=>{inflight=null});return inflight};
 async function createTask(actor,data,rawSources,guard=null){
   object(data);
    const key=uuid(data.create_request_id),title=str(data.title,300),catId=uuid(data.category),kind=choice(data.task_type,['action','followup']),visibility=choice(data.visibility??'private',['private','project']),counterparty=str(data.actor??'',100,0),assigned=data.assign_employee?str(data.assign_employee,100):null,links=sources(rawSources);
    if(assigned&&(kind!=='followup'||assigned===actor||data.promise_due))throw bad();
    if(links.length&&visibility==='project')throw fail(400,'Message-linked work must be private in v1');
    const description=taskDescription(data.description??''),fp=digest({title,description,catId,kind,visibility,counterparty,assigned,links,preset:data.preset,custom:data.custom??null,requested_due:data.requested_due??null,promise_due:data.promise_due??null});
    return transaction(async c=>{
     const me=await account(c,actor);if(assigned)admin(me);
     // Lock the actor row for create idempotency, including concurrent retries.
     await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
     if(guard)await guard.before(c,{actor,key,categoryId:catId,kind,visibility,links,assigned});
     const old=await receipt(c,actor,'create',key,fp);if(old){await item(c,old,actor);const {rows:[check]}=await c.query('SELECT x.check_item_id FROM dice_tasks.requester_checks x JOIN dice_tasks.assignments a ON a.id=x.assignment_id WHERE a.item_id=$1',[old]);const result={created_task_id:old,requester_check_id:check?.check_item_id??null,replayed:true};if(guard)await guard.after(c,result);return result}
     const now=clock(),cat=await category(c,catId,actor,{write:true});
     if(visibility==='project'&&!cat.project_id)throw bad();
     let assigneeAccount=null;if(assigned){assigneeAccount=await account(c,assigned);await projectAccess(c,cat.project_id,assigned,{write:true})}
     for(const link of links){await authorizeTaskSource(c,link.roomId,actor,link.messageId,{expectedRevision:link.revision});if(assigned)await authorizeTaskSource(c,link.roomId,assigned,link.messageId,{expectedRevision:link.revision})}
     const due=assigned?future(data.requested_due,now):deadline(data,now);
     const requested=!assigned&&kind==='followup'&&data.requested_due?future(data.requested_due,now):null;
     const promise=!assigned&&kind==='followup'&&data.promise_due?future(data.promise_due,now):null;
     const owner=assigned??actor;
     const {rows:[r]}=await c.query('INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,description,kind,visibility,counterparty,due_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',[catId,owner,actor,title,description,assigned?'action':kind,visibility,counterparty,due]);
     let a=null;
     if(assigned){({rows:[a]}=await c.query("INSERT INTO dice_tasks.assignments(item_id,requester_id,assignee_id,state,requested_due) VALUES($1,$2,$3,'pending',$4) RETURNING *",[r.id,actor,assigned,due]));await deadlineEvent(c,r.id,actor,'requested',due,a.id)}
     else {await deadlineEvent(c,r.id,actor,kind==='followup'?'check':'execution',due);if(requested)await deadlineEvent(c,r.id,actor,'requested',requested);if(promise)await deadlineEvent(c,r.id,actor,'committed',promise)}
     for(const link of links){
      await c.query('INSERT INTO dice_tasks.message_links(item_id,room_id,message_id,edit_revision,linked_by) VALUES($1,$2,$3,$4,$5)',[r.id,link.roomId,link.messageId,link.revision||null,actor]);
      await captureSourceFiles(c,r.id,actor,link,assigned);
     }
     const requesterCheck=a?await createRequesterCheck(c,{assignment:a,row:r,actor,checkDue:deadline(data,now),assigneeName:assigneeAccount.name,links},{deadlineEvent,event,captureSourceFiles}):null;
     await event(c,r,actor,'created',{assignment_id:a?.id??null,requester_check_id:requesterCheck,...taskHistory({after:r,assignmentAfter:a})});await saveReceipt(c,actor,'create',key,fp,r.id);await bump(c,await audience(c,{...r,project_id:cat.project_id,assignment:a}));
     const result={created_task_id:r.id,requester_check_id:requesterCheck,replayed:false};if(guard)await guard.after(c,result);return result
    })
 }
 service=Object.freeze({
  // In-process only, not an exposed nativeTasksRoute action. Same transaction as source guard and Task insert.
  createReviewedTask(actor,data,rawSources,guard){if(typeof guard?.before!=='function'||typeof guard?.after!=='function')throw bad();return createTask(actor,data,rawSources,guard)},
  tickRecurrences:tick,
  start(){if(recurrenceScheduler===true&&!timer){const run=()=>void tick().catch(()=>console.warn('Native Tasks recurrence tick failed'));timer=setInterval(run,60000);timer.unref();run()}},
  async close(){if(timer){clearInterval(timer);timer=null}if(inflight)await inflight.catch(()=>{})},
  draftEnabled:!!analyzer,
  async aiUsage(actor){await transaction(async c=>admin(await account(c,actor)));return aiStatus?{enabled:true,...await aiStatus()}:{enabled:false}},
  async analyzeDraft(actor,data){
   if(!analyzer)throw fail(404,'Not found');const result=await analyzer(actor,data);
   return transaction(async c=>{await account(c,actor);
    for(const d of result.drafts)if(d.category!==null){const cat=await category(c,d.category,actor,{write:true});if((cat.project_id??null)!==d.project_id)throw denied()}
    const categories=[...new Set(result.drafts.map(d=>d.category).filter(Boolean))];if(!categories.length)return result;
    const {rows}=await c.query("SELECT i.id,i.title,i.category_id AS category,i.kind AS task_type,i.due_at AS due FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id WHERE i.owner_id=$1 AND i.category_id=ANY($2::uuid[]) AND i.deleted_at IS NULL AND i.status<>'done' AND (cat.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=cat.project_id AND m.user_id=$1)) ORDER BY i.due_at,i.id LIMIT 1001",[actor,categories]);
    const own=[];for(const r of rows.slice(0,1000))if(!(await taskSources(c,r.id,actor)).restricted)own.push({...r,due:iso(r.due)});
    return {...result,drafts:duplicateDraftHints(result.drafts,own),duplicate_review_limited:rows.length>1000}
   })
  },
  async ready(){const {rows:[r]}=await pool.query("SELECT to_regclass('dice_tasks.schema_version') IS NOT NULL AS exists,to_regclass('dice_tasks.item_description_schema_version') IS NOT NULL AS description_ready");if(!r?.exists||!r?.description_ready)return false;const versions=(await pool.query('SELECT version FROM dice_tasks.schema_version ORDER BY version')).rows.map(x=>x.version).join(',');const description=(await pool.query('SELECT version FROM dice_tasks.item_description_schema_version ORDER BY version')).rows.map(x=>x.version).join(',');return versions==='1,2,3,4'&&description==='1'},
  async catalog(actor){return transaction(async c=>{
   const me=await account(c,actor);
   const {rows:categories}=await c.query('SELECT cat.id,cat.name,cat.project_id FROM dice_tasks.categories cat LEFT JOIN dice_tasks.projects p ON p.id=cat.project_id WHERE cat.enabled AND (cat.project_id IS NULL OR (p.archived_at IS NULL AND EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=p.id AND m.user_id=$1))) ORDER BY cat.name,cat.id',[actor]);
   return {me,categories,projects:await listMemberProjects(c,actor)}
  })},
  async list(actor){return transaction(async c=>{
   await account(c,actor);const now=clock();
   const {rows}=await c.query("SELECT i.*,i.planned_on::text AS planned_on,cat.name AS category_name,cat.project_id,u.name AS owner_name,a.requester_id FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id JOIN public.users u ON u.id=i.owner_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id WHERE i.deleted_at IS NULL AND (cat.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=cat.project_id AND m.user_id=$1)) AND (i.owner_id=$1 OR a.requester_id=$1 OR i.visibility='project') ORDER BY i.due_at,i.id LIMIT 501",[actor]);
   const out=[];for(const r of rows.slice(0,500)){
    if(r.owner_id===actor||r.requester_id===actor){const source=await taskSources(c,r.id,actor);out.push(source.restricted?maskTask(dto(r,now)):dto(r,now))}
    else out.push({id:r.id,project_id:r.project_id,category:r.category_id,category_name:r.category_name,user:r.owner_id,user_name:r.owner_name,title:r.title,status:r.status,due:iso(r.due_at),summary_only:true})
   }return {rows:out,more:rows.length>500}
  })},
  async view(actor,query,order){return transaction(async c=>nativeView(c,actor,await account(c,actor),clock(),query,dto,order))},
  async savePersonalOrder(actor,data){return transaction(async c=>{
   await account(c,actor);
   return savePersonalOrder(c,actor,data,{now:clock(),loadRows:()=>ownedActiveOrderRows(c,actor),authorize:id=>taskSources(c,id,actor)});
  })},
  async previewRecurrence(actor,data){object(data);return transaction(async c=>{
   await account(c,actor);const row=await item(c,data.source_id,actor);
   if(row.owner_id!==actor||row.assignment||row.requesterCheck||row.status==='done'||(await taskSources(c,row.id,actor)).linked)throw denied();
   if(num(row.revision)!==rev(data.expected_revision))throw conflict();
   await category(c,row.category_id,actor,{write:true});
   if(data.mode==='rule'){if(row.visibility!=='private')throw denied();return {preview_dates:ruleDates(data,clock())}}
   if(data.mode!=='batch')throw bad();
   return {preview_dates:recurrenceDates(data,clock())}
  })},
  async detail(actor,id){return transaction(async c=>{await account(c,actor);return fullItem(c,await item(c,id,actor,{allowDeleted:true}),actor,clock())})},
  projects:projectRegistry,
  canManageProjects:projectRegistry.canManageProjects,
  adminProjects:projectRegistry.adminProjects,
  async createCategory(actor,data){object(data);const name=str(data.name,150),project=data.project_id===null?null:uuid(data.project_id);
   return transaction(async c=>{await categoryManager(c,await account(c,actor),project);
    if(project){const {rows:[p]}=await c.query('SELECT archived_at FROM dice_tasks.projects WHERE id=$1 FOR SHARE',[project]);if(!p||p.archived_at)throw missing()}
    const {rows:[r]}=await c.query('INSERT INTO dice_tasks.categories(project_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING *',[project,name]);if(!r)throw fail(409,'Category name already exists');
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'category_created',r.id,JSON.stringify({name,project_id:project,revision:1})]);
    const {rows:aud}=await c.query('SELECT e.user_id FROM public.employee_profiles e WHERE e.enabled=1 AND ($1::uuid IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=$1 AND m.user_id=e.user_id))',[project]);
    await bump(c,[actor,...aud.map(x=>x.user_id)]);return {id:r.id,revision:1}
   })
  },
  async updateCategory(actor,data){object(data);const id=uuid(data.id),expected=rev(data.expected_revision),name=str(data.name,150);if(typeof data.enabled!=='boolean')throw bad();
   return transaction(async c=>{const me=await account(c,actor);
    const {rows:[r]}=await c.query('SELECT * FROM dice_tasks.categories WHERE id=$1 FOR UPDATE',[id]);if(!r)throw missing();await categoryManager(c,me,r.project_id);if(num(r.revision)!==expected)throw conflict();
    if(id==='00000000-0000-4000-8000-000000000001'&&!data.enabled)throw fail(409,'Default category must remain enabled');
    if(r.project_id&&data.enabled){const {rows:[p]}=await c.query('SELECT archived_at FROM dice_tasks.projects WHERE id=$1 FOR SHARE',[r.project_id]);if(!p||p.archived_at)throw missing()}
    if((await c.query('SELECT 1 FROM dice_tasks.categories WHERE id<>$1 AND project_id IS NOT DISTINCT FROM $2::uuid AND lower(name)=lower($3)',[id,r.project_id,name])).rowCount)throw fail(409,'Category name already exists');
    try{await c.query('UPDATE dice_tasks.categories SET name=$2,enabled=$3,revision=revision+1 WHERE id=$1',[id,name,data.enabled])}catch(e){if(e.code==='23505')throw fail(409,'Category name already exists');throw e}
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'category_changed',id,JSON.stringify({before:{name:r.name,enabled:r.enabled},after:{name,enabled:data.enabled},revision:expected+1})]);
    const {rows:aud}=await c.query('SELECT e.user_id FROM public.employee_profiles e WHERE e.enabled=1 AND ($1::uuid IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=$1 AND m.user_id=e.user_id))',[r.project_id]);
    await bump(c,[actor,...aud.map(x=>x.user_id)]);return {id,revision:expected+1}
   })
  },
  createProject:projectRegistry.createProject,
  updateProject:projectRegistry.updateProject,
  setProjectMembership:projectRegistry.setProjectMembership,
  setProjectMemberRole:projectRegistry.setProjectMemberRole,
  async command(actor,operation,data,rawSources){
   object(data);
   if(operation==='create')return createTask(actor,data,rawSources);
   if(rawSources!==undefined)throw bad();
   if(operation==='recurrence_rule_save'||operation==='recurrence_rule_state')return transaction(async c=>{await account(c,actor);return operation==='recurrence_rule_save'?saveRule(c,actor,data,clock(),ruleDeps):changeRule(c,actor,data,ruleDeps)});
   if(operation==='recurrence_create'){
    const key=uuid(data.series_request_id),sourceId=uuid(data.source_id),expected=rev(data.expected_revision);
    const fp=digest({sourceId,expected,first_due:data.first_due,frequency:data.frequency,count:data.count,preview_dates:data.preview_dates});
    return transaction(async c=>{
     await account(c,actor);await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
     const old=await receipt(c,actor,'recurrence_create',key,fp);if(old){await item(c,old,actor);return {created_task_id:old,replayed:true}}
     const row=await item(c,sourceId,actor,{write:true});
     if(row.owner_id!==actor||row.assignment||row.requesterCheck||row.status==='done'||(await taskSources(c,row.id,actor)).linked)throw denied();
     if(num(row.revision)!==expected)throw conflict();
     await category(c,row.category_id,actor,{write:true});
     const dates=recurrenceDates(data,clock());if(JSON.stringify(dates)!==JSON.stringify(data.preview_dates))throw fail(409,'Review dates before creating');
     const created=[];
     for(const [i,slot] of dates.entries()){
      const due=instant(slot),{rows:[r]}=await c.query('INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,counterparty,priority,due_at) VALUES($1,$2,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[row.category_id,actor,row.title,row.kind,row.visibility,row.counterparty,row.priority,due]);
      await deadlineEvent(c,r.id,actor,row.kind==='followup'?'check':'execution',due);
      await event(c,r,actor,'recurrence_created',{source_id:row.id,series_request_id:key,occurrence:i+1,frequency:data.frequency,...taskHistory({after:r})});created.push(r.id)
     }
     await saveReceipt(c,actor,'recurrence_create',key,fp,created[0]);await bump(c,await audience(c,row));
     return {created_task_id:created[0],created_ids:created,replayed:false}
    })
   }
   if(preferenceOperations.has(operation))return transaction(async c=>{await account(c,actor);return mutatePreference(c,actor,operation,data,{item,category,bump})});
   if(['delete_prepare','delete_task'].includes(operation))return transaction(async c=>{
    await account(c,actor);const row=await item(c,data.id,actor,{write:true});if(row.owner_id!==actor)throw denied();if(row.requesterCheck)throw conflict();if(num(row.revision)!==rev(data.expected_revision))throw conflict();
    if(operation==='delete_prepare')return prepareDelete(c,row,actor);
    const note=await consumeDelete(c,row,actor,data);
    const {rows:[next]}=await c.query('UPDATE dice_tasks.items SET deleted_at=clock_timestamp(),delete_reason=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 RETURNING *,planned_on::text AS planned_on',[row.id,note]);
    await event(c,next,actor,'deleted',{reason:note,...taskHistory({before:row,after:next})});await bump(c,await audience(c,row));return {id:row.id,revision:num(next.revision)}
   });
   if(operation==='assignment_reassign'){
    const aid=uuid(data.assignment_id),expected=rev(data.assignment_revision),key=uuid(data.request_id),assignee=str(data.assignee,100),reason=str(data.note,500);
    const fp=digest({aid,expected,assignee,reason,requested_due:data.requested_due,check_due:data.check_due});
    return transaction(async c=>{
     const me=await account(c,actor);admin(me);if(assignee===actor)throw bad();
     await c.query('SELECT id FROM public.users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
     const previous=await receipt(c,actor,operation,key,fp);
     if(previous){const saved=await item(c,previous,actor);const {rows:[check]}=await c.query('SELECT check_item_id FROM dice_tasks.requester_checks WHERE assignment_id=$1',[saved.assignment?.id]);return {created_task_id:previous,requester_check_id:check?.check_item_id??null,replayed:true}}
     const {rows:[lookup]}=await c.query('SELECT item_id FROM dice_tasks.assignments WHERE id=$1',[aid]);if(!lookup)throw missing();
     const row=await item(c,lookup.item_id,actor,{write:true}),old=row.assignment;
     if(!old||old.requester_id!==actor)throw denied();
     if(old.assignee_id===assignee)throw bad();
     if(num(old.revision)!==expected||row.status==='done'||!['pending','accepted','proposed'].includes(old.state))throw conflict();
     await category(c,row.category_id,actor,{write:true});const target=await account(c,assignee);await projectAccess(c,row.project_id,assignee,{write:true});
     const now=clock(),requested=future(data.requested_due,now),checkDue=future(data.check_due,now);
     const source=await taskSources(c,row.id,actor);if(source.restricted)throw denied();
     const links=source.sources.map(({roomId,messageId,revision})=>({roomId,messageId,revision}));
     for(const link of links){await authorizeTaskSource(c,link.roomId,actor,link.messageId,{expectedRevision:link.revision});await authorizeTaskSource(c,link.roomId,assignee,link.messageId,{expectedRevision:link.revision})}
     // Keep only pinned attachment versions. No copying messages/comments or
     // completed subtasks from the previous assignee to a new employee.
     const {rows:[pinned]}=await c.query('SELECT count(*)::int AS n FROM dice_tasks.source_files WHERE item_id=$1',[row.id]);
     const currentFiles=await sourceFileVersions(c,row.id,assignee,source.sources);if(currentFiles.length!==pinned.n)throw conflict();
     const {rows:[next]}=await c.query("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,counterparty,priority,due_at) VALUES($1,$2,$3,$4,'action','private','',$5,$6) RETURNING *",[row.category_id,assignee,actor,row.title,row.priority,requested]);
     const {rows:[replacement]}=await c.query("INSERT INTO dice_tasks.assignments(item_id,requester_id,assignee_id,state,requested_due) VALUES($1,$2,$3,'pending',$4) RETURNING *",[next.id,actor,assignee,requested]);
     await deadlineEvent(c,next.id,actor,'requested',requested,replacement.id,reason);
     for(const link of links){await c.query('INSERT INTO dice_tasks.message_links(item_id,room_id,message_id,edit_revision,linked_by) VALUES($1,$2,$3,$4,$5)',[next.id,link.roomId,link.messageId,link.revision||null,actor])}
     await c.query('INSERT INTO dice_tasks.source_files(item_id,message_id,part,sha256,size,filename,mime) SELECT $1,message_id,part,sha256,size,filename,mime FROM dice_tasks.source_files WHERE item_id=$2',[next.id,row.id]);
     const check=await createRequesterCheck(c,{assignment:replacement,row:next,actor,checkDue,assigneeName:target.name,links},{deadlineEvent,event,captureSourceFiles});
     await event(c,next,actor,'assignment_replacement_created',{previous_assignment_id:aid,previous_item_id:row.id,requester_check_id:check,...taskHistory({after:next,assignmentAfter:replacement})});
     await c.query("UPDATE dice_tasks.assignments SET state='cancelled',previous_state=NULL,proposed_due=NULL,proposal_note=NULL,revision=revision+1 WHERE id=$1",[aid]);
     const {rows:[after]}=await c.query('SELECT * FROM dice_tasks.assignments WHERE id=$1',[aid]);
     await touch(c,row,actor,'assignment_reassigned',{assignment_id:aid,replacement_assignment_id:replacement.id,replacement_item_id:next.id,replacement_check_id:check,reason},{status:'hold'},after);
     const {rows:[oldCheck]}=await c.query('SELECT check_item_id FROM dice_tasks.requester_checks WHERE assignment_id=$1',[aid]);
     if(oldCheck){const prior=await item(c,oldCheck.check_item_id,actor,{write:true});if(prior.status==='active')await touch(c,prior,actor,'requester_check_superseded',{replacement_check_id:check,reason},{status:'hold'})}
     await saveReceipt(c,actor,operation,key,fp,next.id);await bump(c,[actor,old.assignee_id,assignee]);
     return {created_task_id:next.id,requester_check_id:check,replayed:false}
    })
   }
   if(['assignment_accept','assignment_propose','assignment_decide','assignment_cancel','assignment_decline'].includes(operation))return transaction(async c=>{
    await account(c,actor);const aid=uuid(data.assignment_id),expected=rev(data.assignment_revision);
    const {rows:[lookup]}=await c.query('SELECT item_id FROM dice_tasks.assignments WHERE id=$1',[aid]);if(!lookup)throw missing();
    const row=await item(c,lookup.item_id,actor,{write:true}),a=row.assignment;if(!a||a.id!==aid)throw missing();if(num(a.revision)!==expected)throw conflict();if(row.status==='done')throw conflict();
    await account(c,a.requester_id);await account(c,a.assignee_id);await projectAccess(c,row.project_id,a.requester_id,{write:true});await projectAccess(c,row.project_id,a.assignee_id,{write:true});
    const now=clock(),patch={};let nextState;const assignmentDetails={};
    if(operation==='assignment_cancel'||operation==='assignment_decline'){
     if((operation==='assignment_cancel'?actor!==a.requester_id:actor!==a.assignee_id)||!['pending','accepted','proposed'].includes(a.state)||(operation==='assignment_decline'&&(a.state==='accepted'||a.previous_state==='accepted')))throw denied();
     const note=str(data.note,500);nextState=operation==='assignment_cancel'?'cancelled':'declined';patch.status='hold';assignmentDetails.reason=note;
     await c.query('UPDATE dice_tasks.assignments SET state=$2,previous_state=NULL,proposed_due=NULL,proposal_note=NULL,revision=revision+1 WHERE id=$1',[aid,nextState]);
    }else if(operation==='assignment_accept'){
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
    const {rows:[assignmentAfter]}=await c.query('SELECT * FROM dice_tasks.assignments WHERE id=$1',[aid]);
    const result=await touch(c,row,actor,operation,{assignment_id:aid,state:nextState,...assignmentDetails},patch,assignmentAfter);return {id:row.id,revision:num(result.revision),assignment_revision:expected+1}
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
    if(row.assignment&&['cancelled','declined'].includes(row.assignment.state)&&operation!=='reply_add')throw conflict();
    if(operation==='edit_task'){
     if(row.requesterCheck&&((data.category!==undefined&&data.category!==row.category_id)||data.actor!==undefined||data.requested_due||data.promise_due))throw bad();
     if(row.assignment&&data.category!==undefined&&data.category!==row.category_id)throw bad();
     patch.title=str(data.title,300);
     if(data.description!==undefined)patch.description=taskDescription(data.description);
     if(row.kind==='followup'&&!row.assignment){
      if(data.actor!==undefined)patch.counterparty=str(data.actor,100,0);
      // New values append history, never silently erase old commitments.
      for(const [field,k] of [['requested_due','requested'],['promise_due','committed']])if(data[field]){
       const due=instant(data[field]);
       const {rows:[old]}=await c.query('SELECT due_at FROM dice_tasks.deadline_events WHERE item_id=$1 AND kind=$2 ORDER BY id DESC LIMIT 1',[row.id,k]);
       if(iso(old?.due_at)!==iso(due)){await deadlineEvent(c,row.id,actor,k,future(data[field],now))}
      }
     }
     if(data.category!==undefined&&uuid(data.category)!==row.category_id){const cat=await category(c,data.category,actor,{write:true});if(cat.project_id!==row.project_id)throw fail(400,'Cross-project move not implemented');patch.category_id=cat.id}
    }else if(operation==='classify'){
     if(row.assignment||row.requesterCheck)throw conflict();patch.kind=choice(data.task_type,['action','followup']);if(patch.kind===row.kind)throw conflict();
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
     const title=str(data.title,300),{rows:[s]}=await c.query('INSERT INTO dice_tasks.subtasks(item_id,title,position) SELECT $1,$2,COALESCE(max(position),0)+1 FROM dice_tasks.subtasks WHERE item_id=$1 RETURNING id,title,position,done',[row.id,title]);details.subtask_id=s.id;details.subtask={initial:s}
    }else if(operation==='subtask_check'||operation==='subtask_delete'){
     const sid=uuid(data.subtask_id);if(operation==='subtask_check'&&typeof data.checked!=='boolean')throw bad();
     const {rows:[old]}=await c.query('SELECT id,title,position,done,deleted_at FROM dice_tasks.subtasks WHERE id=$1 AND item_id=$2 AND deleted_at IS NULL FOR UPDATE',[sid,row.id]);if(!old)throw missing();
     const result=operation==='subtask_check'?await c.query('UPDATE dice_tasks.subtasks SET done=$3 WHERE id=$1 AND item_id=$2 RETURNING id,title,position,done,deleted_at',[sid,row.id,data.checked]):await c.query('UPDATE dice_tasks.subtasks SET deleted_at=clock_timestamp() WHERE id=$1 AND item_id=$2 RETURNING id,title,position,done,deleted_at',[sid,row.id]);
     details.subtask_id=sid;details.subtask={before:old,after:result.rows[0]};if(operation==='subtask_check')details.checked=data.checked
    }else if(operation==='reply_add'){
     const body=str(data.text,1500),fp=digest({id:row.id,body});
     if(await receipt(c,actor,'reply_add',key,fp))return {id:row.id,replayed:true,revision:num(row.revision)};
     const {rows:[comment]}=await c.query('INSERT INTO dice_tasks.comments(item_id,author_id,request_id,body) VALUES($1,$2,$3,$4) RETURNING id',[row.id,actor,key,body]);details.comment_id=comment.id;await saveReceipt(c,actor,'reply_add',key,fp,row.id)
    }
    const next=await touch(c,row,actor,operation,details,patch);return {id:next.id,revision:num(next.revision)}
   })
  }
 });return service
}
