// Ephemeral activity (no history of employee behaviour) and private message inbox.
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createActivity(db,rooms,state,project,updates){
 db.exec(`CREATE TABLE IF NOT EXISTS inbox_reads(user_id TEXT PRIMARY KEY REFERENCES users(id),last_seq INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS inbox_seen(user_id TEXT NOT NULL REFERENCES users(id),message_id TEXT NOT NULL REFERENCES messages(id),PRIMARY KEY(user_id,message_id));`);
 const online=new Map(),typing=new Map();
 function heartbeat(u,d){
  if(typeof d.active!=='boolean'||typeof d.typing!=='boolean')throw fail(400,'Invalid activity');
  const r=d.room??null;if(r!==null&&(typeof r!=='string'||!rooms.member(r,u)))throw fail(403,'Not a room member');
  const now=Date.now();if(d.active)online.set(u,now+35000);
  if(r!==null){const key=r+'\u0000'+u;if(d.active&&d.typing)typing.set(key,now+7000);else typing.delete(key)}
  for(const [key,end] of typing)if(end<=now)typing.delete(key);
  for(const [key,end] of online)if(end<=now)online.delete(key);
  return {ok:true}
 }
 function roomActivity(r,u){if(!rooms.member(r,u))throw fail(403,'Not a room member');const now=Date.now();
  return {members:db.prepare('SELECT m.user_id,u.name,COALESCE(p.enabled,1) AS enabled FROM members m JOIN users u ON u.id=m.user_id LEFT JOIN employee_profiles p ON p.user_id=m.user_id WHERE m.room_id=? ORDER BY u.name,u.id').all(r).filter(p=>p.enabled).map(p=>({user_id:p.user_id,name:p.name,online:(online.get(p.user_id)||0)>now,typing:p.user_id!==u&&(typing.get(r+'\u0000'+p.user_id)||0)>now}))}
 }
 function inbox(u){
  const cursor=db.prepare('SELECT last_seq FROM inbox_reads WHERE user_id=?').get(u)?.last_seq||0;
  const found=db.prepare(`SELECT m.id,m.seq,m.room_id,COALESCE(p.muted,0) AS muted,
  CASE WHEN m.seq<=? OR EXISTS(SELECT 1 FROM inbox_seen s WHERE s.user_id=? AND s.message_id=m.id) THEN 1 ELSE 0 END AS seen
  FROM messages m JOIN members a ON a.room_id=m.room_id AND a.user_id=?
  LEFT JOIN room_preferences p ON p.room_id=m.room_id AND p.user_id=a.user_id
  WHERE m.sender_id<>a.user_id AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=m.id)
  AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=a.user_id)
  ORDER BY m.seq DESC LIMIT 100`).all(cursor,u,u);
  const names=new Map(rooms.list(u).map(r=>[r.id,r.name]));
  const entries=found.map(x=>{const m=project(state.get(x.id),u);return {...x,room_name:names.get(x.room_id),message:{id:m.id,sender_name:m.sender_name,created_at:m.created_at,text:m.text.slice(0,400),mentions:m.mentions}}});
  return {entries,unread:entries.filter(x=>!x.seen).length,limit:100}
 }
 function read(u,d){
  if(d.action==='all'){
   // Mark exactly the current visible inbox snapshot read, not future arrivals.
   const n=inbox(u).entries[0]?.seq||0;
   db.prepare('INSERT INTO inbox_reads VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET last_seq=MAX(last_seq,excluded.last_seq)').run(u,n);
   db.prepare('DELETE FROM inbox_seen WHERE user_id=? AND message_id IN (SELECT id FROM messages WHERE seq<=?)').run(u,n)
  }else if(d.action==='one'){
   if(typeof d.id!=='string')throw fail(400,'Invalid notification');const m=state.get(d.id);if(!m||m.sender_id===u||!rooms.member(m.room_id,u)||!inbox(u).entries.some(e=>e.id===m.id))throw fail(404,'Notification unavailable');
   db.prepare('INSERT OR IGNORE INTO inbox_seen VALUES(?,?)').run(u,m.id)
  }else throw fail(400,'Invalid notification action');
  updates.users([u]);return inbox(u)
 }
 return {heartbeat,roomActivity,inbox,read}
}
