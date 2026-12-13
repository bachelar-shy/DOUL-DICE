// Web-first meeting control plane. All metadata and authorizations use PostgreSQL.
// Media tokens are short-lived, room-scoped; no media secrets leave this adapter.
import {randomUUID,createHash} from 'node:crypto';
import {readGovernance} from './postgres-admin-governance.mjs';
import {pipeline} from 'node:stream/promises';
import {recordingRange} from './recording-reader.mjs';
import {mediaRoom} from './meeting-media.mjs';
import {createMeetingRecordingWorker} from './meeting-recording-worker.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const isUUID=v=>typeof v==='string'&&UUID.test(v);
const terminal=s=>['ended','cancelled','declined','missed'].includes(s);
const hostRole=r=>['host','cohost'].includes(r);
const waitingRecord=s=>['consent','starting','recording','stopping'].includes(s);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const publicMeeting=m=>({id:m.id,room_id:m.room_id,host_id:m.host_id,title:m.title,kind:m.kind,mode:m.mode,state:m.state,starts_at:m.starts_at,started_at:m.started_at,ended_at:m.ended_at,ring_expires_at:m.ring_expires_at,version:Number(m.version),generation:m.generation,lobby:m.lobby,sharing:m.sharing,share_owner_id:m.share_owner_id,recording_state:m.recording_state,recording_id:m.recording_id,created_at:m.created_at});
export function createPostgresMeetings(pool,{media,recordings=null,recordingReader=null,createGroupInTransaction=null}={}){
 if(!media?.browserOrigin)throw Error('Dedicated meeting media adapter required');
 if(media.recordingAvailable&&!recordings)throw Error('Verified recording storage worker required');
 let timer=null,stopping=false,busy=false;
 const recordingWorker=recordings&&media.recordingAvailable?createMeetingRecordingWorker(pool,{media,archive:recordings}):null;
 async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
 async function one(c,sql,params=[]){return (await c.query(sql,params)).rows[0]}
 async function authorize(c,id){if(!await one(c,"SELECT u.id FROM users u LEFT JOIN employee_profiles p ON p.user_id=u.id WHERE u.id=$1 AND COALESCE(p.enabled,1)=1",[id]))throw fail(403,'Account unavailable')}
 async function roomAccess(c,room,actor,exclusive=false){
  const row=await one(c,'SELECT id,name,kind FROM rooms WHERE id=$1 FOR '+(exclusive?'UPDATE':'SHARE'),[room]);
  if(!row)throw fail(404,'Meeting not found');
  const own=await one(c,'SELECT e.epoch FROM members m JOIN member_epochs e USING(room_id,user_id) WHERE m.room_id=$1 AND m.user_id=$2 FOR SHARE OF m,e',[room,actor]);
  if(!own)throw fail(403,'Not a room member');
  await authorize(c,actor);return {room:row,epoch:own.epoch};
 }
 async function validMembers(c,room){
  return (await c.query("SELECT m.user_id,u.name,e.epoch FROM members m JOIN users u ON u.id=m.user_id JOIN member_epochs e USING(room_id,user_id) LEFT JOIN employee_profiles p ON p.user_id=m.user_id WHERE m.room_id=$1 AND COALESCE(p.enabled,1)=1 ORDER BY m.user_id FOR SHARE OF m,e",[room])).rows
 }
 async function event(c,id,actor,action,target=null){
  await c.query('INSERT INTO dice_meeting_events(meeting_id,actor_id,action,target_id) VALUES($1,$2,$3,$4)',[id,actor,action,target]);
  const recipients=(await c.query('SELECT mm.user_id FROM dice_meeting_members mm JOIN dice_meetings m ON m.id=mm.meeting_id JOIN member_epochs e ON e.room_id=m.room_id AND e.user_id=mm.user_id AND e.epoch=mm.membership_epoch WHERE mm.meeting_id=$1 ORDER BY mm.user_id COLLATE "C"',[id])).rows;
  for(const {user_id} of recipients)await c.query('INSERT INTO dice_core_stream VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[user_id])
 }
 async function touch(c,id){await c.query('UPDATE dice_meetings SET updated_at=now(),version=version+1 WHERE id=$1',[id])}
 async function expire(c,m){
  if(m.state==='ringing'&&new Date(m.ring_expires_at).getTime()<=Date.now()){
   await c.query("UPDATE dice_meetings SET state='missed',ended_at=now(),updated_at=now(),version=version+1 WHERE id=$1",[m.id]);
   await c.query("UPDATE dice_meeting_members SET state='missed' WHERE meeting_id=$1 AND state='invited'",[m.id]);
   await event(c,m.id,m.creator_id,'call.missed');
   return {...m,state:'missed',ended_at:new Date(),version:Number(m.version)+1};
  }return m
 }
 async function lock(c,id,actor,exclusive=false){
  if(!isUUID(id))throw fail(404,'Meeting not found');
  const initial=await one(c,'SELECT room_id FROM dice_meetings WHERE id=$1',[id]);
  if(!initial)throw fail(404,'Meeting not found');
  const {epoch}=await roomAccess(c,initial.room_id,actor,exclusive);
  let m=await one(c,'SELECT * FROM dice_meetings WHERE id=$1 FOR UPDATE',[id]);
  if(m.room_id!==initial.room_id)throw fail(409,'Meeting changed; reload first');
  const own=await one(c,'SELECT * FROM dice_meeting_members WHERE meeting_id=$1 AND user_id=$2 AND membership_epoch=$3',[id,actor,epoch]);
  if(!own)throw fail(403,'Meeting invitation required');
  m=await expire(c,m);
  return {m,own}
 }
 async function detail(c,m,own){
  const members=(await c.query("SELECT mm.user_id,u.name,mm.role,mm.state,mm.consent,mm.accepted_at FROM dice_meeting_members mm JOIN users u ON u.id=mm.user_id JOIN member_epochs e ON e.room_id=$2 AND e.user_id=mm.user_id AND e.epoch=mm.membership_epoch LEFT JOIN employee_profiles p ON p.user_id=mm.user_id WHERE mm.meeting_id=$1 AND COALESCE(p.enabled,1)=1 ORDER BY mm.role='host' DESC,u.name,mm.user_id",[m.id,m.room_id])).rows;
  const rec=(await c.query("SELECT r.id,r.kind,r.state,r.bytes,r.sha256,r.format,r.duration_seconds,r.created_at,(r.state='ready' AND EXISTS(SELECT 1 FROM dice_meeting_recording_members x WHERE x.recording_id=r.id AND x.user_id=$2 AND x.membership_epoch=$3)) AS entitled FROM dice_meeting_recordings r WHERE r.meeting_id=$1 AND (r.state<>'ready' OR EXISTS(SELECT 1 FROM dice_meeting_recording_members x WHERE x.recording_id=r.id AND x.user_id=$2 AND x.membership_epoch=$3)) ORDER BY r.created_at DESC LIMIT 30",[m.id,own.user_id,own.membership_epoch])).rows.map(r=>({...r,downloadable:!!recordingReader&&r.entitled&&!['removed','denied'].includes(own.state)}));
  const attendance=(await c.query("SELECT mm.user_id,count(*)::int AS sessions,min(a.joined_at) AS first_observed,max(a.last_seen_at) AS last_observed,bool_or(a.left_at IS NULL) AS connected,COALESCE(sum(GREATEST(0,EXTRACT(EPOCH FROM a.last_seen_at-a.joined_at))),0)::int AS observed_seconds FROM dice_meeting_attendance a JOIN dice_meeting_members mm ON mm.media_id=a.media_id JOIN member_epochs e ON e.room_id=$2 AND e.user_id=mm.user_id AND e.epoch=mm.membership_epoch WHERE a.meeting_id=$1 AND ($3 OR mm.user_id=$4) GROUP BY mm.user_id",[m.id,m.room_id,hostRole(own.role),own.user_id])).rows;
  const invite_candidates=own.role==='host'&&own.state==='admitted'&&m.kind==='meeting'&&m.state==='active'?(await validMembers(c,m.room_id)).filter(x=>x.user_id!==own.user_id&&(!members.some(mm=>mm.user_id===x.user_id)||members.some(mm=>mm.user_id===x.user_id&&['left','declined','missed'].includes(mm.state)))).map(({user_id,name})=>({user_id,name})):[];
  return {...publicMeeting(m),my_role:own.role,my_state:own.state,my_consent:own.consent,members,recordings:rec,attendance,invite_candidates,recording_available:media.recordingAvailable,capabilities:{schedule_edit:true,room_invite:true,ephemeral_chat:true,mute_all:true,expand_call:!!createGroupInTransaction}}
 }
 async function create(actor,data){
  if(!isUUID(data.operation_id)||typeof data.room_id!=='string'||data.room_id.length>120||!['call','meeting'].includes(data.kind)||!['audio','video'].includes(data.mode))throw fail(400,'Invalid meeting request');
  const title=typeof data.title==='string'?data.title.trim():'';
  if(!title||title.length>100)throw fail(400,'Invalid meeting title');
  const start=data.starts_at==null?null:Date.parse(data.starts_at);
  if(start!==null&&(!Number.isFinite(start)||start<Date.now()-60000||start>Date.now()+365*86400000||data.kind==='call'))throw fail(400,'Invalid meeting time');
  const starts=start===null?null:new Date(start).toISOString(),lobby=data.kind==='meeting'&&data.lobby===true;
  let invitees=null;
  if(data.invitees!==undefined){
   if(data.kind!=='meeting'||!Array.isArray(data.invitees)||data.invitees.length>29||data.invitees.some(x=>typeof x!=='string'||!x.length||x.length>120))throw fail(400,'Invalid invitees');
   invitees=[...new Set(data.invitees.filter(x=>x!==actor))].sort();
   if(!invitees.length)throw fail(400,'Choose at least one invitee');
  }
  const fingerprint=hash(invitees===null?[data.room_id,data.kind,data.mode,title,starts,lobby]:[data.room_id,data.kind,data.mode,title,starts,lobby,invitees]);
  if(!starts)await media.ready();
  return tx(async c=>{
   const {room}=await roomAccess(c,data.room_id,actor,true);
   const old=await one(c,'SELECT * FROM dice_meetings WHERE creator_id=$1 AND operation_id=$2',[actor,data.operation_id]);
   if(old){if(old.request_hash!==fingerprint)throw fail(409,'Meeting operation conflict');const {m,own}=await lock(c,old.id,actor);return {meeting:await detail(c,m,own),replayed:true}}
   const eligible=await validMembers(c,room.id);
   if(invitees&&invitees.some(id=>!eligible.some(x=>x.user_id===id)))throw fail(403,'Invitees must be current chat members');
   const all=invitees?eligible.filter(x=>x.user_id===actor||invitees.includes(x.user_id)):eligible;
   if(all.length<2||all.length>30||data.kind==='call'&&(room.kind!=='direct'||all.length!==2))throw fail(400,'Unsupported meeting participant count');
   // One ringing/active meeting per conversation; scheduled meetings may coexist.
   if(!starts&&await one(c,"SELECT id FROM dice_meetings WHERE room_id=$1 AND (state='active' OR (state='ringing' AND ring_expires_at>now()))",[room.id]))throw fail(409,'A meeting is already running in this chat');
   const id=randomUUID(),state=starts?'scheduled':data.kind==='call'?'ringing':'active';
   await c.query("INSERT INTO dice_meetings(id,room_id,host_id,creator_id,operation_id,request_hash,title,kind,mode,state,starts_at,started_at,ring_expires_at,lobby) VALUES($1,$2,$3,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $9='active' THEN now() ELSE NULL END,CASE WHEN $9='ringing' THEN now()+interval '45 seconds' ELSE NULL END,$11)",[id,room.id,actor,data.operation_id,fingerprint,title,data.kind,data.mode,state,starts,lobby]);
   for(const p of all)await c.query('INSERT INTO dice_meeting_members(meeting_id,user_id,membership_epoch,media_id,role,state,accepted_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $6=\'admitted\' THEN now() ELSE NULL END)',[id,p.user_id,p.epoch,randomUUID(),p.user_id===actor?'host':'member',p.user_id===actor?'admitted':'invited']);
   await event(c,id,actor,'meeting.created');
   const {m,own}=await lock(c,id,actor);return {meeting:await detail(c,m,own),replayed:false}
  })
 }
 async function list(actor){
  return tx(async c=>{
   await authorize(c,actor);
   const {rows}=await c.query("SELECT m.*,mm.role AS my_role,mm.state AS my_state FROM dice_meetings m JOIN dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$1 JOIN member_epochs e ON e.room_id=m.room_id AND e.user_id=mm.user_id AND e.epoch=mm.membership_epoch ORDER BY CASE WHEN m.state IN ('active','ringing','scheduled') THEN 0 ELSE 1 END,m.created_at DESC LIMIT 100",[actor]);
   return {meetings:rows.map(m=>({...publicMeeting(m),state:m.state==='ringing'&&new Date(m.ring_expires_at).getTime()<=Date.now()?'missed':m.state,my_role:m.my_role,my_state:m.my_state})),recording_available:media.recordingAvailable,capabilities:{schedule_edit:true,room_invite:true,ephemeral_chat:true,mute_all:true,expand_call:!!createGroupInTransaction}}
  })
 }
 async function get(actor,id){return tx(async c=>{const {m,own}=await lock(c,id,actor);return {meeting:await detail(c,m,own)}})}
 async function recordingAccess(actor,id,rid,reauth){
  if(!recordingReader||!isUUID(rid))throw fail(404,'Recording unavailable');
  return tx(async c=>{
   const {m,own}=await lock(c,id,actor);await reauth();
   if(['removed','denied'].includes(own.state))throw fail(403,'Recording access denied');
   const rec=await one(c,"SELECT r.id,r.kind,r.state,r.bytes,r.sha256,r.format FROM dice_meeting_recordings r JOIN dice_meeting_recording_members x ON x.recording_id=r.id AND x.user_id=$3 AND x.membership_epoch=$4 WHERE r.meeting_id=$1 AND r.id=$2 AND r.state='ready'",[m.id,rid,actor,own.membership_epoch]);
   if(!rec)throw fail(404,'Recording unavailable');return rec
  })
 }
 async function serveRecording(actor,id,rid,req,res,reauth){
  const meta=await recordingAccess(actor,id,rid,reauth),file=await recordingReader.open(meta);
  try{
   // Hash the opened file outside the authorization transaction, then recheck the grant.
   const current=await recordingAccess(actor,id,rid,reauth);
   if(current.sha256!==meta.sha256||Number(current.bytes)!==file.size)throw fail(409,'Recording changed');
   const range=recordingRange(req.headers.range,file.size);
   const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes','Content-Type':file.mime,'Content-Disposition':'attachment; filename="'+file.filename+'"','Content-Security-Policy':"default-src 'none'; sandbox"};
   if(!range){res.writeHead(416,{...headers,'Content-Range':'bytes */'+file.size,'Content-Length':0});res.end();return}
   res.writeHead(range.partial?206:200,{...headers,'Content-Length':range.end-range.start+1,...(range.partial?{'Content-Range':'bytes '+range.start+'-'+range.end+'/'+file.size}:{})});
   if(req.method==='HEAD'){res.end();return}
   await pipeline(file.stream(range.start,range.end),res).catch(e=>{if(!res.destroyed)res.destroy()});
  }finally{await file.close()}
 }

 async function markDeparted(c,id){await c.query('UPDATE dice_meeting_attendance SET left_at=now() WHERE meeting_id=$1 AND left_at IS NULL',[id])}
 // Rotate after a membership/permission revocation. A durable retry journal prevents the
 // old media room from being recreated by the DICE API. The server MUST use room.auto_create=false.
 async function retire(c,m){
  await c.query('INSERT INTO dice_meeting_retired_rooms(meeting_id,room_name) VALUES($1,$2) ON CONFLICT DO NOTHING',[m.id,mediaRoom(m.id,m.generation)]);
  await c.query('UPDATE dice_meetings SET generation=generation+1,share_owner_id=NULL,share_claimed_at=NULL WHERE id=$1',[m.id]);await markDeparted(c,m.id)
 }
 async function cleanup(id=null){
  const rows=(await pool.query('SELECT room_name FROM dice_meeting_retired_rooms WHERE closed_at IS NULL AND ($1::uuid IS NULL OR meeting_id=$1) ORDER BY created_at LIMIT 32',[id])).rows;
  let pending=false;
  for(const {room_name} of rows){
   try{await media.closeRoom(room_name);await pool.query('UPDATE dice_meeting_retired_rooms SET closed_at=now() WHERE room_name=$1',[room_name])}
   catch{pending=true;await pool.query('UPDATE dice_meeting_retired_rooms SET attempts=attempts+1 WHERE room_name=$1',[room_name])}
  }return pending
 }
 async function stopRecording(c,m,actor){
  if(!m.recording_id)return;
  if(m.recording_state==='consent'){
   await c.query("UPDATE dice_meeting_recordings SET state='failed',error_code='consent_cancelled',updated_at=now() WHERE id=$1",[m.recording_id]);
   await c.query("UPDATE dice_meetings SET recording_state='off' WHERE id=$1",[m.id]);return
  }
  if(!['starting','recording'].includes(m.recording_state))return;
  try{await media.recordingStop(m.egress_id)}catch{/* durable stopping status is retried independently */}
  await c.query("UPDATE dice_meeting_recordings SET state='stopping',updated_at=now() WHERE id=$1",[m.recording_id]);
  await c.query("UPDATE dice_meetings SET recording_state='stopping' WHERE id=$1",[m.id]);
  await event(c,m.id,actor,'recording.stop')
 }
 async function action(actor,id,data,reauth=()=>{}){
  const name=data.action;
  if(typeof name!=='string')throw fail(400,'Meeting action required');
  let shouldClean=false;
  const result=await tx(async c=>{
   const {m,own}=await lock(c,id,actor,['start','expand'].includes(name));await reauth();
   if(terminal(m.state))throw fail(409,'Meeting already ended');
   if(['removed','denied','declined','missed'].includes(own.state))throw fail(403,'Meeting admission unavailable');
   const host=own.role==='host',manager=hostRole(own.role),admitted=own.state==='admitted';
   const target=typeof data.user_id==='string'?data.user_id:null;
   const member=target?await one(c,'SELECT * FROM dice_meeting_members WHERE meeting_id=$1 AND user_id=$2',[id,target]):null;
   const changeState=async state=>c.query('UPDATE dice_meeting_members SET state=$3,accepted_at=CASE WHEN $3=\'admitted\' THEN COALESCE(accepted_at,now()) ELSE accepted_at END WHERE meeting_id=$1 AND user_id=$2',[id,actor,state]);
   const assertHost=()=>{if(!host||!admitted)throw fail(403,'Meeting host required')};
   const assertManager=()=>{if(!manager||!admitted)throw fail(403,'Meeting manager required')};
   const assertActive=()=>{if(m.state!=='active')throw fail(409,'Meeting has not started')};
   const assertNoRecord=()=>{if(waitingRecord(m.recording_state))throw fail(409,'Stop recording before changing admission')};
   switch(name){
    case 'start':{
     assertHost();if(m.state==='active')return {meeting:await detail(c,m,own)};
     if(m.state!=='scheduled')throw fail(409,'Meeting is not scheduled');
     if(await one(c,"SELECT id FROM dice_meetings WHERE room_id=$1 AND id<>$2 AND (state='active' OR (state='ringing' AND ring_expires_at>now()))",[m.room_id,id]))throw fail(409,'Another meeting is active');
     await c.query("UPDATE dice_meetings SET state='active',started_at=now() WHERE id=$1",[id]);break
    }
    case 'reschedule':{
     assertHost();if(m.state!=='scheduled')throw fail(409,'Only scheduled meetings can be edited');
     if(!Number.isSafeInteger(data.version)||data.version!==Number(m.version))throw fail(409,'Meeting changed; reload first');
     const title=typeof data.title==='string'?data.title.trim():'',start=typeof data.starts_at==='string'?Date.parse(data.starts_at):NaN;
     if(!title||title.length>100||!Number.isFinite(start)||start<Date.now()-60000||start>Date.now()+365*86400000||typeof data.lobby!=='boolean')throw fail(400,'Invalid meeting schedule');
     await c.query('UPDATE dice_meetings SET title=$2,starts_at=$3,lobby=$4 WHERE id=$1',[id,title,new Date(start).toISOString(),data.lobby]);break
    }
    case 'expand':{
     assertHost();assertActive();assertNoRecord();
     if(!createGroupInTransaction||m.kind!=='call')throw fail(409,'Direct call expansion unavailable');
     if(!target||target===actor)throw fail(400,'Invalid invitee');
     const oldMembers=(await c.query("SELECT mm.* FROM dice_meeting_members mm JOIN member_epochs e ON e.room_id=$2 AND e.user_id=mm.user_id AND e.epoch=mm.membership_epoch WHERE mm.meeting_id=$1 FOR UPDATE OF mm",[id,m.room_id])).rows;
     if(oldMembers.length!==2||oldMembers.some(x=>x.state!=='admitted'||x.user_id===target))throw fail(409,'Two admitted call participants required');
     const valid=await validMembers(c,m.room_id);if(oldMembers.some(x=>!valid.some(v=>v.user_id===x.user_id&&v.epoch===x.membership_epoch)))throw fail(403,'Meeting admission changed');
     const title=typeof data.title==='string'?data.title.trim():'';
     if(!title||title.length>100)throw fail(400,'Group meeting title required');
     const group=await createGroupInTransaction(c,actor,{name:title,members:[...oldMembers.map(x=>x.user_id).filter(x=>x!==actor),target]});
     const next=await validMembers(c,group.room.id);
     if(next.length!==3||!next.some(x=>x.user_id===target))throw fail(409,'Meeting group creation incomplete');
     // Same meeting id and media generation. Existing admitted participants keep
     // their media identities. New group contains no direct chat history.
     for(const old of oldMembers){const n=next.find(x=>x.user_id===old.user_id);if(!n)throw fail(409,'Meeting group membership incomplete');await c.query('UPDATE dice_meeting_members SET membership_epoch=$3 WHERE meeting_id=$1 AND user_id=$2',[id,old.user_id,n.epoch])}
     const add=next.find(x=>x.user_id===target);
     await c.query("INSERT INTO dice_meeting_members(meeting_id,user_id,membership_epoch,media_id,role,state) VALUES($1,$2,$3,$4,'member','invited')",[id,target,add.epoch,randomUUID()]);
     await c.query("UPDATE dice_meetings SET room_id=$2,kind='meeting',title=$3 WHERE id=$1",[id,group.room.id,title]);break
    }
    case 'invite':{
     assertHost();assertActive();assertNoRecord();
     if(m.kind!=='meeting')throw fail(409,'Invite into an existing group meeting only');
     if(!target||target===actor)throw fail(400,'Invalid invitee');
     const allowed=(await validMembers(c,m.room_id)).find(x=>x.user_id===target);
     if(!allowed)throw fail(403,'Invitees must be current chat members');
     if(member){
      if(member.membership_epoch!==allowed.epoch||['removed','denied'].includes(member.state))throw fail(403,'Meeting admission unavailable');
      if(['invited','pending','admitted'].includes(member.state))return {meeting:await detail(c,m,own)};
      await c.query("UPDATE dice_meeting_members SET state='invited',consent=false WHERE meeting_id=$1 AND user_id=$2",[id,target])
     }else{
      const count=await one(c,'SELECT count(*)::int AS count FROM dice_meeting_members WHERE meeting_id=$1',[id]);
      if(count.count>=30)throw fail(409,'Meeting participant limit reached');
      await c.query("INSERT INTO dice_meeting_members(meeting_id,user_id,membership_epoch,media_id,role,state) VALUES($1,$2,$3,$4,'member','invited')",[id,target,allowed.epoch,randomUUID()])
     }
     break
    }
    case 'accept':case 'join':{
     if(m.state==='scheduled')throw fail(409,'Waiting for organizer');
     if(own.state==='admitted')return {meeting:await detail(c,m,own)};
     assertNoRecord();
     if(m.state==='ringing'){
      if(host||m.kind!=='call'||own.state!=='invited')throw fail(409,'Call invitation unavailable');
      await c.query("UPDATE dice_meetings SET state='active',started_at=now() WHERE id=$1",[id]);await changeState('admitted')
     }else if(own.state==='pending')return {meeting:await detail(c,m,own)};
     else if(['invited','left'].includes(own.state))await changeState(m.lobby&&!manager?'pending':'admitted');
     else throw fail(403,'Meeting admission unavailable');
     break
    }
    case 'decline':{
     if(host||!['invited','pending'].includes(own.state))throw fail(409,'Cannot decline');
     await changeState('declined');
     if(m.kind==='call'&&m.state==='ringing')await c.query("UPDATE dice_meetings SET state='declined',ended_at=now() WHERE id=$1",[id]);break
    }
    case 'cancel':{
     assertHost();if(!['scheduled','ringing'].includes(m.state))throw fail(409,'Cannot cancel active meeting');
     await c.query("UPDATE dice_meetings SET state='cancelled',ended_at=now() WHERE id=$1",[id]);break
    }
    case 'leave':{
     if(!admitted)throw fail(409,'Not admitted');assertActive();
     // A personal leave ends a direct call. A group meeting remains open for its host.
     if(waitingRecord(m.recording_state))await stopRecording(c,m,actor);
     await changeState('left');
     if(m.kind==='call'){await retire(c,m);shouldClean=true;await c.query("UPDATE dice_meetings SET state='ended',ended_at=now() WHERE id=$1",[id])}
     else {try{await media.disconnectParticipant(mediaRoom(id,m.generation),own.media_id)}catch{/* reconciliation retries */}if(m.share_owner_id===actor)await c.query('UPDATE dice_meetings SET share_owner_id=NULL,share_claimed_at=NULL WHERE id=$1',[id]);await c.query('UPDATE dice_meeting_attendance SET left_at=now() WHERE meeting_id=$1 AND media_id=$2 AND left_at IS NULL',[id,own.media_id])}break
    }
    case 'end':{
     assertActive();if(m.kind==='meeting')assertHost();else if(!admitted)throw fail(403,'Meeting participant required');
     await stopRecording(c,m,actor);
     await c.query("UPDATE dice_meetings SET state='ended',ended_at=now() WHERE id=$1",[id]);await retire(c,m);shouldClean=true;break
    }
    case 'approve':case 'deny':case 'remove':{
     assertManager();assertActive();assertNoRecord();
     if(!member||target===actor||member.role==='host')throw fail(400,'Invalid participant');
     if(name==='remove'?member.state!=='admitted':member.state!=='pending')throw fail(409,'Invalid participant state');
     await c.query('UPDATE dice_meeting_members SET state=$3,accepted_at=CASE WHEN $3=\'admitted\' THEN now() ELSE accepted_at END WHERE meeting_id=$1 AND user_id=$2',[id,target,name==='approve'?'admitted':name==='deny'?'denied':'removed']);
     if(name==='remove'){await retire(c,m);shouldClean=true}break
    }
    case 'transfer':case 'cohost':case 'member':{
     assertHost();assertActive();assertNoRecord();
     if(!member||target===actor||member.state!=='admitted')throw fail(400,'Admitted participant required');
     if(name==='transfer'){await c.query("UPDATE dice_meeting_members SET role='member' WHERE meeting_id=$1 AND user_id=$2",[id,actor]);await c.query("UPDATE dice_meetings SET host_id=$2 WHERE id=$1",[id,target])}
     await c.query('UPDATE dice_meeting_members SET role=$3 WHERE meeting_id=$1 AND user_id=$2',[id,target,name==='transfer'?'host':name==='cohost'?'cohost':'member']);
     if(m.sharing==='hosts'){await retire(c,m);shouldClean=true}break
    }
    case 'policy':{
     assertManager();assertActive();assertNoRecord();
     const lobby=data.lobby??m.lobby,sharing=data.sharing??m.sharing;
     if(typeof lobby!=='boolean'||!['all','hosts'].includes(sharing))throw fail(400,'Invalid meeting policy');
     if(sharing!==m.sharing){await retire(c,m);shouldClean=true}
     await c.query('UPDATE dice_meetings SET lobby=$2,sharing=$3 WHERE id=$1',[id,lobby,sharing]);break
    }
    case 'share_claim':{
     assertActive();if(!admitted||m.sharing==='hosts'&&!manager)throw fail(403,'Screen sharing not allowed');
     if(m.share_owner_id&&m.share_owner_id!==actor)throw fail(409,'Another participant is sharing');
     await media.setShare(mediaRoom(id,m.generation),own.media_id,true);
     await c.query('UPDATE dice_meetings SET share_owner_id=$2,share_claimed_at=now() WHERE id=$1',[id,actor]);break
    }
    case 'share_release':{
     assertActive();if(!m.share_owner_id)return {meeting:await detail(c,m,own)};
     if(m.share_owner_id!==actor&&!manager)throw fail(403,'Screen sharing owner required');
     const owner=await one(c,'SELECT media_id FROM dice_meeting_members WHERE meeting_id=$1 AND user_id=$2',[id,m.share_owner_id]);
     if(owner)await media.setShare(mediaRoom(id,m.generation),owner.media_id,false);
     await c.query('UPDATE dice_meetings SET share_owner_id=NULL,share_claimed_at=NULL WHERE id=$1',[id]);break
    }
    case 'mute_all':{
     assertManager();assertActive();if(m.kind!=='meeting')throw fail(409,'Group meeting required');
     const members=(await c.query("SELECT user_id,media_id FROM dice_meeting_members WHERE meeting_id=$1 AND state='admitted' AND user_id<>$2",[m.id,actor])).rows;
     // A provider may fail for a departed member. Try every admitted participant,
     // record successful actions, report partial failures instead of false success.
     const outcomes=await Promise.allSettled(members.map(p=>media.mute(mediaRoom(id,m.generation),p.media_id)));
     for(let i=0;i<outcomes.length;i++)if(outcomes[i].status==='fulfilled')await event(c,m.id,actor,'mute_all',members[i].user_id);
     if(outcomes.some(x=>x.status==='rejected'))return {meeting:await detail(c,m,own),warning:'Some microphones could not be muted'};
     break
    }
    case 'mute':{
     assertManager();assertActive();if(!member||member.state!=='admitted')throw fail(400,'Invalid participant');
     await media.mute(mediaRoom(id,m.generation),member.media_id);break
    }
    case 'record_request':{
     assertHost();assertActive();if(!(await readGovernance(c,{lock:true})).policy.meeting_recording)throw fail(403,'Organization recording policy denies this action');
     if(!media.recordingAvailable)throw fail(503,'Recording service unavailable');
     if(waitingRecord(m.recording_state)||!['audio','video','detail'].includes(data.kind))throw fail(409,'Recording request unavailable');
     const rid=randomUUID();
     await c.query("INSERT INTO dice_meeting_recordings(id,meeting_id,requested_by,kind,state) VALUES($1,$2,$3,$4,'consent')",[rid,id,actor,data.kind]);
     await c.query('UPDATE dice_meeting_members SET consent=false WHERE meeting_id=$1',[id]);
     await c.query("UPDATE dice_meetings SET recording_state='consent',recording_id=$2,egress_id=NULL WHERE id=$1",[id,rid]);break
    }
    case 'record_consent':{
     if(!admitted||m.recording_state!=='consent'||typeof data.consent!=='boolean')throw fail(409,'No recording consent request');
     await c.query('UPDATE dice_meeting_members SET consent=$3 WHERE meeting_id=$1 AND user_id=$2',[id,actor,data.consent]);
     if(!data.consent)await stopRecording(c,m,actor);break
    }
    case 'record_start':{
     assertHost();assertActive();if(!(await readGovernance(c,{lock:true})).policy.meeting_recording)throw fail(403,'Organization recording policy denies this action');if(m.recording_state!=='consent')throw fail(409,'No recording consent request');
     const valid=await validMembers(c,m.room_id),all=(await c.query("SELECT user_id,membership_epoch,consent,media_id FROM dice_meeting_members WHERE meeting_id=$1 AND state='admitted'",[id])).rows;
     if(all.length<2||all.some(p=>!p.consent||!valid.some(v=>v.user_id===p.user_id&&v.epoch===p.membership_epoch)))throw fail(409,'All admitted participants must consent');
     const rec=await one(c,'SELECT kind FROM dice_meeting_recordings WHERE id=$1',[m.recording_id]);
     const name=mediaRoom(id,m.generation),connected=await media.participants(name);
     if(connected.length<2||connected.some(p=>!all.some(a=>a.media_id===p.identity)))throw fail(409,'Recording requires authorized connected participants');
     await recordings.checkCapacity?.();
     const eid=await media.recordingStart(name,m.recording_id,rec.kind);
     for(const p of all)await c.query('INSERT INTO dice_meeting_recording_members(recording_id,user_id,membership_epoch) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[m.recording_id,p.user_id,p.membership_epoch]);
     await c.query("UPDATE dice_meeting_recordings SET state='starting',egress_id=$2,updated_at=now() WHERE id=$1",[m.recording_id,eid]);
     await c.query("UPDATE dice_meetings SET recording_state='starting',egress_id=$2 WHERE id=$1",[id,eid]);break
    }
    case 'record_stop':{
     if(!admitted)throw fail(403,'Participant required');
     if(!waitingRecord(m.recording_state))throw fail(409,'No recording request');
     await stopRecording(c,m,actor);break
    }
    default:throw fail(400,'Unknown meeting action')
   }
   await touch(c,id);await event(c,id,actor,name,target);
   const updated=await one(c,'SELECT * FROM dice_meetings WHERE id=$1',[id]),me=await one(c,'SELECT * FROM dice_meeting_members WHERE meeting_id=$1 AND user_id=$2',[id,actor]);
   return {meeting:await detail(c,updated,me)}
  });
  if(shouldClean)result.cleanup_pending=await cleanup(id);return result
 }
 async function token(actor,id,reauth){
  return tx(async c=>{
   const {m,own}=await lock(c,id,actor);await reauth();
   if(m.state!=='active'||own.state!=='admitted'||waitingRecord(m.recording_state)&&m.recording_state!=='consent'&&!own.consent)throw fail(403,'Meeting admission required');
   // No new media credentials until previous generation is confirmed closed.
   if(await one(c,'SELECT 1 FROM dice_meeting_retired_rooms WHERE meeting_id=$1 AND closed_at IS NULL',[id]))throw fail(503,'Meeting media is reconnecting');
   const n=mediaRoom(id,m.generation),p=await one(c,'SELECT name FROM users WHERE id=$1',[actor]);
   await media.ensure(n);await reauth();
   const grant=await media.token({name:n,identity:own.media_id,displayName:p.name,canShare:false});
   return {...grant,generation:m.generation,identity:own.media_id}
  })
 }
 async function reconcile(){
  if(busy||stopping)return;busy=true;
  try{
   await cleanup();
   const rows=(await pool.query("SELECT id,room_id FROM dice_meetings WHERE state IN ('ringing','active') ORDER BY updated_at LIMIT 32")).rows;
   for(const row of rows){
    if(stopping)break;
    try{await tx(async c=>{
     await c.query('SELECT id FROM rooms WHERE id=$1 FOR SHARE',[row.room_id]);
     let m=await one(c,'SELECT * FROM dice_meetings WHERE id=$1 FOR UPDATE',[row.id]);if(!m||m.room_id!==row.room_id)return;m=await expire(c,m);
     if(m.state!=='active')return;
     const valid=await validMembers(c,m.room_id),members=(await c.query("SELECT * FROM dice_meeting_members WHERE meeting_id=$1 AND state='admitted'",[m.id])).rows;
     const invalid=members.filter(p=>!valid.some(v=>v.user_id===p.user_id&&v.epoch===p.membership_epoch));
     if(invalid.length){
      if(waitingRecord(m.recording_state))await stopRecording(c,m,m.host_id);
      for(const p of invalid)await c.query("UPDATE dice_meeting_members SET state='removed' WHERE meeting_id=$1 AND user_id=$2",[m.id,p.user_id]);
      if(invalid.some(p=>p.role==='host')||m.kind==='call')await c.query("UPDATE dice_meetings SET state='ended',ended_at=now() WHERE id=$1",[m.id]);
      await retire(c,m);await touch(c,m.id);await event(c,m.id,m.host_id,'membership.revoked');return
     }
     const mediaName=mediaRoom(m.id,m.generation),connected=await media.participants(mediaName),known=new Set(members.map(p=>p.media_id)),sids=[];
     const left=(await c.query("SELECT media_id FROM dice_meeting_members WHERE meeting_id=$1 AND state='left'",[m.id])).rows;
     for(const p of connected.filter(p=>left.some(l=>l.media_id===p.identity)))await media.disconnectParticipant(mediaName,p.identity);
     if(connected.some(p=>!known.has(p.identity)&&!left.some(l=>l.media_id===p.identity)&&!p.permission?.recorder)){await retire(c,m);await touch(c,m.id);return}
     if(m.share_owner_id){const owner=members.find(p=>p.user_id===m.share_owner_id);if(!owner||!connected.some(p=>p.identity===owner.media_id)&&Date.now()-new Date(m.share_claimed_at).getTime()>20000){await c.query('UPDATE dice_meetings SET share_owner_id=NULL,share_claimed_at=NULL WHERE id=$1',[m.id]);await touch(c,m.id)}}
     for(const p of connected.filter(p=>known.has(p.identity))){const owner=members.find(x=>x.media_id===p.identity);if(owner.user_id!==m.share_owner_id&&p.tracks?.some(t=>[3,4].includes(Number(t.source))))await media.setShare(mediaName,p.identity,false)}
     for(const p of connected.filter(p=>known.has(p.identity))){
      sids.push(p.sid);await c.query("INSERT INTO dice_meeting_attendance(meeting_id,media_id,participant_sid,joined_at,last_seen_at) VALUES($1,$2,$3,now(),now()) ON CONFLICT(meeting_id,participant_sid) DO UPDATE SET last_seen_at=now(),left_at=NULL",[m.id,p.identity,p.sid])
     }
     await c.query('UPDATE dice_meeting_attendance SET left_at=now() WHERE meeting_id=$1 AND left_at IS NULL AND NOT(participant_sid=ANY($2::text[]))',[m.id,sids]);
    })}catch{/* retry; never expose provider details */}
   }
   await cleanup();

  }finally{busy=false}
 }
 return {
  browserOrigin:media.browserOrigin,browserOrigins:media.browserOrigins??[media.browserOrigin],
  async schemaReady(){return (await one(pool,"SELECT value FROM dice_meta WHERE key='meeting_schema'"))?.value==='1'},
  async health(){return await this.schemaReady()&&await media.ready()},
  start(){stopping=false;timer=setInterval(()=>void reconcile().catch(()=>{}),5000);timer.unref();recordingWorker?.start()},
  async close(){stopping=true;clearInterval(timer);await recordingWorker?.close();while(busy)await new Promise(r=>setTimeout(r,50))},
  reconcile,create,list,get,action,token,
  async handle({actor,url,method,body,req,res,json,identity}){
   const path=url.pathname,reauth=()=>{if(identity.user(req)!==actor)throw fail(401,'Login required')};
   if(path==='/api/meetings'&&method==='GET'){json(res,200,await list(actor));return}
   if(path==='/api/meetings'&&method==='POST'){const d=await body(req);reauth();const result=await create(actor,d);json(res,result.replayed?200:201,result);return}
   const recording=path.match(/^\/api\/meetings\/([a-f0-9-]{36})\/recordings\/([a-f0-9-]{36})\/file$/i);
   if(recording&&['GET','HEAD'].includes(method)){await serveRecording(actor,recording[1],recording[2],req,res,reauth);return}
   const match=path.match(/^\/api\/meetings\/([a-f0-9-]{36})(\/token)?$/i);
   if(match){const id=match[1];if(match[2]&&method==='POST'){await body(req);json(res,200,await token(actor,id,reauth));return}
    if(!match[2]&&method==='GET'){json(res,200,await get(actor,id));return}
    if(!match[2]&&method==='POST'){json(res,200,await action(actor,id,await body(req),reauth));return}}
   throw fail(404,'Meeting route not found')
  }
 }
}
