// Preserve the original JS Unicode folding and UTF-16 range semantics.
// Search is a bounded compatibility implementation, not a production search index.
import {validateMessageFormat} from './message-format.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const fold=value=>String(value??'').normalize('NFC').toLocaleLowerCase('und').normalize('NFC');
function filterQuery(params){
 const raw=String(params.get('q')??'').trim().normalize('NFC');
 if(!raw||raw.length>120)throw fail(400,'Search query must contain 1-120 characters');
 const before=params.get('before');
 if(before!==null&&(!/^[1-9]\d*$/.test(before)||!Number.isSafeInteger(Number(before))))throw fail(400,'Invalid search cursor');
 return {needle:fold(raw),before:before===null?null:Number(before)};
}
function date(value){
 if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw fail(400,'Invalid date filter');
 return value;
}
export function createPostgresQueryDraft({tx,access,bumpUser,integer,same,draft,validateMentions,selectMessage,project,listRooms}){
 async function page(c,actor,ids,params,filters={},byRoom=null){
  const {needle,before}=filterQuery(params),values=[actor,ids],clauses=['m.room_id=ANY($2::text[])','NOT EXISTS(SELECT 1 FROM message_recalls r WHERE r.message_id=m.id)','NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=$1)'];
  const add=(field,value)=>{values.push(value);clauses.push(field+'$'+values.length)};
  if(filters.sender)add('m.sender_id=',filters.sender);
  if(filters.from)add("(m.created_at::timestamptz AT TIME ZONE 'UTC')::date >=",filters.from);
  if(filters.to)add("(m.created_at::timestamptz AT TIME ZONE 'UTC')::date <=",filters.to);
  let pos=before,scanned=0;const hits=[];
  // Keep the snapshot/room locks while scanning, and fail explicitly if the
  // bounded fallback cannot prove completeness. Do not return false negatives.
  while(hits.length<51){
   const args=[...values],where=[...clauses];
   if(pos!==null){args.push(pos);where.push('m.seq<$'+args.length)}
   const {rows}=await c.query(selectMessage+' WHERE '+where.join(' AND ')+' ORDER BY m.seq DESC LIMIT 200',args);
   for(const row of rows){
    scanned++;if(scanned>10000)throw fail(503,'Search scan limit reached; narrow the query');
    pos=integer(row.seq);
    if(fold(row.text).includes(needle))hits.push(row);
    if(hits.length===51)break;
   }
   if(rows.length<200)break;
  }
  const messages=[];
  for(const row of hits.slice(0,50)){const message=await project(c,row);messages.push(byRoom?{...message,room_name:byRoom.get(row.room_id)||''}:message)}
  return {messages,next_before:hits.length>50?messages.at(-1).seq:null};
 }
 return {
  async saveDraft(room,actor,data){
   if(!Number.isSafeInteger(data.version)||data.version<0||typeof data.text!=='string'||data.text.length>4000)throw fail(400,'Invalid draft');
   return tx(async c=>{
    await access(c,room,actor,true,data.membership_epoch);
    // One account lock protects the cross-room draft cap and races with send.
    await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
    const old=await draft(c,room,actor);
    if(old.version!==data.version)return {conflict:true,draft:old};
    const format=validateMessageFormat(data.text,data.format),{spans}=await validateMentions(c,room,{...data,mention_spans:data.mention_spans??[]});
    if(old.text===data.text&&same(old.format,format)&&same(old.mention_spans,spans))return {conflict:false,draft:old};
    if(data.text.trim()&&!old.text.trim()&&integer((await c.query("SELECT count(*) n FROM synced_drafts WHERE user_id=$1 AND length(trim(text))>0",[actor])).rows[0].n)>=100)throw fail(409,'Synced draft limit reached');
    await c.query('INSERT INTO synced_drafts VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(room_id,user_id) DO UPDATE SET version=excluded.version,text=excluded.text,format_json=excluded.format_json,mentions_json=excluded.mentions_json,updated_at=excluded.updated_at',[room,actor,old.version+1,data.text,JSON.stringify(format),JSON.stringify(spans),Date.now()]);
    await bumpUser(c,actor);return {conflict:false,draft:await draft(c,room,actor)};
   });
  },
  async searchRoom(room,actor,params){
   filterQuery(params);const sender=params.get('sender'),from=date(params.get('from')),to=date(params.get('to'));
   if(from&&to&&from>to)throw fail(400,'Invalid date range');
   return tx(async c=>{
    await access(c,room,actor);
    if(sender&&!(await c.query('SELECT 1 FROM members WHERE room_id=$1 AND user_id=$2',[room,sender])).rowCount)throw fail(400,'Invalid sender filter');
    return page(c,actor,[room],params,{sender,from,to});
   });
  },
  async searchGlobal(actor,params){
   filterQuery(params);
   const scope=params.get('scope')??'all';
   if(!['all','messages','chats','people'].includes(scope))throw fail(400,'Invalid search scope');
   const {needle,before}=filterQuery(params);
   if(before!==null&&!['all','messages'].includes(scope))throw fail(400,'Invalid search cursor');
   return tx(async c=>{
    // Read locks in canonical order for accessible rooms; a membership removal
    // wins before this search or waits until its snapshot is complete.
    const ids=(await c.query('SELECT room_id FROM members WHERE user_id=$1 ORDER BY room_id COLLATE "C"',[actor])).rows.map(x=>x.room_id);
    if(ids.length>200)throw fail(503,'Search room limit reached; search a single chat');
    for(const id of ids)await access(c,id,actor);
    const rooms=(await listRooms(c,actor)).filter(r=>ids.includes(r.id));
    const result={messages:[],chats:[],people:[],next_before:null};
    if(scope==='all'||scope==='messages')Object.assign(result,await page(c,actor,rooms.map(r=>r.id),params,{},new Map(rooms.map(r=>[r.id,r.name]))));
    if(before===null&&(scope==='all'||scope==='chats'))result.chats=rooms.filter(r=>fold(r.name).includes(needle)).slice(0,50);
    if(before===null&&(scope==='all'||scope==='people'))result.people=(await c.query('SELECT u.id,u.name FROM users u LEFT JOIN employee_profiles p ON p.user_id=u.id WHERE u.id<>$1 AND COALESCE(p.enabled,1)=1 ORDER BY u.name COLLATE "C",u.id',[actor])).rows.filter(p=>fold(p.name).includes(needle)||fold(p.id).includes(needle)).slice(0,50);
    return result
   });

  }
 };
}
