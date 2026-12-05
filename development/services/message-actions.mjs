// Preview: room-wide pins, recipient-confirmed forwarding and atomic personal bulk deletion.
// No source chat identifiers are exposed in forwarded message projections.
import {randomUUID,createHash} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const validId=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
export function createMessageActions(db,rooms,social,state,attachments,formats){
 db.exec(`
 CREATE TABLE IF NOT EXISTS message_pins(seq INTEGER PRIMARY KEY AUTOINCREMENT,message_id TEXT NOT NULL UNIQUE REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),pinned_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS forwarded_messages(message_id TEXT PRIMARY KEY REFERENCES messages(id),kind TEXT NOT NULL,items TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS forward_operations(user_id TEXT NOT NULL REFERENCES users(id),operation_id TEXT NOT NULL,fingerprint TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(user_id,operation_id));
 `);
 function pin(room,user,id,data){
  social.active(room,user,id);
  if(typeof data.active!=='boolean')throw fail(400,'Boolean pin state required');
  if(data.active)db.prepare('INSERT OR IGNORE INTO message_pins(message_id,user_id,pinned_at) VALUES(?,?,?)').run(id,user,new Date().toISOString());
  else db.prepare('DELETE FROM message_pins WHERE message_id=?').run(id);
  return {ok:true};
 }
 function pins(room,user){
  if(!rooms.member(room,user))throw fail(403,'Not a room member');
  return db.prepare(`SELECT p.message_id,p.user_id,u.name AS pinned_by,p.pinned_at FROM message_pins p JOIN messages m ON m.id=p.message_id JOIN users u ON u.id=p.user_id WHERE m.room_id=? AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?) ORDER BY p.seq DESC`).all(room,user)
 }
 function forwarded(id){const r=db.prepare('SELECT kind,items FROM forwarded_messages WHERE message_id=?').get(id);return r?{kind:r.kind,items:JSON.parse(r.items)}:null}
 function idsOf(data){
  if(!Array.isArray(data.ids)||data.ids.length<1||data.ids.length>20||data.ids.some(x=>!validId(x))||new Set(data.ids).size!==data.ids.length)throw fail(400,'Select 1 to 20 distinct messages');
  return data.ids
 }
 function bulkHide(room,user,data){
  const ids=idsOf(data);
  db.exec('BEGIN IMMEDIATE');
  try{for(const id of ids){social.hide(room,user,id)}db.exec('COMMIT');return {count:ids.length}}catch(e){db.exec('ROLLBACK');throw e}
 }
 function forward(room,user,data){
  if(!rooms.member(room,user))throw fail(403,'Not a room member');
  const ids=idsOf(data);
  if(!validId(data.operation_id)||!Array.isArray(data.revisions)||data.revisions.length!==ids.length||data.revisions.some(n=>!Number.isSafeInteger(n)||n<0))throw fail(400,'Invalid forward request');
  if(!Array.isArray(data.destinations)||data.destinations.length<1||data.destinations.length>5||data.destinations.some(x=>typeof x!=='string'||!/^[a-z0-9-]{1,100}$/.test(x))||new Set(data.destinations).size!==data.destinations.length)throw fail(400,'Select 1 to 5 distinct chats');
  if(!['individual','combined'].includes(data.kind)||typeof data.comment!=='string'||data.comment.length>1000)throw fail(400,'Invalid forward options');
  const dest=[...data.destinations].sort();
  if(dest.some(r=>!rooms.member(r,user)))throw fail(403,'Not a destination chat member');
  const fingerprint=createHash('sha256').update(JSON.stringify([room,ids,data.revisions,dest,data.kind,data.comment])).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try{
   const prior=db.prepare('SELECT fingerprint,result FROM forward_operations WHERE user_id=? AND operation_id=?').get(user,data.operation_id);
   if(prior){if(prior.fingerprint!==fingerprint)throw fail(409,'Idempotency conflict');db.exec('COMMIT');return {...JSON.parse(prior.result),replayed:true}}
   const sources=ids.map((id,i)=>{
    social.active(room,user,id);const m=state.get(id);
    if(m.revision!==data.revisions[i])throw fail(409,'Message changed; review the preview again');
    const saved=forwarded(id);
    if(saved?.kind==='combined')throw fail(400,'Forwarding combined cards again is not supported');
    attachments.verify(id);
    const a=attachments.list(id);
    return {m,a,format:formats.visible(m),item:saved?.items[0]?{...saved.items[0],text:m.text}:{sender_name:m.sender_name,text:m.text,created_at:m.created_at}}
   }).sort((a,b)=>a.m.seq-b.m.seq);
   if(data.kind==='combined'&&sources.some(x=>x.a.length))throw fail(400,'Combined forwarding supports text only');
   const combinedText=sources.map(x=>x.item.sender_name+': '+x.m.text).join('\n');
   if(data.kind==='combined'&&combinedText.length>4000)throw fail(400,'Combined text exceeds 4000 characters');
   const attachmentBytes=sources.reduce((n,x)=>n+x.a.reduce((sum,a)=>sum+a.size,0),0)*dest.length;
   if(attachmentBytes>20*1024*1024)throw fail(413,'Forwarded attachments exceed 20 MB');
   const putMessage=db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES(?,?,?,?,?,?,NULL)');
   const putForward=db.prepare('INSERT INTO forwarded_messages VALUES(?,?,?)');
   let count=0;
   const send=(r,text,kind,items,source)=>{
    const id=randomUUID();putMessage.run(id,r,user,randomUUID(),text,new Date().toISOString());
    if(kind)putForward.run(id,kind,JSON.stringify(items));
    if(source?.a.length)attachments.copy(id,source.m.id);if(source?.format.length)formats.put(id,source.format);
    count++;
   };
   for(const r of dest){
    if(data.kind==='combined')send(r,combinedText,'combined',sources.map(x=>x.item));
    else for(const source of sources)send(r,source.m.text,'individual',[source.item],source);
    if(data.comment.trim())send(r,data.comment,null,null);
   }
   const result={count,destination_count:dest.length};db.prepare('INSERT INTO forward_operations VALUES(?,?,?,?)').run(user,data.operation_id,fingerprint,JSON.stringify(result));db.exec('COMMIT');return {...result,replayed:false}
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {pin,pins,forwarded,bulkHide,forward};
}
