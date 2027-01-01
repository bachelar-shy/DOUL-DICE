// PostgreSQL core-domain repository. One room lock precedes cursor allocation.
// No fallback to SQLite for the selected domain; fixture identity is supplied by the caller.
import {randomUUID,createHash} from 'node:crypto';
import {validateAttachmentList} from './attachments.mjs';
import {validateMessageFormat} from './message-format.mjs';
import {withPgTransaction,createPostgresWorkspace,defaultChatListPreferences} from './postgres-workspace.mjs';
import {projectReplyQuote} from './message-state.mjs';
import {parseWindowQuery,sliceAroundAnchor,buildWindowResponse} from './message-window.mjs';
import {parseMessageGalleryQuery} from './message-gallery.mjs';
import {imageInfo} from './image-preview.mjs';
import {createPostgresSocial} from './postgres-social.mjs';
import {createPostgresQueryDraft} from './postgres-query-draft.mjs';
import {createPostgresForward} from './postgres-forward.mjs';
import {createPostgresRooms} from './postgres-rooms.mjs';
import {createPostgresDirectory} from './postgres-directory.mjs';
import {createPostgresScheduleActivity} from './postgres-schedule-activity.mjs';
import {createPostgresNotifier} from './postgres-notify.mjs';
import {createPostgresAdmin} from './postgres-admin.mjs';
import {assertMessagePolicy} from './postgres-org-messenger-policy.mjs';
import {assertRoomMessageRule,assertAttachmentRead} from './postgres-admin-governance.mjs';
import {createTranslation} from './translation.mjs';
import {createPostgresTranslationCache} from './postgres-translation-cache.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function integer(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw fail(500,'Database response out of range');return n}
function cursor(raw){if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw fail(400,'Invalid cursor');return Number(raw)}
function text(value){if(typeof value!=='string'||!value.trim()||value.length>4000)throw fail(400,'Invalid message');return value}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const metadata=(r,part=Number(r.part))=>({part,filename:r.filename,mime:r.mime,size:integer(r.size),sha256:r.sha256});
function verifyBytes(row){if(!Buffer.isBuffer(row.content)||row.content.length!==row.size||createHash('sha256').update(row.content).digest('hex')!==row.sha256)throw fail(409,'Attachment unavailable')}
function splits(t,i){return i>0&&i<t.length&&(t.charCodeAt(i-1)&0xfc00)===0xd800&&(t.charCodeAt(i)&0xfc00)===0xdc00}
function quoteRange(reply,range){if(range==null)return null;const {start,end,revision}=range;if(!reply||!range||typeof range!=='object'||Array.isArray(range)||![start,end,revision].every(Number.isSafeInteger)||start<0||end<=start||end>4000||revision<0)throw fail(400,'Invalid quote selection');return {start,end,revision}}
async function access(c,room,actor,write=false,epoch){
 const lock=write?'UPDATE':'SHARE';
 if(!(await c.query('SELECT id FROM rooms WHERE id=$1 FOR '+lock,[room])).rowCount)throw fail(403,'Not a room member');
 const {rows:[r]}=await c.query('SELECT e.epoch FROM members m JOIN member_epochs e USING(room_id,user_id) WHERE m.room_id=$1 AND m.user_id=$2 FOR SHARE OF m,e',[room,actor]);
 if(!r)throw fail(403,'Not a room member');
 if(epoch!==undefined&&(typeof epoch!=='string'||r.epoch!==epoch))throw fail(403,'Membership changed; review pending message');
 return r.epoch;
}
async function bumpUser(c,user){await c.query('INSERT INTO dice_core_stream VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[user])}
async function bump(c,room){
 // Every recipient row is acquired in the same order across rooms.
 const {rows}=await c.query('SELECT user_id FROM members WHERE room_id=$1 ORDER BY user_id COLLATE "C"',[room]);
 for(const {user_id} of rows)await bumpUser(c,user_id);
}
async function target(c,room,actor,id){
 const {rows:[r]}=await c.query('SELECT m.*,EXISTS(SELECT 1 FROM message_recalls WHERE message_id=m.id) OR EXISTS(SELECT 1 FROM message_visibility WHERE message_id=m.id AND user_id=$3) AS unavailable FROM messages m WHERE m.room_id=$1 AND m.id=$2',[room,id,actor]);
 if(!r)throw fail(404,'Message not found');
 return r;
}
async function active(c,room,actor,id){const r=await target(c,room,actor,id);if(r.unavailable)throw fail(409,'Message unavailable');return r}
// Project links reuse native room membership/epoch and sharing checks.
export async function authorizeProjectRoom(c,room,actor,{manage=false}={}){
 if(typeof room!=='string'||!room||room.length>200)throw fail(400,'Invalid source room');
 await access(c,room,actor);
 const {rows:[r]}=await c.query("SELECT r.id,r.name,r.kind,r.created_by,g.role FROM rooms r LEFT JOIN group_roles g ON g.room_id=r.id AND g.user_id=$2 WHERE r.id=$1",[room,actor]);
 if(!r||r.kind!=='group'||(manage&&r.created_by!==actor&&r.role!=='admin'))throw fail(403,'Project room access unavailable');
 if((await c.query('SELECT 1 FROM group_policies WHERE room_id=$1 AND restrict_sharing=1',[room])).rowCount)throw fail(403,'Sharing is restricted');
 return {id:r.id,name:r.name}
}
// Same transaction as the task write; do not grant source access by task ownership.
export async function authorizeTaskSource(c,room,actor,id,{expectedRevision}={}){
 if(typeof id!=='string'||!id||id.length>200||typeof room!=='string'||!room||room.length>200)throw fail(400,'Invalid source message');
 await access(c,room,actor);await active(c,room,actor,id);
 if((await c.query('SELECT 1 FROM group_policies WHERE room_id=$1 AND restrict_sharing=1',[room])).rowCount)throw fail(403,'Sharing is restricted');
 const {rows:[r]}=await c.query('SELECT COALESCE(max(revision),0) AS revision FROM message_edits WHERE message_id=$1',[id]);
 const revision=integer(r.revision);
 if(expectedRevision!==undefined&&expectedRevision!==revision)throw fail(409,'Source message changed; review again');
 return revision;
}
function storedMetadata(row){
 if(!row)return null;
 const part=Number(row.part),size=Number(row.size);
 if(!Number.isSafeInteger(part)||part<0||part>4||!Number.isSafeInteger(size)||size<=0)return null;
 return metadata(row,part)
}
async function fileRows(c,id,bytes=false){
 const cols='filename,mime,size,sha256'+(bytes?',content':'');
 const {rows}=await c.query('SELECT 0 AS part,'+cols+' FROM message_attachments WHERE message_id=$1 UNION ALL SELECT part,'+cols+' FROM attachment_parts WHERE message_id=$1 ORDER BY part LIMIT 6',[id]);
 return rows.map(r=>{
  const meta=storedMetadata(r);
  return meta&&bytes?{...meta,content:r.content}:meta
 });
}
async function expectedFiles(c,id){
 const {rows:[inv]}=await c.query('SELECT expected_json FROM attachment_inventory WHERE message_id=$1',[id]);
 if(!inv||!Array.isArray(inv.expected_json)||inv.expected_json.length>5||!inv.expected_json.every((r,i)=>r!==null&&typeof r==='object'&&r.part===i&&Number.isSafeInteger(r.size)&&r.size>0&&typeof r.filename==='string'&&typeof r.mime==='string'&&/^[a-f0-9]{64}$/.test(r.sha256)))throw fail(409,'Attachment unavailable');
 return inv.expected_json.map(r=>metadata(r));
}
async function filesFor(c,id,bytes=false){
 const wanted=await expectedFiles(c,id),rows=await fileRows(c,id,bytes),actual=rows.map(r=>r&&metadata(r));
 if(!same(wanted,actual))throw fail(409,'Attachment unavailable');
 if(bytes)for(const row of rows)verifyBytes(row);
 return rows;
}
// Reuse the message and download authorization boundary for task provenance.
 // The inventory hash is an observed content version, not a new document ID
 // or a statement of technical approval. Bytes are verified by the normal
 // download path, never duplicated into the task database.
export async function taskAttachmentVersions(c,room,actor,id,{expectedRevision}={}){
 await authorizeTaskSource(c,room,actor,id,{expectedRevision});
 await assertAttachmentRead(c);
 return filesFor(c,id,false)
}
// History and event cursors must remain readable when a stored attachment is damaged.
async function projectFiles(c,id){
 let expected;
 try{expected=await expectedFiles(c,id)}catch(error){
  if(error.status!==409)throw error;
  return {attachments:[],attachments_unavailable:true}
 }
 const actual=await fileRows(c,id);
 if(same(expected,actual))return {attachments:actual};
 // Only expose the verified prefix. Later parts are inaccessible once the prefix breaks.
 const attachments=[];
 for(const [part,want] of expected.entries()){
  if(!same(want,actual[part]))break;
  attachments.push(actual[part])
 }
 return {attachments,attachments_unavailable:true}
}
async function readFilePart(c,id,part){
 const expected=await expectedFiles(c,id),want=expected[part];
 const {rows:[raw]}=await (part===0?c.query('SELECT 0 AS part,* FROM message_attachments WHERE message_id=$1',[id]):c.query('SELECT * FROM attachment_parts WHERE message_id=$1 AND part=$2',[id,part]));
 if(!want){if(raw)throw fail(409,'Attachment unavailable');throw fail(404,'Attachment not found')}
 const actual=storedMetadata(raw);
 if(!same(actual,want))throw fail(409,'Attachment unavailable');
 if(part>0){
  const {rows:[r]}=await c.query('SELECT EXISTS(SELECT 1 FROM message_attachments WHERE message_id=$1) AS primary_present,(SELECT count(*) FROM attachment_parts WHERE message_id=$1 AND part BETWEEN 1 AND $2) AS prefix',[id,part]);
  if(!r.primary_present||integer(r.prefix)!==part)throw fail(409,'Attachment unavailable');
 }
 const row={...actual,content:raw.content};verifyBytes(row);return row;
}
async function original(c,id){
 const {rows:mentions}=await c.query('SELECT user_id FROM message_mentions WHERE message_id=$1 ORDER BY user_id COLLATE "C"',[id]);
 const {rows:spans}=await c.query('SELECT user_id,"start","end",label FROM message_mention_spans WHERE message_id=$1 ORDER BY "start","end"',[id]);
 const {rows:[f]}=await c.query('SELECT ranges FROM message_formats WHERE message_id=$1',[id]);
 const {rows:[q]}=await c.query('SELECT "start","end",revision FROM message_reply_quotes WHERE message_id=$1',[id]);
 return {mentions:mentions.map(r=>r.user_id),spans:spans.map(r=>({...r,start:integer(r.start),end:integer(r.end)})),format:f?JSON.parse(f.ranges):[],quote:q?{start:integer(q.start),end:integer(q.end),revision:integer(q.revision)}:null};
}
const selectMessage=`SELECT m.seq,m.id,m.room_id,m.sender_id,m.client_id,COALESCE(me.text,m.text) AS text,m.created_at,m.reply_to,COALESCE(me.revision,0) AS revision,me.edited_at,u.name AS sender_name,COALESCE(pe.text,p.text) AS reply_text,pu.name AS reply_sender,mq."start" AS quote_start,mq."end" AS quote_end,mq.revision AS quote_revision,COALESCE(pe.revision,0) AS quote_source_revision,
 EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=$1) AS hidden,
 EXISTS(SELECT 1 FROM message_recalls v WHERE v.message_id=m.id) AS recalled,
 EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=p.id AND v.user_id=$1) OR EXISTS(SELECT 1 FROM message_recalls v WHERE v.message_id=p.id) AS quote_unavailable
 FROM messages m JOIN users u ON u.id=m.sender_id
 LEFT JOIN message_edits me ON me.message_id=m.id AND me.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=m.id)
 LEFT JOIN messages p ON p.id=m.reply_to AND p.room_id=m.room_id
 LEFT JOIN users pu ON pu.id=p.sender_id
 LEFT JOIN message_edits pe ON pe.message_id=p.id AND pe.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=p.id)
 LEFT JOIN message_reply_quotes mq ON mq.message_id=m.id`;
// Limit the covering (room_id,seq) scan before any projection joins. seq is
// globally unique. Repeat ORDER BY because joins need not preserve CTE order.
function windowPage(predicate,direction,limit){
 return `WITH room_keys AS MATERIALIZED (
  SELECT k.seq FROM messages k WHERE k.room_id=$2 ${predicate}
  ORDER BY k.seq ${direction} LIMIT ${limit}
 )
 ${selectMessage}
 JOIN room_keys rk ON rk.seq=m.seq
 ORDER BY rk.seq ${direction}`;
}

// The PG17 EXPLAIN fixture executes these same statements.
export const windowSql=Object.freeze({
 latest:windowPage('','DESC','$3'),
 before:windowPage('AND k.seq<$3','DESC','$4'),
 after:windowPage('AND k.seq>$3','ASC','$4'),
 watermark:'SELECT COALESCE(MAX(event_seq),0) AS watermark FROM room_events WHERE room_id=$1',
 // Keep the ordered scan on room keys even when every remaining message
 // is ineligible. Check eligibility by unique seq before applying LIMIT.
 firstUnread:`SELECT k.seq FROM messages k WHERE k.room_id=$1 AND k.seq>$2
  AND (SELECT m.sender_id<>$3
    AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=$3)
    AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)
   FROM messages m WHERE m.seq=k.seq)
  ORDER BY k.seq ASC LIMIT 1`
});
const galleryMediaSql=`
 WITH room_messages AS MATERIALIZED (SELECT seq,id FROM messages WHERE room_id=$1), media AS (
  SELECT m.seq,m.id,f.filename,f.mime,f.size,f.sha256,f.part
  FROM room_messages m
  CROSS JOIN LATERAL (
   SELECT a.filename,a.mime,a.size,a.sha256,0 AS part,i.expected_json FROM message_attachments a JOIN attachment_inventory i ON i.message_id=a.message_id WHERE a.message_id=m.id
   UNION ALL
   SELECT p.filename,p.mime,p.size,p.sha256,p.part,i.expected_json FROM attachment_parts p JOIN attachment_inventory i ON i.message_id=p.message_id WHERE p.message_id=m.id
  ) f
  WHERE f.mime IN ('image/png','image/jpeg')
   AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=$2)
   AND NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)
   AND EXISTS(SELECT 1 FROM jsonb_array_elements(f.expected_json) e WHERE (e->>'part')::int=f.part AND e->>'filename'=f.filename AND e->>'mime'=f.mime AND e->>'size'=f.size::text AND e->>'sha256'=f.sha256)
 )`;
function galleryTuple(op){return `(seq ${op} $3 OR (seq=$3 AND part ${op} $4))`}
function galleryItem(row){const part=integer(row.part);return {id:row.id,seq:integer(row.seq),part,a:{filename:row.filename,mime:row.mime,size:integer(row.size),part}}}
export const gallerySql=Object.freeze({
 anchor:`${galleryMediaSql} SELECT * FROM media WHERE id=$3 AND part=$4 LIMIT 1`,
 count:`${galleryMediaSql} SELECT COUNT(*) AS n FROM media`,
 rank:`${galleryMediaSql} SELECT COUNT(*) AS n FROM media WHERE ${galleryTuple('<')}`,
 before:`${galleryMediaSql} SELECT * FROM media WHERE ${galleryTuple('<')} ORDER BY seq DESC,part DESC LIMIT $5`,
 after:`${galleryMediaSql} SELECT * FROM media WHERE ${galleryTuple('>')} ORDER BY seq ASC,part ASC LIMIT $5`
});
async function typedMailCardKind(c,id){
 const {rows:[v]}=await c.query("SELECT CASE WHEN to_regclass('dice_mail.chat_card_refs') IS NULL THEN false ELSE has_column_privilege(current_user,to_regclass('dice_mail.chat_card_refs'),'kind','SELECT') AND has_column_privilege(current_user,to_regclass('dice_mail.chat_card_refs'),'chat_message_id','SELECT') END AS ok");
 if(!v?.ok)return null;
 const {rows:[r]}=await c.query('SELECT kind FROM dice_mail.chat_card_refs WHERE chat_message_id=$1',[id]);return r?.kind??null
}
async function project(c,row){
 const {quote_unavailable,...r}=row;
 for(const k of ['seq','revision','quote_start','quote_end','quote_revision','quote_source_revision'])if(r[k]!=null)r[k]=integer(r[k]);
 if(r.hidden||r.recalled){r.text=r.hidden?'':'Message recalled';r.reply_text=null;r.reply_sender=null}
 if(quote_unavailable){r.reply_text=null;r.reply_sender=null}
 const out=projectReplyQuote(r);
 if(out.hidden||out.recalled)return {...out,mentions:[],mention_spans:[],format:[],attachments:[],attachment:null,forwarded:null};
 const {rows:[fwd]}=await c.query('SELECT kind,items FROM forwarded_messages WHERE message_id=$1',[r.id]);
 let forwarded=null;
 if(fwd){
  let items;try{items=JSON.parse(fwd.items)}catch{throw fail(409,'Forwarded content unavailable')}
  if(!['individual','combined'].includes(fwd.kind)||!Array.isArray(items)||!items.length||items.length>20||fwd.kind==='individual'&&items.length!==1||!items.every(x=>x&&typeof x.sender_name==='string'&&typeof x.text==='string'&&typeof x.created_at==='string'))throw fail(409,'Forwarded content unavailable');
  forwarded={kind:fwd.kind,items:items.map(({sender_name,text,created_at})=>({sender_name,text,created_at}))};
 }
 const a=await original(c,r.id),fileProjection=await projectFiles(c,r.id);
 const {attachments}=fileProjection;
 const visibleSpans=a.spans.filter(s=>r.text.slice(s.start,s.end)===s.label);
 const {rows:names}=await c.query('SELECT id,name FROM users WHERE id=ANY($1::text[])',[a.mentions]);
 const mentions=a.mentions.filter(id=>a.spans.some(s=>s.user_id===id)?visibleSpans.some(s=>s.user_id===id):r.text.includes('@'+names.find(n=>n.id===id)?.name));
 const typed=await typedMailCardKind(c,r.id);
 return {...out,...(typed?{typed_card_kind:typed}:{}),mentions,mention_spans:visibleSpans,format:r.revision?[]:a.format,...fileProjection,attachment:attachments.length?Object.fromEntries(Object.entries(attachments[0]).filter(([k])=>k!=='part')):null,forwarded};
}
async function get(c,actor,id){const {rows:[r]}=await c.query(selectMessage+' WHERE m.id=$2',[actor,id]);return project(c,r)}
async function validateMentions(c,room,data){
 const raw=data.mentions??[];
 if(!Array.isArray(raw)||raw.length>50||raw.some(x=>typeof x!=='string'))throw fail(400,'Invalid mention');
 const ids=[...new Set(raw)].sort(),{rows}=await c.query('SELECT u.id,u.name FROM users u JOIN members m ON m.user_id=u.id WHERE m.room_id=$1 AND u.id=ANY($2::text[])',[room,ids]);
 const names=new Map(rows.map(r=>[r.id,r.name]));
 if(ids.some(id=>!names.has(id)||!data.text.includes('@'+names.get(id))))throw fail(400,'Invalid mention');
 if(data.mention_spans==null)return {ids,spans:[]};
 if(!Array.isArray(data.mention_spans)||data.mention_spans.length>80)throw fail(400,'Invalid mention spans');
 const spans=data.mention_spans.map(s=>{
  if(!s||!names.has(s.user_id)||!Number.isSafeInteger(s.start)||!Number.isSafeInteger(s.end)||s.start<0||s.start>=s.end||s.end>data.text.length||s.label!=='@'+names.get(s.user_id)||data.text.slice(s.start,s.end)!==s.label)throw fail(400,'Invalid mention span');
  return {user_id:s.user_id,start:s.start,end:s.end,label:s.label}
 }).sort((a,b)=>a.start-b.start||a.end-b.end);
 if(spans.some((s,i)=>i>0&&spans[i-1].end>s.start)||!same([...new Set(spans.map(s=>s.user_id))].sort(),ids))throw fail(400,'Invalid mention spans');
 return {ids,spans};
}
async function draft(c,room,actor){
 const {rows:[d]}=await c.query('SELECT * FROM synced_drafts WHERE room_id=$1 AND user_id=$2',[room,actor]);
 return d?{version:integer(d.version),text:d.text,format:JSON.parse(d.format_json),mention_spans:JSON.parse(d.mentions_json),updated_at:integer(d.updated_at)}:{version:0,text:'',format:[],mention_spans:[],updated_at:0};
}
// In-process transactional extension, never a public send endpoint. Reuses the
// native room lock and stream invalidation. The caller must validate and persist
// the scoped typed reference and its source in the same transaction.
export async function publishTypedMailCard(c,{actor,roomId,membershipEpoch,kind,ref,fallback}){
 const expected=kind==='mail_share'?'Shared email':kind==='mail_assistant'?'Mail Assistant':null;
 if(!expected||fallback!==expected||typeof ref!=='string'||!uuid.test(ref))throw fail(400,'Invalid typed card');
 await access(c,roomId,actor,true,membershipEpoch);
 if((await c.query('SELECT 1 FROM group_policies WHERE room_id=$1 AND restrict_sharing=1',[roomId])).rowCount)throw fail(403,'Sharing is restricted');
 const {rows:[profile]}=await c.query('SELECT enabled FROM employee_profiles WHERE user_id=$1',[actor]);
 if(kind==='mail_share'&&Number(profile?.enabled)!==1||kind==='mail_assistant'&&profile&&Number(profile.enabled)!==1)throw fail(403,'Account unavailable');
 if(kind==='mail_assistant'){
  const {rows:[b]}=await c.query("SELECT b.user_id,r.kind FROM dice_mail.bot_rooms b JOIN rooms r ON r.id=b.room_id WHERE b.room_id=$1 AND b.bot_actor_id=$2",[roomId,actor]);
  const {rows:members}=await c.query('SELECT user_id FROM members WHERE room_id=$1',[roomId]);
  if(!b||b.kind!=='direct'||members.length!==2||!members.some(x=>x.user_id===b.user_id)||!members.some(x=>x.user_id===actor))throw fail(403,'Private Mail Assistant room required');
 }
 await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
 const id=randomUUID(),now=new Date().toISOString();
 await c.query('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,roomId,actor,randomUUID(),fallback,now]);
 await c.query("INSERT INTO attachment_inventory VALUES($1,'[]','captured')",[id]);
 await c.query("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.created',$3,0)",[roomId,id,now]);
 await c.query('INSERT INTO dice_mail.chat_card_refs(chat_message_id,room_id,kind,source_ref) VALUES($1,$2,$3,$4)',[id,roomId,kind,ref]);
 await bump(c,roomId);
 return {messageId:id}
}
export function createPostgresMessages(pool,{translationProvider=null,translationCache=false,translationUsage=null}={}){
 const workspace=createPostgresWorkspace(pool,{onPreferenceChange:bumpUser}),tx=fn=>withPgTransaction(pool,fn);
 const roomRepo=createPostgresRooms({tx,access,bump,bumpUser,integer});
 const readTranslationMessage=async(c,room,actor,id)=>{
  const membership_epoch=await access(c,room,actor);
  await active(c,room,actor,id);
  const {rows:[r]}=await c.query(selectMessage+' WHERE m.id=$2',[actor,id]);
  if(!r||r.hidden||r.recalled)throw fail(409,'Message unavailable');
  return {text:r.text,revision:integer(r.revision),membership_epoch}
 };
 const persistentCache=translationCache&&translationProvider?.providerName==='openai'?createPostgresTranslationCache({tx,readCurrent:readTranslationMessage}):null;
 const translation=createTranslation({provider:translationProvider,persistentCache,readMessage:(room,actor,id)=>tx(c=>readTranslationMessage(c,room,actor,id))});
 const domainAdmin=createPostgresAdmin(pool,{bumpUser,translationStatus:translation.ready,translationCostStatus:translationUsage?c=>translationUsage.status(c):null});

 const jobs=createPostgresScheduleActivity({tx,access,bump,bumpUser,integer,uuid,text,get,listRooms:roomRepo.listRooms,pool}),notifier=createPostgresNotifier(pool);
 return {
  ...createPostgresSocial({tx,access,active,target,bump,bumpUser,integer,uuid,text}),
  ...createPostgresQueryDraft({tx,access,bumpUser,integer,same,draft,validateMentions,selectMessage,project,listRooms:roomRepo.listRooms}),
  ...createPostgresForward({tx,access,active,get,filesFor,integer,metadata,uuid,bumpUser}),
  ...roomRepo,
  ...createPostgresDirectory({tx,access,bumpUser,integer,get,active,readFilePart,listRooms:roomRepo.listRooms}),
  ...jobs,
  domainAdmin,
  translationStatus:translation.ready,
  translateDraft:translation.draft,
  translateMessage:translation.message,
  start(){notifier.start();jobs.start()},
  async close(){await notifier.close();await jobs.close()},
  notificationVersion:()=>notifier.generation(),
  waitForChange:(version,ms)=>notifier.wait(version,ms),
  async authorize(actor){if(!(await pool.query('SELECT 1 FROM users u LEFT JOIN employee_profiles e ON e.user_id=u.id WHERE u.id=$1 AND COALESCE(e.enabled,1)=1',[actor])).rowCount)throw fail(403,'Account unavailable')},
  async health(){
   const {rows:[r]}=await pool.query("SELECT (SELECT value FROM dice_meta WHERE key='core_schema')='18' AND to_regclass('member_epochs') IS NOT NULL AND to_regclass('attachment_inventory') IS NOT NULL AND to_regclass('dice_core_stream') IS NOT NULL AND to_regclass('dice_presence') IS NOT NULL AND to_regclass('dice_typing') IS NOT NULL AS ok");
   return r?.ok===true;
  },
  async gallery(room,actor,searchParams){
   const q=parseMessageGalleryQuery(searchParams);
   return tx(async c=>{
    const assertActorEnabled=async()=>{
     if(!(await c.query('SELECT 1 FROM users u LEFT JOIN employee_profiles e ON e.user_id=u.id WHERE u.id=$1 AND COALESCE(e.enabled,1)=1',[actor])).rowCount)throw fail(403,'Account unavailable');
    };
    await assertActorEnabled();
    const membershipEpoch=await access(c,room,actor,false,q.membershipEpoch);
    await assertActorEnabled();
    const base=[room,actor];
    const {rows:[anchor]}=await c.query(gallerySql.anchor,[...base,q.anchorId,q.anchorPart]);
    if(!anchor)throw fail(404,'Image unavailable');
    const {rows:[countRow]}=await c.query(gallerySql.count,base);
    const total=integer(countRow.n);
    const {rows:[offsetRow]}=await c.query(gallerySql.rank,[...base,anchor.seq,anchor.part]);
    const anchorOffset=integer(offsetRow.n);
    let rows,startIndex;
    if(q.mode==='around'){
     const left=Math.floor((q.limit-1)/2),right=q.limit-1-left;
     const older=await c.query(gallerySql.before,[...base,anchor.seq,anchor.part,left]);
     const newer=await c.query(gallerySql.after,[...base,anchor.seq,anchor.part,right]);
     rows=[...older.rows.reverse(),anchor,...newer.rows];startIndex=anchorOffset-older.rows.length;
    }else if(q.mode==='before'){
     const result=await c.query(gallerySql.before,[...base,anchor.seq,anchor.part,q.limit]);
     rows=result.rows.reverse();
     if(rows.length){const {rows:[rank]}=await c.query(gallerySql.rank,[...base,rows[0].seq,rows[0].part]);startIndex=integer(rank.n)}else startIndex=anchorOffset;
    }else{
     const result=await c.query(gallerySql.after,[...base,anchor.seq,anchor.part,q.limit]);
     rows=result.rows;
     if(rows.length){const {rows:[rank]}=await c.query(gallerySql.rank,[...base,rows[0].seq,rows[0].part]);startIndex=integer(rank.n)}else startIndex=anchorOffset+1;
    }
    return {room_id:room,membership_epoch:membershipEpoch,mode:q.mode,limit:q.limit,total,start_index:startIndex,
     has_before:startIndex>0,has_after:startIndex+rows.length<total,items:rows.map(galleryItem)};
   })
  },
  async history(room,actor,raw){const after=cursor(raw);return tx(async c=>{
   await access(c,room,actor);
   const {rows}=await c.query(selectMessage+' WHERE m.room_id=$2 AND m.seq>$3 ORDER BY m.seq LIMIT 101',[actor,room,after]);
   const messages=[];for(const row of rows.slice(0,100))messages.push(await project(c,row));
   return {messages,next:messages.at(-1)?.seq??after,more:rows.length>100};
  })},
  async window(room,actor,searchParams){
   const q=parseWindowQuery(searchParams);
   return tx(async c=>{
    const assertActorEnabled=async()=>{
     if(!(await c.query('SELECT 1 FROM users u LEFT JOIN employee_profiles e ON e.user_id=u.id WHERE u.id=$1 AND COALESCE(e.enabled,1)=1',[actor])).rowCount)throw fail(403,'Account unavailable');
    };
    // Fail closed before room lock if already disabled, then recheck immediately
    // after acquiring rooms FOR SHARE to close the wait-on-room-lock race while
    // strictly preserving rooms -> members/member_epochs lock order.
    await assertActorEnabled();
    // access() acquires rooms FOR SHARE and members/member_epochs FOR SHARE,
    // serializing against every room write (rooms FOR UPDATE) before watermark
    // and message reads so no post-snapshot room_events can be missed.
    const membershipEpoch=await access(c,room,actor,false,q.membershipEpoch);
    await assertActorEnabled();
    async function verifySnapshotCoverage(rows,watermark){
     if(!rows.length)return;
     const ids=rows.map(r=>r.id);
     const {rows:evRows}=await c.query('SELECT message_id,revision FROM room_events WHERE room_id=$1 AND event_seq<=$2 AND message_id=ANY($3::text[])',[room,watermark,ids]);
     const covered=new Set(evRows.map(e=>e.message_id+':'+integer(e.revision)));
     for(const r of rows){
      if(!covered.has(r.id+':'+integer(r.revision)))throw fail(500,'Event watermark consistency check failed');
     }
    }
    async function projectAll(rows){
     const out=[];for(const row of rows)out.push(await project(c,row));return out;
    }
    if(q.mode==='latest'){
     const {rows:[wm]}=await c.query(windowSql.watermark,[room]);
     const watermark=integer(wm.watermark);
     const {rows:fetched}=await c.query(windowSql.latest,[actor,room,q.limit+1]);
     const hasOlder=fetched.length>q.limit;
     const rows=fetched.slice(0,q.limit).reverse();
     await verifySnapshotCoverage(rows,watermark);
     const messages=await projectAll(rows);
     return buildWindowResponse({
      roomId:room,mode:q.mode,positionedBy:'latest',limit:q.limit,membershipEpoch,
      messages,hasOlder,hasNewer:false,anchor:null,firstUnread:null,
      eventWatermark:watermark,eventCursorEligible:true
     });
    }
    if(q.mode==='first_unread'){
     const {rows:[wm]}=await c.query(windowSql.watermark,[room]);
     const watermark=integer(wm.watermark);
     const {rows:[readRow]}=await c.query('SELECT last_seq FROM room_reads WHERE room_id=$1 AND user_id=$2',[room,actor]);
     const lastRead=integer(readRow?.last_seq??0);
     const {rows:[unread]}=await c.query(windowSql.firstUnread,[room,lastRead,actor]);
     if(!unread){
      const {rows:fetched}=await c.query(windowSql.latest,[actor,room,q.limit+1]);
      const hasOlder=fetched.length>q.limit;
      const rows=fetched.slice(0,q.limit).reverse();
      await verifySnapshotCoverage(rows,watermark);
      const messages=await projectAll(rows);
      return buildWindowResponse({
       roomId:room,mode:q.mode,positionedBy:'latest_fallback',limit:q.limit,membershipEpoch,
       messages,hasOlder,hasNewer:false,anchor:null,
       firstUnread:{last_read:lastRead,seq:null,id:null},
       eventWatermark:watermark,eventCursorEligible:true
      });
     }
     const unreadSeq=integer(unread.seq);
     const {rows:[anchorRow]}=await c.query(selectMessage+' WHERE m.room_id=$2 AND m.seq=$3',[actor,room,unreadSeq]);
     if(!anchorRow)throw fail(500,'Window anchor consistency check failed');
     const {rows:beforeDesc}=await c.query(windowSql.before,[actor,room,unreadSeq,q.limit]);
     const {rows:afterAsc}=await c.query(windowSql.after,[actor,room,unreadSeq,q.limit]);
     const sliced=sliceAroundAnchor(beforeDesc,anchorRow,afterAsc,q.limit);
     await verifySnapshotCoverage(sliced.rows,watermark);
     const messages=await projectAll(sliced.rows);
     return buildWindowResponse({
      roomId:room,mode:q.mode,positionedBy:'first_unread',limit:q.limit,membershipEpoch,
      messages,hasOlder:sliced.hasOlder,hasNewer:sliced.hasNewer,
      anchor:{seq:unreadSeq,id:anchorRow.id},
      firstUnread:{last_read:lastRead,seq:unreadSeq,id:anchorRow.id},
      eventWatermark:watermark,eventCursorEligible:true
     });
    }
    const anchorQuery=q.anchorSeq!==null
     ?c.query(selectMessage+' WHERE m.room_id=$2 AND m.seq=$3',[actor,room,q.anchorSeq])
     :c.query(selectMessage+' WHERE m.room_id=$2 AND m.id=$3',[actor,room,q.anchorId]);
    const {rows:[anchorRow]}=await anchorQuery;
    if(!anchorRow)throw fail(404,'Anchor message not found');
    const anchorSeq=integer(anchorRow.seq);
    if(q.mode==='before'){
     const {rows:fetched}=await c.query(windowSql.before,[actor,room,anchorSeq,q.limit+1]);
     const hasOlder=fetched.length>q.limit;
     const rows=fetched.slice(0,q.limit).reverse();
     const messages=await projectAll(rows);
     return buildWindowResponse({
      roomId:room,mode:q.mode,positionedBy:'before',limit:q.limit,membershipEpoch,
      messages,hasOlder,hasNewer:true,anchor:{seq:anchorSeq,id:anchorRow.id},
      firstUnread:null,eventWatermark:null,eventCursorEligible:false
     });
    }
    if(q.mode==='after'){
     const {rows:fetched}=await c.query(windowSql.after,[actor,room,anchorSeq,q.limit+1]);
     const hasNewer=fetched.length>q.limit;
     const rows=fetched.slice(0,q.limit);
     const messages=await projectAll(rows);
     return buildWindowResponse({
      roomId:room,mode:q.mode,positionedBy:'after',limit:q.limit,membershipEpoch,
      messages,hasOlder:true,hasNewer,anchor:{seq:anchorSeq,id:anchorRow.id},
      firstUnread:null,eventWatermark:null,eventCursorEligible:false
     });
    }
    if(anchorRow.hidden||anchorRow.recalled)throw fail(409,'Message unavailable');
    const {rows:beforeDesc}=await c.query(windowSql.before,[actor,room,anchorSeq,q.limit]);
    const {rows:afterAsc}=await c.query(windowSql.after,[actor,room,anchorSeq,q.limit]);
    const sliced=sliceAroundAnchor(beforeDesc,anchorRow,afterAsc,q.limit);
    const messages=await projectAll(sliced.rows);
    return buildWindowResponse({
     roomId:room,mode:q.mode,positionedBy:'around',limit:q.limit,membershipEpoch,
     messages,hasOlder:sliced.hasOlder,hasNewer:sliced.hasNewer,
     anchor:{seq:anchorSeq,id:anchorRow.id},
     firstUnread:null,eventWatermark:null,eventCursorEligible:false
    });
   });
  },
  async events(room,actor,raw){const after=cursor(raw);return tx(async c=>{
   await access(c,room,actor);
   const {rows}=await c.query('SELECT event_seq,event_type,revision,message_id FROM room_events WHERE room_id=$1 AND event_seq>$2 ORDER BY event_seq LIMIT 101',[room,after]);
   const events=[];for(const row of rows.slice(0,100))events.push({seq:integer(row.event_seq),type:row.event_type,revision:integer(row.revision),message:await get(c,actor,row.message_id)});
   return {events,next:events.at(-1)?.seq??after,more:rows.length>100};
  })},
  async send(room,actor,data){
   if(typeof data.client_id!=='string'||!uuid.test(data.client_id))throw fail(400,'Valid client_id required');
   text(data.text);const files=validateAttachmentList(data),format=validateMessageFormat(data.text,data.format),reply=data.reply_to??null;
   if(reply!==null&&typeof reply!=='string')throw fail(400,'Reply target must be in this room');
   const quote=quoteRange(reply,data.reply_range);
   if(typeof data.membership_epoch!=='string')throw fail(403,'Membership changed; review pending message');
   return tx(async c=>{
    await access(c,room,actor,true,data.membership_epoch);
    // Serialize same sender operation ids even when they target different rooms.
    await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
    const {ids,spans}=await validateMentions(c,room,data);
    const {rows:[old]}=await c.query('SELECT * FROM messages WHERE sender_id=$1 AND client_id=$2',[actor,data.client_id]);
    if(old){
     if(old.room_id!==room||old.text!==data.text||old.reply_to!==reply)throw fail(409,'Idempotency conflict');
     const a=await original(c,old.id),stored=await filesFor(c,old.id,true);
     if(!same(a.mentions,ids)||!same(a.spans,spans)||!same(a.format,format)||!same(a.quote,quote)||!same(stored.map((f,i)=>metadata(f,i)),files.map((f,i)=>metadata(f,i))))throw fail(409,'Idempotency conflict');
     return {message:await get(c,actor,old.id),replayed:true,draft:await draft(c,room,actor)};
    }
    if(reply!==null){
     if(!(await c.query('SELECT 1 FROM messages WHERE room_id=$1 AND id=$2',[room,reply])).rowCount)throw fail(400,'Reply target must be in this room');
     await active(c,room,actor,reply);
     if(quote){const source=await get(c,actor,reply);if(source.revision!==quote.revision)throw fail(409,'Quoted message has changed');
      if(quote.end>source.text.length||!source.text.slice(quote.start,quote.end).trim()||splits(source.text,quote.start)||splits(source.text,quote.end))throw fail(400,'Invalid quote selection')}
    }
    const id=randomUUID(),now=new Date().toISOString();
    await c.query('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,room,actor,data.client_id,data.text,now,reply]);
    for(const [part,f] of files.entries()){
     const values=[id,f.filename,f.mime,f.size,f.sha256,f.bytes];
     if(part===0)await c.query('INSERT INTO message_attachments VALUES($1,$2,$3,$4,$5,$6)',values);
     else await c.query('INSERT INTO attachment_parts VALUES($1,$7,$2,$3,$4,$5,$6)',[...values,part]);
    }
    await c.query("INSERT INTO attachment_inventory VALUES($1,$2,'captured')",[id,JSON.stringify(files.map((f,i)=>metadata(f,i)))]);
    if(quote)await c.query('INSERT INTO message_reply_quotes VALUES($1,$2,$3,$4)',[id,quote.start,quote.end,quote.revision]);
    for(const u of ids)await c.query('INSERT INTO message_mentions VALUES($1,$2)',[id,u]);
    for(const s of spans)await c.query('INSERT INTO message_mention_spans VALUES($1,$2,$3,$4,$5)',[id,s.user_id,s.start,s.end,s.label]);
    if(format.length)await c.query('INSERT INTO message_formats VALUES($1,$2)',[id,JSON.stringify(format)]);
    if(Number.isSafeInteger(data.draft_version)&&data.draft_version>=1&&typeof data.draft_text==='string')await c.query("UPDATE synced_drafts SET version=version+1,text='',format_json='[]',mentions_json='[]',updated_at=$1 WHERE room_id=$2 AND user_id=$3 AND version=$4 AND text=$5",[Date.now(),room,actor,data.draft_version,data.draft_text]);
    await c.query("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.created',$3,0)",[room,id,now]);
    await bump(c,room);
    return {message:await get(c,actor,id),replayed:false,draft:await draft(c,room,actor)};
   });
  },
  async edit(room,actor,id,data){
   if(typeof data.edit_id!=='string'||!uuid.test(data.edit_id)||!Number.isSafeInteger(data.expected_revision)||data.expected_revision<0)throw fail(400,'Invalid edit');
   text(data.text);
   return tx(async c=>{
    await access(c,room,actor,true);
    const m=await active(c,room,actor,id);if(m.sender_id!==actor)throw fail(403,'Only the sender may edit this message');
    if((await c.query('SELECT 1 FROM forwarded_messages WHERE message_id=$1',[id])).rowCount)throw fail(409,'Forwarded content cannot be edited');
    if(await typedMailCardKind(c,id))throw fail(409,'Typed email cards cannot be edited');
    const current=await get(c,actor,id),{rows:[old]}=await c.query('SELECT revision,text FROM message_edits WHERE message_id=$1 AND edit_id=$2',[id,data.edit_id]);
    if(old){if(old.text!==data.text||integer(old.revision)!==data.expected_revision+1)throw fail(409,'Edit idempotency conflict');return {message:current,replayed:true}}
    if(current.revision!==data.expected_revision)throw fail(409,'Message has changed; reload before editing');
    await assertMessagePolicy(c,'edit',m.created_at);await assertRoomMessageRule(c,room,'edit',m.created_at);
    const now=new Date().toISOString(),next=current.revision+1;
    await c.query('INSERT INTO message_edits VALUES($1,$2,$3,$4,$5)',[id,next,data.edit_id,data.text,now]);
    await c.query("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.edited',$3,$4)",[room,id,now,next]);await bump(c,room);
    return {message:await get(c,actor,id),replayed:false};
   });
  },
  async attachment(room,actor,id,raw,preview){
   if(raw!==null&&!/^[0-4]$/.test(raw))throw fail(400,'Invalid attachment part');
   return tx(async c=>{
    await access(c,room,actor);await active(c,room,actor,id);await assertAttachmentRead(c);
    if(!preview&&(await c.query('SELECT 1 FROM group_policies WHERE room_id=$1 AND restrict_sharing=1',[room])).rowCount)throw fail(403,'Sharing is restricted');
    const row=await readFilePart(c,id,Number(raw??0));
    const mime=preview?imageInfo(row.content)?.mime:'application/octet-stream';if(!mime)throw fail(415,'Image preview unavailable');
    return {...row,mime,disposition:preview?'inline':"attachment; filename*=UTF-8''"+encodeURIComponent(row.filename).replace(/['()*]/g,x=>'%'+x.charCodeAt(0).toString(16).toUpperCase())};
   });
  },
  async read(room,actor){return workspace.roomReaders(room,actor)},
  async markRead(room,actor,seq){if(!Number.isSafeInteger(seq)||seq<0)throw fail(400,'Invalid room cursor');return tx(async c=>{
   await access(c,room,actor,true);if(seq&&!(await c.query('SELECT 1 FROM messages WHERE room_id=$1 AND seq=$2',[room,seq])).rowCount)throw fail(400,'Invalid room cursor');
   const {rows:[old]}=await c.query('SELECT last_seq FROM room_reads WHERE room_id=$1 AND user_id=$2',[room,actor]);
   const {rows:[updated]}=await c.query('INSERT INTO room_reads VALUES($1,$2,$3) ON CONFLICT(room_id,user_id) DO UPDATE SET last_seq=GREATEST(room_reads.last_seq,excluded.last_seq) RETURNING last_seq',[room,actor,seq]);
   const last_seq=integer(updated.last_seq);if(last_seq>integer(old?.last_seq??0))await bump(c,room);return {last_seq};
  })},
  async draft(room,actor){return tx(async c=>{await access(c,room,actor);return draft(c,room,actor)})},
  async update(actor){
   const {rows:[r]}=await pool.query("SELECT (SELECT value FROM dice_meta WHERE key='core_epoch') AS epoch,COALESCE(s.revision,0) AS revision FROM users u LEFT JOIN dice_core_stream s ON s.user_id=u.id WHERE u.id=$1",[actor]);
   if(!r||!r.epoch)throw fail(403,'Unknown account');return {epoch:r.epoch,revision:integer(r.revision)};
  },
  async chatList(actor){return (await workspace.chatList(actor))??{version:0,preferences:defaultChatListPreferences()}},
  async saveChatList(actor,body){return workspace.saveChatList(actor,body)}
 };
}
