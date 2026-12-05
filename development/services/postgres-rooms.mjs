// PostgreSQL room projection, group management, and private workspace controls.
import {randomUUID} from 'node:crypto';
import {readMessengerPolicy} from './postgres-org-messenger-policy.mjs';
import {effectiveOrgCapacity,lockOrgCapacity} from './postgres-org-data.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const validId=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{2,39}$/.test(x);
const integerFields=['last_read','marked_unread','unread','mentions','last_seq','archived','has_draft','pinned','muted','restrict_sharing','last_message_recalled','member_count'];
const bool=(v,m='Boolean state required')=>{if(typeof v!=='boolean')throw fail(400,m);return Number(v)};
const order=(a,b)=>a<b?-1:a>b?1:0;
async function lockKey(c,key){await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[key])}
async function people(c,actor,limit=100){const {rows}=await c.query('SELECT u.id,u.name FROM users u LEFT JOIN employee_profiles p ON p.user_id=u.id WHERE COALESCE(p.enabled,1)=1 AND u.id<>$1 ORDER BY u.name COLLATE "C",u.id COLLATE "C" LIMIT '+(limit===null?'ALL':'$2'),limit===null?[actor]:[actor,limit]);return rows}
async function group(c,room){return (await c.query('SELECT id,name,kind,created_by FROM rooms WHERE id=$1',[room])).rows[0]}
async function member(c,r,u){return typeof u==='string'&&!!(await c.query('SELECT 1 FROM members WHERE room_id=$1 AND user_id=$2',[r,u])).rowCount}
async function role(c,g,u){return g.kind==='group'&&await member(c,g.id,u)?g.created_by===u?'owner':(await c.query('SELECT role FROM group_roles WHERE room_id=$1 AND user_id=$2',[g.id,u])).rows[0]?.role||'member':null}
async function policy(c,r){const v=(await c.query('SELECT manager_invites_only,restrict_sharing FROM group_policies WHERE room_id=$1',[r])).rows[0];return v?{manager_invites_only:Number(v.manager_invites_only),restrict_sharing:Number(v.restrict_sharing)}:{manager_invites_only:1,restrict_sharing:0}}
async function details(c,r,u){
 const g=await group(c,r),members=(await c.query('SELECT u.id,u.name,COALESCE(gr.role,\'member\') AS role FROM members m JOIN users u ON u.id=m.user_id LEFT JOIN group_roles gr ON gr.room_id=m.room_id AND gr.user_id=m.user_id WHERE m.room_id=$1 ORDER BY u.name COLLATE "C",u.id COLLATE "C"',[r])).rows.map(x=>({...x,role:g.kind==='group'&&x.id===g.created_by?'owner':g.kind==='group'?x.role:'member'}));
 return {room:g,my_role:await role(c,g,u),members,policy:await policy(c,r),announcement:(await c.query('SELECT text,updated_at,updated_by FROM group_announcements WHERE room_id=$1',[r])).rows[0]??null}
}
export function createPostgresRooms({tx,access,bump,bumpUser,integer}){
 async function list(c,actor){
  // This is the actual room projection used by the web UI. Mention candidates are
  // checked in JavaScript, avoiding PostgreSQL code-point/UTF-16 index divergence.
  const {rows}=await c.query(`SELECT r.id,CASE WHEN r.kind='direct' THEN COALESCE((SELECT u.name FROM members mm JOIN users u ON u.id=mm.user_id WHERE mm.room_id=r.id AND mm.user_id<>$1 ORDER BY mm.user_id LIMIT 1),r.name) ELSE r.name END AS name,
   ep.epoch AS membership_epoch,r.kind,CASE WHEN r.kind='direct' THEN (SELECT user_id FROM members WHERE room_id=r.id AND user_id<>$1 ORDER BY user_id LIMIT 1) END AS direct_user_id,
   COALESCE(rr.last_seq,0) AS last_read,COALESCE(ga.text,'') AS announcement_text,COALESCE(gp.restrict_sharing,0) AS restrict_sharing,
   EXISTS(SELECT 1 FROM personal_unread pu WHERE pu.room_id=r.id AND pu.user_id=$1)::int AS marked_unread,
   (SELECT count(*) FROM messages x WHERE x.room_id=r.id AND x.seq>COALESCE(rr.last_seq,0) AND x.sender_id<>$1 AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=x.id AND v.user_id=$1) AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=x.id)) AS unread,
   0 AS mentions,COALESCE(last.seq,0) AS last_seq,
   EXISTS(SELECT 1 FROM personal_archives ar WHERE ar.room_id=r.id AND ar.user_id=$1 AND NOT EXISTS(SELECT 1 FROM messages newer WHERE newer.room_id=r.id AND newer.seq>ar.last_seq AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=newer.id AND v.user_id=$1) AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=newer.id)))::int AS archived,
   EXISTS(SELECT 1 FROM synced_drafts d WHERE d.room_id=r.id AND d.user_id=$1 AND length(trim(d.text))>0)::int AS has_draft,
   COALESCE(pref.pinned,0) AS pinned,COALESCE(pref.muted,0) AS muted,
   (SELECT f.flagged_at FROM personal_chat_flags f WHERE f.room_id=r.id AND f.user_id=$1) AS flagged_at,
   CASE WHEN recalled.message_id IS NOT NULL THEN 'Message recalled' ELSE COALESCE(edit.text,last.text,'') END AS last_message_text,
   (recalled.message_id IS NOT NULL)::int AS last_message_recalled,COALESCE(last_sender.name,'') AS last_message_sender,last.created_at AS last_message_at,
   (SELECT count(*) FROM members WHERE room_id=r.id) AS member_count
   FROM rooms r JOIN members m ON m.room_id=r.id JOIN member_epochs ep ON ep.room_id=r.id AND ep.user_id=m.user_id
   LEFT JOIN room_reads rr ON rr.room_id=r.id AND rr.user_id=$1 LEFT JOIN room_preferences pref ON pref.room_id=r.id AND pref.user_id=$1
   LEFT JOIN group_announcements ga ON ga.room_id=r.id LEFT JOIN group_policies gp ON gp.room_id=r.id
   LEFT JOIN messages last ON last.seq=(SELECT MAX(x.seq) FROM messages x WHERE x.room_id=r.id AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=x.id AND v.user_id=$1))
   LEFT JOIN message_recalls recalled ON recalled.message_id=last.id LEFT JOIN users last_sender ON last_sender.id=last.sender_id
   LEFT JOIN message_edits edit ON edit.message_id=last.id AND edit.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=last.id)
   WHERE m.user_id=$1 ORDER BY COALESCE(pref.pinned,0) DESC,last_seq DESC,r.id COLLATE "C"`,[actor]);
  const candidates=(await c.query(`SELECT m.room_id,COALESCE(e.text,m.text) AS text,u.name,COALESCE((SELECT jsonb_agg(jsonb_build_object('start',s."start",'end',s."end",'label',s.label)) FROM message_mention_spans s WHERE s.message_id=m.id AND s.user_id=$1),'[]'::jsonb) AS spans
   FROM message_mentions a JOIN messages m ON m.id=a.message_id JOIN members mm ON mm.room_id=m.room_id AND mm.user_id=$1 JOIN users u ON u.id=a.user_id
   LEFT JOIN room_reads rr ON rr.room_id=m.room_id AND rr.user_id=$1 LEFT JOIN message_edits e ON e.message_id=m.id AND e.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=m.id)
   WHERE a.user_id=$1 AND m.sender_id<>$1 AND m.seq>COALESCE(rr.last_seq,0) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=$1) AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=m.id)`,[actor])).rows;
  const counts=new Map();for(const m of candidates)if(m.spans.length?m.spans.some(s=>m.text.slice(s.start,s.end)===s.label):m.text.includes('@'+m.name))counts.set(m.room_id,(counts.get(m.room_id)||0)+1);
  return rows.map(r=>{for(const key of integerFields)r[key]=integer(r[key]);r.mentions=counts.get(r.id)||0;return r})
 }
 const view=async(c,actor,r)=>(await list(c,actor)).find(x=>x.id===r);
 async function create(actor,data,self=false,client=null){
  if(!self&&(!['direct','group'].includes(data.kind)||!Array.isArray(data.members)||data.members.length>99||data.members.some(x=>!validId(x))))throw fail(400,'Invalid chat request');
  const kind=self?'self':data.kind,chosen=self?[]:[...new Set(data.members.filter(x=>x!==actor))].sort(order);
  if(!self&&(kind==='direct'&&chosen.length!==1||kind==='group'&&!chosen.length))throw fail(400,'Select valid members');
  const name=self?'Saved messages':kind==='direct'?'Direct chat':typeof data.name==='string'?data.name.trim():'';
  if(!name||name.length>100)throw fail(400,'Chat name required');
  const pair=kind==='direct'?[actor,...chosen].sort(order).join(':'):null;
  const execute=async c=>{
   if(kind==='group')await lockOrgCapacity(c);
   if(pair||self)await lockKey(c,self?'self:'+actor:'direct:'+pair);
   const old=self?(await c.query('SELECT room_id FROM self_chats WHERE user_id=$1',[actor])).rows[0]:pair?(await c.query('SELECT room_id FROM direct_rooms WHERE pair_key=$1',[pair])).rows[0]:null;
   if(old){await access(c,old.room_id,actor);return {room:await view(c,actor,old.room_id),replayed:true}}
   const allowed=new Set((await people(c,actor)).map(x=>x.id));
   if(chosen.some(id=>!allowed.has(id)))throw fail(400,'Unknown or disabled member');
   if(kind==='group'&&chosen.length+1>await effectiveOrgCapacity(c,actor,null,(await readMessengerPolicy(c,{lock:true})).policy.group_limit))throw fail(409,'Organization group size limit reached');
   const id=randomUUID();await c.query('INSERT INTO rooms(id,name,kind,created_by) VALUES($1,$2,$3,$4)',[id,name,kind,actor]);
   for(const u of [actor,...chosen].sort(order))await c.query('INSERT INTO members VALUES($1,$2)',[id,u]);
   if(self)await c.query('INSERT INTO self_chats VALUES($1,$2)',[actor,id]);if(pair)await c.query('INSERT INTO direct_rooms VALUES($1,$2)',[pair,id]);
   return {room:await view(c,actor,id),replayed:false};
  };return client?execute(client):tx(execute);
 }
 async function privateRoom(room,actor,fn){return tx(async c=>{await access(c,room,actor,true);const result=await fn(c);await bumpUser(c,actor);return result})}
 return {
  listRooms:list,
  rooms:actor=>tx(c=>list(c,actor)),
  people:actor=>tx(c=>people(c,actor)),
  allPeople:actor=>tx(c=>people(c,actor,null)),
  createRoom:(actor,data)=>create(actor,data),
  createMeetingGroupInTransaction:(client,actor,data)=>create(actor,{kind:'group',name:data.name,members:data.members},false,client),
  selfChat:actor=>create(actor,{},true),
  async management(room,actor,params){return tx(async c=>{
   await access(c,room,actor);
   if(!params.has('history'))return details(c,room,actor);
   const g=await group(c,room);if(!['owner','admin'].includes(await role(c,g,actor)))throw fail(403,'Group administrator required');
   const raw=params.get('before');if(raw!==null&&(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(Number(raw))))throw fail(400,'Invalid history cursor');
   const rows=(await c.query("SELECT a.seq,a.action,a.target,a.created_at,u.name AS actor FROM group_audit a JOIN users u ON u.id=a.actor_id WHERE a.room_id=$1 AND a.seq<$2 AND a.action IN ('add','remove','leave') ORDER BY a.seq DESC LIMIT 51",[room,raw??Number.MAX_SAFE_INTEGER])).rows;
   const names=new Map((await c.query('SELECT id,name FROM users')).rows.map(r=>[r.id,r.name]));
   const events=rows.slice(0,50).map(({seq,action,target,created_at,actor})=>({seq:integer(seq),action,actor,affected:action==='leave'?[actor]:target.split(',').map(id=>names.get(id)).filter(Boolean),created_at}));
   return {events,next_before:rows.length>50?events.at(-1).seq:null};
  })},
  async modifyGroup(room,actor,data){return tx(async c=>{
   if(data.action==='add')await lockOrgCapacity(c);
   await access(c,room,actor,true);
   const g=await group(c,room),own=await role(c,g,actor),target=data.user_id,p=await policy(c,room);
   if(!own)throw fail(403,'Group membership required');
   if(data.action==='leave'){if(own==='owner')throw fail(409,'Transfer ownership before leaving')}
   else if(!(data.action==='add'&&!p.manager_invites_only)&&!['owner','admin'].includes(own))throw fail(403,'Group administrator required');
   let membershipChange=false;
   switch(data.action){
    case 'rename':{const name=typeof data.name==='string'?data.name.trim():'';if(!name||name.length>100)throw fail(400,'Invalid group name');await c.query('UPDATE rooms SET name=$1 WHERE id=$2',[name,room]);break}
    case 'announcement':{if(typeof data.text!=='string'||data.text.length>2000)throw fail(400,'Invalid announcement');await c.query('INSERT INTO group_announcements VALUES($1,$2,$3,$4) ON CONFLICT(room_id) DO UPDATE SET text=excluded.text,updated_by=excluded.updated_by,updated_at=excluded.updated_at',[room,data.text,actor,new Date().toISOString()]);break}
    case 'policy':{if(own!=='owner'||typeof data.manager_invites_only!=='boolean'||typeof data.restrict_sharing!=='boolean')throw fail(403,'Group owner permission required');await c.query('INSERT INTO group_policies VALUES($1,$2,$3) ON CONFLICT(room_id) DO UPDATE SET manager_invites_only=excluded.manager_invites_only,restrict_sharing=excluded.restrict_sharing',[room,Number(data.manager_invites_only),Number(data.restrict_sharing)]);break}
    case 'add':{
     if(!Array.isArray(data.members)||!data.members.length||data.members.length>50||new Set(data.members).size!==data.members.length)throw fail(400,'Invalid member list');
     const allowed=new Set((await people(c,actor)).map(x=>x.id)),existing=(await c.query('SELECT user_id FROM members WHERE room_id=$1',[room])).rows.map(x=>x.user_id);
     if(data.members.some(x=>!allowed.has(x)||existing.includes(x))||existing.length+data.members.length>100)throw fail(400,'Invalid group member');
     if(existing.length+data.members.length>await effectiveOrgCapacity(c,g.created_by,room,(await readMessengerPolicy(c,{lock:true})).policy.group_limit))throw fail(409,'Organization group size limit reached');
     for(const id of [...data.members].sort(order))await c.query('INSERT INTO members VALUES($1,$2)',[room,id]);membershipChange=true;break}
    case 'remove':case 'leave':{
     const id=data.action==='leave'?actor:target,rr=await role(c,g,id);
     if(!rr||rr==='owner'||data.action==='remove'&&(id===actor||own!=='owner'&&rr==='admin'))throw fail(403,'Cannot remove this member');
     for(const t of ['room_reads','room_preferences','personal_unread','group_roles','synced_drafts','personal_archives','chat_translation_preferences'])await c.query('DELETE FROM '+t+' WHERE room_id=$1 AND user_id=$2',[room,id]);
     await c.query('DELETE FROM personal_label_rooms WHERE room_id=$1 AND label_id IN (SELECT id FROM personal_labels WHERE user_id=$2)',[room,id]);
     await c.query("UPDATE scheduled_messages SET status='failed',error='Delivery permission changed',revision=revision+1,updated_at=$1 WHERE room_id=$2 AND user_id=$3 AND status='pending'",[Date.now(),room,id]);
     await c.query('DELETE FROM members WHERE room_id=$1 AND user_id=$2',[room,id]);membershipChange=true;break}
    case 'role':if(own!=='owner'||!await role(c,g,target)||target===actor||!['admin','member'].includes(data.role))throw fail(403,'Only owner may set group roles');await c.query('INSERT INTO group_roles VALUES($1,$2,$3) ON CONFLICT(room_id,user_id) DO UPDATE SET role=excluded.role',[room,target,data.role]);break;
    case 'transfer':if(own!=='owner'||target===actor||!await role(c,g,target))throw fail(403,'Invalid ownership transfer');await c.query('UPDATE rooms SET created_by=$1 WHERE id=$2',[target,room]);await c.query('DELETE FROM group_roles WHERE room_id=$1 AND user_id=$2',[room,target]);await c.query("INSERT INTO group_roles VALUES($1,$2,'member') ON CONFLICT(room_id,user_id) DO UPDATE SET role='member'",[room,actor]);break;
    default:throw fail(400,'Invalid group action');
   }
   const auditTarget=data.action==='add'?data.members.join(','):data.action==='leave'?actor:typeof target==='string'?target:'';
   await c.query('INSERT INTO group_audit(room_id,actor_id,action,target,created_at) VALUES($1,$2,$3,$4,$5)',[room,actor,data.action,auditTarget,new Date().toISOString()]);
   if(!membershipChange)await bump(c,room); // membership trigger already includes removed users
   return await member(c,room,actor)?details(c,room,actor):{left:true};
  })},
  preferences:(room,actor,data)=>privateRoom(room,actor,async c=>{
   await c.query('INSERT INTO room_preferences VALUES($1,$2,$3,$4) ON CONFLICT(room_id,user_id) DO UPDATE SET pinned=excluded.pinned,muted=excluded.muted',[room,actor,bool(data.pinned),bool(data.muted)]);return {room:await view(c,actor,room)}
  }),
  chatFlag:(room,actor,data)=>privateRoom(room,actor,async c=>{
   if(bool(data.active))await c.query('INSERT INTO personal_chat_flags VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[room,actor,new Date().toISOString()]);
   else await c.query('DELETE FROM personal_chat_flags WHERE room_id=$1 AND user_id=$2',[room,actor]);return {room:await view(c,actor,room)}
  }),
  markedUnread:(room,actor,data)=>privateRoom(room,actor,async c=>{
   if(bool(data.active))await c.query('INSERT INTO personal_unread VALUES($1,$2) ON CONFLICT DO NOTHING',[room,actor]);
   else await c.query('DELETE FROM personal_unread WHERE room_id=$1 AND user_id=$2',[room,actor]);return {ok:true}
  }),
  archive:(room,actor,data)=>privateRoom(room,actor,async c=>{
   if(bool(data.active))await c.query('INSERT INTO personal_archives SELECT $1,$2,COALESCE(MAX(seq),0) FROM messages WHERE room_id=$1 ON CONFLICT(room_id,user_id) DO UPDATE SET last_seq=excluded.last_seq',[room,actor]);
   else await c.query('DELETE FROM personal_archives WHERE room_id=$1 AND user_id=$2',[room,actor]);return {ok:true}
  }),
  translationPreferences:(room,actor,data=null)=>tx(async c=>{
   await access(c,room,actor,!!data);
   if(data){if(!['inherit','on','off'].includes(data.mode)||!['inherit','ko','vi','en'].includes(data.target)||!['inherit','both','translation'].includes(data.display))throw fail(400,'Invalid translation preferences');
    await c.query('INSERT INTO chat_translation_preferences VALUES($1,$2,$3,$4,$5) ON CONFLICT(room_id,user_id) DO UPDATE SET mode=excluded.mode,target=excluded.target,display=excluded.display',[room,actor,data.mode,data.target,data.display]);await bumpUser(c,actor)}
   return (await c.query('SELECT mode,target,display FROM chat_translation_preferences WHERE room_id=$1 AND user_id=$2',[room,actor])).rows[0]??{mode:'inherit',target:'inherit',display:'inherit'};
  })
 };
}
