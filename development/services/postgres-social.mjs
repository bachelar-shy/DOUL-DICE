// Transactional social and thread operations, sharing the core room lock order.
import {randomUUID} from 'node:crypto';
import {reactionChoices} from './social.mjs';
import {assertMessagePolicy} from './postgres-org-messenger-policy.mjs';
import {assertRoomMessageRule,mayModerateRecall} from './postgres-admin-governance.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const visible="NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM message_visibility x WHERE x.message_id=m.id AND x.user_id=$2)";
export function createPostgresSocial({tx,access,active,target,bump,bumpUser,integer,uuid,text}){
 const threadRow=r=>({...r,seq:integer(r.seq)});
 const checkIds=ids=>{if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(x=>typeof x!=='string'||!uuid.test(x))||new Set(ids).size!==ids.length)throw fail(400,'Select 1 to 20 distinct messages');return ids};
 return {
  async social(room,actor){return tx(async c=>{
   await access(c,room,actor);
   const hidden=(await c.query('SELECT v.message_id FROM message_visibility v JOIN messages m ON m.id=v.message_id WHERE m.room_id=$1 AND v.user_id=$2 ORDER BY v.message_id',[room,actor])).rows.map(r=>r.message_id);
   const recalled=(await c.query('SELECT v.message_id FROM message_recalls v JOIN messages m ON m.id=v.message_id WHERE m.room_id=$1 ORDER BY v.message_id',[room])).rows.map(r=>r.message_id);
   const reactions=(await c.query('SELECT r.message_id,r.emoji,r.user_id,u.name FROM message_reactions r JOIN messages m ON m.id=r.message_id JOIN users u ON u.id=r.user_id WHERE m.room_id=$1 AND '+visible+' ORDER BY r.message_id,r.emoji COLLATE "C",r.user_id COLLATE "C"',[room,actor])).rows;
   // Match UTF-16 spans using the same JavaScript semantics as the original repository.
   const mentionRows=(await c.query(`SELECT a.message_id,a.user_id,u.name,COALESCE(e.text,m.text) AS text,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('start',s."start",'end',s."end",'label',s.label)) FROM message_mention_spans s WHERE s.message_id=m.id AND s.user_id=a.user_id),'[]'::jsonb) AS spans
    FROM message_mentions a JOIN messages m ON m.id=a.message_id JOIN users u ON u.id=a.user_id
    LEFT JOIN message_edits e ON e.message_id=m.id AND e.revision=(SELECT MAX(revision) FROM message_edits WHERE message_id=m.id)
    WHERE m.room_id=$1 AND `+visible+' ORDER BY a.message_id,a.user_id COLLATE "C"',[room,actor])).rows;
   const mentions=mentionRows.filter(r=>r.spans.length?r.spans.some(s=>r.text.slice(s.start,s.end)===s.label):r.text.includes('@'+r.name)).map(({message_id,user_id})=>({message_id,user_id}));
   const threads=(await c.query('SELECT r.root_id,count(*) AS count,count(*) FILTER(WHERE r.sender_id<>$2 AND r.seq>COALESCE(rr.last_seq,0)) AS unread FROM thread_replies r JOIN messages m ON m.id=r.root_id LEFT JOIN thread_reads rr ON rr.root_id=r.root_id AND rr.user_id=$2 WHERE m.room_id=$1 AND '+visible+' AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=r.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=r.id AND v.user_id=$2) GROUP BY r.root_id ORDER BY r.root_id',[room,actor])).rows.map(r=>({...r,count:integer(r.count),unread:integer(r.unread)}));
   const pins=(await c.query('SELECT p.message_id,p.user_id,u.name AS pinned_by,p.pinned_at FROM message_pins p JOIN messages m ON m.id=p.message_id JOIN users u ON u.id=p.user_id WHERE m.room_id=$1 AND '+visible+' ORDER BY p.seq DESC',[room,actor])).rows;
   const flags=(await c.query('SELECT f.message_id,f.flagged_at FROM personal_flags f JOIN messages m ON m.id=f.message_id WHERE m.room_id=$1 AND f.user_id=$2 AND '+visible+' ORDER BY f.flagged_at DESC,f.message_id',[room,actor])).rows;
   return {hidden,recalled,reactions,mentions,threads,pins,flags};
  })},
  async reaction(room,actor,id,data){
   if(!reactionChoices.includes(data.emoji)||typeof data.active!=='boolean')throw fail(400,'Invalid reaction');
   return tx(async c=>{
    await access(c,room,actor,true);await active(c,room,actor,id);
    if(data.active){
     const old=(await c.query('SELECT 1 FROM message_reactions WHERE message_id=$1 AND user_id=$2 AND emoji=$3',[id,actor,data.emoji])).rowCount;
     if(!old&&integer((await c.query('SELECT count(*) n FROM message_reactions WHERE message_id=$1 AND user_id=$2',[id,actor])).rows[0].n)>=20)throw fail(409,'Reaction limit reached');
     if((await c.query('INSERT INTO message_reactions VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,actor,data.emoji])).rowCount)await bump(c,room);
    }else if((await c.query('DELETE FROM message_reactions WHERE message_id=$1 AND user_id=$2 AND emoji=$3',[id,actor,data.emoji])).rowCount)await bump(c,room);
    return {ok:true};
   });
  },
  async hide(room,actor,id){return tx(async c=>{
   await access(c,room,actor,true);await target(c,room,actor,id);
   if((await c.query('INSERT INTO message_visibility VALUES($1,$2) ON CONFLICT DO NOTHING',[id,actor])).rowCount)await bumpUser(c,actor);
   return {ok:true};
  })},
  async bulkHide(room,actor,data){const ids=checkIds(data.ids);return tx(async c=>{
   await access(c,room,actor,true);
   for(const id of ids)await target(c,room,actor,id);
   let changed=false;
   for(const id of ids)if((await c.query('INSERT INTO message_visibility VALUES($1,$2) ON CONFLICT DO NOTHING',[id,actor])).rowCount)changed=true;
   if(changed)await bumpUser(c,actor);
   return {count:ids.length};
  })},
  async recallPermission(room,actor,id){return tx(async c=>{
   await access(c,room,actor);const m=await active(c,room,actor,id);
   try{
    const permitted=m.sender_id===actor||await mayModerateRecall(c,room,actor,m.sender_id);
    if(!permitted)return {allowed:false};
    await assertMessagePolicy(c,'recall',m.created_at);await assertRoomMessageRule(c,room,'recall',m.created_at);
    return {allowed:true,moderator:m.sender_id!==actor}
   }catch(e){if(e.status===403)return {allowed:false};throw e}
  })},
  async recall(room,actor,id){return tx(async c=>{
   await access(c,room,actor,true);const m=await target(c,room,actor,id);
   const moderator=m.sender_id!==actor;
   if(moderator&&!await mayModerateRecall(c,room,actor,m.sender_id))throw fail(403,'Only the sender may recall this message');
   // An already completed recall stays idempotent even after a policy change.
   if((await c.query('SELECT 1 FROM message_recalls WHERE message_id=$1',[id])).rowCount)return {ok:true};
   await assertMessagePolicy(c,'recall',m.created_at);await assertRoomMessageRule(c,room,'recall',m.created_at);
   if((await c.query('INSERT INTO message_recalls VALUES($1,$2) ON CONFLICT DO NOTHING',[id,new Date().toISOString()])).rowCount){
    if(moderator)await c.query('INSERT INTO group_audit(room_id,actor_id,action,target,created_at) VALUES($1,$2,$3,$4,$5)',[room,actor,'moderator.recall',id,new Date().toISOString()]);
    await bump(c,room)
   }
   return {ok:true};
  })},
  async pin(room,actor,id,data){
   if(typeof data.active!=='boolean')throw fail(400,'Boolean pin state required');
   return tx(async c=>{await access(c,room,actor,true);await active(c,room,actor,id);
    const changed=data.active?await c.query('INSERT INTO message_pins(message_id,user_id,pinned_at) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,actor,new Date().toISOString()]):await c.query('DELETE FROM message_pins WHERE message_id=$1',[id]);
    if(changed.rowCount)await bump(c,room);return {ok:true};
   });
  },
  async flag(room,actor,id,data){
   if(typeof data.active!=='boolean')throw fail(400,'Boolean state required');
   return tx(async c=>{await access(c,room,actor,true);await (data.active?active:target)(c,room,actor,id);
    const changed=data.active?await c.query('INSERT INTO personal_flags VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[id,actor,new Date().toISOString()]):await c.query('DELETE FROM personal_flags WHERE message_id=$1 AND user_id=$2',[id,actor]);
    if(changed.rowCount)await bumpUser(c,actor);return {ok:true};
   });
  },
  async thread(room,actor,root){return tx(async c=>{
   await access(c,room,actor);await active(c,room,actor,root);
   const predicate='r.root_id=$1 AND NOT EXISTS(SELECT 1 FROM message_recalls x WHERE x.message_id=r.id) AND NOT EXISTS(SELECT 1 FROM message_visibility v WHERE v.message_id=r.id AND v.user_id=$2)';
   const replies=(await c.query('SELECT r.*,u.name AS sender_name,COALESCE((SELECT text FROM message_edits e WHERE e.message_id=r.id ORDER BY revision DESC LIMIT 1),r.text) AS text FROM thread_replies r JOIN users u ON u.id=r.sender_id WHERE '+predicate+' ORDER BY r.seq LIMIT 500',[root,actor])).rows.map(threadRow);
   const count=integer((await c.query('SELECT count(*) n FROM thread_replies r WHERE '+predicate,[root,actor])).rows[0].n);
   const last_read=integer((await c.query('SELECT last_seq FROM thread_reads WHERE root_id=$1 AND user_id=$2',[root,actor])).rows[0]?.last_seq??0);
   return {replies,count,last_read,truncated:count>replies.length};
  })},
  async reply(room,actor,root,data){
   if(typeof data.client_id!=='string'||!uuid.test(data.client_id))throw fail(400,'Invalid thread reply');
   text(data.text);const also=Object.hasOwn(data,'also_send_to_chat')?data.also_send_to_chat:false;
   if(typeof also!=='boolean')throw fail(400,'Invalid thread sharing choice');
   if(typeof data.membership_epoch!=='string')throw fail(403,'Membership changed; review pending message');
   return tx(async c=>{
    await access(c,room,actor,true,data.membership_epoch);await active(c,room,actor,root);
    await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
    const select='SELECT r.*,u.name AS sender_name FROM thread_replies r JOIN users u ON u.id=r.sender_id WHERE r.sender_id=$1 AND r.client_id=$2';
    const old=(await c.query(select,[actor,data.client_id])).rows[0];
    if(old){
     const shared=!!(await c.query('SELECT 1 FROM messages WHERE id=$1',[old.id])).rowCount;
     if(old.root_id!==root||old.text!==data.text||shared!==also)throw fail(409,'Idempotency conflict');
     if(shared)await active(c,room,actor,old.id);
     return {reply:threadRow(old),replayed:true};
    }
    if(also&&(await c.query('SELECT 1 FROM group_policies WHERE room_id=$1 AND restrict_sharing=1',[room])).rowCount)throw fail(403,'Sharing is restricted');
    if(integer((await c.query('SELECT count(*) n FROM thread_replies WHERE root_id=$1',[root])).rows[0].n)>=500)throw fail(409,'Thread reply limit reached in preview');
    const id=randomUUID(),now=new Date().toISOString();
    await c.query('INSERT INTO thread_replies(id,root_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,root,actor,data.client_id,data.text,now]);
    if(also){
     // Share within the same authorized room, never forward to other rooms.
     // The same server-generated ID links both projections; the main client
     // ID is independent. All rows and the stream revision commit atomically.
     await c.query('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at,reply_to) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,room,actor,randomUUID(),data.text,now,root]);
     await c.query("INSERT INTO attachment_inventory VALUES($1,'[]','captured')",[id]);
     await c.query("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.created',$3,0)",[room,id,now]);
    }
    await bump(c,room);return {reply:threadRow((await c.query(select,[actor,data.client_id])).rows[0]),replayed:false};
   });
  },
  async threadRead(room,actor,root,data){
   const {seq}=data;if(!Number.isSafeInteger(seq)||seq<0)throw fail(400,'Invalid thread cursor');
   return tx(async c=>{
    await access(c,room,actor,true);await active(c,room,actor,root);
    if(seq&&!(await c.query('SELECT 1 FROM thread_replies WHERE root_id=$1 AND seq=$2',[root,seq])).rowCount)throw fail(400,'Invalid thread cursor');
    const old=integer((await c.query('SELECT last_seq FROM thread_reads WHERE root_id=$1 AND user_id=$2',[root,actor])).rows[0]?.last_seq??0);
    const last_read=integer((await c.query('INSERT INTO thread_reads VALUES($1,$2,$3) ON CONFLICT(root_id,user_id) DO UPDATE SET last_seq=GREATEST(thread_reads.last_seq,excluded.last_seq) RETURNING last_seq',[root,actor,seq])).rows[0].last_seq);
    if(last_read>old)await bumpUser(c,actor);return {last_read};
   });
  },
  async linkCheck(room,actor,id,reply){return tx(async c=>{
   await access(c,room,actor);await active(c,room,actor,id);
   if(reply!==null){if(!uuid.test(reply))throw fail(400,'Invalid thread reply');if(!(await c.query('SELECT 1 FROM thread_replies WHERE root_id=$1 AND id=$2',[id,reply])).rowCount)throw fail(404,'Message not found');if((await c.query('SELECT 1 FROM messages WHERE id=$1',[reply])).rowCount)await active(c,room,actor,reply)}
   return {ok:true};
  })}
 };
}
