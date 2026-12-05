// Organization administration only. No access to private message content.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const roles=['member','org_admin','it_admin','auditor','super_admin'];
const caps={
 member:[],org_admin:['directory','org','accounts'],it_admin:['directory','sessions','system'],auditor:['audit'],super_admin:['directory','org','accounts','sessions','system','audit','roles']
};
export function createAdmin(db,mode){
 db.exec(`
 CREATE TABLE IF NOT EXISTS departments(id TEXT PRIMARY KEY,name TEXT NOT NULL,parent_id TEXT REFERENCES departments(id),UNIQUE(name,parent_id));
 CREATE TABLE IF NOT EXISTS employee_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),department_id TEXT REFERENCES departments(id),job_title TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT 'member',enabled INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS admin_audit(seq INTEGER PRIMARY KEY AUTOINCREMENT,actor_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,target_id TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL);
 INSERT OR IGNORE INTO employee_profiles(user_id) SELECT id FROM users;
 `);
 // Only fixture Minh is seeded as preview administrator, never pilot users.
 if(mode==='fixture')db.prepare("UPDATE employee_profiles SET role='super_admin' WHERE user_id='minh' AND NOT EXISTS(SELECT 1 FROM employee_profiles WHERE role='super_admin' AND enabled=1)").run();
 function profile(id){if(typeof id!=='string'||id.length>40)return null;db.prepare('INSERT OR IGNORE INTO employee_profiles(user_id) SELECT id FROM users WHERE id=?').run(id);return db.prepare('SELECT * FROM employee_profiles WHERE user_id=?').get(id)}
 function me(id){const p=profile(id);return {role:p?.role||'member',capabilities:caps[p?.role]||[],mode}}
 function requireCap(id,cap){const p=profile(id);if(!p?.enabled||!caps[p.role]?.includes(cap))throw fail(403,'Administrator permission required');return p}
 function audit(actor,action,target,details={}){db.prepare('INSERT INTO admin_audit(actor_id,action,target_id,details,created_at) VALUES(?,?,?,?,?)').run(actor,action,target,JSON.stringify(details),new Date().toISOString())}
 function bootstrap(id){if(mode!=='pilot')throw fail(400,'Pilot bootstrap only');if(!profile(id)?.enabled)throw fail(404,'Account not found');if(db.prepare("SELECT 1 FROM employee_profiles WHERE role='super_admin'").get())throw fail(409,'Administrator already initialized');db.prepare("UPDATE employee_profiles SET role='super_admin' WHERE user_id=?").run(id);audit(id,'bootstrap',id);return me(id)}
 function directory(actor){requireCap(actor,'directory');return db.prepare('SELECT u.id,u.name,p.department_id,p.job_title,p.role,p.enabled FROM users u JOIN employee_profiles p ON p.user_id=u.id ORDER BY u.name,u.id').all()}
 function departments(actor){requireCap(actor,'directory');return db.prepare('SELECT * FROM departments ORDER BY name,id').all()}
 function department(actor,data){requireCap(actor,'org');
  const name=typeof data.name==='string'?data.name.trim():'',parent=data.parent_id??null;
  if(data.action==='create'){
   if(!name||name.length>80||parent!==null&&!db.prepare('SELECT 1 FROM departments WHERE id=?').get(parent))throw fail(400,'Invalid department');
   if(db.prepare('SELECT 1 FROM departments WHERE name=? AND parent_id IS ?').get(name,parent))throw fail(409,'Department already exists');
   const id=randomUUID();db.prepare('INSERT INTO departments VALUES(?,?,?)').run(id,name,parent);audit(actor,'department.create',id,{name,parent_id:parent});
  }else if(data.action==='rename'){
   if(!name||name.length>80||!db.prepare('SELECT 1 FROM departments WHERE id=?').get(data.id))throw fail(400,'Invalid department');
   const old=db.prepare('SELECT parent_id FROM departments WHERE id=?').get(data.id);
   if(db.prepare('SELECT 1 FROM departments WHERE name=? AND parent_id IS ? AND id<>?').get(name,old.parent_id,data.id))throw fail(409,'Department already exists');
   db.prepare('UPDATE departments SET name=? WHERE id=?').run(name,data.id);audit(actor,'department.rename',data.id,{name});
  }else if(data.action==='move'){
   if(typeof data.id!=='string'||parent!==null&&typeof parent!=='string')throw fail(400,'Invalid department');
   const old=db.prepare('SELECT id,name,parent_id FROM departments WHERE id=?').get(data.id);
   if(!old||parent!==null&&!db.prepare('SELECT 1 FROM departments WHERE id=?').get(parent))throw fail(404,'Department not found');
   const seen=new Set([old.id]);let cursor=parent;
   while(cursor!==null){if(seen.has(cursor))throw fail(409,'Department hierarchy would contain a cycle');seen.add(cursor);cursor=db.prepare('SELECT parent_id FROM departments WHERE id=?').get(cursor)?.parent_id??null}
   if(db.prepare('SELECT 1 FROM departments WHERE name=? AND parent_id IS ? AND id<>?').get(old.name,parent,old.id))throw fail(409,'Department already exists');
   if(old.parent_id!==parent){db.prepare('UPDATE departments SET parent_id=? WHERE id=?').run(parent,old.id);audit(actor,'department.move',old.id,{from_parent_id:old.parent_id,to_parent_id:parent})}
  }else if(data.action==='delete'){
   if(!db.prepare('SELECT 1 FROM departments WHERE id=?').get(data.id))throw fail(404,'Department not found');
   if(db.prepare('SELECT 1 FROM departments WHERE parent_id=?').get(data.id)||db.prepare('SELECT 1 FROM employee_profiles WHERE department_id=?').get(data.id))throw fail(409,'Department is not empty');
   db.prepare('DELETE FROM departments WHERE id=?').run(data.id);audit(actor,'department.delete',data.id);
  }else throw fail(400,'Invalid department action');
  return {departments:departments(actor)}
 }
 function employee(actor,data){
  const a=requireCap(actor,data.action==='role'?'roles':data.action==='revoke'?'sessions':'accounts');
  const target=profile(data.id);if(!target)throw fail(404,'Employee not found');
  if(target.role!=='member'&&actor!==data.id&&a.role!=='super_admin')throw fail(403,'Administrator permission required');
  if(data.action==='profile'){
   const title=typeof data.job_title==='string'?data.job_title.trim():'',dep=data.department_id??null;
   if(title.length>100||dep!==null&&!db.prepare('SELECT 1 FROM departments WHERE id=?').get(dep))throw fail(400,'Invalid employee profile');
   db.prepare('UPDATE employee_profiles SET department_id=?,job_title=? WHERE user_id=?').run(dep,title,data.id);audit(actor,'employee.profile',data.id,{department_id:dep,job_title:title});
  }else if(data.action==='role'){
   if(actor===data.id||!roles.includes(data.role)||!target.enabled)throw fail(400,'Invalid role change');
   db.prepare('UPDATE employee_profiles SET role=? WHERE user_id=?').run(data.role,data.id);audit(actor,'employee.role',data.id,{role:data.role});
  }else if(data.action==='enabled'){
   if(actor===data.id||typeof data.enabled!=='boolean')throw fail(400,'Invalid account state');
   if(target.role==='super_admin'&&db.prepare("SELECT COUNT(*) AS n FROM employee_profiles WHERE role='super_admin' AND enabled=1").get().n<=1&&!data.enabled)throw fail(409,'Last administrator cannot be disabled');
   db.prepare('UPDATE employee_profiles SET enabled=? WHERE user_id=?').run(Number(data.enabled),data.id);
    if(!data.enabled)db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(data.id);
    audit(actor,'employee.enabled',data.id,{enabled:data.enabled});
  }else if(data.action==='revoke'){
   if(actor===data.id)throw fail(400,'Use logout all for own sessions');
   db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(data.id);audit(actor,'employee.sessions.revoke',data.id);
  }else throw fail(400,'Invalid employee action');
  return {employees:directory(actor)}
 }
 function sessions(actor){requireCap(actor,'sessions');return db.prepare('SELECT u.id,u.name,COUNT(s.token_hash) AS active_sessions,MAX(s.expires_at) AS latest_expiry FROM users u LEFT JOIN auth_sessions s ON s.user_id=u.id AND s.expires_at>? GROUP BY u.id,u.name ORDER BY u.name,u.id').all(Date.now())}
 function logs(actor){requireCap(actor,'audit');return db.prepare('SELECT seq,actor_id,action,target_id,details,created_at FROM admin_audit ORDER BY seq DESC LIMIT 200').all().map(r=>({...r,details:JSON.parse(r.details)}))}
 function stats(actor){requireCap(actor,'system');return {accounts:db.prepare('SELECT COUNT(*) AS n FROM users').get().n,active_sessions:db.prepare('SELECT COUNT(*) AS n FROM auth_sessions WHERE expires_at>?').get(Date.now()).n,rooms:db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n,messages:db.prepare('SELECT COUNT(*) AS n FROM messages').get().n,schema:db.prepare('PRAGMA user_version').get().user_version,mode}}
 return {me,bootstrap,profile,requireCap,directory,departments,department,employee,sessions,logs,stats,audit}
}
