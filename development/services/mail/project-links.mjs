import {withPgTransaction} from '../postgres-workspace.mjs';
import {message,version} from './postgres-mail.mjs';
import {bad,denied,missing,conflict,fail,object,uuid,rev,str,hash} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const dto=r=>({id:r.id,message_id:r.message_id,project_id:r.project_id,source_version:Number(r.source_version),active:r.active,revision:Number(r.revision)});
function page({limit=20,after=null}={}){if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();return [limit,after==null?null:uuid(after)]}
const readable=`mb.state='active' AND EXISTS(SELECT 1 FROM public.employee_profiles ep WHERE ep.user_id=mb.owner_id AND ep.enabled=1)
 AND (mb.owner_id=$1 OR EXISTS(SELECT 1 FROM dice_mail.mailbox_grants g WHERE g.mailbox_id=mb.id AND g.user_id=$1 AND g.revoked_at IS NULL AND g.can_read))`;
export function createMailProjectLinks(pool,{assertProjectAccess,assertMailSharePolicy}={}){
 if(typeof assertProjectAccess!=='function'||typeof assertMailSharePolicy!=='function')throw new TypeError('Common project and native mail policy adapters required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const access=(c,p,a,write=false)=>assertProjectAccess(c,p,a,{write});
 async function native(c,id,actor,write=false){
  const x=await message(c,id,actor,write?'share':'read',write);
  if(!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[x.mb.owner_id]))throw missing();
  // Policy hook must be the authoritative mail policy; not a client assertion.
  await assertMailSharePolicy(c,{actor,mailboxId:x.mb.id,messageId:x.m.id,operation:write?'write':'read'});
  return x
 }
 async function getLinks(c,actor,id){
  await access(c,null,actor);await native(c,uuid(id),actor);
  const {rows}=await c.query('SELECT l.* FROM dice_mail.message_project_links l JOIN dice_tasks.project_members pm ON pm.project_id=l.project_id AND pm.user_id=$2 WHERE l.message_id=$1 ORDER BY l.project_id',[id,actor]);
  const links=[];for(const l of rows){await access(c,l.project_id,actor);await version(c,id,Number(l.source_version));links.push(dto(l))}
  return {links}
 }
 async function list(c,actor,p,opts={}){
  p=uuid(p);await access(c,p,actor);const [limit,after]=page(opts);
  const items=[];let scan=after,exhausted=false,limited=false;
  // ACL/policy checks happen before visible pagination; internal cursor is never returned.
  for(let batch=0;batch<20&&!exhausted&&items.length<=limit;batch++){
   const {rows}=await c.query(`SELECT m.id,m.thread_id,m.revision,l.id AS relation_id,l.revision AS relation_revision,l.source_version
   FROM dice_mail.message_project_links l JOIN dice_mail.messages m ON m.id=l.message_id
   JOIN dice_mail.mailboxes mb ON mb.id=m.mailbox_id
   JOIN dice_mail.message_versions v ON v.message_id=m.id AND v.version=l.source_version
   WHERE l.project_id=$2 AND l.active AND ($3::uuid IS NULL OR m.id>$3) AND ${readable}
   ORDER BY m.id LIMIT 100`,[actor,p,scan]);
   exhausted=rows.length<100;
   for(const r of rows){
    scan=r.id;let v;
    try{await native(c,r.id,actor);v=await version(c,r.id,Number(r.source_version))}
    catch(e){if([403,404].includes(e.status))continue;throw e}
    items.push({module:'mail',object_id:r.id,project_id:p,revision:Number(r.revision),source_version:Number(r.source_version),relation_id:r.relation_id,relation_revision:Number(r.relation_revision),thread_id:r.thread_id,title:v.subject,native_ref:{message_id:r.id,version:Number(r.source_version)}});
    if(items.length>limit)break
   }
   if(batch===19&&!exhausted&&items.length<=limit)limited=true
  }
  const visible=items.slice(0,limit);
  return {items:visible,next_cursor:items.length>limit||limited&&visible.length?visible.at(-1).object_id:null,...(limited?{limited:true}:{})}
 }
 async function threadProjects(c,actor,threadId){
  await access(c,null,actor);threadId=uuid(threadId);
  const t=await one(c,`SELECT t.id FROM dice_mail.threads t JOIN dice_mail.mailboxes mb ON mb.id=t.mailbox_id WHERE t.id=$2 AND ${readable}`,[actor,threadId]);if(!t)throw missing();
  // Derived summary only. No thread-level relation or auto-inheritance.
  const {rows}=await c.query(`SELECT l.project_id,m.id AS message_id,l.source_version FROM dice_mail.messages m
   JOIN dice_mail.message_project_links l ON l.message_id=m.id AND l.active
   JOIN dice_tasks.project_members pm ON pm.project_id=l.project_id AND pm.user_id=$1
   JOIN dice_mail.message_versions v ON v.message_id=m.id AND v.version=l.source_version
   WHERE m.thread_id=$2 ORDER BY l.project_id,m.id LIMIT 501`,[actor,threadId]);
  if(rows.length>500)throw fail(422,'Narrow thread scope');
  const projects=new Map();
  for(const r of rows){try{await native(c,r.message_id,actor);await access(c,r.project_id,actor)}catch(e){if([403,404].includes(e.status))continue;throw e}const a=projects.get(r.project_id)??[];a.push({message_id:r.message_id,source_version:Number(r.source_version)});projects.set(r.project_id,a)}
  return {thread_id:threadId,projects:[...projects].map(([project_id,messages])=>({project_id,messages}))}
 }
 async function set(c,actor,id,p,input,op){
  id=uuid(id);p=uuid(p);op=uuid(op);const data=object(input),expected=rev(data.expected_revision,0),reason=str(data.reason,500);
  if(typeof data.active!=='boolean')throw bad();
  await access(c,p,actor,true);const x=await native(c,id,actor,true);
  const key='mail-project:'+actor+':'+op,fp=hash([id,p,data]);
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
  const receipt=await one(c,'SELECT fingerprint,result FROM dice_mail.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
  const old=await one(c,'SELECT * FROM dice_mail.message_project_links WHERE message_id=$1 AND project_id=$2 FOR UPDATE',[id,p]);
  if(receipt){if(receipt.fingerprint!==fp||!old||old.id!==receipt.result.id)throw conflict();return {...dto(old),replayed:true}}
  if(Number(old?.revision??0)!==expected||!old&&!data.active||!data.active&&!old.active)throw conflict();
  // Do not silently pin a newer or unrelated source. Read/flag revisions are
  // separate from immutable content versions.
  const source=data.active?rev(data.source_version):Number(old.source_version);
  if(old&&old.active===data.active&&Number(old.source_version)==source)throw conflict();
  await version(c,id,source);
  const next=await one(c,`INSERT INTO dice_mail.message_project_links(message_id,project_id,source_version,active,created_by,updated_by)
    VALUES($1,$2,$3,$4,$5,$5) ON CONFLICT(message_id,project_id) DO UPDATE SET source_version=EXCLUDED.source_version,active=EXCLUDED.active,updated_by=EXCLUDED.updated_by,updated_at=now(),revision=dice_mail.message_project_links.revision+1 RETURNING *`,[id,p,source,data.active,actor]);
  await c.query('INSERT INTO dice_mail.project_link_events(link_id,revision,actor_id,operation_id,reason,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6,$7)',[next.id,next.revision,actor,op,reason,old?JSON.stringify(dto(old)):null,JSON.stringify(dto(next))]);
  await c.query('INSERT INTO dice_mail.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fp,JSON.stringify({id:next.id})]);
  const {rows:members}=await c.query(`SELECT pm.user_id FROM dice_tasks.project_members pm JOIN public.employee_profiles ep ON ep.user_id=pm.user_id AND ep.enabled=1
    JOIN dice_mail.mailboxes mb ON mb.id=$2 WHERE pm.project_id=$1 AND ${readable.replaceAll('$1','pm.user_id')} ORDER BY pm.user_id`,[p,x.mb.id]);
  for(const m of members){try{await assertMailSharePolicy(c,{actor:m.user_id,mailboxId:x.mb.id,messageId:id,operation:'read'})}catch(e){if([403,404].includes(e.status))continue;throw e}await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[m.user_id])}
  return dto(next)
 }
 return Object.freeze({async assertLinkedSource(c,actor,id,projectId,sourceVersion,{write=false}={}){id=uuid(id);projectId=uuid(projectId);sourceVersion=rev(sourceVersion);await access(c,projectId,actor,write);await native(c,id,actor,write);const l=await one(c,'SELECT * FROM dice_mail.message_project_links WHERE message_id=$1 AND project_id=$2 AND active AND source_version=$3',[id,projectId,sourceVersion]);if(!l)throw missing();await version(c,id,sourceVersion);return dto(l)},async decisionSource(c,actor,ref){await access(c,null,actor);await native(c,ref.object_id,actor);const v=await version(c,ref.object_id,ref.revision);return {module:'mail',object_id:ref.object_id,revision:Number(v.version),text:[v.subject,v.sender_address,v.body_text].join('\n').slice(0,20000)}},ready:async()=>{try{return !!await one(pool,'SELECT 1 FROM dice_mail.project_link_schema_version WHERE version=1')}catch(e){if(['42P01','3F000'].includes(e.code))return false;throw e}},list,listProject:(actor,p,opts)=>tx(c=>list(c,actor,p,opts)),getLinks:(actor,id)=>tx(c=>getLinks(c,actor,id)),getThreadProjects:(actor,id)=>tx(c=>threadProjects(c,actor,id)),setLink:(actor,id,p,data,op)=>tx(c=>set(c,actor,id,p,data,op))})
}
export async function mailProjectRoute(service,{actor,method,url,body,idempotencyKey}){
 let page=url.pathname.match(/^\/api\/phase2\/v1\/mail\/projects\/([^/]+)\/messages$/);
 if(page&&method==='GET'){const limit=url.searchParams.get('limit')??'20';if(!/^\d+$/.test(limit))throw bad();return service.listProject(actor,page[1],{limit:Number(limit),after:url.searchParams.get('after')})}
 let m=url.pathname.match(/^\/api\/phase2\/v1\/mail\/messages\/([^/]+)\/projects(?:\/([^/]+))?$/);
 if(m&&method==='GET'&&!m[2])return service.getLinks(actor,m[1]);
 if(m&&method==='POST'&&m[2])return service.setLink(actor,m[1],m[2],await body(),idempotencyKey);
 m=url.pathname.match(/^\/api\/phase2\/v1\/mail\/threads\/([^/]+)\/projects$/);
 if(m&&method==='GET')return service.getThreadProjects(actor,m[1]);
 throw fail(404,'Not found')
}
