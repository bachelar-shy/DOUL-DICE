const fail=(status,message)=>Object.assign(new Error(message),{status});
export const reactionChoices=["👍","❤️","😂","😮","😢","🎉","🙏","✅","😀","😁","😄","🤣","😊","😍","🥰","😎","🤔","😅","😐","😕","😡","😭","😴","🙄","🤝","👏","🙌","💪","✌️","👌","👀","🔥","💯","⭐","💡","📌","🚀","💙","💚","💛","❌","⚠️","🎯","📅","☕","🎂","🎁","🌟"];
export function createSocial(db,rooms){
 db.exec(`
 CREATE TABLE IF NOT EXISTS message_reactions(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),emoji TEXT NOT NULL,PRIMARY KEY(message_id,user_id,emoji));
 CREATE TABLE IF NOT EXISTS message_mentions(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(message_id,user_id));
 CREATE TABLE IF NOT EXISTS message_visibility(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(message_id,user_id));
 CREATE TABLE IF NOT EXISTS message_recalls(message_id TEXT PRIMARY KEY REFERENCES messages(id),recalled_at TEXT NOT NULL);
 `);
 db.exec('CREATE TABLE IF NOT EXISTS message_mention_spans(message_id TEXT NOT NULL REFERENCES messages(id),user_id TEXT NOT NULL REFERENCES users(id),start INTEGER NOT NULL,end INTEGER NOT NULL,label TEXT NOT NULL,PRIMARY KEY(message_id,start,end))');
 db.function('dice_mention_matches',{deterministic:true},(text,start,end,label)=>typeof text==='string'&&text.slice(start,end)===label?1:0);
 function validateSpans(room,data,text,ids){
  if(data.mention_spans==null)return [];
  const raw=data.mention_spans;
  if(!Array.isArray(raw)||raw.length>80)throw fail(400,'Invalid mention spans');
  const spans=raw.map(s=>{
   if(!s||typeof s!=='object'||!ids.includes(s.user_id)||!Number.isSafeInteger(s.start)||!Number.isSafeInteger(s.end)||s.start<0||s.start>=s.end||s.end>text.length)throw fail(400,'Invalid mention span');
   const p=db.prepare('SELECT name FROM users WHERE id=?').get(s.user_id),label='@'+p?.name;
   if(!p||text.slice(s.start,s.end)!==label||s.label!==label)throw fail(400,'Invalid mention span');
   return {user_id:s.user_id,start:s.start,end:s.end,label};
  }).sort((a,b)=>a.start-b.start||a.end-b.end);
  if(spans.some((s,i)=>i>0&&spans[i-1].end>s.start)||JSON.stringify([...new Set(spans.map(s=>s.user_id))].sort())!==JSON.stringify(ids))throw fail(400,'Invalid mention spans');
  return spans;
 }
 function putSpans(id,spans){const insert=db.prepare('INSERT INTO message_mention_spans VALUES(?,?,?,?,?)');for(const s of spans)insert.run(id,s.user_id,s.start,s.end,s.label)}
 function originalSpans(id){return db.prepare('SELECT user_id,start,end,label FROM message_mention_spans WHERE message_id=? ORDER BY start,end').all(id)}
 function visibleSpans(id,text){return originalSpans(id).filter(s=>text.slice(s.start,s.end)===s.label)}
 const target=(room,user,id)=>{
  if(!rooms.member(room,user))throw fail(403,'Not a room member');
  const m=db.prepare('SELECT id,sender_id FROM messages WHERE room_id=? AND id=?').get(room,id);
  if(!m)throw fail(404,'Message not found');return m;
 };
 const active=(room,user,id)=>{
  const m=target(room,user,id);
  if(db.prepare('SELECT 1 FROM message_recalls WHERE message_id=?').get(id)||db.prepare('SELECT 1 FROM message_visibility WHERE message_id=? AND user_id=?').get(id,user))throw fail(409,'Message unavailable');
  return m;
 };
 function react(room,user,id,data){
  active(room,user,id);
  if(!reactionChoices.includes(data.emoji)||typeof data.active!=='boolean')throw fail(400,'Invalid reaction');
  if(data.active){if(!db.prepare('SELECT 1 FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?').get(id,user,data.emoji)&&db.prepare('SELECT COUNT(*) AS n FROM message_reactions WHERE message_id=? AND user_id=?').get(id,user).n>=20)throw fail(409,'Reaction limit reached');db.prepare('INSERT OR IGNORE INTO message_reactions VALUES(?,?,?)').run(id,user,data.emoji);}
  else db.prepare('DELETE FROM message_reactions WHERE message_id=? AND user_id=? AND emoji=?').run(id,user,data.emoji);
  return {ok:true};
 }
 function hide(room,user,id){target(room,user,id);db.prepare('INSERT OR IGNORE INTO message_visibility VALUES(?,?)').run(id,user);return {ok:true};}
 function recall(room,user,id){
  const m=target(room,user,id);if(m.sender_id!==user)throw fail(403,'Only the sender may recall this message');
  db.prepare('INSERT OR IGNORE INTO message_recalls VALUES(?,?)').run(id,new Date().toISOString());return {ok:true};
 }
 function validateMentions(room,data,text){
  const ids=data.mentions??[];
  if(!Array.isArray(ids)||ids.length>50||ids.some(id=>typeof id!=='string'||!rooms.member(room,id)))throw fail(400,'Invalid mention');
  const unique=[...new Set(ids)].sort();
  for(const id of unique){const p=db.prepare('SELECT name FROM users WHERE id=?').get(id);if(!text.includes('@'+p.name))throw fail(400,'Mention text is missing')}
  return unique;
 }
 function putMentions(id,ids){const stmt=db.prepare('INSERT OR IGNORE INTO message_mentions VALUES(?,?)');for(const user of ids)stmt.run(id,user)}
 function existingMentions(id){return db.prepare('SELECT user_id FROM message_mentions WHERE message_id=? ORDER BY user_id').all(id).map(x=>x.user_id)}
 function visibleMentions(id,text){
  const all=originalSpans(id),visible=visibleSpans(id,text);
  return db.prepare('SELECT a.user_id,u.name FROM message_mentions a JOIN users u ON u.id=a.user_id WHERE a.message_id=? ORDER BY a.user_id').all(id).filter(a=>all.some(s=>s.user_id===a.user_id)?visible.some(s=>s.user_id===a.user_id):text.includes('@'+a.name)).map(a=>a.user_id)
 }
 function snapshot(room,user){
  if(!rooms.member(room,user))throw fail(403,'Not a room member');
  const hidden=db.prepare('SELECT v.message_id FROM message_visibility v JOIN messages m ON m.id=v.message_id WHERE v.user_id=? AND m.room_id=?').all(user,room).map(x=>x.message_id);
  const recalled=db.prepare('SELECT r.message_id FROM message_recalls r JOIN messages m ON m.id=r.message_id WHERE m.room_id=?').all(room).map(x=>x.message_id);
  const reactions=db.prepare('SELECT r.message_id,r.emoji,r.user_id,u.name FROM message_reactions r JOIN messages m ON m.id=r.message_id JOIN users u ON u.id=r.user_id WHERE m.room_id=? AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility x WHERE x.message_id=m.id AND x.user_id=?) ORDER BY r.message_id,r.emoji,r.user_id').all(room,user);
  const mentions=db.prepare(`SELECT a.message_id,a.user_id FROM message_mentions a JOIN users u ON u.id=a.user_id JOIN messages m ON m.id=a.message_id LEFT JOIN message_edits e ON e.message_id=m.id AND e.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=m.id) WHERE (EXISTS(SELECT 1 FROM message_mention_spans sp WHERE sp.message_id=a.message_id AND sp.user_id=a.user_id AND dice_mention_matches(COALESCE(e.text,m.text),sp.start,sp.end,sp.label)) OR (NOT EXISTS(SELECT 1 FROM message_mention_spans sp WHERE sp.message_id=a.message_id AND sp.user_id=a.user_id) AND instr(COALESCE(e.text,m.text),'@'||u.name)>0)) AND m.room_id=? AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility x WHERE x.message_id=m.id AND x.user_id=?) ORDER BY a.message_id,a.user_id`).all(room,user);
  return {hidden,recalled,reactions,mentions};
 }
 // Protect old history, idempotent responses and quotes as well as new UI state.
 function project(m,user){
  if(!m)return m;
  const hidden=!!db.prepare('SELECT 1 FROM message_visibility WHERE message_id=? AND user_id=?').get(m.id,user);
  const recalled=!!db.prepare('SELECT 1 FROM message_recalls WHERE message_id=?').get(m.id);
  const out={...m,hidden,recalled};
  if(hidden||recalled){out.text=hidden?'':'Message recalled';out.reply_text=null;out.reply_sender=null;}
  if(m.reply_to&&(db.prepare('SELECT 1 FROM message_recalls WHERE message_id=?').get(m.reply_to)||db.prepare('SELECT 1 FROM message_visibility WHERE message_id=? AND user_id=?').get(m.reply_to,user))){out.reply_text=null;out.reply_sender=null;}
  return out;
 }
 return {active,react,hide,recall,validateMentions,validateSpans,putSpans,originalSpans,visibleSpans,putMentions,existingMentions,visibleMentions,snapshot,project};
}
