// Independent administrative organization model. Private staff record values
// are not returned by the messenger directory. All writes use the existing
// organization advisory lock, with revision and ownership checks.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const one=async(c,sql,args=[])=>(await c.query(sql,args)).rows[0];
const rows=async(c,sql,args=[])=>(await c.query(sql,args)).rows;
const id=x=>typeof x==='string'&&x.length>0&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
const str=(x,n,required=false)=>{
 if(typeof x!=='string'||x.normalize('NFC').trim().length>n||required&&!x.trim()||/[\u0000-\u001f\u007f]/.test(x))throw fail(400,'Invalid organization fields');
 return x.normalize('NFC').trim()
};
const ids=(x,n=100)=>{
 if(!Array.isArray(x)||x.length>n||x.some(y=>!id(y))||new Set(x).size!==x.length)throw fail(400,'Invalid organization selection');
 return [...x].sort()
};
const limit=x=>{if(x!==null&&(!Number.isSafeInteger(x)||x<2||x>100))throw fail(400,'Invalid group capacity');return x};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const keys=(d,ks)=>{if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!ks.includes(k))||ks.some(k=>!Object.hasOwn(d,k)))throw fail(400,'Invalid organization fields')};
const date=x=>{if(x===null)return null;if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x||x<'1900-01-01'||x>'2200-12-31')throw fail(400,'Invalid organization date');return x};
export async function organizationAvailable(c){
 const r=await one(c,"SELECT to_regclass('dice_org_extension') IS NOT NULL AS present");
 if(!r.present)return false;
 if(!await one(c,'SELECT singleton FROM dice_org_extension WHERE singleton=TRUE'))throw fail(503,'Organization extension unavailable');
 return true
}
export async function withSecondaryDepartments(c,people){
 if(!await organizationAvailable(c))return people;
 const links=await rows(c,'SELECT user_id,department_id FROM dice_employee_secondary_departments WHERE user_id=ANY($1::text[]) ORDER BY department_id',[people.map(p=>p.id)]);
 const by=new Map();for(const r of links){if(!by.has(r.user_id))by.set(r.user_id,[]);by.get(r.user_id).push(r.department_id)}
 return people.map(p=>({...p,secondary_department_ids:(by.get(p.id)||[]).filter(x=>x!==p.department_id)}))
}
export async function changePrimaryDepartment(c,user,dep){
 if(!await organizationAvailable(c))return;
 const old=await rows(c,'SELECT department_id FROM dice_employee_secondary_departments WHERE user_id=$1',[user]);
 if(dep===null&&old.length)throw fail(409,'Remove secondary departments before clearing the primary department');
 if(dep!==null)await c.query('DELETE FROM dice_employee_secondary_departments WHERE user_id=$1 AND department_id=$2',[user,dep]);
}
export async function departmentReferenced(c,dep){
 if(!await organizationAvailable(c))return false;
 return !!await one(c,'SELECT 1 WHERE EXISTS(SELECT 1 FROM dice_employee_secondary_departments WHERE department_id=$1) OR EXISTS(SELECT 1 FROM dice_org_group_departments WHERE department_id=$1) OR EXISTS(SELECT 1 FROM dice_org_unit_departments WHERE department_id=$1) OR EXISTS(SELECT 1 FROM dice_department_field_values WHERE department_id=$1)',[dep])
}
const emptyStaff=()=>({revision:0,alias:'',work_email:'',employee_number:'',start_date:null,manager_id:null,dotted_manager_id:null,workforce_type:''});
async function definitions(c,target=null){return rows(c,'SELECT id,name,target,kind,options,enabled,revision FROM dice_org_fields'+(target?' WHERE target=$1':'')+' ORDER BY name,id',target?[target]:[])}
async function targetRecord(c,target,subject){
 const employee=target==='employee';
 const row=await one(c,employee?'SELECT user_id,department_id FROM employee_profiles WHERE user_id=$1':'SELECT id FROM departments WHERE id=$1',[subject]);
 if(!row)throw fail(404,employee?'Employee not found':'Department not found');
 const values=await rows(c,employee?'SELECT field_id,value FROM dice_employee_field_values WHERE user_id=$1':'SELECT field_id,value FROM dice_department_field_values WHERE department_id=$1',[subject]);
 const fields=await definitions(c,target);
 if(!employee)return {available:true,id:subject,fields,values};
 const record=await one(c,'SELECT revision,alias,work_email,employee_number,start_date::text,manager_id,dotted_manager_id,workforce_type FROM dice_staff_records WHERE user_id=$1',[subject]);
 const secondary=(await rows(c,'SELECT department_id FROM dice_employee_secondary_departments WHERE user_id=$1 ORDER BY department_id',[subject])).map(x=>x.department_id);
 return {available:true,id:subject,primary_department_id:row.department_id,secondary_department_ids:secondary,record:record||emptyStaff(),fields,values}
}
export async function getStaffRecord(c,target,subject){
 if(!await organizationAvailable(c))return {available:false};
 if(!id(subject)||!['employee','department'].includes(target))throw fail(400,'Invalid organization selection');
 return targetRecord(c,target,subject)
}
async function assertRefs(c,table,key,requested){
 if(!requested.length)return;
 if((await rows(c,'SELECT '+key+' FROM '+table+' WHERE '+key+'=ANY($1::text[])',[requested])).length!==requested.length)throw fail(400,'Unknown organization target');
}
async function groupList(c){
 const groups=await rows(c,'SELECT * FROM dice_org_groups ORDER BY name,id');
 const users=await rows(c,'SELECT * FROM dice_org_group_users ORDER BY user_id'),deps=await rows(c,'SELECT * FROM dice_org_group_departments ORDER BY department_id');
 const effective=await rows(c,'WITH RECURSIVE tree(group_id,department_id) AS (SELECT group_id,department_id FROM dice_org_group_departments UNION SELECT t.group_id,d.id FROM tree t JOIN departments d ON d.parent_id=t.department_id), membership AS (SELECT group_id,user_id FROM dice_org_group_users UNION SELECT t.group_id,p.user_id FROM tree t JOIN employee_profiles p ON p.department_id=t.department_id UNION SELECT t.group_id,s.user_id FROM tree t JOIN dice_employee_secondary_departments s ON s.department_id=t.department_id) SELECT m.group_id,m.user_id FROM membership m JOIN employee_profiles p USING(user_id) WHERE p.enabled=1 ORDER BY m.user_id');
 return groups.map(g=>({...g,user_ids:users.filter(x=>x.group_id===g.id).map(x=>x.user_id),department_ids:deps.filter(x=>x.group_id===g.id).map(x=>x.department_id),effective_user_ids:effective.filter(x=>x.group_id===g.id).map(x=>x.user_id)}))
}
export async function getOrgCatalog(c){
 if(!await organizationAvailable(c))return {available:false,fields:[],groups:[],units:[]};
 const units=await rows(c,'SELECT * FROM dice_org_units ORDER BY name,id'),links=await rows(c,'SELECT * FROM dice_org_unit_departments ORDER BY department_id');
 return {available:true,fields:await definitions(c),groups:await groupList(c),units:units.map(u=>({...u,department_ids:links.filter(x=>x.unit_id===u.id).map(x=>x.department_id)}))}
}
function normalizeValue(f,v){
 if(v===null)return null;
 switch(f.kind){
 case 'text':return str(v,500);
 case 'number':if(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12)return v;break;
 case 'date':return date(v);
 case 'choice':if(typeof v==='string'&&f.options.includes(v))return v;break;
 }
 throw fail(400,'Invalid custom field value')
}
export async function modifyOrgData(c,action,d,actor,check){
 if(!await organizationAvailable(c))throw fail(503,'Organization extension migration required');
 if(!d||typeof d!=='object'||Array.isArray(d))throw fail(400,'Invalid organization fields');
 const targetAllowed=async user=>{
  const p=await one(c,'SELECT user_id,role FROM employee_profiles WHERE user_id=$1',[user]);
  if(!p)throw fail(404,'Employee not found');
  if(p.user_id!==actor.user_id&&p.role!=='member'&&actor.role!=='super_admin')throw fail(403,'Administrator permission required');
 };
 const conflict=()=>fail(409,'Organization record changed. Refresh and try again.');
 const finish=(kind,target,details,result)=>({kind,target,details,result});
 if(action==='staff-record'){
  keys(d,['id','revision','expected_primary','expected_secondary','primary_department_id','secondary_department_ids','alias','work_email','employee_number','start_date','manager_id','dotted_manager_id','workforce_type']);
  if(!id(d.id))throw fail(400,'Invalid organization selection');
  await targetAllowed(d.id);
  const old=await targetRecord(c,'employee',d.id);
  const expected=ids(d.expected_secondary,20),secondary=ids(d.secondary_department_ids,20),primary=d.primary_department_id;
  if(old.record.revision!==d.revision||old.primary_department_id!==d.expected_primary||!eq(old.secondary_department_ids,expected))throw conflict();
  if(!(primary===null||id(primary))||primary===null&&secondary.length||secondary.includes(primary))throw fail(400,'Invalid department memberships');
  await assertRefs(c,'departments','id',[...(primary?[primary]:[]),...secondary]);
  const alias=str(d.alias,80),email=str(d.work_email,160).toLowerCase(),number=str(d.employee_number,80),start=date(d.start_date),workforce=str(d.workforce_type,80);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw fail(400,'Invalid work email');
  const managers=[d.manager_id,d.dotted_manager_id];
  if(managers.some(m=>m!==null&&(!id(m)||m===d.id)))throw fail(400,'Invalid manager');
  await assertRefs(c,'employee_profiles','user_id',[...new Set(managers.filter(Boolean))]);
  if(d.manager_id&&await one(c,'WITH RECURSIVE chain(user_id) AS (SELECT $1::text UNION SELECT s.manager_id FROM chain a JOIN dice_staff_records s USING(user_id) WHERE s.manager_id IS NOT NULL) SELECT 1 FROM chain WHERE user_id=$2',[d.manager_id,d.id]))throw fail(409,'Manager hierarchy would contain a cycle');
  if(email&&await one(c,'SELECT 1 FROM dice_staff_records WHERE lower(work_email)=$1 AND user_id<>$2',[email,d.id]))throw fail(409,'Work email already exists');
  if(number&&await one(c,'SELECT 1 FROM dice_staff_records WHERE employee_number=$1 AND user_id<>$2',[number,d.id]))throw fail(409,'Employee number already exists');
  check();
  await c.query('DELETE FROM dice_employee_secondary_departments WHERE user_id=$1',[d.id]);
  await c.query('UPDATE employee_profiles SET department_id=$1 WHERE user_id=$2',[primary,d.id]);
  for(const dep of secondary)await c.query('INSERT INTO dice_employee_secondary_departments VALUES($1,$2)',[d.id,dep]);
  await c.query('INSERT INTO dice_staff_records(user_id,revision,alias,work_email,employee_number,start_date,manager_id,dotted_manager_id,workforce_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,alias=excluded.alias,work_email=excluded.work_email,employee_number=excluded.employee_number,start_date=excluded.start_date,manager_id=excluded.manager_id,dotted_manager_id=excluded.dotted_manager_id,workforce_type=excluded.workforce_type',[d.id,d.revision+1,alias,email,number,start,d.manager_id,d.dotted_manager_id,workforce]);
  return finish('staff.record',d.id,{revision:d.revision+1,primary_department_id:primary,secondary_department_ids:secondary},await targetRecord(c,'employee',d.id))
 }
 if(action==='org-field'){
  if(d.action==='create'||d.action==='update'){
   keys(d,['action','id','revision','name','target','kind','options','enabled']);
   const name=str(d.name,80,true),opts=d.kind==='choice'?ids(d.options,50):[];
   if(!['employee','department'].includes(d.target)||!['text','number','date','choice'].includes(d.kind)||typeof d.enabled!=='boolean'||!Array.isArray(d.options)||d.kind!=='choice'&&d.options.length||d.kind==='choice'&&!opts.length)throw fail(400,'Invalid custom field definition');
   const options=d.options.map(x=>str(x,80,true));if(new Set(options).size!==options.length)throw fail(400,'Duplicate custom field option');
   if(d.action==='update'&&!id(d.id))throw fail(400,'Invalid organization selection');
   const old=d.action==='update'?await one(c,'SELECT * FROM dice_org_fields WHERE id=$1',[d.id]):null;
   if(d.action==='update'&&(!old||old.revision!==d.revision))throw conflict();
   if(d.action==='create'&&(d.id!==null||d.revision!==0))throw fail(400,'Invalid custom field definition');
   if(old&&(old.target!==d.target||old.kind!==d.kind||old.options.some(x=>!options.includes(x))))throw fail(409,'Field type, target and existing options cannot be removed or changed');
   if(await one(c,'SELECT 1 FROM dice_org_fields WHERE target=$1 AND lower(name)=lower($2) AND id<>$3',[d.target,name,old?.id||'']))throw fail(409,'Custom field name already exists');
   if(!old&&Number((await one(c,'SELECT count(*) n FROM dice_org_fields')).n)>=100)throw fail(409,'Organization record limit reached');
   const fid=old?.id||randomUUID();check();
   if(old)await c.query('UPDATE dice_org_fields SET name=$1,options=$2,enabled=$3,revision=revision+1 WHERE id=$4',[name,options,d.enabled,fid]);
   else await c.query('INSERT INTO dice_org_fields(id,name,target,kind,options,enabled) VALUES($1,$2,$3,$4,$5,$6)',[fid,name,d.target,d.kind,options,d.enabled]);
   return finish('field.'+d.action,fid,{target:d.target,kind:d.kind,enabled:d.enabled},await getOrgCatalog(c))
  }
  if(d.action==='value'){
   keys(d,['action','id','target','subject_id','revision','expected_value','value']);
   if(!['employee','department'].includes(d.target)||!id(d.subject_id)||!id(d.id))throw fail(400,'Invalid organization selection');
   if(d.target==='employee')await targetAllowed(d.subject_id);
   const record=await targetRecord(c,d.target,d.subject_id),f=record.fields.find(x=>x.id===d.id);
   if(!f||!f.enabled||f.revision!==d.revision)throw conflict();
   if(!eq(record.values.find(x=>x.field_id===f.id)?.value??null,d.expected_value))throw conflict();
   const v=normalizeValue(f,d.value),employee=d.target==='employee',table=employee?'dice_employee_field_values':'dice_department_field_values',col=employee?'user_id':'department_id';
   check();
   if(v===null)await c.query('DELETE FROM '+table+' WHERE field_id=$1 AND '+col+'=$2',[f.id,d.subject_id]);
   else await c.query('INSERT INTO '+table+'(field_id,'+col+',value) VALUES($1,$2,$3::jsonb) ON CONFLICT(field_id,'+col+') DO UPDATE SET value=excluded.value',[f.id,d.subject_id,JSON.stringify(v)]);
   return finish('field.value',d.subject_id,{field_id:f.id,target:d.target},await targetRecord(c,d.target,d.subject_id))
  }
  throw fail(400,'Invalid custom field action')
 }
 if(action==='org-group'||action==='org-unit'){
  const isGroup=action==='org-group',table=isGroup?'dice_org_groups':'dice_org_units',link=isGroup?'dice_org_group_departments':'dice_org_unit_departments',col=isGroup?'group_id':'unit_id';
  if(!['create','update','delete'].includes(d.action))throw fail(400,'Invalid organization action');
  if(d.action!=='create'&&!id(d.id))throw fail(400,'Invalid organization selection');
  const old=d.action!=='create'?await one(c,'SELECT * FROM '+table+' WHERE id=$1',[d.id]):null;
  if(d.action!=='create'&&(!old||old.revision!==d.revision))throw conflict();
  if(d.action==='delete'){
   keys(d,['action','id','revision']);
   if(await one(c,'SELECT 1 FROM '+link+' WHERE '+col+'=$1',[old.id])||isGroup&&(old.group_limit!==null||await one(c,'SELECT 1 FROM dice_org_group_users WHERE group_id=$1',[old.id])))throw fail(409,'Remove organization references before deleting');
   check();await c.query('DELETE FROM '+table+' WHERE id=$1',[old.id]);
   return finish(action+'.delete',old.id,{},await getOrgCatalog(c))
  }
  keys(d,isGroup?['action','id','revision','name','user_ids','department_ids','group_limit']:['action','id','revision','name','kind','department_ids']);
  if(d.action==='create'&&(d.id!==null||d.revision!==0))throw fail(400,'Invalid organization fields');
  const name=str(d.name,80,true),deps=ids(d.department_ids),users=isGroup?ids(d.user_ids):[],cap=isGroup?limit(d.group_limit):null;
  await assertRefs(c,'departments','id',deps);await assertRefs(c,'employee_profiles','user_id',users);
  if(await one(c,'SELECT 1 FROM '+table+' WHERE lower(name)=lower($1) AND id<>$2',[name,old?.id||'']))throw fail(409,'Organization name already exists');
  if(!old&&Number((await one(c,'SELECT count(*) n FROM '+table)).n)>=200)throw fail(409,'Organization record limit reached');
  if(!isGroup){
   if(!['region','entity','other'].includes(d.kind)||old&&old.kind!==d.kind)throw fail(409,'Unit type cannot be changed');
   if(deps.length&&await one(c,'SELECT 1 FROM dice_org_unit_departments WHERE department_id=ANY($1::text[]) AND unit_id<>$2',[deps,old?.id||'']))throw fail(409,'Department already belongs to another unit')
  }
  const rid=old?.id||randomUUID();check();
  if(old){await c.query('UPDATE '+table+' SET name=$1,revision=revision+1'+(isGroup?',group_limit=$3':'')+' WHERE id=$2',isGroup?[name,rid,cap]:[name,rid]);await c.query('DELETE FROM '+link+' WHERE '+col+'=$1',[rid]);if(isGroup)await c.query('DELETE FROM dice_org_group_users WHERE group_id=$1',[rid])}
  else await c.query('INSERT INTO '+table+'(id,name,'+(isGroup?'group_limit':'kind')+') VALUES($1,$2,$3)',[rid,name,isGroup?cap:d.kind]);
  for(const dep of deps)await c.query('INSERT INTO '+link+' VALUES($1,$2)',[rid,dep]);
  if(isGroup)for(const user of users)await c.query('INSERT INTO dice_org_group_users VALUES($1,$2)',[rid,user]);
  return finish(action+'.'+d.action,rid,{department_ids:deps,...(isGroup?{user_ids:users,group_limit:cap}:{kind:d.kind})},await getOrgCatalog(c))
 }
 if(action==='room-capacity'){
  keys(d,['room_id','expected_limit','group_limit']);const v=limit(d.group_limit);
  if(!id(d.room_id)||!await one(c,"SELECT 1 FROM rooms WHERE id=$1 AND kind='group'",[d.room_id]))throw fail(404,'Group room not found');
  const old=await one(c,'SELECT group_limit FROM dice_room_capacity_overrides WHERE room_id=$1',[d.room_id]);if((old?.group_limit??null)!==d.expected_limit)throw conflict();
  check();
  if(v===null)await c.query('DELETE FROM dice_room_capacity_overrides WHERE room_id=$1',[d.room_id]);
  else await c.query('INSERT INTO dice_room_capacity_overrides VALUES($1,$2) ON CONFLICT(room_id) DO UPDATE SET group_limit=excluded.group_limit',[d.room_id,v]);
  return finish('room.capacity',d.room_id,{group_limit:v},await roomCapacityList(c))
 }
 throw fail(400,'Invalid organization action')
}
export async function roomCapacityList(c){
 if(!await organizationAvailable(c))return {available:false,overrides:[]};
 return {available:true,overrides:await rows(c,'SELECT room_id,group_limit FROM dice_room_capacity_overrides ORDER BY room_id')}
}
export async function lockOrgCapacity(c){await c.query("SELECT pg_advisory_xact_lock_shared(hashtextextended('dice.organization.admin',0))")}
export async function effectiveOrgCapacity(c,owner,room,defaultLimit){
 if(!await organizationAvailable(c))return defaultLimit;
 if(room){const over=await one(c,'SELECT group_limit FROM dice_room_capacity_overrides WHERE room_id=$1',[room]);if(over)return over.group_limit}
 const r=await one(c,'WITH RECURSIVE deps(id) AS (SELECT department_id FROM employee_profiles WHERE user_id=$1 AND department_id IS NOT NULL UNION SELECT department_id FROM dice_employee_secondary_departments WHERE user_id=$1 UNION SELECT d.parent_id FROM deps a JOIN departments d ON d.id=a.id WHERE d.parent_id IS NOT NULL) SELECT max(g.group_limit) AS cap FROM dice_org_groups g WHERE g.group_limit IS NOT NULL AND EXISTS(SELECT 1 FROM employee_profiles p WHERE p.user_id=$1 AND p.enabled=1) AND (EXISTS(SELECT 1 FROM dice_org_group_users u WHERE u.group_id=g.id AND u.user_id=$1) OR EXISTS(SELECT 1 FROM dice_org_group_departments d JOIN deps a ON a.id=d.department_id WHERE d.group_id=g.id))',[owner]);
 return r.cap??defaultLimit
}
