// Multi-room forwarding: acquire all room locks in a canonical order before
// allocating sequences, copy verified immutable bytes, and wake recipients once.
import {randomUUID,createHash} from 'node:crypto';
import {assertAttachmentRead} from './postgres-admin-governance.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
export function createPostgresForward({tx,access,active,get,filesFor,integer,metadata,uuid,bumpUser}){
 return {
  async forward(room,actor,data){
   const ids=data.ids;
   if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(x=>typeof x!=='string'||!uuid.test(x))||new Set(ids).size!==ids.length)throw fail(400,'Select 1 to 20 distinct messages');
   if(typeof data.operation_id!=='string'||!uuid.test(data.operation_id)||!Array.isArray(data.revisions)||data.revisions.length!==ids.length||data.revisions.some(n=>!Number.isSafeInteger(n)||n<0))throw fail(400,'Invalid forward request');
   if(!Array.isArray(data.destinations)||data.destinations.length<1||data.destinations.length>5||data.destinations.some(x=>typeof x!=='string'||!/^[a-z0-9-]{1,100}$/.test(x))||new Set(data.destinations).size!==data.destinations.length)throw fail(400,'Select 1 to 5 distinct chats');
   if(!['individual','combined'].includes(data.kind)||typeof data.comment!=='string'||data.comment.length>1000)throw fail(400,'Invalid forward options');
   const dest=[...data.destinations].sort(),allRooms=[...new Set([room,...dest])].sort();
   const fingerprint=createHash('sha256').update(JSON.stringify([room,ids,data.revisions,dest,data.kind,data.comment])).digest('hex');
   return tx(async c=>{
    for(const r of allRooms)await access(c,r,actor,true);
    if((await c.query('SELECT 1 FROM group_policies WHERE room_id=$1 AND restrict_sharing=1',[room])).rowCount)throw fail(403,'Sharing is restricted');
    await c.query('SELECT id FROM users WHERE id=$1 FOR NO KEY UPDATE',[actor]);
    const {rows:[prior]}=await c.query('SELECT fingerprint,result FROM forward_operations WHERE user_id=$1 AND operation_id=$2',[actor,data.operation_id]);
    if(prior){if(prior.fingerprint!==fingerprint)throw fail(409,'Idempotency conflict');return {...JSON.parse(prior.result),replayed:true}}
    const sources=[];
    for(const [i,id] of ids.entries()){
     await active(c,room,actor,id);const m=await get(c,actor,id);
     if(m.typed_card_kind)throw fail(409,'Use the authorized mail sharing workflow');
     if(m.revision!==data.revisions[i])throw fail(409,'Message changed; review the preview again');
     if(m.forwarded?.kind==='combined')throw fail(400,'Forwarding combined cards again is not supported');
     const a=await filesFor(c,id,true);if(a.length)await assertAttachmentRead(c);
     const item=m.forwarded?.items[0]?{...m.forwarded.items[0],text:m.text}:{sender_name:m.sender_name,text:m.text,created_at:m.created_at};
     sources.push({m,a,item});
    }
    sources.sort((a,b)=>a.m.seq-b.m.seq);
    if(data.kind==='combined'&&sources.some(x=>x.a.length))throw fail(400,'Combined forwarding supports text only');
    const combinedText=sources.map(x=>x.item.sender_name+': '+x.m.text).join('\n');
    if(data.kind==='combined'&&combinedText.length>4000)throw fail(400,'Combined text exceeds 4000 characters');
    const attachmentBytes=sources.reduce((n,x)=>n+x.a.reduce((sum,a)=>sum+a.size,0),0)*dest.length;
    if(attachmentBytes>20*1024*1024)throw fail(413,'Forwarded attachments exceed 20 MB');
    let count=0;
    async function send(r,text,kind,items,source){
     const id=randomUUID(),now=new Date().toISOString();
     await c.query('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,r,actor,randomUUID(),text,now]);
     const files=source?.a??[];
     for(const [part,a] of files.entries()){
      const values=[id,a.filename,a.mime,a.size,a.sha256,a.content];
      if(part===0)await c.query('INSERT INTO message_attachments VALUES($1,$2,$3,$4,$5,$6)',values);
      else await c.query('INSERT INTO attachment_parts VALUES($1,$7,$2,$3,$4,$5,$6)',[...values,part]);
     }
     await c.query("INSERT INTO attachment_inventory VALUES($1,$2,'captured')",[id,JSON.stringify(files.map((a,i)=>metadata(a,i)))]);
     if(kind)await c.query('INSERT INTO forwarded_messages VALUES($1,$2,$3)',[id,kind,JSON.stringify(items)]);
     if(source?.m.format.length)await c.query('INSERT INTO message_formats VALUES($1,$2)',[id,JSON.stringify(source.m.format)]);
     await c.query("INSERT INTO room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.created',$3,0)",[r,id,now]);count++;
    }
    for(const r of dest){
     if(data.kind==='combined')await send(r,combinedText,'combined',sources.map(x=>x.item));
     else for(const source of sources)await send(r,source.m.text,'individual',[source.item],source);
     if(data.comment.trim())await send(r,data.comment,null,null);
    }
    const result={count,destination_count:dest.length};
    await c.query('INSERT INTO forward_operations VALUES($1,$2,$3,$4)',[actor,data.operation_id,fingerprint,JSON.stringify(result)]);
    const {rows}=await c.query('SELECT DISTINCT user_id COLLATE "C" AS user_id FROM members WHERE room_id=ANY($1::text[]) ORDER BY user_id',[dest]);
    for(const {user_id} of rows)await bumpUser(c,user_id);
    return {...result,replayed:false};
   });
  }
 };
}
