import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createPersonalWorkspace(db,rooms,social){
 db.exec(`
 CREATE TABLE IF NOT EXISTS self_chats(user_id TEXT PRIMARY KEY REFERENCES users(id),room_id TEXT UNIQUE NOT NULL REFERENCES rooms(id));
 CREATE TABLE IF NOT EXISTS personal_unread(room_id TEXT NOT NULL,user_id TEXT NOT NULL,PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id));
 CREATE TABLE IF NOT EXISTS personal_flags(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),flagged_at TEXT NOT NULL,PRIMARY KEY(message_id,user_id));
 CREATE TABLE IF NOT EXISTS personal_labels(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,UNIQUE(user_id,name));
 CREATE TABLE IF NOT EXISTS personal_label_rooms(label_id TEXT NOT NULL REFERENCES personal_labels(id) ON DELETE CASCADE,room_id TEXT NOT NULL REFERENCES rooms(id),PRIMARY KEY(label_id,room_id));
 `);
 function self(user){
  db.exec('BEGIN IMMEDIATE');try{
   const old=db.prepare('SELECT room_id FROM self_chats WHERE user_id=?').get(user);
   let id=old?.room_id;if(!id){id=randomUUID();db.prepare("INSERT INTO rooms(id,name,kind,created_by) VALUES(?,'Saved messages','self',?)").run(id,user);db.prepare('INSERT INTO members VALUES(?,?)').run(id,user);db.prepare('INSERT INTO self_chats VALUES(?,?)').run(user,id)}
   db.exec('COMMIT');return {room:rooms.list(user).find(r=>r.id===id),replayed:!!old}
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 function unread(room,user,data){if(!rooms.member(room,user))throw fail(403,'Not a room member');if(typeof data.active!=='boolean')throw fail(400,'Boolean state required');
  if(data.active)db.prepare('INSERT OR IGNORE INTO personal_unread VALUES(?,?)').run(room,user);else db.prepare('DELETE FROM personal_unread WHERE room_id=? AND user_id=?').run(room,user);return {ok:true}
 }
 function flag(room,user,id,data){if(typeof data.active!=='boolean')throw fail(400,'Boolean state required');if(data.active){social.active(room,user,id);db.prepare('INSERT OR IGNORE INTO personal_flags VALUES(?,?,?)').run(id,user,new Date().toISOString())}else{if(!rooms.member(room,user))throw fail(403,'Not a room member');if(!db.prepare('SELECT 1 FROM messages WHERE room_id=? AND id=?').get(room,id))throw fail(404,'Message not found');db.prepare('DELETE FROM personal_flags WHERE message_id=? AND user_id=?').run(id,user)}return {ok:true}}
 function flags(room,user){if(!rooms.member(room,user))throw fail(403,'Not a room member');return db.prepare(`SELECT f.message_id,f.flagged_at FROM personal_flags f JOIN messages m ON m.id=f.message_id WHERE m.room_id=? AND f.user_id=? AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=?) ORDER BY f.flagged_at DESC,f.message_id`).all(room,user,user)}
 function labels(user){const l=db.prepare('SELECT id,name FROM personal_labels WHERE user_id=? ORDER BY name,id').all(user);return l.map(x=>({...x,rooms:db.prepare('SELECT p.room_id FROM personal_label_rooms p JOIN members m ON m.room_id=p.room_id AND m.user_id=? WHERE p.label_id=? ORDER BY p.room_id').all(user,x.id).map(r=>r.room_id)}))}
 function label(user,data){
  if(data.action==='create'){
   const name=typeof data.name==='string'?data.name.trim():'';
   if(!name||name.length>40)throw fail(400,'Invalid label name');
   if(labels(user).length>=20)throw fail(409,'Label limit reached');
   if(db.prepare('SELECT 1 FROM personal_labels WHERE user_id=? AND name=?').get(user,name))throw fail(409,'Label already exists');
   db.prepare('INSERT INTO personal_labels VALUES(?,?,?)').run(randomUUID(),user,name);return {labels:labels(user)}
  }
  if(typeof data.id!=='string'||!db.prepare('SELECT 1 FROM personal_labels WHERE id=? AND user_id=?').get(data.id,user))throw fail(404,'Label not found');
  if(data.action==='delete')db.prepare('DELETE FROM personal_labels WHERE id=? AND user_id=?').run(data.id,user);
  else if(data.action==='assign'){
   if(typeof data.room!=='string'||!rooms.member(data.room,user))throw fail(403,'Not a room member');
   if(typeof data.active!=='boolean')throw fail(400,'Boolean state required');
   if(data.active)db.prepare('INSERT OR IGNORE INTO personal_label_rooms VALUES(?,?)').run(data.id,data.room);else db.prepare('DELETE FROM personal_label_rooms WHERE label_id=? AND room_id=?').run(data.id,data.room)
  }else throw fail(400,'Invalid label action');
  return {labels:labels(user)}
 }
 return {self,unread,flag,flags,labels,label};
}
