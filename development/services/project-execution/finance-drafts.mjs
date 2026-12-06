// Explicit restricted DRAFT registry; disabled by default at composition.
 // No approval, billing, accounting posting, receipt/payment action or source authenticity claim.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV7} from './peer-review.mjs';
import {uuid,actorId,ver,str,date,hex,exact,digest,bad,missing,conflict,denied,one,page,readLimit,writeConflict} from './v4-common.mjs';
const hCols='id,project_id,direction,counterparty_label,contract_code,created_by,created_at';
const vCols='revision,amount_minor,currency,amount_scale,tax_basis,source_sha256,clause_locator,effective_date::text AS effective_date,terms_note,actor_id,reason,recorded_at';
const dateTime=v=>new Date(v).toISOString();
const nullable=(v,f)=>v===null?null:f(v);
const currentDto=(h,v)=>({...h,created_at:dateTime(h.created_at),version:{...v,revision:ver(Number(v.revision)),recorded_at:dateTime(v.recorded_at)},status:'unverified_draft',source_verification:'not_verified',approval_authorized:false,payment_authorized:false});
function versionInput(raw){
 exact(raw,['expected_revision','amount_minor','currency','amount_scale','tax_basis','source_sha256','clause_locator','effective_date','terms_note','reason']);
 const v={expected_revision:ver(raw.expected_revision,0),amount_minor:raw.amount_minor,currency:raw.currency,amount_scale:raw.amount_scale,tax_basis:raw.tax_basis,source_sha256:nullable(raw.source_sha256,hex),clause_locator:nullable(raw.clause_locator,x=>str(x,240)),effective_date:date(raw.effective_date),terms_note:nullable(raw.terms_note,x=>str(x,2000)),reason:str(raw.reason,500)};
 if(v.amount_minor!==null&&(typeof v.amount_minor!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(v.amount_minor)))throw bad();
 if(v.currency!==null&&(typeof v.currency!=='string'||!/^[A-Z]{3}$/.test(v.currency)))throw bad();
 if((v.currency===null)!==(v.amount_scale===null)||v.amount_scale!==null&&(!Number.isInteger(v.amount_scale)||v.amount_scale<0||v.amount_scale>6))throw bad();
 if(v.tax_basis!==null&&!['net','gross'].includes(v.tax_basis)||v.amount_minor!==null&&(v.currency===null||v.tax_basis===null))throw bad();
 return v
}
async function access(c,actor,project,write=false){
 const p=await accessV7(c,actor,project,{write});
 const grant=await one(c,'SELECT capability FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[p.id,actor]);
 if(!grant||write&&grant.capability!=='drafter')throw denied();return {...p,finance_capability:grant.capability}
}
async function header(c,p,id){const h=await one(c,'SELECT '+hCols+' FROM dice_project_execution.contract_drafts WHERE project_id=$1 AND id=$2',[p,id]);if(!h)throw missing();return h}
async function latest(c,p,id){return one(c,'SELECT '+vCols+' FROM dice_project_execution.contract_draft_versions WHERE project_id=$1 AND contract_id=$2 ORDER BY revision DESC LIMIT 1',[p,id])}
async function save(c,p,actor,head,id,input,op){
 const hash=digest({project:p.id,head,id,input}),old=await one(c,'SELECT project_id,contract_id,request_hash,'+vCols+' FROM dice_project_execution.contract_draft_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
 if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();const {project_id,contract_id,request_hash,...v}=old;return currentDto(await header(c,p.id,contract_id),v)}
 let h;
 if(id===null){
  if(input.expected_revision!==0)throw conflict();
  h=await one(c,'INSERT INTO dice_project_execution.contract_drafts(project_id,direction,counterparty_label,contract_code,created_by) VALUES($1,$2,$3,$4,$5) RETURNING '+hCols,[p.id,head.direction,head.counterparty_label,head.contract_code,actor])
 }else{
  h=await header(c,p.id,id);const old=await latest(c,p.id,id);if(Number(old?.revision??0)!==input.expected_revision)throw conflict();
  if((await one(c,"SELECT to_regclass('dice_project_execution.finance_reports') IS NOT NULL AS ready")).ready){
   const tally=await one(c,"SELECT count(*)::int AS n,COALESCE(sum(amount_minor) FILTER(WHERE event_kind='certification'),0)::text AS certified FROM dice_project_execution.finance_reports WHERE project_id=$1 AND contract_id=$2",[p.id,id]);
   if(tally.n&&(input.amount_minor===null||BigInt(input.amount_minor)<BigInt(tally.certified)||input.currency!==old.currency||input.amount_scale!==old.amount_scale||input.tax_basis!==old.tax_basis||!input.source_sha256||!input.clause_locator||!input.effective_date||input.effective_date<old.effective_date))throw conflict()
  }
 }
 const v=await one(c,'INSERT INTO dice_project_execution.contract_draft_versions(project_id,contract_id,revision,amount_minor,currency,amount_scale,tax_basis,source_sha256,clause_locator,effective_date,terms_note,actor_id,reason,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING '+vCols,[p.id,h.id,input.expected_revision+1,input.amount_minor,input.currency,input.amount_scale,input.tax_basis,input.source_sha256,input.clause_locator,input.effective_date,input.terms_note,actor,input.reason,op,hash]);
 // Do not notify project-wide streams or expose even the existence of a finance draft.
 return currentDto(h,v)
}
export function createExecutionFinanceDrafts(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}),write=fn=>writeConflict(tx,fn);
 return Object.freeze({
  list:(actor,project,opts)=>tx(async c=>{
   const p=await access(c,actor,project),{limit,after}=page(opts);
   const {rows}=await c.query('SELECT '+hCols+' FROM dice_project_execution.contract_drafts WHERE project_id=$1 AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
   const items=[];for(const h of rows.slice(0,limit))items.push(currentDto(h,await latest(c,p.id,h.id)));
   return {items,next_cursor:rows.length>limit?items.at(-1).id:null,scope:'restricted_draft_only',can_write:p.finance_capability==='drafter'&&!p.archived_at}
  }),
  create:async(actor,project,raw,operation)=>{
   exact(raw,['direction','counterparty_label','contract_code','version']);if(!['receivable','payable'].includes(raw.direction))throw bad();
   const h={direction:raw.direction,counterparty_label:str(raw.counterparty_label,240),contract_code:str(raw.contract_code,120)},v=versionInput(raw.version),op=uuid(operation);
   return write(async c=>save(c,await access(c,actor,project,true),actor,h,null,v,op))
  },
  update:async(actor,project,id,raw,operation)=>{
   const target=uuid(id),v=versionInput(raw),op=uuid(operation);
   return write(async c=>save(c,await access(c,actor,project,true),actor,null,target,v,op))
  },
  history:(actor,project,id,{limit=20,before=null}={})=>tx(async c=>{
   const p=await access(c,actor,project),h=await header(c,p.id,uuid(id));if(!Number.isInteger(limit)||limit<1||limit>50)throw bad();if(before!==null)ver(before);
   const {rows}=await c.query('SELECT '+vCols+' FROM dice_project_execution.contract_draft_versions WHERE project_id=$1 AND contract_id=$2 AND ($3::bigint IS NULL OR revision<$3) ORDER BY revision DESC LIMIT $4',[p.id,h.id,before,limit+1]);
   const items=rows.slice(0,limit).map(v=>currentDto(h,v));return {items,next_cursor:rows.length>limit?String(items.at(-1).version.revision):null}
  })
 })
}
export async function executionFinanceDraftRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/contract-drafts(?:\/([^/]+))?(?:\/(history))?$/);if(!m)throw missing();const [,p,id,h]=m;
 if(method==='GET'&&!id)return service.list(actor,p,readLimit(url.searchParams));
 if(method==='POST'&&!id)return service.create(actor,p,await body(),operationId);
 if(method==='PATCH'&&id&&!h)return service.update(actor,p,id,await body(),operationId);
 if(method==='GET'&&id&&h){const {limit}=readLimit(url.searchParams),b=url.searchParams.get('before');if(b!==null&&!/^[1-9][0-9]*$/.test(b))throw bad();return service.history(actor,p,id,{limit,before:b===null?null:ver(Number(b))})}
 throw missing()
}
