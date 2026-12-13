// Thread replies are separate from the main timeline and have separate read state.
// They are text-only at this stage and never falsely mark the main chat read.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createThreads(db,rooms,social,publishShared=null){
 db.exec(`
 CREATE TABLE IF NOT EXISTS thread_replies(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,root_id TEXT NOT NULL REFERENCES messages(id),sender_id TEXT NOT NULL REFERENCES users(id),client_id TEXT NOT NULL,text TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(sender_id,client_id));
 CREATE INDEX IF NOT EXISTS thread_replies_root_seq ON thread_replies(root_id,seq);
 CREATE TABLE IF NOT EXISTS thread_reads(root_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),last_seq INTEGER NOT NULL,PRIMARY KEY(root_id,user_id));
 `);
 function list(room,user,root){
  social.active(room,user,root);
  const replies=db.prepare('SELECT r.*,u.name AS sender_name FROM thread_replies r JOIN users u ON u.id=r.sender_id WHERE root_id=? ORDER BY seq LIMIT 500').all(root).flatMap(reply=>{
   if(!db.prepare('SELECT 1 FROM messages WHERE id=?').get(reply.id))return [reply];
   try{social.active(room,user,reply.id)}catch(e){if(e.status===409)return [];throw e}
   const edited=db.prepare('SELECT text FROM message_edits WHERE message_id=? ORDER BY revision DESC LIMIT 1').get(reply.id);
   return [{...reply,text:edited?.text??reply.text}];
  });
  const count=replies.length;
  const lastRead=db.prepare('SELECT last_seq FROM thread_reads WHERE root_id=? AND user_id=?').get(root,user)?.last_seq??0;
  return {replies,count,last_read:lastRead,truncated:count>replies.length};
 }
 function send(room,user,root,data){
  social.active(room,user,root);
  if(typeof data.client_id!=='string'||!/^[a-f0-9-]{36}$/.test(data.client_id)||typeof data.text!=='string'||!data.text.trim()||data.text.length>4000)throw fail(400,'Invalid thread reply');
  const get=()=>db.prepare('SELECT r.*,u.name AS sender_name FROM thread_replies r JOIN users u ON u.id=r.sender_id WHERE r.sender_id=? AND r.client_id=?').get(user,data.client_id);
  const also=Object.hasOwn(data,'also_send_to_chat')?data.also_send_to_chat:false;
  if(typeof also!=='boolean')throw fail(400,'Invalid thread sharing choice');
  const old=get();
  if(old){
   const shared=!!db.prepare('SELECT 1 FROM messages WHERE id=?').get(old.id);
   if(old.root_id!==root||old.text!==data.text||shared!==also)throw fail(409,'Idempotency conflict');
   if(shared)social.active(room,user,old.id);
   return {reply:old,replayed:true};
  }
  if(also&&!publishShared)throw fail(409,'Thread sharing unavailable');
  if(db.prepare('SELECT COUNT(*) AS n FROM thread_replies WHERE root_id=?').get(root).n>=500)throw fail(409,'Thread reply limit reached in preview');
  const id=randomUUID(),createdAt=new Date().toISOString();
  db.prepare('INSERT INTO thread_replies(id,root_id,sender_id,client_id,text,created_at) VALUES(?,?,?,?,?,?)').run(id,root,user,data.client_id,data.text,createdAt);
  // The HTTP caller wraps both projections in a single BEGIN IMMEDIATE.
  if(also)publishShared({id,room,user,root,text:data.text,createdAt});
  return {reply:get(),replayed:false};
 }
 function checkReply(room,user,root,reply){
  social.active(room,user,root);
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(reply))throw fail(400,'Invalid thread reply');
  if(!db.prepare('SELECT 1 FROM thread_replies WHERE root_id=? AND id=?').get(root,reply))throw fail(404,'Message not found');
  if(db.prepare('SELECT 1 FROM messages WHERE id=?').get(reply))social.active(room,user,reply);
 }
 function read(room,user,root,data){
  social.active(room,user,root);
  if(!Number.isSafeInteger(data.seq)||data.seq<0||(data.seq!==0&&!db.prepare('SELECT 1 FROM thread_replies WHERE root_id=? AND seq=?').get(root,data.seq)))throw fail(400,'Invalid thread cursor');
  db.prepare('INSERT INTO thread_reads VALUES(?,?,?) ON CONFLICT(root_id,user_id) DO UPDATE SET last_seq=MAX(last_seq,excluded.last_seq)').run(root,user,data.seq);
  return {last_read:db.prepare('SELECT last_seq FROM thread_reads WHERE root_id=? AND user_id=?').get(root,user).last_seq};
 }
 function summary(room,user){
  if(!rooms.member(room,user))throw fail(403,'Not a room member');
  return db.prepare(`SELECT r.root_id,COUNT(*) AS count,SUM(CASE WHEN r.sender_id<>? AND r.seq>COALESCE(rr.last_seq,0) THEN 1 ELSE 0 END) AS unread
  FROM thread_replies r JOIN messages m ON m.id=r.root_id LEFT JOIN thread_reads rr ON rr.root_id=r.root_id AND rr.user_id=?
  WHERE m.room_id=? AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?) AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=r.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=r.id AND v.user_id=?) GROUP BY r.root_id`).all(user,user,room,user,user)
 }
 return {list,send,read,summary,checkReply};
}
