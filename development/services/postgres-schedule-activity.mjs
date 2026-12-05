// Durable scheduled delivery and private inbox. Time-limited presence is shared
// across processes; no activity history is recorded.
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
export function createPostgresScheduleActivity({tx,access,bump,bumpUser,integer,uuid,text,get,listRooms,pool}){
 const numeric=['due_at','revision','created_at','updated_at'];
 const schedule=r=>r?Object.fromEntries(Object.entries(r).map(([k,v])=>[k,numeric.includes(k)?integer(v):v])):null;
 const find=async(c,id)=>(await c.query('SELECT * FROM scheduled_messages WHERE id=$1',[id])).rows[0];
 async function permitted(c,room,actor){
  const r=(await c.query("SELECT r.kind,COALESCE(e.enabled,1) AS enabled FROM rooms r JOIN members m ON m.room_id=r.id LEFT JOIN employee_profiles e ON e.user_id=m.user_id WHERE r.id=$1 AND m.user_id=$2",[room,actor])).rows[0];
  return !!r&&Number(r.enabled)!==0&&!(r.kind==='direct'&&(await c.query('SELECT 1 FROM members m JOIN employee_profiles e ON e.user_id=m.user_id WHERE m.room_id=$1 AND m.user_id<>$2 AND e.enabled=0',[room,actor])).rowCount)
 }
 function content(data){
  text(data.text);
  if(data.reply_to||data.attachments?.length||data.attachment||data.mentions?.length||data.format?.length||data.mention_spans?.length)throw fail(400,'Scheduled messages currently support plain text only');
  if(!Number.isSafeInteger(data.due_at)||data.due_at<=Date.now()||data.due_at>Date.now()+366*86400000)throw fail(400,'Choose a future sending time within one year');
 }
 async function deliver(c,s){
  if(s.status!=='pending')return schedule(s);
  const now=Date.now();
  if(!await permitted(c,s.room_id,s.user_id)){
   const r=(await c.query("UPDATE scheduled_messages SET status='failed',error='Delivery permission changed',revision=revision+1,updated_at=$1 WHERE id=$2 RETURNING *",[now,s.id])).rows[0];
   await bumpUser(c,s.user_id);return schedule(r)
  }
  const id=randomUUID(),created=new Date(now).toISOString();
  await c.query('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,s.room_id,s.user_id,randomUUID(),s.text,created]);
  await c.query("INSERT INTO attachment_inventory VALUES($1,'[]'::jsonb,'captured')",[id]);
  await c.query("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.created',$3,0)",[s.room_id,id,created]);
  const r=(await c.query("UPDATE scheduled_messages SET status='sent',sent_id=$1,revision=revision+1,updated_at=$2 WHERE id=$3 RETURNING *",[id,now,s.id])).rows[0];
  await bump(c,s.room_id);return schedule(r)
 }
 async function inbox(c,u){
  // Use per-message seen state for mark-all; a global sequence may commit out
  // of order in different rooms, so never advance a global high-water mark.
  const {rows}=await c.query(`SELECT m.id,m.seq,m.room_id,COALESCE(p.muted,0) AS muted,
  (m.seq<=COALESCE((SELECT last_seq FROM inbox_reads WHERE user_id=$1),0) OR EXISTS(SELECT 1 FROM inbox_seen s WHERE s.user_id=$1 AND s.message_id=m.id))::int AS seen
  FROM messages m JOIN members a ON a.room_id=m.room_id AND a.user_id=$1 LEFT JOIN room_preferences p ON p.room_id=m.room_id AND p.user_id=a.user_id
  WHERE m.sender_id<>$1 AND NOT EXISTS(SELECT 1 FROM message_recalls q WHERE q.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=m.id AND v.user_id=$1)
  ORDER BY m.seq DESC LIMIT 100`,[u]);
  for(const rid of [...new Set(rows.map(r=>r.room_id))].sort())await access(c,rid,u);
  const names=new Map((await listRooms(c,u)).map(r=>[r.id,r.name])),entries=[];
  for(const x of rows){const m=await get(c,u,x.id);entries.push({...x,seq:integer(x.seq),muted:integer(x.muted),seen:integer(x.seen),room_name:names.get(x.room_id),message:{id:m.id,sender_name:m.sender_name,created_at:m.created_at,text:m.text.slice(0,400),mentions:m.mentions}})}
  return {entries,unread:entries.filter(x=>!x.seen).length,limit:100}
 }
 let timer=null,running=null;
 const tick=async()=>{
  const ids=(await pool.query("SELECT id,room_id FROM scheduled_messages WHERE status='pending' AND due_at<=$1 ORDER BY due_at,id LIMIT 25",[Date.now()])).rows;
  for(const x of ids)await tx(async c=>{
   // Scheduler takes room lock first, just like group modification and send-now.
   if(!(await c.query('SELECT id FROM rooms WHERE id=$1 FOR UPDATE',[x.room_id])).rowCount)return;
   const s=await find(c,x.id);if(s?.status==='pending'&&integer(s.due_at)<=Date.now())await deliver(c,s)
  });
  await pool.query('DELETE FROM dice_presence WHERE expires_at<=$1',[Date.now()]);
  await pool.query('DELETE FROM dice_typing WHERE expires_at<=$1',[Date.now()]);
 };
 return {
  start(){if(!timer){const run=()=>{if(!running)running=tick().catch(()=>console.error('Core scheduled tick failed; will retry')).finally(()=>running=null)};run();timer=setInterval(run,1000);timer.unref()}},
  async close(){if(timer)clearInterval(timer);timer=null;if(running)await running},
  scheduled:(room,actor)=>tx(async c=>{await access(c,room,actor);return (await c.query('SELECT * FROM scheduled_messages WHERE room_id=$1 AND user_id=$2 ORDER BY updated_at DESC,id LIMIT 50',[room,actor])).rows.map(schedule)}),
  async modifySchedule(room,actor,data){
   if(typeof data.id!=='string'||!uuid.test(data.id))throw fail(400,'Invalid scheduled message ID');
   if(['create','edit'].includes(data.action))content(data);
   return tx(async c=>{
    await access(c,room,actor,true,data.membership_epoch);
    await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
    const old=await find(c,data.id),now=Date.now();
    if(data.action==='create'){
     if(!await permitted(c,room,actor))throw fail(403,'Delivery permission changed');
     if(old){if(old.user_id!==actor||old.room_id!==room||old.text!==data.text||integer(old.due_at)!==data.due_at)throw fail(409,'Schedule conflict');return schedule(old)}
     if((await c.query("SELECT 1 FROM scheduled_messages WHERE room_id=$1 AND user_id=$2 AND status='pending'",[room,actor])).rowCount)throw fail(409,'One pending scheduled message per chat');
     if(integer((await c.query("SELECT count(*) n FROM scheduled_messages WHERE user_id=$1 AND status='pending'",[actor])).rows[0].n)>=100)throw fail(409,'Scheduled message limit reached');
     await c.query("INSERT INTO scheduled_messages(id,room_id,user_id,text,due_at,status,created_at,updated_at) VALUES($1,$2,$3,$4,$5,'pending',$6,$6)",[data.id,room,actor,data.text,data.due_at,now]);
    }else{
     if(!old||old.user_id!==actor||old.room_id!==room)throw fail(404,'Scheduled message not found');
     if(old.status!=='pending'||data.revision!==integer(old.revision))throw fail(409,'Scheduled message has changed');
     if(data.action==='send-now')return deliver(c,old);
     if(data.action==='cancel')await c.query("UPDATE scheduled_messages SET status='cancelled',revision=revision+1,updated_at=$1 WHERE id=$2",[now,data.id]);
     else if(data.action==='edit')await c.query('UPDATE scheduled_messages SET text=$1,due_at=$2,revision=revision+1,updated_at=$3 WHERE id=$4',[data.text,data.due_at,now,data.id]);
     else throw fail(400,'Invalid schedule action');
    }
    await bumpUser(c,actor);return schedule(await find(c,data.id))
   });
  },
  async heartbeat(actor,data){
   if(typeof data.active!=='boolean'||typeof data.typing!=='boolean')throw fail(400,'Invalid activity');
   const r=data.room??null;
   return tx(async c=>{
    if(r!==null){if(typeof r!=='string')throw fail(403,'Not a room member');await access(c,r,actor)}
    const now=Date.now();
    if(data.active)await c.query('INSERT INTO dice_presence VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET expires_at=excluded.expires_at',[actor,now+35000]);
    else await c.query('DELETE FROM dice_presence WHERE user_id=$1',[actor]);
    if(r!==null){if(data.active&&data.typing)await c.query('INSERT INTO dice_typing VALUES($1,$2,$3) ON CONFLICT(room_id,user_id) DO UPDATE SET expires_at=excluded.expires_at',[r,actor,now+7000]);else await c.query('DELETE FROM dice_typing WHERE room_id=$1 AND user_id=$2',[r,actor])}
    return {ok:true}
   });
  },
  async activity(room,actor){return tx(async c=>{
   await access(c,room,actor);const {rows}=await c.query(`SELECT u.id AS user_id,u.name,COALESCE(p.expires_at>$3,false) AS online,COALESCE(t.expires_at>$3 AND u.id<>$2,false) AS typing
    FROM members m JOIN users u ON u.id=m.user_id LEFT JOIN employee_profiles e ON e.user_id=u.id LEFT JOIN dice_presence p ON p.user_id=u.id LEFT JOIN dice_typing t ON t.room_id=m.room_id AND t.user_id=u.id
    WHERE m.room_id=$1 AND COALESCE(e.enabled,1)=1 ORDER BY u.name COLLATE "C",u.id`,[room,actor,Date.now()]);return {members:rows}
  })},
  async inbox(actor){return tx(c=>inbox(c,actor))},
  async inboxRead(actor,data){return tx(async c=>{
   const current=await inbox(c,actor);
   if(data.action==='all'){for(const e of current.entries)if(!e.seen)await c.query('INSERT INTO inbox_seen VALUES($1,$2) ON CONFLICT DO NOTHING',[actor,e.id])}
   else if(data.action==='one'){if(typeof data.id!=='string'||!current.entries.some(e=>e.id===data.id))throw fail(404,'Notification unavailable');await c.query('INSERT INTO inbox_seen VALUES($1,$2) ON CONFLICT DO NOTHING',[actor,data.id])}
   else throw fail(400,'Invalid notification action');
   await bumpUser(c,actor);return inbox(c,actor)
  })}
 };
}
