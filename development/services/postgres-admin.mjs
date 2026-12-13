import {validLegacyPassword,LEGACY_PASSWORD_ERROR} from './password-policy.mjs';
// PostgreSQL authorizes administration. Password identity and session revocation
// stay in the SQLite identity store. Lifecycle operations stage credentials
// disabled and publish the domain account before enabling password login.
import {randomUUID} from 'node:crypto';
import {withPgTransaction} from './postgres-workspace.mjs';
import {readMessengerPolicy,updateMessengerPolicy} from './postgres-org-messenger-policy.mjs';
import {governanceAvailable,governanceCapabilities,readGovernance,setGovernance,readRoles,modifyRole,readScopedDirectory,scopedJob,permissionCheck,listRoomMessageRules,setRoomMessageRule,getResources,retentionPreview,meetingInventory} from './postgres-admin-governance.mjs';
import {invitationsAvailable,listInvitations,modifyInvitation,redeemInvitation} from './postgres-invitations.mjs';
import {organizationAvailable,withSecondaryDepartments,changePrimaryDepartment,departmentReferenced,getOrgCatalog,getStaffRecord,modifyOrgData,roomCapacityList,lockOrgCapacity} from './postgres-org-data.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const caps={member:[],org_admin:['directory','org','profiles'],it_admin:['directory','system'],auditor:['audit'],super_admin:['directory','org','profiles','system','audit','roles']};
const bounded=(value,n)=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=n&&!/[\u0000-\u001f\u007f]/.test(value);
export function createPostgresAdmin(pool,{bumpUser=async()=>{},translationStatus=()=>({enabled:false}),translationCostStatus=null}={}){
 const tx=fn=>withPgTransaction(pool,fn);
 async function profile(c,id){return (await c.query('SELECT * FROM employee_profiles WHERE user_id=$1',[id])).rows[0]}
 async function requireCap(c,id,cap){const p=await profile(c,id);if(!p||Number(p.enabled)!==1||!caps[p.role]?.includes(cap))throw fail(403,'Administrator permission required');return p}
 const sessionCap=p=>(p.role==='it_admin'||p.role==='super_admin');
 const accountsCap=p=>p.role==='org_admin'||p.role==='super_admin';
 const passwordsCap=p=>p.role==='it_admin'||p.role==='super_admin';
 const canManage=(p,target)=>p.user_id!==target.user_id&&(p.role==='super_admin'||target.role==='member');
 const accountId=id=>typeof id==='string'&&/^[a-z][a-z0-9_-]{2,39}$/.test(id);
 const jobTitle=v=>typeof v==='string'&&v.trim().length<=100&&!/[\u0000-\u001f\u007f]/.test(v);
 const state=(p,local)=>!p.enabled?'suspended':local?.credential_state==='ready'?'active':'password_pending';

 const canManageSessions=(actor,target)=>actor.user_id===target.user_id||actor.role==='super_admin'||target.role==='member';
 const lock=async c=>c.query("SELECT pg_advisory_xact_lock(hashtextextended('dice.organization.admin',0))");
 async function audit(c,actor,action,target,details={}){await c.query('INSERT INTO admin_audit(actor_id,action,target_id,details,created_at) VALUES($1,$2,$3,$4,$5)',[actor,action,target,JSON.stringify(details),new Date().toISOString()])}
 async function notify(c){for(const {id} of (await c.query('SELECT id FROM users ORDER BY id COLLATE "C"')).rows)await bumpUser(c,id)}
 const employees=async c=>withSecondaryDepartments(c,(await c.query('SELECT u.id,u.name,p.department_id,p.job_title,p.role,p.enabled FROM users u JOIN employee_profiles p ON p.user_id=u.id ORDER BY u.name COLLATE "C",u.id')).rows.map(r=>({...r,enabled:Number(r.enabled)})));
 const departments=async c=>(await c.query('SELECT id,name,parent_id FROM departments ORDER BY name COLLATE "C",id')).rows;
 async function accountInventory(c,actor,localInventory){
   await lockOrgCapacity(c);
   const own=await requireCap(c,actor,'directory');
   const local=new Map(localInventory().map(r=>[r.id,r]));
   const people=await employees(c);
   const online=new Set((await c.query('SELECT user_id FROM dice_presence WHERE expires_at>$1',[Date.now()])).rows.map(r=>r.user_id));
   return {employees:people.map(p=>{
     const entry=local.get(p.id),status=state(p,entry),manageable=canManage(own,{user_id:p.id,role:p.role});
     return {...p,status,credential_state:entry?.credential_state??'missing',active_sessions:status==='active'?(entry?.active_sessions??0):0,recently_active:status==='active'&&(entry?.active_sessions??0)>0&&online.has(p.id),latest_expiry:status==='active'?entry?.latest_expiry??null:null,can_manage_account:manageable&&accountsCap(own),can_reset_password:manageable&&passwordsCap(own)};
   }),pending_registrations:accountsCap(own)?[...local.values()].filter(r=>r.credential_state==='pending'&&!people.some(p=>p.id===r.id)).map(({id,name})=>({id,name})):[]};
 }
 async function accountActor(c,actor,kind){
   const own=await requireCap(c,actor,'directory');
   if(!(kind==='password'?passwordsCap(own):accountsCap(own)))throw fail(403,'Administrator permission required');
   return own
 }
 async function checkNoActiveMeeting(c,id){
   // Existing media grants are independent of HTTP sessions. Avoid racing
   // suspension/reset with live media; normal authorization remains enforced.
   if(!(await c.query("SELECT to_regclass('dice_meetings') IS NOT NULL AS exists")).rows[0].exists)return;
   if((await c.query("SELECT 1 FROM dice_meetings m JOIN dice_meeting_members mm ON mm.meeting_id=m.id WHERE mm.user_id=$1 AND m.state IN ('active','ringing') AND mm.state IN ('invited','pending','admitted') LIMIT 1",[id])).rowCount)throw fail(409,'End the employee’s active call or meeting first');
 }
 return {
  async employeeInventory(actor,localInventory){return tx(c=>accountInventory(c,actor,localInventory))},
  async sessionSeconds(){return tx(async c=>(await readGovernance(c)).policy.session_seconds)},
  redeemInvitation(data,local){return redeemInvitation(pool,data,{lock,audit,notify,stage:local.stage,activate:local.activate})},
  async activeSessionCount(actor,localInventory){return tx(async c=>{
   await requireCap(c,actor,'system');
   const active=new Set((await c.query('SELECT user_id FROM employee_profiles WHERE enabled=1')).rows.map(r=>r.user_id));
   return localInventory().reduce((n,p)=>n+(active.has(p.id)?p.active_sessions:0),0)
  })},
  async lifecycle(actor,data,local){
   if(!data||typeof data!=='object'||Array.isArray(data))throw fail(400,'Invalid employee action');
   const action=data.action;
   if(action==='create'||action==='create-batch'){
    const rows=action==='create'?[data]:data.accounts;
    if(!Array.isArray(rows)||!rows.length||rows.length>10)throw fail(400,'Add 1 to 10 employees at a time');
    const ids=new Set(),entries=[];
    for(const a of rows){
     if(!a||typeof a!=='object'||Array.isArray(a)||!accountId(a.id)||ids.has(a.id)||!bounded(a.name,80)||!validLegacyPassword(a.password)||!jobTitle(a.job_title??''))throw fail(400,'Invalid or duplicate account fields');
     if(Object.keys(a).some(k=>!['action','id','name','password','department_id','job_title'].includes(k)))throw fail(400,'Invalid account fields');
     ids.add(a.id);entries.push({id:a.id,name:a.name.trim(),password:a.password,department_id:a.department_id||null,job_title:(a.job_title??'').trim()});
    }
    const operation=randomUUID();
    await withPgTransaction(pool,async c=>{
     await lock(c);await accountActor(c,actor,'accounts');local.check();
     for(const a of entries){
      if(await profile(c,a.id)||(await c.query('SELECT 1 FROM users WHERE id=$1',[a.id])).rowCount)throw fail(409,'Account already exists');
      if(await invitationsAvailable(c)&&(await c.query("SELECT 1 FROM dice_invitations WHERE account_id=$1 AND state IN ('pending','approved')",[a.id])).rowCount)throw fail(409,'An active invitation already exists');
      if(a.department_id!==null&&(typeof a.department_id!=='string'||!(await c.query('SELECT 1 FROM departments WHERE id=$1',[a.department_id])).rowCount))throw fail(400,'Invalid department');
     }
     for(const a of entries){
      await c.query('INSERT INTO users(id,name) VALUES($1,$2)',[a.id,a.name]);
      await c.query("INSERT INTO employee_profiles(user_id,department_id,job_title,role,enabled) VALUES($1,$2,$3,'member',1)",[a.id,a.department_id,a.job_title]);
      await audit(c,actor,'employee.create',a.id,{department_id:a.department_id,job_title:a.job_title,operation});
     }
     await notify(c);
     // Last operation before PG commit: credentials cannot be used yet.
     await local.stage(entries,operation);
    },{maxAttempts:1});
    // Only activate after a successful PG commit. On interruption, the
    // existing account is visible as Password pending and can be repaired
    // by an explicitly authorized password reset.
    let registration_status='ready';
    try{
     await withPgTransaction(pool,async c=>{
      await lock(c);await accountActor(c,actor,'accounts');local.check();
      for(const id of ids){const p=await profile(c,id);if(!p||p.role!=='member'||Number(p.enabled)!==1)throw fail(409,'Registration requires review')}
      local.activate([...ids],operation);
     },{maxAttempts:1});
    }catch{registration_status='review_required'}
    return {created:[...ids],registration_status};
   }
   if(!['enabled','password'].includes(action)||!accountId(data.id))throw fail(400,'Invalid account action');
   return withPgTransaction(pool,async c=>{
    await lock(c);const own=await accountActor(c,actor,action==='password'?'password':'accounts');local.check();
    const target=await profile(c,data.id);
    if(!target)throw fail(404,'Employee not found');
    if(!canManage(own,target))throw fail(403,'Administrator permission required; use self-service for your own account');
    if(action==='password'){
     if(!validLegacyPassword(data.password))throw fail(400,LEGACY_PASSWORD_ERROR);
     await checkNoActiveMeeting(c,data.id);
     const {rows:[u]}=await c.query('SELECT name FROM users WHERE id=$1',[data.id]);
     await audit(c,actor,'employee.password.request',data.id,{});
     await notify(c);
     const result=await local.reset({id:data.id,name:u.name,enabled:Number(target.enabled)===1},data.password);
     // A successful explicit administrator password repair also resolves a
     // consumed invitation whose initial activation was interrupted.
     if(Number(target.enabled)===1&&await invitationsAvailable(c))await c.query("UPDATE dice_invitations SET registration_status='ready',updated_at=now(),revision=revision+1 WHERE account_id=$1 AND state='consumed' AND registration_status='review_required'",[data.id]);
     return result;
    }
    if(typeof data.enabled!=='boolean')throw fail(400,'Invalid account state');
    if(!data.enabled){
     if(target.role==='super_admin'&&Number((await c.query("SELECT count(*) AS n FROM employee_profiles WHERE role='super_admin' AND enabled=1")).rows[0].n)<=1)throw fail(409,'Last administrator cannot be disabled');
     await checkNoActiveMeeting(c,data.id);
    }
    await c.query('UPDATE employee_profiles SET enabled=$1 WHERE user_id=$2',[Number(data.enabled),data.id]);
    if(!data.enabled){
     await c.query('DELETE FROM dice_presence WHERE user_id=$1',[data.id]);
     await c.query('DELETE FROM dice_typing WHERE user_id=$1',[data.id]);
    }
    await audit(c,actor,'employee.enabled',data.id,{enabled:data.enabled});await notify(c);
    // Revoke old sessions before enabling can commit; if either store
    // fails, at least one authorization gate remains closed.
    return {...local.access(data.id,data.enabled),enabled:data.enabled}
   },{maxAttempts:1});
  },
  me:(actor,sessionAdmin=false)=>tx(async c=>{const p=await profile(c,actor);if(!p||Number(p.enabled)!==1)throw fail(403,'Account unavailable');return {role:p.role,capabilities:[...(caps[p.role]||[]),...await governanceCapabilities(c,actor,p),...(caps[p.role]?.includes('profiles')?['bulk_department']:[]),...(caps[p.role]?.includes('roles')?['messenger_policy']:[]),...(caps[p.role]?.includes('org')&&await organizationAvailable(c)?['org_extension']:[]),...(caps[p.role]?.includes('roles')&&await organizationAvailable(c)?['org_group_policy']:[]),...(sessionAdmin&&sessionCap(p)?['sessions']:[]),...(sessionAdmin&&accountsCap(p)?['accounts']:[]),...(sessionAdmin&&accountsCap(p)&&await invitationsAvailable(c)?['invitations']:[]),...(sessionAdmin&&passwordsCap(p)?['passwords']:[])],mode:'pilot'}}),
  async sessions(actor,targetId,localInventory){
   return tx(async c=>{
    const actorProfile=await requireCap(c,actor,'system');
    if(!sessionCap(actorProfile))throw fail(403,'Administrator permission required');
    if(targetId!==null){
     if(!bounded(targetId,40))throw fail(400,'Invalid account');
     const target=await profile(c,targetId);
     if(!target||Number(target.enabled)!==1)throw fail(404,'Employee not found');
     if(!canManageSessions(actorProfile,target))throw fail(403,'Administrator permission required');
     return {entries:localInventory(targetId)};
    }
    const people=await employees(c);
    const inventory=new Map(localInventory(null).map(r=>[r.user_id,r]));
    return {sessions:people.filter(p=>p.enabled).map(p=>({
     id:p.id,name:p.name,active_sessions:inventory.get(p.id)?.active_sessions??0,
     latest_expiry:inventory.get(p.id)?.latest_expiry??null,
     manageable:canManageSessions(actorProfile,{user_id:p.id,role:p.role})
    }))};
   });
  },
  async revokeSessions(actor,data,localRevoke){
   if(!data||!bounded(data.id,40)||!['revoke','revoke-all'].includes(data.action)||
      (data.action==='revoke'&&(typeof data.session_id!=='string'||!/^[a-f0-9]{64}$/.test(data.session_id))))throw fail(400,'Invalid session action');
   // Keep role changes serialized during the local transaction. A PostgreSQL
   // retry must never run a committed SQLite operation a second time.
   return withPgTransaction(pool,async c=>{
    await lock(c);
    const own=await requireCap(c,actor,'system');
    if(!sessionCap(own))throw fail(403,'Administrator permission required');
    const target=await profile(c,data.id);
    if(!target||Number(target.enabled)!==1)throw fail(404,'Employee not found');
    if(!canManageSessions(own,target))throw fail(403,'Administrator permission required');
    return localRevoke(data.id,data.action==='revoke'?data.session_id:null);
   },{maxAttempts:1});
  },
  async get(actor,action,params=new URLSearchParams()){
   return tx(async c=>{
    if(['org-catalog','staff-record','department-record','room-capacity','employees','departments'].includes(action))await lockOrgCapacity(c);
    if(['governance','custom-roles','scoped-directory','permission-check','room-message-rules','meeting-inventory','resources','retention-preview'].includes(action))await lockOrgCapacity(c);
    switch(action){
     case 'governance':await requireCap(c,actor,'roles');return readGovernance(c);
     case 'custom-roles':return readRoles(c,actor);
     case 'scoped-directory':return readScopedDirectory(c,actor);
     case 'permission-check':return permissionCheck(c,actor,params.get('user_id'));
     case 'room-message-rules':await requireCap(c,actor,'roles');return listRoomMessageRules(c);
     case 'meeting-inventory':await requireCap(c,actor,'roles');return meetingInventory(c);
     case 'resources':case 'retention-preview':{
      const p=await profile(c,actor);if(!p||Number(p.enabled)!==1||!['super_admin','it_admin','auditor'].includes(p.role))throw fail(403,'Administrator permission required');
      return action==='resources'?getResources(c):retentionPreview(c)
     }
     case 'invitations':await accountActor(c,actor,'accounts');return listInvitations(c);
     case 'org-catalog':await requireCap(c,actor,'org');return getOrgCatalog(c);
     case 'staff-record':{
      const own=await requireCap(c,actor,'profiles'),id=params.get('user_id');if(!accountId(id))throw fail(400,'Invalid organization selection');const target=await profile(c,id);
      if(!target)throw fail(404,'Employee not found');
      if(target.user_id!==actor&&target.role!=='member'&&own.role!=='super_admin')throw fail(403,'Administrator permission required');
      return getStaffRecord(c,'employee',id)
     }
     case 'department-record':await requireCap(c,actor,'org');return getStaffRecord(c,'department',params.get('department_id'));
     case 'room-capacity':await requireCap(c,actor,'roles');return roomCapacityList(c);
     case 'messenger-policy':await requireCap(c,actor,'roles');return readMessengerPolicy(c);
     case 'employees':await requireCap(c,actor,'directory');return {employees:await employees(c)};
     case 'departments':await requireCap(c,actor,'directory');return {departments:await departments(c)};
     case 'audit':{await requireCap(c,actor,'audit');return {logs:(await c.query('SELECT seq,actor_id,action,target_id,details,created_at FROM admin_audit ORDER BY seq DESC LIMIT 200')).rows.map(r=>({...r,seq:Number(r.seq),details:JSON.parse(r.details)}))}}
     case 'system':{await requireCap(c,actor,'system');const {rows:[r]}=await c.query('SELECT (SELECT count(*) FROM users) AS accounts,(SELECT count(*) FROM rooms) AS rooms,(SELECT count(*) FROM messages) AS messages');return {accounts:Number(r.accounts),rooms:Number(r.rooms),messages:Number(r.messages),active_sessions:null,schema:18,mode:'postgres-pilot',translation:{...translationStatus(),cost_usage:translationCostStatus?await translationCostStatus(c):null}}}
     default:throw fail(501,'Identity administration is not yet migrated')
    }
   })
  },
  async modify(actor,action,data,check=()=>{}){
   return tx(async c=>{
    await lock(c);check();
    if(action==='custom-roles'){
     const result=await modifyRole(c,actor,data);check();await audit(c,actor,'custom-role.'+data.action,result.id,{revision:data.revision});await notify(c);return result.result
    }
    if(action==='scoped-job'){
     const result=await scopedJob(c,actor,data);check();await audit(c,actor,'employee.scoped-job',data.id,{});await notify(c);return result
    }
    if(action==='governance'||action==='room-message-rules'){
     await requireCap(c,actor,'roles');const result=action==='governance'?await setGovernance(c,data):await setRoomMessageRule(c,data);
     check();await audit(c,actor,action+'.update',action==='governance'?'organization':data.room_id,{revision:data.revision});await notify(c);return result
    }
    if(action==='invitations'){
     await accountActor(c,actor,'accounts');const event=await modifyInvitation(c,data,actor,check);
     await audit(c,actor,event.audit.action,event.audit.target,event.audit.details);
     return event.result
    }
    if(['staff-record','org-field','org-group','org-unit','room-capacity'].includes(action)){
     const own=await requireCap(c,actor,['org-group','room-capacity'].includes(action)?'roles':action==='staff-record'?'profiles':'org');
     const event=await modifyOrgData(c,action,data,own,check);
     await audit(c,actor,event.kind,event.target,event.details);await notify(c);return event.result
    }
    if(action==='messenger-policy'){
     await requireCap(c,actor,'roles');
     const result=await updateMessengerPolicy(c,data);
     check();
     if(result.changed){await audit(c,actor,'messenger.policy','organization',{revision:result.policy.revision,group_limit:result.policy.group_limit,edit_allowed:result.policy.edit_allowed,edit_seconds:result.policy.edit_seconds,recall_allowed:result.policy.recall_allowed,recall_seconds:result.policy.recall_seconds});await notify(c)}
     return result;
    }
    if(action==='employees'&&data?.action==='batch-department'){
     const own=await requireCap(c,actor,'profiles');
     const entries=data.members,dep=data.department_id;
     if(!Array.isArray(entries)||entries.length<1||entries.length>100||!Object.hasOwn(data,'department_id')||!(dep===null||typeof dep==='string'&&dep.length<=80)||entries.some(e=>!e||typeof e!=='object'||!accountId(e.id)||!Object.hasOwn(e,'expected_department_id')||!(e.expected_department_id===null||typeof e.expected_department_id==='string'&&e.expected_department_id.length<=80))||new Set(entries.map(e=>e.id)).size!==entries.length)throw fail(400,'Invalid employee selection');
     if(dep!==null&&!(await c.query('SELECT 1 FROM departments WHERE id=$1',[dep])).rowCount)throw fail(400,'Invalid parent department');
     const people=await c.query('SELECT user_id,department_id,role FROM employee_profiles WHERE user_id=ANY($1::text[]) ORDER BY user_id COLLATE "C" FOR UPDATE',[entries.map(e=>e.id)]);
     if(people.rows.length!==entries.length)throw fail(404,'Employee not found');
     const requested=new Map(entries.map(e=>[e.id,e.expected_department_id]));
     for(const p of people.rows){
      if(p.user_id!==actor&&p.role!=='member'&&own.role!=='super_admin')throw fail(403,'Administrator permission required');
      if(p.department_id!==requested.get(p.user_id))throw fail(409,'Employee department changed. Refresh and try again.');
     }
     check();
     const moved=people.rows.filter(p=>p.department_id!==dep);
     for(const p of moved){
      await changePrimaryDepartment(c,p.user_id,dep);
      await c.query('UPDATE employee_profiles SET department_id=$1 WHERE user_id=$2',[dep,p.user_id]);
      await audit(c,actor,'employee.department',p.user_id,{from_department_id:p.department_id,to_department_id:dep});
     }
     if(moved.length)await notify(c);
     return {changed:moved.length,unchanged:entries.length-moved.length,employees:await employees(c)};
    }
    if(action==='departments'){
     await requireCap(c,actor,'org');
     const ds=await departments(c),byId=new Map(ds.map(d=>[d.id,d])),parent=data.parent_id??null,old=byId.get(data.id);
     let id,details={};
     const checkName=(name,p,exclude)=>{if(!bounded(name,80))throw fail(400,'Invalid department name');if(ds.some(d=>d.id!==exclude&&d.name===name.trim()&&d.parent_id===p))throw fail(409,'Department already exists');return name.trim()};
     if(data.action==='create'){
      if(parent!==null&&!byId.has(parent))throw fail(400,'Invalid parent department');if(ds.length>=1000)throw fail(409,'Department limit reached');
      id=randomUUID();const name=checkName(data.name,parent,null);await c.query('INSERT INTO departments VALUES($1,$2,$3)',[id,name,parent]);details={name,parent_id:parent};
     }else{
      if(!old)throw fail(404,'Department not found');id=old.id;
      if(data.action==='rename'){const name=checkName(data.name,old.parent_id,id);await c.query('UPDATE departments SET name=$1 WHERE id=$2',[name,id]);details={name}}
      else if(data.action==='move'){
       if(parent!==null&&!byId.has(parent))throw fail(400,'Invalid parent department');const seen=new Set([id]);let p=parent;while(p!==null){if(seen.has(p))throw fail(409,'Department hierarchy would contain a cycle');seen.add(p);p=byId.get(p)?.parent_id??null}
       checkName(old.name,parent,id);await c.query('UPDATE departments SET parent_id=$1 WHERE id=$2',[parent,id]);details={from_parent_id:old.parent_id,to_parent_id:parent};
      }else if(data.action==='delete'){
       if(ds.some(d=>d.parent_id===id)||(await c.query('SELECT 1 FROM employee_profiles WHERE department_id=$1 LIMIT 1',[id])).rowCount||await departmentReferenced(c,id)||await governanceAvailable(c)&&(await c.query('SELECT 1 FROM dice_admin_roles WHERE $1=ANY(scope_roots) LIMIT 1',[id])).rowCount||await invitationsAvailable(c)&&(await c.query("SELECT 1 FROM dice_invitations WHERE department_id=$1 AND state IN ('pending','approved') LIMIT 1",[id])).rowCount)throw fail(409,'Department is not empty');
       await c.query('DELETE FROM departments WHERE id=$1',[id]);
      }else throw fail(400,'Invalid department action');
     }
     await audit(c,actor,'department.'+data.action,id,details);await notify(c);return {departments:await departments(c)}
    }
    if(action==='employees'&&['profile','role'].includes(data.action)){
     const own=await requireCap(c,actor,data.action==='role'?'roles':'profiles');
     const target=await profile(c,data.id);if(!target)throw fail(404,'Employee not found');
     if(target.role!=='member'&&actor!==data.id&&own.role!=='super_admin')throw fail(403,'Administrator permission required');
     let details;
     if(data.action==='profile'){
      const dep=data.department_id??null,title=typeof data.job_title==='string'?data.job_title.trim():null;
      if(Object.hasOwn(data,'name')&&!bounded(data.name,80))throw fail(400,'Invalid display name');
      if(title===null||title.length>100||/[\u0000-\u001f\u007f]/.test(title)||dep!==null&&!(await c.query('SELECT 1 FROM departments WHERE id=$1',[dep])).rowCount)throw fail(400,'Invalid employee profile');
      await changePrimaryDepartment(c,data.id,dep);
      await c.query('UPDATE employee_profiles SET department_id=$1,job_title=$2 WHERE user_id=$3',[dep,title,data.id]);details={department_id:dep,job_title:title};if(Object.hasOwn(data,'name')){await c.query('UPDATE users SET name=$1 WHERE id=$2',[data.name.trim(),data.id]);details.name=data.name.trim()}
     }else{
      if(actor===data.id||Number(target.enabled)!==1||!Object.hasOwn(caps,data.role))throw fail(400,'Invalid role change');
      if(await governanceAvailable(c))await c.query('DELETE FROM dice_admin_role_members WHERE user_id=$1',[data.id]);
      await c.query('UPDATE employee_profiles SET role=$1 WHERE user_id=$2',[data.role,data.id]);details={role:data.role}
     }
     await audit(c,actor,'employee.'+data.action,data.id,details);await notify(c);return {employees:await employees(c)}
    }
    throw fail(501,'Account lifecycle is not yet migrated')
   })
  }
 };
}
