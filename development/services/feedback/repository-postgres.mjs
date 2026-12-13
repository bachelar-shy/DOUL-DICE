// A request-scoped PostgreSQL adapter. The caller owns the transaction.
// Identifiers below come only from fixed table/column allowlists; values are bound.
import {randomUUID,randomBytes,createHash,createCipheriv,createDecipheriv,hkdfSync} from 'node:crypto';
import {fail,vietnamDateStamp} from './constants.mjs';
const schema='dice_feedback.';
const reportMutable=['category','status','severity','priority','assignee_id','classified_module','classified_feature','duplicate_of_id','verified_at','verified_by','verification_note','deployed_at','deployed_version','deployed_by','resolved_at','completion_notice_pending','completion_notice_acked_at'];
const packageMutable=['linked_tasks','linked_patches','linked_commits','test_evidence','release_version','approval_state'];
const tableColumns={
 role_assignments:['user_id','role','granted_by','granted_at','revision'],
 attachments:['id','uploader_id','state','original_filename','mime_type','size_bytes','width','height','pixel_count','sha256','metadata_stripped','storage_key','encryption_key_id','encryption_nonce','encryption_tag','expires_at','created_at'],
 reports:['id','fb_number','reporter_id','category','description','context_json','classified_module','classified_feature','created_at','updated_at'],
 comments:['report_id','author_id','visibility','kind','body','created_at'],
 duplicate_links:['duplicate_report_id','canonical_report_id','linked_by','reason','created_at'],
 dev_packages:['id','package_code','title','created_by','priority','accountable_lane','scope_summary','observed_behavior','reproduction_steps','acceptance_criteria','sanitized_environments','created_at','updated_at'],
 audit_log:['entity_type','entity_id','action','actor_id','actor_role','before_json','after_json','metadata_json','created_at'],
 idempotency_receipts:['actor_id','operation','idempotency_key','request_hash','response_status','response_json']
};
const jsonColumns=new Set(['context_json','acceptance_criteria','sanitized_environments','linked_tasks','linked_patches','linked_commits','test_evidence','before_json','after_json','metadata_json','response_json']);
const value=(k,v)=>jsonColumns.has(k)&&v!==null&&v!==undefined?JSON.stringify(v):v??null;
function normalize(row){
 if(!row)return null;
 return Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v instanceof Date?v.toISOString():v]));
}
export function createPostgresFeedbackRepository(client){
 const one=async(s,a=[])=>normalize((await client.query(s,a)).rows[0]);
 const many=async(s,a=[])=>(await client.query(s,a)).rows.map(normalize);
 const insert=async(t,obj,extra='')=>{
  const columns=tableColumns[t];
  if(!columns)throw TypeError('Invalid feedback table');
  const keys=columns.filter(k=>Object.hasOwn(obj,k));
  return one('INSERT INTO '+schema+t+'('+keys.join(',')+') VALUES('+keys.map((_,i)=>'$'+(i+1)).join(',')+') '+extra+' RETURNING *',keys.map(k=>value(k,obj[k])))
 };
 const get=async(t,id,lock=false)=>one('SELECT * FROM '+schema+t+' WHERE id=$1'+(lock?' FOR UPDATE':''),[id]);
 async function update(t,id,expected,changes,cols,now){
  const before=await get(t,id,true);if(!before)throw fail(404,'NOT_FOUND','Feedback record not found');
  if(expected!==null&&before.revision!==expected)throw fail(409,'REVISION_CONFLICT','Record changed; refresh and retry');
  const after=structuredClone(before);
  if(typeof changes==='function')changes(after);else Object.assign(after,changes);
  const keys=cols.filter(k=>JSON.stringify(after[k])!==JSON.stringify(before[k]));
  const q=keys.map((k,i)=>k+'=$'+(i+2));
  const values=keys.map(k=>value(k,after[k]));
  const saved=await one('UPDATE '+schema+t+' SET '+[...q,'revision=revision+1','updated_at=$'+(values.length+2)].join(',')+' WHERE id=$1 RETURNING *',[id,...values,now]);
  return {before,after:saved}
 }
 async function pkg(id){const p=await get('dev_packages',id);if(!p)return null;return {...p,report_ids:(await many('SELECT report_id FROM dice_feedback.dev_package_reports WHERE package_id=$1 ORDER BY added_at,report_id',[id])).map(x=>x.report_id)}}
 const repo={
  async ready(){return (await one("SELECT to_regclass('dice_feedback.attachment_blobs') IS NOT NULL AND to_regclass('dice_feedback.idempotency_receipts') IS NOT NULL AS ok")).ok},
  getUser:id=>one('SELECT u.id,u.name,p.role,p.enabled FROM public.users u JOIN public.employee_profiles p ON p.user_id=u.id WHERE u.id=$1 FOR SHARE OF p',[id]),
  listActiveUsers:()=>many("SELECT u.id,u.name FROM public.users u JOIN public.employee_profiles p ON p.user_id=u.id WHERE p.enabled=1 ORDER BY u.name,u.id LIMIT 1000"),
  getFeedbackRole:id=>one('SELECT * FROM dice_feedback.role_assignments WHERE user_id=$1',[id]),
  listFeedbackRoles:()=>many('SELECT * FROM dice_feedback.role_assignments ORDER BY user_id'),
  async setFeedbackRole({user_id,role,granted_by,now}){
   const previous=await repo.getFeedbackRole(user_id);
   const current=role===null?(await client.query('DELETE FROM dice_feedback.role_assignments WHERE user_id=$1',[user_id]),null):await insert('role_assignments',{user_id,role,granted_by,granted_at:now,revision:(previous?.revision??0)+1},'ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role,granted_by=EXCLUDED.granted_by,granted_at=EXCLUDED.granted_at,revision=EXCLUDED.revision');
   return {previous,current}
  },
  getIdempotencyReceipt:(a,o,k)=>one('SELECT * FROM dice_feedback.idempotency_receipts WHERE actor_id=$1 AND operation=$2 AND idempotency_key=$3',[a,o,k]),
  saveIdempotencyReceipt:(actor_id,operation,idempotency_key,request_hash,response_status,response_json)=>insert('idempotency_receipts',{actor_id,operation,idempotency_key,request_hash,response_status,response_json}),
  async countStagedAttachments(id){return Number((await one("SELECT count(*) AS n FROM dice_feedback.attachments WHERE uploader_id=$1 AND state='staged'",[id])).n)},
  createStagedAttachment:r=>insert('attachments',r),
  getAttachment:id=>get('attachments',id),
  listReportAttachments:id=>many("SELECT * FROM dice_feedback.attachments WHERE report_id=$1 AND state='attached' ORDER BY ordinal",[id]),
  markAttachmentDeleted:(id,{state,deletedAt})=>one("UPDATE dice_feedback.attachments SET state=$2,deleted_at=$3,expires_at=NULL WHERE id=$1 AND state='staged' AND report_id IS NULL RETURNING *",[id,state,deletedAt]),
  listExpiredStagedAttachments:(now,limit)=>many("SELECT * FROM dice_feedback.attachments WHERE state='staged' AND report_id IS NULL AND expires_at<=$1 ORDER BY expires_at,id LIMIT $2",[now,limit]),
  async createReport({reporter_id,category,description,context_json,attachment_ids,now}){
   for(const id of attachment_ids){
    const a=await get('attachments',id,true);
    if(!a)throw fail(404,'NOT_FOUND','Attachment not found');
    if(a.uploader_id!==reporter_id)throw fail(403,'FORBIDDEN','Cannot attach another user image');
    if(a.state!=='staged'||a.report_id!==null||!a.expires_at||Date.parse(a.expires_at)<=now.getTime())throw fail(409,'ATTACHMENT_NOT_STAGED','Attachment is no longer staged')
   }
   const seq=(await one("SELECT nextval('dice_feedback.report_number_seq') AS n")).n;
   const r=await insert('reports',{id:randomUUID(),fb_number:'FB-'+vietnamDateStamp(now)+'-'+String(seq).padStart(4,'0'),reporter_id,category,description,context_json,classified_module:context_json.module??null,classified_feature:context_json.feature??null,created_at:now,updated_at:now});
   for(let i=0;i<attachment_ids.length;i++)await client.query("UPDATE dice_feedback.attachments SET report_id=$2,ordinal=$3,state='attached',attached_at=$4,expires_at=NULL WHERE id=$1",[attachment_ids[i],r.id,i,now]);
   return r
  },
  getReport:id=>get('reports',id),
  latestAutomationProgress:id=>one("SELECT actor_id,actor_role,before_json,after_json,metadata_json,created_at FROM dice_feedback.audit_log WHERE entity_type='report' AND entity_id=$1 AND action='report.automation_progress' ORDER BY id DESC LIMIT 1",[id]),
  getReportByNumber:number=>one('SELECT * FROM dice_feedback.reports WHERE fb_number=$1',[number]),
  releaseReportIds:async numbers=>(await many(
    'SELECT id FROM dice_feedback.reports WHERE fb_number=ANY($1::text[]) ORDER BY fb_number',[numbers]
  )).map(r=>r.id),
  // Include manual packages and archived or edited links. Never replace a conflicting approval.
  findReleaseLinks:(evidenceId,version,ids)=>many(`
    SELECT p.id,a.metadata_json->>'hash' AS hash
    FROM dice_feedback.dev_packages p
    LEFT JOIN dice_feedback.audit_log a ON a.entity_type='dev_package' AND a.entity_id=p.id::text
      AND a.action='dev_package.automation_link_release'
    WHERE a.metadata_json->>'evidence_id'=$1 OR
      (($2 IN (p.release_version,a.metadata_json->>'version') OR p.release_version='v'||$2)
       AND EXISTS (SELECT 1 FROM dice_feedback.dev_package_reports r
                   WHERE r.package_id=p.id AND r.report_id=ANY($3::uuid[])))
    LIMIT 2`,[evidenceId,version,ids]),
  async listDevPackagesForReport(reportId){
   return many('SELECT p.id,p.package_code,p.approval_state,p.release_version,p.linked_commits,p.test_evidence FROM dice_feedback.dev_packages p JOIN dice_feedback.dev_package_reports r ON r.package_id=p.id WHERE r.report_id=$1 ORDER BY p.created_at DESC,p.id DESC LIMIT 25',[reportId]);
  },
  updateReport:(id,rev,fn,now)=>update('reports',id,rev,fn,reportMutable,now),
  async listReports({reporterId=null,status=null,category=null,severity=null,priority=null,assigneeId=null,module=null,q=null,limit=25,cursor=null}){
   const params=[],where=[];
   const bind=v=>{params.push(v);return '$'+params.length};
   const cond=(k,v)=>{if(v!==null&&v!==undefined)where.push(k+'='+bind(v))};
   cond('reporter_id',reporterId);
   const clause=()=>where.length?' WHERE '+where.join(' AND '):'';
   const counts=await many('SELECT status,count(*)::int AS n FROM dice_feedback.reports'+clause()+' GROUP BY status',params);
   const notices=reporterId?Number((await one('SELECT count(*) AS n FROM dice_feedback.reports WHERE reporter_id=$1 AND completion_notice_pending',[reporterId])).n):0;
   for(const [k,v] of [['status',status],['category',category],['severity',severity],['priority',priority],['assignee_id',assigneeId],['classified_module',module]])cond(k,v);
   if(q){const n=bind(q.toLowerCase());where.push('(strpos(lower(fb_number),'+n+')>0 OR strpos(lower(description),'+n+')>0 OR strpos(lower(coalesce(classified_feature,\'\')),'+n+')>0)')}
   const total=Number((await one('SELECT count(*) AS n FROM dice_feedback.reports'+clause(),params)).n);
   if(cursor){
    if(typeof cursor!=='string'||!/^[0-9a-f-]{36}$/i.test(cursor))throw fail(400,'INVALID_INPUT','Invalid cursor');
    const c=await one('SELECT created_at,id FROM dice_feedback.reports'+(where.length?clause()+' AND ':' WHERE ')+'id='+bind(cursor),params);
    params.pop();
    if(c)where.push('(created_at,id)<('+bind(c.created_at)+'::timestamptz,'+bind(c.id)+'::uuid)');
   }
   const n=Math.max(1,Math.min(100,Math.trunc(Number(limit)||25)));
   const rows=await many('SELECT * FROM dice_feedback.reports'+clause()+' ORDER BY created_at DESC,id DESC LIMIT '+bind(n+1),params);
   const items=rows.slice(0,n);
   return {items,total_filtered:total,counts_by_status:Object.fromEntries(counts.map(x=>[x.status,x.n])),pending_notices:notices,next_cursor:rows.length>n?items.at(-1).id:null}
  },
  addComment:({now,...r})=>insert('comments',{...r,created_at:now}),
  listComments:(id,{includePrivate})=>many('SELECT * FROM dice_feedback.comments WHERE report_id=$1'+(includePrivate?'':" AND visibility='public'")+' ORDER BY created_at,id',[id]),
  async upsertDuplicateLink({duplicate_report_id,canonical_report_id,linked_by,reason,now}){
   const seen=new Set([duplicate_report_id]);let current=canonical_report_id;
   while(current){if(seen.has(current))throw fail(409,'DUPLICATE_CYCLE','Duplicate link would create a cycle');seen.add(current);current=(await one('SELECT canonical_report_id FROM dice_feedback.duplicate_links WHERE duplicate_report_id=$1',[current]))?.canonical_report_id}
   return insert('duplicate_links',{duplicate_report_id,canonical_report_id,linked_by,reason,created_at:now},'ON CONFLICT(duplicate_report_id) DO UPDATE SET canonical_report_id=EXCLUDED.canonical_report_id,linked_by=EXCLUDED.linked_by,reason=EXCLUDED.reason,created_at=EXCLUDED.created_at')
  },
  removeDuplicateLink:id=>one('DELETE FROM dice_feedback.duplicate_links WHERE duplicate_report_id=$1 RETURNING *',[id]),
  listDuplicatesOf:id=>many('SELECT * FROM dice_feedback.duplicate_links WHERE canonical_report_id=$1 ORDER BY created_at',[id]),
  async createDevPackage({data,created_by,sanitized_environments,now}){
   const seq=(await one("SELECT nextval('dice_feedback.package_number_seq') AS n")).n;
   const r=await insert('dev_packages',{...data,id:randomUUID(),package_code:'FBPKG-'+vietnamDateStamp(now)+'-'+String(seq).padStart(4,'0'),created_by,sanitized_environments,created_at:now,updated_at:now});
   for(const id of data.report_ids)await client.query('INSERT INTO dice_feedback.dev_package_reports(package_id,report_id,added_by,added_at) VALUES($1,$2,$3,$4)',[r.id,id,created_by,now]);
   return {...r,report_ids:data.report_ids}
  },
  getDevPackage:pkg,
  async listDevPackages(){const rows=await many('SELECT * FROM dice_feedback.dev_packages ORDER BY created_at DESC,id DESC LIMIT 100');const out=[];for(const x of rows)out.push(await pkg(x.id));return out},
  async updateDevPackage(id,rev,patch,now){const r=await update('dev_packages',id,rev,patch,packageMutable,now);return {...r,after:await pkg(id)}},
  appendAudit:entry=>insert('audit_log',entry),
  listAuditForEntity:(t,id)=>many('SELECT * FROM dice_feedback.audit_log WHERE entity_type=$1 AND entity_id=$2 ORDER BY id',[t,String(id)]),
  listAllAudit:()=>many('SELECT * FROM dice_feedback.audit_log ORDER BY id')
 };
 return repo
}
// Images and their metadata use the same database transaction and backup.
// There is no filesystem orphan on rollback, nor a publicly addressable path.
// Derive a feature-specific encryption key from the existing approved
// private attachment master. No raw key material is stored in the database.
export function deriveFeedbackEncryption(master){
 if(!Buffer.isBuffer(master)||master.length!==32)throw Error('Private attachment master required');
 return {keyId:'feedback-v1',key:Buffer.from(hkdfSync('sha256',master,Buffer.from('DICE feedback storage v1'),Buffer.from('AES-256-GCM attachment bytes'),32))}
}
export function createPostgresFeedbackAttachmentStore(client,{encryption}={}){
 if(encryption?.keyId!=='feedback-v1'||!Buffer.isBuffer(encryption.key)||encryption.key.length!==32)throw TypeError('Feedback attachment encryption required');
 return {
  async put(storage_key,bytes){
   if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>10485760)throw fail(413,'TOO_LARGE','Invalid image size');
   const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryption.key,nonce);
   cipher.setAAD(Buffer.from(storage_key));
   const payload=Buffer.concat([cipher.update(bytes),cipher.final()]),tag=cipher.getAuthTag();
   await client.query('INSERT INTO dice_feedback.attachment_blobs(storage_key,content,sha256) VALUES($1,$2,$3)',[storage_key,payload,createHash('sha256').update(bytes).digest('hex')]);
   return {storage_key,encryption_key_id:encryption.keyId,encryption_nonce:nonce,encryption_tag:tag}
  },
  async get(key,envelope){
   const r=(await client.query('SELECT content,sha256 FROM dice_feedback.attachment_blobs WHERE storage_key=$1',[key])).rows[0];
   try{
    if(!r||!Buffer.isBuffer(r.content)||envelope?.encryption_key_id!==encryption.keyId)throw Error();
    const decipher=createDecipheriv('aes-256-gcm',encryption.key,envelope.encryption_nonce);
    decipher.setAAD(Buffer.from(key));decipher.setAuthTag(envelope.encryption_tag);
    const bytes=Buffer.concat([decipher.update(r.content),decipher.final()]);
    if(createHash('sha256').update(bytes).digest('hex')!==r.sha256)throw Error();
    return bytes
   }catch{throw fail(409,'CONTENT_UNAVAILABLE','Attachment unavailable')}
  },
  async delete(key){return !!(await client.query('DELETE FROM dice_feedback.attachment_blobs WHERE storage_key=$1',[key])).rowCount}
 }
}
