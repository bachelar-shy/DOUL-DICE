// Durable, one pending text message per user/chat. Delivery is a DB transaction,
// not a browser timer; all authorization is rechecked at delivery.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
export function createSchedules(db,rooms,updates,{clock=Date.now}={}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS scheduled_messages(
  id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id),user_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,due_at INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK(status IN ('pending','sent','cancelled','failed')),sent_id TEXT REFERENCES messages(id),
  error TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
 );
 CREATE UNIQUE INDEX IF NOT EXISTS scheduled_one_pending ON scheduled_messages(room_id,user_id) WHERE status='pending';
 CREATE INDEX IF NOT EXISTS scheduled_due ON scheduled_messages(status,due_at);
 `);
 function permitted(room,user){if(!rooms.member(room,user))return false;
  if(db.prepare('SELECT enabled FROM employee_profiles WHERE user_id=?').get(user)?.enabled===0)return false;
  const kind=db.prepare('SELECT kind FROM rooms WHERE id=?').get(room)?.kind;
  if(kind==='direct'&&db.prepare('SELECT 1 FROM members m JOIN employee_profiles p ON p.user_id=m.user_id WHERE m.room_id=? AND m.user_id<>? AND p.enabled=0').get(room,user))return false;
  return true
 }
 function checkMember(r,u){if(!rooms.member(r,u))throw fail(403,'Not a room member')}
 function contents(d){
  if(typeof d.text!=='string'||!d.text.trim()||d.text.length>4000)throw fail(400,'Invalid message');
  // Text-only; unsupported payloads must never be silently discarded.
  if(d.reply_to||d.attachments?.length||d.attachment||d.mentions?.length||d.format?.length||d.mention_spans?.length)throw fail(400,'Scheduled messages currently support plain text only');
  if(!Number.isSafeInteger(d.due_at)||d.due_at<=clock()||d.due_at>clock()+366*86400000)throw fail(400,'Choose a future sending time within one year');
  return [d.text,d.due_at]
 }
 const get=id=>db.prepare('SELECT * FROM scheduled_messages WHERE id=?').get(id);
 function list(r,u){checkMember(r,u);return db.prepare('SELECT * FROM scheduled_messages WHERE room_id=? AND user_id=? ORDER BY updated_at DESC,id LIMIT 50').all(r,u)}
 function atomic(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
 function deliver(id){
  const result=atomic(()=>{
   const s=get(id);if(!s||s.status!=='pending')return s;
   const at=clock();
   if(!permitted(s.room_id,s.user_id)){
    db.prepare("UPDATE scheduled_messages SET status='failed',error='Delivery permission changed',revision=revision+1,updated_at=? WHERE id=?").run(at,id);
    return get(id)
   }
   const messageId=randomUUID();
   // Use a new client UUID, independent of any user-submitted schedule identifier.
   db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES(?,?,?,?,?,?,NULL)').run(messageId,s.room_id,s.user_id,randomUUID(),s.text,new Date(at).toISOString());
   db.prepare("UPDATE scheduled_messages SET status='sent',sent_id=?,revision=revision+1,updated_at=? WHERE id=?").run(messageId,at,id);
   return get(id)
  });
  if(result){updates.users([result.user_id]);if(result.status==='sent')updates.rooms([result.room_id])}
  return result
 }
 function modify(r,u,d){
  checkMember(r,u);if(!uuid(d.id))throw fail(400,'Invalid scheduled message ID');
  if(d.action==='create'){
   if(!permitted(r,u))throw fail(403,'Delivery permission changed');
   const [text,due]=contents(d);
   const result=atomic(()=>{
    const old=get(d.id);
    if(old){if(old.user_id!==u||old.room_id!==r||old.text!==text||old.due_at!==due)throw fail(409,'Schedule conflict');return old}
    if(db.prepare("SELECT 1 FROM scheduled_messages WHERE room_id=? AND user_id=? AND status='pending'").get(r,u))throw fail(409,'One pending scheduled message per chat');
    if(db.prepare("SELECT COUNT(*) AS n FROM scheduled_messages WHERE user_id=? AND status='pending'").get(u).n>=100)throw fail(409,'Scheduled message limit reached');
    db.prepare("INSERT INTO scheduled_messages(id,room_id,user_id,text,due_at,status,created_at,updated_at) VALUES(?,?,?,?,?,'pending',?,?)").run(d.id,r,u,text,due,clock(),clock());return get(d.id)
   });updates.users([u]);return result
  }
  const old=get(d.id);
  if(!old||old.user_id!==u||old.room_id!==r)throw fail(404,'Scheduled message not found');
  if(old.status!=='pending'||d.revision!==old.revision)throw fail(409,'Scheduled message has changed');
  if(d.action==='send-now')return deliver(old.id);
  if(d.action==='cancel')db.prepare("UPDATE scheduled_messages SET status='cancelled',revision=revision+1,updated_at=? WHERE id=?").run(clock(),old.id);
  else if(d.action==='edit'){const [text,due]=contents(d);db.prepare('UPDATE scheduled_messages SET text=?,due_at=?,revision=revision+1,updated_at=? WHERE id=?').run(text,due,clock(),old.id)}
  else throw fail(400,'Invalid schedule action');
  updates.users([u]);return get(old.id)
 }
 let timer=null;
 function tick(){for(const {id} of db.prepare("SELECT id FROM scheduled_messages WHERE status='pending' AND due_at<=? ORDER BY due_at,id LIMIT 25").all(clock()))try{deliver(id)}catch(e){console.error('Scheduled delivery transaction failed; will retry')}}
 function start(){if(!timer){tick();timer=setInterval(tick,1000);timer.unref()}}
 function close(){if(timer)clearInterval(timer);timer=null}
 return {list,modify,start,close,tick}
}
