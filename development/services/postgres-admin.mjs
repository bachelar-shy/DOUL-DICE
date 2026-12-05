// PostgreSQL authorizes administration. Password identity and session revocation
// stay in the SQLite identity store; provisioning is not exposed here.
import {randomUUID} from 'node:crypto';
import {withPgTransaction} from './postgres-workspace.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const caps={member:[],org_admin:['directory','org','profiles'],it_admin:['directory','system'],auditor:['audit'],super_admin:['directory','org','profiles','system','audit','roles']};
const bounded=(value,n)=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=n&&!/[\u0000-\u001f\u007f]/.test(value);
export function createPostgresAdmin(pool,{bumpUser=async()=>{},translationStatus=()=>({enabled:false})}={}){
 const tx=fn=>withPgTransaction(pool,fn);
 async function profile(c,id){return (await c.query('SELECT * FROM employee_profiles WHERE user_id=$1',[id])).rows[0]}
 async function requireCap(c,id,cap){const p=await profile(c,id);if(!p||Number(p.enabled)!==1||!caps[p.role]?.includes(cap))throw fail(403,'Administrator permission required');return p}
 const sessionCap=p=>(p.role==='it_admin'||p.role==='super_admin');
 const canManageSessions=(actor,target)=>actor.user_id===target.user_id||actor.role==='super_admin'||target.role==='member';
 const lock=async c=>c.query("SELECT pg_advisory_xact_lock(hashtextextended('dice.organization.admin',0))");
 async function audit(c,actor,action,target,details={}){await c.query('INSERT INTO admin_audit(actor_id,action,target_id,details,created_at) VALUES($1,$2,$3,$4,$5)',[actor,action,target,JSON.stringify(details),new Date().toISOString()])}
 async function notify(c){for(const {id} of (await c.query('SELECT id FROM users ORDER BY id COLLATE "C"')).rows)await bumpUser(c,id)}
 const employees=async c=>(await c.query('SELECT u.id,u.name,p.department_id,p.job_title,p.role,p.enabled FROM users u JOIN employee_profiles p ON p.user_id=u.id ORDER BY u.name COLLATE "C",u.id')).rows.map(r=>({...r,enabled:Number(r.enabled)}));
 const departments=async c=>(await c.query('SELECT id,name,parent_id FROM departments ORDER BY name COLLATE "C",id')).rows;
 return {
  me:(actor,sessionAdmin=false)=>tx(async c=>{const p=await profile(c,actor);if(!p||Number(p.enabled)!==1)throw fail(403,'Account unavailable');return {role:p.role,capabilities:[...(caps[p.role]||[]),...(sessionAdmin&&sessionCap(p)?['sessions']:[])],mode:'pilot'}}),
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
  async get(actor,action){
   return tx(async c=>{
    switch(action){
     case 'employees':await requireCap(c,actor,'directory');return {employees:await employees(c)};
     case 'departments':await requireCap(c,actor,'directory');return {departments:await departments(c)};
     case 'audit':{await requireCap(c,actor,'audit');return {logs:(await c.query('SELECT seq,actor_id,action,target_id,details,created_at FROM admin_audit ORDER BY seq DESC LIMIT 200')).rows.map(r=>({...r,seq:Number(r.seq),details:JSON.parse(r.details)}))}}
     case 'system':{await requireCap(c,actor,'system');const {rows:[r]}=await c.query('SELECT (SELECT count(*) FROM users) AS accounts,(SELECT count(*) FROM rooms) AS rooms,(SELECT count(*) FROM messages) AS messages');return {accounts:Number(r.accounts),rooms:Number(r.rooms),messages:Number(r.messages),active_sessions:null,schema:18,mode:'postgres-pilot',translation:translationStatus()}}
     default:throw fail(501,'Identity administration is not yet migrated')
    }
   })
  },
  async modify(actor,action,data){
   return tx(async c=>{
    await lock(c);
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
       if(ds.some(d=>d.parent_id===id)||(await c.query('SELECT 1 FROM employee_profiles WHERE department_id=$1 LIMIT 1',[id])).rowCount)throw fail(409,'Department is not empty');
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
      if(title===null||title.length>100||/[\u0000-\u001f\u007f]/.test(title)||dep!==null&&!(await c.query('SELECT 1 FROM departments WHERE id=$1',[dep])).rowCount)throw fail(400,'Invalid employee profile');
      await c.query('UPDATE employee_profiles SET department_id=$1,job_title=$2 WHERE user_id=$3',[dep,title,data.id]);details={department_id:dep,job_title:title}
     }else{
      if(actor===data.id||Number(target.enabled)!==1||!Object.hasOwn(caps,data.role))throw fail(400,'Invalid role change');
      await c.query('UPDATE employee_profiles SET role=$1 WHERE user_id=$2',[data.role,data.id]);details={role:data.role}
     }
     await audit(c,actor,'employee.'+data.action,data.id,details);await notify(c);return {employees:await employees(c)}
    }
    throw fail(501,'Account lifecycle is not yet migrated')
   })
  }
 };
}
