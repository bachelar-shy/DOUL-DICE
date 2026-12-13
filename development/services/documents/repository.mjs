// Private, bounded Level 1 candidate. An authorized owner registers the
// original bytes, never a path to arbitrary host files. Project membership
// is an additional restriction, not a grant to other members or administrators.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {assertProjectAccess,projectAccount,bumpProjectUsers} from '../projects/registry.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid document request');
const missing=()=>fail(404,'Document not found');
const conflict=()=>fail(409,'Document changed; refresh and retry');
const maxBytes=2*1024*1024,maxOwnerBytes=64*1024*1024,maxDocuments=100,maxVersions=32;
const digest=b=>createHash('sha256').update(b).digest('hex');
const uuid=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw bad();return v.toLowerCase()};
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max||/[\x00-\x1f\x7f]/.test(v))throw bad();return v.trim()};
const revision=v=>{if(!Number.isSafeInteger(v)||v<1||v>maxVersions)throw bad();return v};
function shape(data,keys){if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!keys.includes(k)))throw bad()}
function file(data){
 const filename=str(data.filename,255),mime=str(data.mime,120),note=str(data.note,500),requestId=uuid(data.request_id);
 if(/[\\/]/.test(filename)||['.','..'].includes(filename)||!/^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/i.test(mime)||typeof data.content_base64!=='string'||!data.content_base64.length||data.content_base64.length>Math.ceil(maxBytes/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data.content_base64))throw bad();
 const content=Buffer.from(data.content_base64,'base64');
 if(content.toString('base64')!==data.content_base64||!content.length||content.length>maxBytes)throw bad();
 const sha256=digest(content),size=content.length;
 if(data.sha256!==undefined&&data.sha256!==sha256)throw bad();
 return {filename,mime,note,requestId,content,sha256,size}
}
const metadata=v=>({document_id:v.document_id,revision:v.revision,previous_revision:v.previous_revision,filename:v.filename,mime:v.mime,sha256:v.sha256,size:v.size,note:v.note,created_by:v.created_by,created_at:v.created_at});
const docMeta=d=>({id:d.id,title:d.title,owner_id:d.owner_id,project_id:d.project_id,current_revision:d.current_revision,created_at:d.created_at});
const fingerprint=(f,context)=>digest(JSON.stringify({context,filename:f.filename,mime:f.mime,note:f.note,sha256:f.sha256,size:f.size}));
export function createDocumentRepository(pool){
 if(!pool||typeof pool.connect!=='function')throw TypeError('PostgreSQL pool required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'READ COMMITTED'});
 async function ownerLock(c,actor){await projectAccount(c,actor);await c.query("SELECT pg_advisory_xact_lock(hashtextextended('dice_documents:'||$1,0))",[actor])}
 async function load(c,actor,id,write=false){
  await projectAccount(c,actor);const {rows:[d]}=await c.query('SELECT * FROM dice_documents.documents WHERE id=$1 AND owner_id=$2'+(write?' FOR UPDATE':' FOR SHARE'),[id,actor]);if(!d)throw missing();
  await assertProjectAccess(c,d.project_id,actor,{write});return d
 }
 async function quota(c,actor,bytes,creating){
  const {rows:[r]}=await c.query('SELECT count(DISTINCT d.id)::int AS docs,COALESCE(sum(v.size),0)::bigint AS bytes FROM dice_documents.documents d LEFT JOIN dice_documents.versions v ON v.document_id=d.id WHERE d.owner_id=$1',[actor]);
  if(Number(r.bytes)+bytes>maxOwnerBytes||creating&&r.docs>=maxDocuments)throw fail(413,'Document candidate limit reached')
 }
 async function append(c,d,actor,f,fp,rev){
  const {rows:[v]}=await c.query('INSERT INTO dice_documents.versions(document_id,revision,previous_revision,request_id,fingerprint,filename,mime,sha256,size,content,note,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING document_id,revision,previous_revision,filename,mime,sha256,size,note,created_by,created_at',[d.id,rev,rev===1?null:rev-1,f.requestId,fp,f.filename,f.mime,f.sha256,f.size,f.content,f.note,actor]);
  return metadata(v)
 }
 async function receipt(c,d,f,fp){
  const {rows:[v]}=await c.query('SELECT document_id,revision,previous_revision,filename,mime,sha256,size,note,created_by,created_at,fingerprint FROM dice_documents.versions WHERE document_id=$1 AND request_id=$2',[d.id,f.requestId]);
  if(!v)return null;if(v.fingerprint!==fp)throw conflict();return {id:d.id,version:metadata(v),replayed:true}
 }
 const fileKeys=['request_id','filename','mime','note','content_base64','sha256'];
 return Object.freeze({
  async ready(){const {rows:[r]}=await pool.query("SELECT to_regclass('dice_documents.schema_version') IS NOT NULL AS ready");return r?.ready===true&&(await pool.query('SELECT version FROM dice_documents.schema_version')).rows.map(r=>r.version).join(',')==='1'},
  async create(actor,data){
   shape(data,[...fileKeys,'title','project_id']);const f=file(data),title=str(data.title,200),project=data.project_id==null?null:uuid(data.project_id),fp=fingerprint(f,{title,project});
   return tx(async c=>{
    await ownerLock(c,actor);await assertProjectAccess(c,project,actor,{write:true});
    const {rows:[old]}=await c.query('SELECT * FROM dice_documents.documents WHERE owner_id=$1 AND create_request_id=$2',[actor,f.requestId]);
    if(old){await assertProjectAccess(c,old.project_id,actor,{write:true});const replay=await receipt(c,old,f,fp);if(!replay)throw conflict();return replay}
    await quota(c,actor,f.size,true);
    const {rows:[d]}=await c.query('INSERT INTO dice_documents.documents(owner_id,project_id,title,create_request_id,current_revision) VALUES($1,$2,$3,$4,1) RETURNING *',[actor,project,title,f.requestId]);
    const v=await append(c,d,actor,f,fp,1);await bumpProjectUsers(c,[actor]);return {id:d.id,version:v,replayed:false}
   })
  },
  async addVersion(actor,id,data){
   id=uuid(id);shape(data,[...fileKeys,'expected_revision']);const f=file(data),expected=revision(data.expected_revision),fp=fingerprint(f,{expected});
   return tx(async c=>{
    await ownerLock(c,actor);const d=await load(c,actor,id,true),replay=await receipt(c,d,f,fp);if(replay)return replay;
    if(d.current_revision!==expected)throw conflict();if(expected===maxVersions)throw fail(413,'Document version limit reached');
    await quota(c,actor,f.size,false);
    const v=await append(c,d,actor,f,fp,expected+1);
    await c.query('UPDATE dice_documents.documents SET current_revision=$2 WHERE id=$1',[id,expected+1]);await bumpProjectUsers(c,[actor]);return {id,version:v,replayed:false}
   })
  },
  async list(actor,{limit=20,after=null}={}){
   if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();after=after==null?null:uuid(after);
   return tx(async c=>{await projectAccount(c,actor);
    const {rows}=await c.query('SELECT d.id,d.title,d.owner_id,d.project_id,d.current_revision,d.created_at FROM dice_documents.documents d WHERE d.owner_id=$1 AND ($2::uuid IS NULL OR d.id>$2) AND (d.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=d.project_id AND m.user_id=$1)) ORDER BY d.id LIMIT $3',[actor,after,limit+1]);
    const items=[];for(const d of rows.slice(0,limit)){await assertProjectAccess(c,d.project_id,actor);items.push(docMeta(d))}
    return {items,next_cursor:rows.length>limit?items.at(-1).id:null}
   })
  },
  async detail(actor,id){return tx(async c=>{
   const d=await load(c,actor,uuid(id));const {rows}=await c.query('SELECT document_id,revision,previous_revision,filename,mime,sha256,size,note,created_by,created_at FROM dice_documents.versions WHERE document_id=$1 ORDER BY revision',[d.id]);
   return {document:docMeta(d),versions:rows.map(metadata)}
  })},
  async readVersion(actor,id,rev){return tx(async c=>{
   const d=await load(c,actor,uuid(id));const {rows:[v]}=await c.query('SELECT * FROM dice_documents.versions WHERE document_id=$1 AND revision=$2',[d.id,revision(rev)]);
   if(!v)throw missing();if(v.content.length!==v.size||digest(v.content)!==v.sha256)throw fail(503,'Document version integrity check failed');
   return {version:metadata(v),content_base64:v.content.toString('base64')}
  })}
 })
}
