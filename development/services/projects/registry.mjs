// Single authoritative project registry; physical Tasks v1-v4 tables retained.
import {withPgTransaction} from '../postgres-workspace.mjs';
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
export async function projectAccount(c,id){
 const {rows:[r]}=await c.query('SELECT u.id,u.name,e.role FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id WHERE u.id=$1 AND e.enabled=1 FOR SHARE OF e',[id]);
 if(!r)throw denied();return r
}
export async function assertProjectAccess(c,project,actor,{write=false}={}){
 await projectAccount(c,actor);
 if(project===null)return null;
 project=uuid(project);
 const {rows:[p]}=await c.query('SELECT p.id,p.code,p.name,p.created_at,p.archived_at,p.revision,m.role FROM dice_tasks.projects p JOIN dice_tasks.project_members m ON m.project_id=p.id WHERE p.id=$1 AND m.user_id=$2 FOR SHARE OF p,m',[project,actor]);
 if(!p||(write&&p.archived_at))throw denied();return p
}
export async function bumpProjectUsers(c,ids){
 // Same durable stream as DICE messaging. Commit with the task, no separate outbox platform.
 for(const id of [...new Set(ids)].sort())await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[id])
}
export const projectAdmin=actor=>{if(actor.role!=='super_admin')throw denied()};
export async function managedProjects(c,me){
 if(me.role==='super_admin')return null;
 const {rows}=await c.query("SELECT m.project_id FROM dice_tasks.project_members m JOIN dice_tasks.projects p ON p.id=m.project_id WHERE m.user_id=$1 AND m.role='manager' AND p.archived_at IS NULL FOR SHARE OF m,p",[me.id]);
 return rows.map(x=>x.project_id)
}
export async function categoryManager(c,me,project){
 if(me.role==='super_admin')return;
 if(!project||!(await managedProjects(c,me)).includes(project))throw denied()
}

const account=projectAccount,bump=bumpProjectUsers,admin=projectAdmin;
const projectDto=r=>({id:r.id,code:r.code,name:r.name,created_at:iso(r.created_at),archived_at:iso(r.archived_at),revision:num(r.revision),role:r.role});
export async function listMemberProjects(c,actor){
 await projectAccount(c,actor);
 const {rows}=await c.query('SELECT p.id,p.code,p.name,p.created_at,p.archived_at,p.revision,m.role FROM dice_tasks.projects p JOIN dice_tasks.project_members m ON m.project_id=p.id WHERE m.user_id=$1 ORDER BY p.name,p.id',[actor]);
 return rows.map(projectDto)
}
// The same atomic creator is used by both direct creation and approved requests.
export async function createCanonicalProject(c,actor,code,name,members){
 admin(await account(c,actor));
 const ids=[...new Set([actor,...members])].sort();for(const id of ids)await account(c,id);
 const {rows:[p]}=await c.query('INSERT INTO dice_tasks.projects(code,name,created_by) VALUES($1,$2,$3) ON CONFLICT(code) DO NOTHING RETURNING *',[code,name,actor]);if(!p)throw conflict();
 for(const id of ids)await c.query('INSERT INTO dice_tasks.project_members(project_id,user_id,role,added_by) VALUES($1,$2,$3,$4)',[p.id,id,id===actor?'manager':'member',actor]);
 const {rows:[cat]}=await c.query('INSERT INTO dice_tasks.categories(project_id,name) VALUES($1,$2) RETURNING id',[p.id,name]);
 await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'project_created',p.id,JSON.stringify({members:ids})]);await bump(c,ids);
 return {project_id:p.id,category_id:cat.id,revision:num(p.revision)}
}
const registrationDto=r=>({id:r.id,code:r.code,name:r.name,reason:r.reason,status:r.status,created_at:iso(r.created_at),reviewed_at:iso(r.reviewed_at),review_note:r.review_note,project_id:r.project_id,...(r.requester_name!==undefined?{requester_name:r.requester_name,requester_id:r.requester_id}:{})});
const requestOffset=value=>{const n=Number(value??0);if(!Number.isSafeInteger(n)||n<0||n>100000)throw bad();return n};
export function createProjectRegistry(pool){
 if(!pool||typeof pool.connect!=='function')throw Error('PostgreSQL pool required');
 const transaction=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 return Object.freeze({
  async list(actor){return transaction(async c=>{
   return {contract_version:1,projects:await listMemberProjects(c,actor)}
  })},
  async get(actor,id){return transaction(async c=>projectDto(await assertProjectAccess(c,uuid(id),actor)))},
  async canManageProjects(actor){return transaction(async c=>{const scope=await managedProjects(c,await account(c,actor));return scope===null||scope.length>0})},
  async adminProjects(actor){return transaction(async c=>{
   const scope=await managedProjects(c,await account(c,actor));if(scope!==null&&!scope.length)throw denied();
   const {rows:projects}=await c.query('SELECT id,code,name,archived_at,revision FROM dice_tasks.projects WHERE ($1::uuid[] IS NULL OR id=ANY($1)) ORDER BY name,id',[scope]);
   const {rows:accounts}=await c.query('SELECT u.id,u.name,e.enabled FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id WHERE ($1::uuid[] IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.user_id=u.id AND m.project_id=ANY($1))) ORDER BY u.name,u.id',[scope]);
   const {rows:members}=await c.query('SELECT m.project_id,m.user_id,m.role,u.name FROM dice_tasks.project_members m JOIN public.users u ON u.id=m.user_id WHERE ($1::uuid[] IS NULL OR m.project_id=ANY($1)) ORDER BY u.name,u.id',[scope]);
   const {rows:categories}=await c.query('SELECT id,project_id,name,enabled,revision FROM dice_tasks.categories WHERE ($1::uuid[] IS NULL OR project_id=ANY($1)) ORDER BY project_id NULLS FIRST,name,id',[scope]);
   return {scope:scope===null?'organization':'project',projects:projects.map(p=>({...p,revision:num(p.revision),members:members.filter(m=>m.project_id===p.id)})),accounts:accounts.map(a=>({...a,enabled:Number(a.enabled)===1})),categories:categories.map(r=>({...r,revision:num(r.revision)}))}
  })},
  async createProject(actor,data){object(data);const code=str(data.code,80),name=str(data.name,150);
   if(!Array.isArray(data.members)||data.members.length>200)throw bad();
   const members=[...new Set(data.members.map(x=>str(x,100)))];
   return transaction(c=>createCanonicalProject(c,actor,code,name,members))
  },
  async registration(actor,offset){return transaction(async c=>{
   const me=await account(c,actor),skip=requestOffset(offset);
   const {rows}=await c.query('SELECT * FROM dice_projects.registration_requests WHERE requester_id=$1 ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET $2',[actor,skip]);
   return {can_create:me.role==='super_admin',requests:rows.slice(0,50).map(registrationDto),next_offset:rows.length>50?skip+50:null}
  })},
  async requestRegistration(actor,data){object(data);const id=uuid(data.id),code=str(data.code,80),name=str(data.name,150),reason=str(data.reason,500);
   return transaction(async c=>{
    const me=await account(c,actor);if(me.role==='super_admin')throw conflict();
    const {rows:[existing]}=await c.query('SELECT * FROM dice_projects.registration_requests WHERE id=$1',[id]);
    if(existing){if(existing.requester_id!==actor||existing.code!==code||existing.name!==name||existing.reason!==reason)throw conflict();return registrationDto(existing)}
    const {rows:[r]}=await c.query('INSERT INTO dice_projects.registration_requests(id,requester_id,code,name,reason) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING *',[id,actor,code,name,reason]);if(!r)throw conflict();
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'project_registration_requested',id,JSON.stringify({code})]);return registrationDto(r)
   })
  },
  async adminRegistrationRequests(actor,offset){return transaction(async c=>{
   admin(await account(c,actor));const skip=requestOffset(offset);
   const {rows}=await c.query("SELECT r.*,u.name AS requester_name FROM dice_projects.registration_requests r JOIN public.users u ON u.id=r.requester_id ORDER BY (r.status='pending') DESC,r.created_at DESC,r.id DESC LIMIT 51 OFFSET $1",[skip]);
   return {requests:rows.slice(0,50).map(registrationDto),next_offset:rows.length>50?skip+50:null}
  })},
  async reviewRegistration(actor,data){object(data);const id=uuid(data.id),decision=choice(data.decision,['approved','rejected']),note=str(data.note,500);
   return transaction(async c=>{
    admin(await account(c,actor));
    const {rows:[old]}=await c.query('SELECT * FROM dice_projects.registration_requests WHERE id=$1 FOR UPDATE',[id]);if(!old)throw missing();if(old.status!=='pending'||old.requester_id===actor)throw conflict();
    let created=null;if(decision==='approved')created=await createCanonicalProject(c,actor,old.code,old.name,[old.requester_id]);
    const {rows:[r]}=await c.query('UPDATE dice_projects.registration_requests SET status=$2,reviewed_by=$3,reviewed_at=clock_timestamp(),review_note=$4,project_id=$5 WHERE id=$1 RETURNING *',[id,decision,actor,note,created?.project_id??null]);
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'project_registration_'+decision,id,JSON.stringify({project_id:r.project_id,note})]);await bump(c,[old.requester_id]);return registrationDto(r)
   })
  },
  async updateProject(actor,data){object(data);const id=uuid(data.id),expected=rev(data.expected_revision),name=str(data.name,200);
   if(typeof data.archived!=='boolean')throw bad();
   return transaction(async c=>{admin(await account(c,actor));
    const {rows:[old]}=await c.query('SELECT * FROM dice_tasks.projects WHERE id=$1 FOR UPDATE',[id]);if(!old)throw missing();if(num(old.revision)!==expected)throw conflict();
    const changed=!!old.archived_at!==data.archived,reason=changed?str(data.reason,500):null;
    const {rows:[next]}=await c.query('UPDATE dice_tasks.projects SET name=$2,archived_at=CASE WHEN $3 THEN COALESCE(archived_at,clock_timestamp()) ELSE NULL END,revision=revision+1 WHERE id=$1 RETURNING *',[id,name,data.archived]);
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'project_changed',id,JSON.stringify({before:{name:old.name,archived_at:iso(old.archived_at)},after:{name:next.name,archived_at:iso(next.archived_at)},reason,revision:num(next.revision)})]);
    const {rows:members}=await c.query('SELECT user_id FROM dice_tasks.project_members WHERE project_id=$1',[id]);await bump(c,[actor,...members.map(x=>x.user_id)]);return {id,revision:num(next.revision)}
   })
  },
  async setProjectMemberRole(actor,data){object(data);const project=uuid(data.project_id),user=str(data.user_id,100),expected=rev(data.expected_revision),role=choice(data.role,['manager','member']),reason=str(data.reason,500);
   return transaction(async c=>{admin(await account(c,actor));await account(c,user);
    const {rows:[p]}=await c.query('SELECT * FROM dice_tasks.projects WHERE id=$1 FOR UPDATE',[project]);if(!p||p.archived_at)throw missing();if(num(p.revision)!==expected)throw conflict();
    const {rows:[m]}=await c.query('SELECT role FROM dice_tasks.project_members WHERE project_id=$1 AND user_id=$2 FOR UPDATE',[project,user]);if(!m)throw missing();if(m.role===role)throw conflict();
    await c.query('UPDATE dice_tasks.project_members SET role=$3 WHERE project_id=$1 AND user_id=$2',[project,user,role]);
    await c.query('UPDATE dice_tasks.projects SET revision=revision+1 WHERE id=$1',[project]);
    await c.query('INSERT INTO dice_tasks.admin_events(actor_id,kind,target_id,details) VALUES($1,$2,$3,$4)',[actor,'member_role_changed',project,JSON.stringify({user,before:m.role,after:role,reason,revision:expected+1})]);await bump(c,[actor,user]);return {revision:expected+1}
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
 });
}
