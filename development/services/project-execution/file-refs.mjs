// K-owned attachment evidence, not an upload, file store, or release grant.
// Native project-message link and native attachment ACL both remain authoritative.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {taskAttachmentVersions} from '../postgres-messages.mjs';
import {bumpProjectUsers} from '../projects/registry.mjs';
import {listMessengerLinks,projectLinksReady} from '../projects/relations.mjs';
import {accessV4,actorId,uuid,ver,exact,digest,bad,missing,conflict,fail,one,writeConflict} from './v4-common.mjs';
const cols='id,project_id,revision_id,messenger_link_id,link_revision,source_revision,part,source_sha256,source_size,linked_by,membership_epoch,linked_at';
const denySource=()=>missing();
async function access(c,actor,project,write=false){
 const p=await accessV4(c,actor,project,{write,manager:write});
 if(!['1,2,3,4,5','1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes((await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',')))throw fail(503,'Revision file evidence unavailable');
 return p
}
async function revision(c,p,r){
 const row=await one(c,'SELECT id,deliverable_id,declared_sha256 FROM dice_project_execution.deliverable_revisions WHERE project_id=$1 AND id=$2',[p,r]);if(!row)throw missing();return row
}
async function currentRevision(c,p,r,row){
 const latest=await one(c,'SELECT id FROM dice_project_execution.deliverable_revisions WHERE project_id=$1 AND deliverable_id=$2 ORDER BY revision_no DESC LIMIT 1',[p,row.deliverable_id]);
 if(latest?.id!==r)throw conflict();return row
}
async function observe(c,actor,p,ref,{attach=false}={}){
 const l=await one(c,"SELECT id,room_id,message_id,source_revision,revision,active FROM dice_projects.messenger_links WHERE project_id=$1 AND id=$2 AND kind='message'",[p,ref.messenger_link_id]);
 if(!l||!l.active||Number(l.revision)!==Number(ref.link_revision)||Number(l.source_revision)!==Number(ref.source_revision))throw denySource();
 const epoch=await one(c,'SELECT e.epoch FROM public.members m JOIN public.member_epochs e USING(room_id,user_id) WHERE m.room_id=$1 AND m.user_id=$2',[l.room_id,actor]);
 if(!epoch)throw denySource();
 if(attach){
  const sender=await one(c,'SELECT sender_id FROM public.messages WHERE room_id=$1 AND id=$2',[l.room_id,l.message_id]);if(sender?.sender_id!==actor)throw denySource()
 }else{
  // A departed and rejoined linking actor cannot silently renew a pin.
  const sourceEpoch=await one(c,'SELECT e.epoch FROM public.members m JOIN public.member_epochs e USING(room_id,user_id) JOIN public.employee_profiles ep ON ep.user_id=m.user_id JOIN dice_tasks.project_members pm ON pm.user_id=m.user_id AND pm.project_id=$3 WHERE m.room_id=$1 AND m.user_id=$2 AND ep.enabled=1',[l.room_id,ref.linked_by,p]);
  if(!sourceEpoch||sourceEpoch.epoch!==ref.membership_epoch)throw denySource()
 }
 let files;
 try{files=await taskAttachmentVersions(c,l.room_id,actor,l.message_id,{expectedRevision:Number(ref.source_revision)})}
 catch(e){if([403,404,409].includes(e.status))throw denySource();throw e}
 const f=files.find(x=>x.part===ref.part);
 if(!f||f.size>5242880||f.size<1)throw denySource();
 // Verify bytes in the same transaction. Only digest/length leave PostgreSQL.
 // No file path, byte payload or client-supplied hash is trusted or copied.
 const checked=await one(c,ref.part===0?'SELECT encode(sha256(content),\'hex\') AS hash,octet_length(content) AS size FROM public.message_attachments WHERE message_id=$1':'SELECT encode(sha256(content),\'hex\') AS hash,octet_length(content) AS size FROM public.attachment_parts WHERE message_id=$1 AND part=$2',ref.part===0?[l.message_id]:[l.message_id,ref.part]);
 if(!checked||checked.hash!==f.sha256||checked.size!==f.size)throw denySource();
 if(!attach&&(f.sha256!==ref.source_sha256||f.size!==Number(ref.source_size)))throw denySource();
 return {file:f,epoch:epoch.epoch}
}
const dto=(r,o)=>({id:r.id,project_id:r.project_id,revision_id:r.revision_id,messenger_link_id:r.messenger_link_id,link_revision:Number(r.link_revision),source_revision:Number(r.source_revision),part:r.part,sha256:o.file.sha256,size:o.file.size,filename:o.file.filename,mime:o.file.mime,source_verification:'native_attachment_bytes_verified',release_authorized:false,linked_at:new Date(r.linked_at).toISOString()});
export function createExecutionFileRefs(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  attach:async(actor,project,rid,raw,operation)=>{
   exact(raw,['messenger_link_id','link_revision','source_revision','part']);
   const ref={messenger_link_id:uuid(raw.messenger_link_id),link_revision:ver(raw.link_revision),source_revision:ver(raw.source_revision,0),part:raw.part},op=uuid(operation),r=uuid(rid);
   if(!Number.isInteger(ref.part)||ref.part<0||ref.part>4)throw bad();
   return writeConflict(tx,async c=>{
    const p=await access(c,actor,project,true),rev=await currentRevision(c,p.id,r,await revision(c,p.id,r)),hash=digest({project:p.id,revision:r,ref});
    const observed=await observe(c,actor,p.id,ref,{attach:true});
    if(rev.declared_sha256&&rev.declared_sha256!==observed.file.sha256)throw conflict();
    const old=await one(c,'SELECT '+cols+',request_hash FROM dice_project_execution.revision_file_refs WHERE linked_by=$1 AND operation_id=$2',[actor,op]);
    if(old){
     if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();
     return dto(old,await observe(c,actor,p.id,old))
    }
    const n=await one(c,'SELECT count(*)::int AS n FROM dice_project_execution.revision_file_refs WHERE project_id=$1 AND revision_id=$2',[p.id,r]);
    if(n.n>=20)throw fail(422,'Reference limit reached');
    const saved=await one(c,'INSERT INTO dice_project_execution.revision_file_refs(project_id,revision_id,messenger_link_id,link_revision,source_revision,part,source_sha256,source_size,linked_by,membership_epoch,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING '+cols,[p.id,r,ref.messenger_link_id,ref.link_revision,ref.source_revision,ref.part,observed.file.sha256,observed.file.size,actor,observed.epoch,op,hash]);
    // No broad invalidation that could disclose private source activity.
    await bumpProjectUsers(c,[actor]);
    return dto(saved,observed)
   })
  },
  list:(actor,project,rid)=>tx(async c=>{
   const p=await access(c,actor,project),r=uuid(rid);await revision(c,p.id,r);
   const {rows}=await c.query('SELECT '+cols+' FROM dice_project_execution.revision_file_refs WHERE project_id=$1 AND revision_id=$2 ORDER BY id LIMIT 21',[p.id,r]);
   if(rows.length>20)throw fail(503,'Reference inventory unavailable');
   const items=[];
   for(const ref of rows)try{items.push(dto(ref,await observe(c,actor,p.id,ref)))}catch(e){if(e.status!==404)throw e}
   // No hidden counts, hidden cursors, filename or source identities on denied rows.
   return {items,next_cursor:null}
  }),
  eligible:(actor,project,rid,{after=null,limit=20}={})=>tx(async c=>{
   const cursorMatch=after===null?null:/^([a-f0-9-]{36})\.([0-4])$/i.exec(after);
   if(!Number.isSafeInteger(limit)||limit<1||limit>50||(after!==null&&(!cursorMatch||!uuid(cursorMatch[1]))))throw bad();
   const p=await access(c,actor,project,true),r=uuid(rid),revisionRow=await currentRevision(c,p.id,r,await revision(c,p.id,r));
   if(!await projectLinksReady(c))throw fail(503,'Project links unavailable');
   const items=[];let scanAfter=cursorMatch?.[1]??null,includeAfter=!!cursorMatch,scanned=0,scanMore=true;
   while(scanMore&&items.length<=limit&&scanned<1000){
    const linked=await listMessengerLinks(c,actor,p.id,'message',{limit,after:scanAfter,includeAfter,internalScan:true});
    includeAfter=false;scanAfter=linked.scan_cursor;scanMore=linked.scan_more;scanned+=linked.items.length;
    for(const link of linked.items){
     if(link.source_changed||link.current_revision!==link.source_revision)continue;
     const sender=await one(c,'SELECT sender_id FROM public.messages WHERE room_id=$1 AND id=$2',[link.room_id,link.message_id]);if(sender?.sender_id!==actor)continue;
     let files;try{files=await taskAttachmentVersions(c,link.room_id,actor,link.message_id,{expectedRevision:link.source_revision})}catch(e){if([403,404,409].includes(e.status))continue;throw e}
     for(const file of files){
      if(file.size<1||file.size>5242880||revisionRow.declared_sha256&&revisionRow.declared_sha256!==file.sha256)continue;
      if(cursorMatch&&(link.link_id<cursorMatch[1]||link.link_id===cursorMatch[1]&&file.part<=Number(cursorMatch[2])))continue;
      items.push({link_id:link.link_id,link_revision:link.revision,source_revision:link.source_revision,part:file.part,filename:file.filename,mime:file.mime,size:file.size,sha256:file.sha256});
      if(items.length>limit)break
     }
     if(items.length>limit)break
    }
    if(!scanMore)break
   }
   const limited=scanMore&&scanned>=1000,more=items.length>limit;
   return {items:items.slice(0,limit),next_cursor:more?items[limit-1].link_id+'.'+items[limit-1].part:null,...(limited?{limited:true}:{})}
  })
 })
}
export async function executionFileRefRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/revisions\/([^/]+)\/file-refs(\/eligible)?$/);if(!m)throw missing();
 if(method==='GET'&&m[3]){const q=new URLSearchParams(url.search);const raw=q.get('limit')??'20';if(!/^\d+$/.test(raw)||[...q.keys()].some(k=>!['limit','after'].includes(k)))throw bad();return service.eligible(actor,m[1],m[2],{limit:Number(raw),after:q.get('after')||null})}
 if(method==='GET')return service.list(actor,m[1],m[2]);
 if(method==='POST')return service.attach(actor,m[1],m[2],await body(),operationId);
 throw missing()
}
