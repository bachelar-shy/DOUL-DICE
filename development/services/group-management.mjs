// Separate group role policy from organization administrator roles.
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createGroupManagement(db,rooms,mode){
 db.exec(`
 CREATE TABLE IF NOT EXISTS group_roles(room_id TEXT NOT NULL,user_id TEXT NOT NULL,role TEXT NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id));
 CREATE TABLE IF NOT EXISTS group_announcements(room_id TEXT PRIMARY KEY REFERENCES rooms(id),text TEXT NOT NULL,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS group_policies(room_id TEXT PRIMARY KEY REFERENCES rooms(id),manager_invites_only INTEGER NOT NULL DEFAULT 1,restrict_sharing INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS group_audit(seq INTEGER PRIMARY KEY AUTOINCREMENT,room_id TEXT NOT NULL REFERENCES rooms(id),actor_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS group_audit_membership ON group_audit(room_id,seq) WHERE action IN ('add','remove','leave');
 `);
 if(mode==='fixture')db.prepare("UPDATE rooms SET created_by='minh' WHERE id IN ('general','private-minh') AND created_by IS NULL").run();
 function role(r,u){if(typeof u!=='string')return null;const group=db.prepare('SELECT kind,created_by FROM rooms WHERE id=?').get(r);return group?.kind==='group'&&rooms.member(r,u)?(group.created_by===u?'owner':db.prepare('SELECT role FROM group_roles WHERE room_id=? AND user_id=?').get(r,u)?.role||'member'):null}
 function policy(r){return db.prepare('SELECT manager_invites_only,restrict_sharing FROM group_policies WHERE room_id=?').get(r)||{manager_invites_only:1,restrict_sharing:0}}
 function assertShare(r){if(policy(r).restrict_sharing)throw fail(403,'Group sharing is restricted')}
 function get(r,u){
  if(!rooms.member(r,u))throw fail(403,'Not a room member');
  const g=db.prepare('SELECT id,name,kind,created_by FROM rooms WHERE id=?').get(r);
  const members=db.prepare('SELECT u.id,u.name FROM members m JOIN users u ON u.id=m.user_id WHERE m.room_id=? ORDER BY u.name,u.id').all(r).map(m=>({...m,role:role(r,m.id)||'member'}));
  return {room:g,my_role:role(r,u),members,policy:policy(r),announcement:db.prepare('SELECT text,updated_at,updated_by FROM group_announcements WHERE room_id=?').get(r)||null}
 }
 function history(r,u,before){
  if(!['owner','admin'].includes(role(r,u)))throw fail(403,'Group administrator required');
  if(before!==null&&(!/^[1-9]\d*$/.test(before)||!Number.isSafeInteger(Number(before))))throw fail(400,'Invalid history cursor');
  const cap=before===null?Number.MAX_SAFE_INTEGER:Number(before);
  const rows=db.prepare(`
   SELECT a.seq,a.action,a.target,a.created_at,u.name AS actor
   FROM group_audit a JOIN users u ON u.id=a.actor_id
   WHERE a.room_id=? AND a.seq<? AND a.action IN ('add','remove','leave')
   ORDER BY a.seq DESC LIMIT 51
  `).all(r,cap);
  const name=db.prepare('SELECT name FROM users WHERE id=?');
  const events=rows.slice(0,50).map(({seq,action,target,created_at,actor})=>{
   const affected=action==='leave'?[actor]:target.split(',').map(id=>name.get(id)?.name).filter(Boolean);
   return {seq,action,actor,affected,created_at};
  });
  return {events,next_before:rows.length>50?events.at(-1).seq:null};
 }
 function modify(r,u,data){
  const own=role(r,u);if(!own)throw fail(403,'Group membership required');
  const manager=['owner','admin'].includes(own),target=data.user_id;
  if(data.action==='leave'){if(own==='owner')throw fail(409,'Transfer ownership before leaving');}
  else if(data.action==='add'&&!policy(r).manager_invites_only){}
  else if(!manager)throw fail(403,'Group administrator required');
  const before=db.prepare('SELECT user_id FROM members WHERE room_id=?').all(r).map(m=>m.user_id);
  db.exec('BEGIN IMMEDIATE');
  try{
   switch(data.action){
    case 'policy':{if(own!=='owner'||typeof data.manager_invites_only!=='boolean'||typeof data.restrict_sharing!=='boolean')throw fail(403,'Group owner permission required');db.prepare('INSERT INTO group_policies VALUES(?,?,?) ON CONFLICT(room_id) DO UPDATE SET manager_invites_only=excluded.manager_invites_only,restrict_sharing=excluded.restrict_sharing').run(r,Number(data.manager_invites_only),Number(data.restrict_sharing));break}
    case 'rename':{const n=typeof data.name==='string'?data.name.trim():'';if(!n||n.length>100)throw fail(400,'Invalid group name');db.prepare('UPDATE rooms SET name=? WHERE id=?').run(n,r);break}
    case 'announcement':{const text=data.text;if(typeof text!=='string'||text.length>2000)throw fail(400,'Invalid announcement');db.prepare('INSERT INTO group_announcements VALUES(?,?,?,?) ON CONFLICT(room_id) DO UPDATE SET text=excluded.text,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(r,text,u,new Date().toISOString());break}
    case 'add':{if(!Array.isArray(data.members)||data.members.length<1||data.members.length>50||new Set(data.members).size!==data.members.length)throw fail(400,'Invalid member list');
     const allowed=new Set(rooms.people(u).map(p=>p.id));if(data.members.some(id=>!allowed.has(id)||rooms.member(r,id)))throw fail(400,'Invalid group member');
     if(before.length+data.members.length>100)throw fail(400,'Group member limit reached');for(const id of data.members)db.prepare('INSERT INTO members VALUES(?,?)').run(r,id);break}
    case 'remove':case 'leave':{
     const id=data.action==='leave'?u:target,rr=role(r,id);
     if(!rr||rr==='owner'||(data.action==='remove'&&(id===u||own!=='owner'&&rr==='admin')))throw fail(403,'Cannot remove this member');
     // Clear member-specific foreign-key dependents; preserve authored messages.
     for(const table of ['room_reads','room_preferences','personal_unread','group_roles','synced_drafts','personal_archives','chat_translation_preferences'])db.prepare('DELETE FROM '+table+' WHERE room_id=? AND user_id=?').run(r,id);
     db.prepare('DELETE FROM personal_label_rooms WHERE room_id=? AND label_id IN (SELECT id FROM personal_labels WHERE user_id=?)').run(r,id);
     db.prepare("UPDATE scheduled_messages SET status='failed',error='Delivery permission changed',revision=revision+1,updated_at=? WHERE room_id=? AND user_id=? AND status='pending'").run(Date.now(),r,id);
     db.prepare('DELETE FROM members WHERE room_id=? AND user_id=?').run(r,id);break}
    case 'role':if(own!=='owner'||!role(r,target)||target===u||!['admin','member'].includes(data.role))throw fail(403,'Only owner may set group roles');db.prepare('INSERT INTO group_roles VALUES(?,?,?) ON CONFLICT(room_id,user_id) DO UPDATE SET role=excluded.role').run(r,target,data.role);break;
    case 'transfer':if(own!=='owner'||target===u||!role(r,target))throw fail(403,'Invalid ownership transfer');db.prepare('UPDATE rooms SET created_by=? WHERE id=?').run(target,r);db.prepare('DELETE FROM group_roles WHERE room_id=? AND user_id=?').run(r,target);db.prepare("INSERT INTO group_roles VALUES(?,?,'member') ON CONFLICT(room_id,user_id) DO UPDATE SET role='member'").run(r,u);break;
    default:throw fail(400,'Invalid group action');
   }
   const auditTarget=data.action==='add'?data.members.join(','):data.action==='leave'?u:typeof target==='string'?target:'';
   db.prepare('INSERT INTO group_audit(room_id,actor_id,action,target,created_at) VALUES(?,?,?,?,?)').run(r,u,data.action,auditTarget,new Date().toISOString());
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e}
  const after=db.prepare('SELECT user_id FROM members WHERE room_id=?').all(r).map(m=>m.user_id);
  return {audience:[...new Set([...before,...after])],result:rooms.member(r,u)?get(r,u):{left:true}}
 }
 return {get,history,modify,role,policy,assertShare}
}
