// Private account workspace. Optimistic versions prevent silent cross-device overwrites.
const filterModes=['all','unread','mentions','group','direct','flagged','pinned','muted','archived'];
const defaults=()=>({feed:'full',filters:{order:[...filterModes],disabled:[]}});
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function createWorkspaceSync(db,rooms,social,state,formats,project){
 db.exec(`
 CREATE TABLE IF NOT EXISTS synced_drafts(
  room_id TEXT NOT NULL REFERENCES rooms(id),user_id TEXT NOT NULL REFERENCES users(id),
  version INTEGER NOT NULL,text TEXT NOT NULL,format_json TEXT NOT NULL,mentions_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,PRIMARY KEY(room_id,user_id)
 );
 CREATE TABLE IF NOT EXISTS chat_list_preferences(
  user_id TEXT PRIMARY KEY REFERENCES users(id),version INTEGER NOT NULL,preferences TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS personal_archives(
  room_id TEXT NOT NULL REFERENCES rooms(id),user_id TEXT NOT NULL REFERENCES users(id),
  last_seq INTEGER NOT NULL,PRIMARY KEY(room_id,user_id)
 );
 CREATE TABLE IF NOT EXISTS chat_translation_preferences(
  room_id TEXT NOT NULL REFERENCES rooms(id),user_id TEXT NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK(mode IN ('inherit','on','off')),target TEXT NOT NULL CHECK(target IN ('inherit','ko','vi','en')),
  display TEXT NOT NULL CHECK(display IN ('inherit','both','translation')),PRIMARY KEY(room_id,user_id)
 );
 `);
 function member(r,u){if(!rooms.member(r,u))throw fail(403,'Not a room member')}
 function draft(r,u){member(r,u);const d=db.prepare('SELECT * FROM synced_drafts WHERE room_id=? AND user_id=?').get(r,u);
  return d?{version:d.version,text:d.text,format:JSON.parse(d.format_json),mention_spans:JSON.parse(d.mentions_json),updated_at:d.updated_at}:{version:0,text:'',format:[],mention_spans:[],updated_at:0}
 }
 function saveDraft(r,u,d){
  member(r,u);if(!Number.isSafeInteger(d.version)||d.version<0||typeof d.text!=='string'||d.text.length>4000)throw fail(400,'Invalid draft');
  const old=draft(r,u);if(old.version!==d.version)return {conflict:true,draft:old};
  const text=d.text,format=formats.validate(text,d.format),ids=social.validateMentions(r,{mentions:d.mentions??[]},text),spans=social.validateSpans(r,{mention_spans:d.mention_spans??[]},text,ids);
  if(text===old.text&&JSON.stringify(format)===JSON.stringify(old.format)&&JSON.stringify(spans)===JSON.stringify(old.mention_spans))return {conflict:false,draft:old};
  if(text.trim()&&!old.text.trim()&&db.prepare("SELECT COUNT(*) AS n FROM synced_drafts WHERE user_id=? AND length(trim(text))>0").get(u).n>=100)throw fail(409,'Synced draft limit reached');
  db.prepare(`INSERT INTO synced_drafts VALUES(?,?,?,?,?,?,?) ON CONFLICT(room_id,user_id) DO UPDATE SET version=excluded.version,text=excluded.text,format_json=excluded.format_json,mentions_json=excluded.mentions_json,updated_at=excluded.updated_at`).run(r,u,old.version+1,text,JSON.stringify(format),JSON.stringify(spans),Date.now());
  return {conflict:false,draft:draft(r,u)}
 }
 function clearAfterSend(r,u,expected,text){
  if(!Number.isSafeInteger(expected)||expected<1||typeof text!=='string')return false;
  // Clear only the very version used by the sender, never another device's newer draft.
  return db.prepare("UPDATE synced_drafts SET version=version+1,text='',format_json='[]',mentions_json='[]',updated_at=? WHERE room_id=? AND user_id=? AND version=? AND text=?").run(Date.now(),r,u,expected,text).changes>0
 }
 function archive(r,u,d){member(r,u);if(typeof d.active!=='boolean')throw fail(400,'Boolean state required');
  if(d.active){const seq=db.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM messages WHERE room_id=?').get(r).seq;db.prepare('INSERT INTO personal_archives VALUES(?,?,?) ON CONFLICT(room_id,user_id) DO UPDATE SET last_seq=excluded.last_seq').run(r,u,seq)}
  else db.prepare('DELETE FROM personal_archives WHERE room_id=? AND user_id=?').run(r,u);
  return {ok:true}
 }
 function important(u){
  const ids=db.prepare(`SELECT f.message_id,f.flagged_at,m.room_id FROM personal_flags f JOIN messages m ON m.id=f.message_id JOIN members a ON a.room_id=m.room_id AND a.user_id=f.user_id WHERE f.user_id=? AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility x WHERE x.message_id=m.id AND x.user_id=?) ORDER BY f.flagged_at DESC,f.message_id LIMIT 200`).all(u,u);
  const byRoom=new Map(rooms.list(u).map(r=>[r.id,r.name]));
  return ids.map(x=>({...x,room_name:byRoom.get(x.room_id),message:project(state.get(x.message_id),u)}))
 }
 function translation(r,u,d=null){member(r,u);if(d){if(!['inherit','on','off'].includes(d.mode)||!['inherit','ko','vi','en'].includes(d.target)||!['inherit','both','translation'].includes(d.display))throw fail(400,'Invalid translation preferences');
  db.prepare('INSERT INTO chat_translation_preferences VALUES(?,?,?,?,?) ON CONFLICT(room_id,user_id) DO UPDATE SET mode=excluded.mode,target=excluded.target,display=excluded.display').run(r,u,d.mode,d.target,d.display)}
  return db.prepare('SELECT mode,target,display FROM chat_translation_preferences WHERE room_id=? AND user_id=?').get(r,u)||{mode:'inherit',target:'inherit',display:'inherit'}
 }
 function chatList(u){
  const row=db.prepare('SELECT version,preferences FROM chat_list_preferences WHERE user_id=?').get(u);
  return row?{version:row.version,preferences:JSON.parse(row.preferences)}:{version:0,preferences:defaults()};
 }
 function saveChatList(u,body){
  const {changes,initialize=false}=body;
  if(typeof initialize!=='boolean'||!changes||typeof changes!=='object'||Array.isArray(changes))throw fail(400,'Invalid chat list preferences');
  const keys=Object.keys(changes);
  if(!keys.length||keys.some(key=>!['feed','filters'].includes(key)))throw fail(400,'Invalid chat list preferences');
  const next={};
  if(keys.includes('feed')){
   if(!['full','icons','hidden'].includes(changes.feed))throw fail(400,'Invalid filter display mode');
   next.feed=changes.feed;
  }
  if(keys.includes('filters')){
   const {order,disabled}=changes.filters??{};
   if(!Array.isArray(order)||order.length!==filterModes.length||order[0]!=='all'||new Set(order).size!==order.length||order.some(mode=>!filterModes.includes(mode))||
      !Array.isArray(disabled)||disabled.length>=filterModes.length||new Set(disabled).size!==disabled.length||disabled.some(mode=>mode==='all'||!filterModes.includes(mode)))throw fail(400,'Invalid filter list');
   next.filters={order,disabled:order.filter(mode=>disabled.includes(mode))};
  }
  const old=chatList(u);
  if(initialize&&old.version)return {changed:false,...old};
  const preferences={...old.preferences,...next};
  if(old.version&&JSON.stringify(preferences)===JSON.stringify(old.preferences))return {changed:false,...old};
  const version=old.version+1;
  db.prepare('INSERT INTO chat_list_preferences VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET version=excluded.version,preferences=excluded.preferences').run(u,version,JSON.stringify(preferences));
  return {changed:true,version,preferences};
 }
 return {draft,saveDraft,clearAfterSend,archive,important,translation,chatList,saveChatList}
}
