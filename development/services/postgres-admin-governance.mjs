// Independent bounded governance extension. Built-in system roles are never
// editable through custom roles. Only explicitly scoped endpoints grant access.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const rows=async(c,q,p=[])=>(await c.query(q,p)).rows;
const one=async(c,q,p=[])=>(await rows(c,q,p))[0];
const known=['directory.read','employee.job.write','delegate'];
const id=x=>typeof x==='string'&&x.length>0&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
const name=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
const list=(x,max=100)=>{if(!Array.isArray(x)||x.length>max||x.some(v=>!id(v))||new Set(x).size!==x.length)throw fail(400,'Invalid governance fields');return [...x].sort()};
const subset=(a,b)=>a.every(x=>b.includes(x));
const fields=(d,k)=>{if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).length!==k.length||k.some(x=>!Object.hasOwn(d,x)))throw fail(400,'Invalid governance fields')};
const num=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const bool=x=>typeof x==='boolean';
export const defaults=()=>({revision:0,edit_name:true,edit_bio:true,edit_avatar:true,show_bio:true,show_job_title:true,show_avatar:true,moderator_recall:false,meeting_recording:true,attachments_allowed:true,attachment_download:true,max_attachment_bytes:5242880,storage_limit_bytes:null,blocked_extensions:[],retention_days:null,session_seconds:86400});
export async function governanceAvailable(c){return (await one(c,"SELECT to_regclass('dice_governance') IS NOT NULL AS present")).present}
export async function readGovernance(c,{lock=false}={}){
 if(!await governanceAvailable(c))return {available:false,policy:defaults()};
 const r=await one(c,'SELECT * FROM dice_governance WHERE singleton'+(lock?' FOR SHARE':''));
 if(!r)throw fail(503,'Governance policy unavailable');
 delete r.singleton;r.max_attachment_bytes=Number(r.max_attachment_bytes);r.storage_limit_bytes=r.storage_limit_bytes===null?null:Number(r.storage_limit_bytes);
 return {available:true,policy:r}
}
export async function setGovernance(c,d){
 const current=await readGovernance(c);if(!current.available)throw fail(503,'Governance migration required');
 const keys=Object.keys(defaults());fields(d,keys);
 if(!num(d.revision,0,2147483646)||d.revision!==current.policy.revision)throw fail(409,'Governance record changed. Refresh and try again.');
 if(keys.filter(k=>typeof defaults()[k]==='boolean').some(k=>!bool(d[k]))||!num(d.max_attachment_bytes,1,5242880)||d.storage_limit_bytes!==null&&!num(d.storage_limit_bytes,1,10995116277760)||d.retention_days!==null&&!num(d.retention_days,1,3650)||!num(d.session_seconds,300,86400))throw fail(400,'Invalid governance fields');
 const blocked=list(d.blocked_extensions,40).map(x=>x.toLowerCase());
 if(new Set(blocked).size!==blocked.length||blocked.some(x=>!/^[a-z0-9]{1,12}$/.test(x)))throw fail(400,'Invalid governance fields');
 const columns=keys.filter(k=>k!=='revision'),values=columns.map(k=>k==='blocked_extensions'?blocked:d[k]);
 await c.query('UPDATE dice_governance SET revision=revision+1,'+columns.map((k,i)=>k+'=$'+(i+1)).join(',')+' WHERE singleton',values);
 return readGovernance(c)
}
async function roleGraph(c){
 const all=await rows(c,'SELECT * FROM dice_admin_roles ORDER BY name,id'),departments=await rows(c,'SELECT id,name,parent_id FROM departments ORDER BY name,id');
 const assignments=await rows(c,'SELECT role_id,user_id FROM dice_admin_role_members ORDER BY user_id');
 const people=await rows(c,"SELECT u.id,u.name,p.department_id,p.job_title,p.role,p.enabled FROM users u JOIN employee_profiles p ON p.user_id=u.id ORDER BY u.name,u.id");
 const byId=new Map(all.map(r=>[r.id,r])),deptIds=new Set(departments.map(d=>d.id));
 function expand(roots){
  const set=new Set(roots.filter(x=>deptIds.has(x)));for(let i=0;i<departments.length;i++){let grew=false;for(const d of departments)if(set.has(d.parent_id)&&!set.has(d.id)){set.add(d.id);grew=true}if(!grew)break}
  return [...set]
 }
 function effective(r,seen=new Set()){
  if(!r||seen.has(r.id)||!r.scope_roots.every(x=>deptIds.has(x))||!r.permissions.every(x=>known.includes(x)))return null;
  const scope=expand(r.scope_roots);if(!scope.length)return null;
  if(r.parent_id){const p=effective(byId.get(r.parent_id),new Set([...seen,r.id]));if(!p||!p.permissions.includes('delegate')||!subset(r.permissions,p.permissions)||!subset(scope,p.scope))return null}
  return {...r,scope}
 }
 const grants=new Map(all.map(r=>[r.id,effective(r)]));
 function own(actor){const p=people.find(x=>x.id===actor);return !p||p.role!=='member'||Number(p.enabled)!==1?[]:assignments.filter(a=>a.user_id===actor).map(a=>grants.get(a.role_id)).filter(r=>r&&r.scope.includes(p.department_id))}
 function can(actor,permission,target){
  const p=people.find(x=>x.id===actor),t=people.find(x=>x.id===target);
  if(!p||Number(p.enabled)!==1||!t)return false;
  if(p.role==='super_admin')return true;
  return p.role==='member'&&t.role==='member'&&own(actor).some(r=>r.permissions.includes(permission)&&r.scope.includes(t.department_id))
 }
 function descendants(roots){const found=new Set(roots);for(let i=0;i<all.length;i++)for(const r of all)if(found.has(r.parent_id))found.add(r.id);return found}
 return {all,departments,assignments,people,byId,grants,expand,own,can,descendants}
}
export async function governanceCapabilities(c,actor,p){
 if(!await governanceAvailable(c))return [];
 if(p.role==='super_admin')return ['governance','role_admin','scoped_directory','meeting_admin','resource_admin'];
 if(p.role==='it_admin')return ['resource_admin'];
 if(p.role==='auditor')return ['resource_admin'];
 if(p.role!=='member')return [];
 const g=await roleGraph(c),own=g.own(actor);
 return [...(own.some(r=>r.permissions.includes('delegate'))?['role_admin']:[]),...(own.some(r=>r.permissions.includes('directory.read'))?['scoped_directory']:[])]
}
export async function readScopedDirectory(c,actor){
 if(!await governanceAvailable(c))throw fail(503,'Governance migration required');
 const g=await roleGraph(c),p=g.people.find(x=>x.id===actor);
 if(!p||Number(p.enabled)!==1||p.role!=='super_admin'&&!g.own(actor).some(r=>r.permissions.includes('directory.read')))throw fail(403,'Administrator permission required');
 const people=g.people.filter(t=>g.can(actor,'directory.read',t.id)).map(t=>({id:t.id,name:t.name,department_id:t.department_id,job_title:t.job_title,enabled:Number(t.enabled),can_edit:g.can(actor,'employee.job.write',t.id)}));
 const scope=p.role==='super_admin'?g.departments.map(d=>d.id):g.own(actor).filter(r=>r.permissions.includes('directory.read')).flatMap(r=>r.scope);
 return {people,departments:g.departments.filter(d=>scope.includes(d.id)).map(d=>({...d,parent_id:scope.includes(d.parent_id)?d.parent_id:null}))}
}
export async function scopedJob(c,actor,d){
 if(!await governanceAvailable(c))throw fail(503,'Governance migration required');
 fields(d,['id','expected_job_title','job_title']);
 if(!id(d.id)||typeof d.expected_job_title!=='string'||typeof d.job_title!=='string'||d.job_title.trim().length>100||/[\u0000-\u001f\u007f]/.test(d.job_title))throw fail(400,'Invalid governance fields');
 const g=await roleGraph(c);
 if(!g.can(actor,'directory.read',d.id)||!g.can(actor,'employee.job.write',d.id))throw fail(403,'Administrator permission required');
 const t=g.people.find(p=>p.id===d.id);if(t.job_title!==d.expected_job_title)throw fail(409,'Governance record changed. Refresh and try again.');
 await c.query('UPDATE employee_profiles SET job_title=$1 WHERE user_id=$2',[d.job_title.trim(),d.id]);
 return readScopedDirectory(c,actor)
}
export async function readRoles(c,actor){
 if(!await governanceAvailable(c))throw fail(503,'Governance migration required');
 const g=await roleGraph(c),p=g.people.find(x=>x.id===actor);
 if(!p||Number(p.enabled)!==1)throw fail(403,'Administrator permission required');
 const superUser=p.role==='super_admin',parents=superUser?g.all:g.own(actor).filter(r=>p.role==='member'&&r.permissions.includes('delegate'));
 if(!superUser&&!parents.length)throw fail(403,'Administrator permission required');
 const manageable=superUser?new Set(g.all.map(r=>r.id)):g.descendants(parents.map(r=>r.id));
 const permittedScopes=superUser?g.departments.map(d=>d.id):parents.flatMap(r=>r.scope);
 return {super_admin:superUser,permissions:known,parents:parents.map(r=>r.id),roles:g.all.filter(r=>manageable.has(r.id)&&(superUser||g.grants.has(r.id)&&!!g.grants.get(r.id))).map(r=>({...r,valid:!!g.grants.get(r.id),manageable:superUser||!parents.some(p=>p.id===r.id),member_ids:g.assignments.filter(a=>a.role_id===r.id).map(a=>a.user_id).filter(id=>superUser||g.people.some(p=>p.id===id&&p.role==='member'&&permittedScopes.includes(p.department_id)))})),departments:g.departments.filter(d=>permittedScopes.includes(d.id)).map(d=>({...d,parent_id:permittedScopes.includes(d.parent_id)?d.parent_id:null})),people:g.people.filter(p=>p.role==='member'&&Number(p.enabled)===1&&(superUser||permittedScopes.includes(p.department_id))).map(({id,name,department_id})=>({id,name,department_id}))}
}
export async function modifyRole(c,actor,d){
 const catalog=await readRoles(c,actor),g=await roleGraph(c),superUser=catalog.super_admin;
 if(!d||!['create','update','delete'].includes(d.action))throw fail(400,'Invalid governance fields');
 const old=d.action==='create'?null:g.byId.get(d.id);
 const canManage=r=>superUser||catalog.roles.some(x=>x.id===r?.id&&x.manageable);
 if(d.action!=='create'&&(!old||!canManage(old)))throw fail(403,'Administrator permission required');
 if(old&&old.revision!==d.revision)throw fail(409,'Governance record changed. Refresh and try again.');
 if(d.action==='delete'){
  fields(d,['action','id','revision']);
  if(g.all.some(r=>r.parent_id===old.id)||g.assignments.some(a=>a.role_id===old.id))throw fail(409,'Remove role assignments and child roles first');
  await c.query('DELETE FROM dice_admin_roles WHERE id=$1',[old.id]);return {id:old.id,result:await readRoles(c,actor)}
 }
 fields(d,['action','id','revision','name','parent_id','permissions','scope_roots','member_ids']);
 if(!name(d.name)||d.action==='create'&&(d.id!==null||d.revision!==0)||old&&d.parent_id!==old.parent_id)throw fail(400,'Invalid governance fields');
 const perm=list(d.permissions,known.length),roots=list(d.scope_roots,50),members=list(d.member_ids,100);
 if(!perm.length||!roots.length||perm.some(x=>!known.includes(x))||perm.includes('employee.job.write')&&!perm.includes('directory.read')||roots.some(x=>!g.departments.some(p=>p.id===x)))throw fail(400,'Invalid governance fields');
 const scope=g.expand(roots),parent=d.parent_id===null?null:g.grants.get(d.parent_id);
 if(d.parent_id!==null&&(!parent||!parent.permissions.includes('delegate')||!subset(perm,parent.permissions)||!subset(scope,parent.scope)))throw fail(403,'Role exceeds parent permission or scope');
 if(!superUser&&(d.parent_id===null||!catalog.parents.includes(d.parent_id)&&!catalog.roles.some(r=>r.id===d.parent_id&&r.manageable)))throw fail(403,'Administrator permission required');
 if(members.some(x=>!g.people.some(p=>p.id===x&&p.role==='member'&&Number(p.enabled)===1&&scope.includes(p.department_id))))throw fail(400,'Role member must be an active employee within scope');
 if(g.all.some(r=>r.id!==old?.id&&r.name.toLowerCase()===d.name.trim().toLowerCase()))throw fail(409,'Role name already exists');
 if(!old&&g.all.length>=200)throw fail(409,'Role limit reached');
 if(old){
  for(const child of g.all.filter(r=>r.parent_id===old.id))if(!perm.includes('delegate')||!subset(child.permissions,perm)||!subset(g.expand(child.scope_roots),scope))throw fail(409,'Existing child role exceeds proposed scope');
 }
 const rid=old?.id||randomUUID();
 if(old)await c.query('UPDATE dice_admin_roles SET name=$1,permissions=$2,scope_roots=$3,revision=revision+1 WHERE id=$4',[d.name.trim(),perm,roots,rid]);
 else await c.query('INSERT INTO dice_admin_roles(id,name,parent_id,permissions,scope_roots) VALUES($1,$2,$3,$4,$5)',[rid,d.name.trim(),d.parent_id,perm,roots]);
 await c.query('DELETE FROM dice_admin_role_members WHERE role_id=$1',[rid]);for(const user of members)await c.query('INSERT INTO dice_admin_role_members VALUES($1,$2)',[rid,user]);
 return {id:rid,result:await readRoles(c,actor)}
}
export async function permissionCheck(c,actor,target){
 const r=await readScopedDirectory(c,actor);
 if(!r.people.some(p=>p.id===target))throw fail(404,'Employee not found in scope');
 const g=await roleGraph(c);return {target,permissions:['directory.read','employee.job.write'].map(permission=>({permission,allowed:g.can(actor,permission,target)}))}
}
export function projectDirectoryProfile(p,policy){
 return {...p,bio:policy.show_bio?p.bio:'',job_title:policy.show_job_title?p.job_title:'',avatar_updated_at:policy.show_avatar?p.avatar_updated_at:null}
}
export async function getRoomMessageRule(c,room){
 if(!await governanceAvailable(c))return null;
 return await one(c,'SELECT * FROM dice_room_message_rules WHERE room_id=$1 FOR SHARE',[room])||null
}
export async function listRoomMessageRules(c){
 if(!await governanceAvailable(c))return {available:false,rules:[]};
 return {available:true,rules:await rows(c,'SELECT * FROM dice_room_message_rules ORDER BY room_id')}
}
export async function setRoomMessageRule(c,d){
 fields(d,['room_id','revision','edit_allowed','recall_allowed','moderator_recall','edit_seconds','recall_seconds']);
 if(!await governanceAvailable(c))throw fail(503,'Governance migration required');
 if(!id(d.room_id)||!num(d.revision,0,2147483646)||['edit_allowed','recall_allowed','moderator_recall'].some(k=>!bool(d[k]))||['edit_seconds','recall_seconds'].some(k=>d[k]!==null&&!num(d[k],1,31536000)))throw fail(400,'Invalid governance fields');
 if(!await one(c,"SELECT id FROM rooms WHERE id=$1 AND kind='group'",[d.room_id]))throw fail(404,'Group room not found');
 const old=await one(c,'SELECT revision FROM dice_room_message_rules WHERE room_id=$1',[d.room_id]);
 if((old?.revision??0)!==d.revision)throw fail(409,'Governance record changed. Refresh and try again.');
 await c.query('INSERT INTO dice_room_message_rules(room_id,edit_allowed,recall_allowed,moderator_recall,edit_seconds,recall_seconds) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(room_id) DO UPDATE SET revision=dice_room_message_rules.revision+1,edit_allowed=excluded.edit_allowed,recall_allowed=excluded.recall_allowed,moderator_recall=excluded.moderator_recall,edit_seconds=excluded.edit_seconds,recall_seconds=excluded.recall_seconds',[d.room_id,d.edit_allowed,d.recall_allowed,d.moderator_recall,d.edit_seconds,d.recall_seconds]);
 return listRoomMessageRules(c)
}
export async function assertRoomMessageRule(c,room,action,createdAt){
 const r=await getRoomMessageRule(c,room);if(!r)return;
 const t=Date.parse(createdAt),seconds=r[action+'_seconds'];
 if(!r[action+'_allowed']||seconds!==null&&(!Number.isFinite(t)||Date.now()<t||Date.now()-t>seconds*1000))throw fail(403,'Room message policy denies this action')
}
export async function mayModerateRecall(c,room,actor,sender){
 const {policy}=await readGovernance(c,{lock:true});if(!policy.moderator_recall)return false;
 const r=await getRoomMessageRule(c,room);if(!r?.moderator_recall)return false;
 return !!await one(c,"SELECT 1 FROM rooms r JOIN members m ON m.room_id=r.id AND m.user_id=$2 LEFT JOIN group_roles g ON g.room_id=r.id AND g.user_id=m.user_id WHERE r.id=$1 AND r.kind='group' AND (r.created_by=$2 OR (g.role='admin' AND r.created_by<>$3 AND NOT EXISTS(SELECT 1 FROM group_roles WHERE room_id=$1 AND user_id=$3 AND role='admin')))",[room,actor,sender])
}
export async function assertAttachmentRead(c){
 if(!(await readGovernance(c,{lock:true})).policy.attachment_download)throw fail(403,'Organization attachment access denied')
}
export async function getResources(c){
 const {available,policy}=await readGovernance(c);
 const counts=await one(c,"SELECT (SELECT count(*)::int FROM users) AS accounts,(SELECT count(*)::int FROM rooms) AS rooms,(SELECT count(*)::int FROM messages) AS messages,(SELECT count(*)::int FROM admin_audit) AS audit_events,(SELECT count(*)::int FROM message_attachments)+(SELECT count(*)::int FROM attachment_parts) AS attachment_count,(SELECT COALESCE(sum(size),0) FROM message_attachments)+(SELECT COALESCE(sum(size),0) FROM attachment_parts) AS attachment_bytes");
 const accounted=available?await one(c,'SELECT used_bytes FROM dice_storage_accounting WHERE singleton'):null;
 const meetings=(await one(c,"SELECT to_regclass('dice_meetings') IS NOT NULL AS present")).present;
 const recording=meetings?await one(c,"SELECT count(*)::int AS count,COALESCE(sum(bytes),0) AS bytes FROM dice_meeting_recordings WHERE state='ready'"):{count:0,bytes:0};
 const daily=await rows(c,"SELECT left(created_at,10) AS day,count(*)::int AS messages,count(DISTINCT sender_id)::int AS active_senders FROM messages WHERE created_at >= $1 GROUP BY left(created_at,10) ORDER BY day DESC LIMIT 30",[new Date(Date.now()-30*86400000).toISOString()]);
 const bytes=Number(counts.attachment_bytes);
 return {available,...counts,attachment_bytes:bytes,accounted_bytes:accounted?Number(accounted.used_bytes):null,accounting_consistent:accounted?Number(accounted.used_bytes)===bytes:null,storage_limit_bytes:policy.storage_limit_bytes,recordings:recording.count,recording_bytes:Number(recording.bytes),daily}
}
export async function retentionPreview(c){
 const {policy}=await readGovernance(c);if(policy.retention_days===null)return {days:null,cutoff:null,messages:0,attachment_bytes:0,mode:'preview_only'};
 const cutoff=new Date(Date.now()-policy.retention_days*86400000).toISOString();
 const count=await one(c,"SELECT count(*)::int n FROM messages WHERE created_at<$1",[cutoff]);
 const size=await one(c,"SELECT COALESCE(sum(size),0) AS n FROM (SELECT a.size FROM message_attachments a JOIN messages m ON m.id=a.message_id WHERE m.created_at<$1 UNION ALL SELECT a.size FROM attachment_parts a JOIN messages m ON m.id=a.message_id WHERE m.created_at<$1) AS files",[cutoff]);
 return {days:policy.retention_days,cutoff,messages:count.n,attachment_bytes:Number(size.n),mode:'preview_only'}
}
export async function meetingInventory(c){
 if(!(await one(c,"SELECT to_regclass('dice_meetings') IS NOT NULL AS present")).present)return {available:false,meetings:[],recordings:[]};
 // Global super-admin operational metadata only: no titles, chat content,
 // participant identities, storage paths, hashes or download links.
 return {available:true,meetings:await rows(c,"SELECT id,kind,mode,state,starts_at,started_at,ended_at,created_at,recording_state,(SELECT count(*)::int FROM dice_meeting_members mm WHERE mm.meeting_id=m.id) AS participants FROM dice_meetings m ORDER BY created_at DESC LIMIT 200"),recordings:await rows(c,"SELECT id,meeting_id,kind,state,bytes,created_at,duration_seconds FROM dice_meeting_recordings ORDER BY created_at DESC LIMIT 200")}
}
