import {readEvidenceImages} from './evidence-images.mjs';
import {linkRelease,releaseGate} from './release-link.mjs';
import {createHash,timingSafeEqual} from 'node:crypto';
import {API_PREFIX,ADMIN_STATUS_TRANSITIONS,STATUSES,fail,formatVietnamTime} from './constants.mjs';
import {assertIdempotencyKey,assertRevision,assertText,assertUuid,hashRequestPayload} from './validation.mjs';

export const AUTOMATION_PREFIX=API_PREFIX+'/automation';
const IMAGE_SCOPE='read_evidence_images';
const SCOPES=[IMAGE_SCOPE,'read','progress','complete','link_release'];
const FB=/^FB-[0-9]{8}-[0-9]{4,12}$/;
const COMMIT=/^[a-f0-9]{40}$/i;
const VERSION=/^v?[0-9][0-9A-Za-z._+-]{0,38}$/;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const VERSION_KEY=v=>String(v??'').replace(/^v/,'');
const progressStates=['triage','in_progress','verification'];

export function createFeedbackAutomationAuth(config) {
  if(config===undefined || config?.enabled===false)return null;
  if(config?.enabled!==true||!Array.isArray(config.credentials)||config.credentials.length<1||config.credentials.length>8)
    throw Error('Invalid Feedback automation configuration');
  const gate=releaseGate(config.release_gate);
  const digests=new Set(), labels=new Set();
  const entries=config.credentials.map(x=>{
    if(!x||typeof x.actor_id!=='string'||!x.actor_id.trim()||x.actor_id.length>120||
      typeof x.label!=='string'||!/^[a-zA-Z0-9_-]{1,40}$/.test(x.label)||labels.has(x.label)||
      typeof x.sha256!=='string'||!/^[0-9a-f]{64}$/.test(x.sha256)||digests.has(x.sha256)||
      !Array.isArray(x.scopes)||!x.scopes.length||x.scopes.some(s=>!SCOPES.includes(s))||
      (x.scopes.includes('link_release')&&x.scopes.length!==1)||
      typeof x.expires_at!=='string'||!Number.isFinite(Date.parse(x.expires_at)))throw Error('Invalid Feedback automation credential');
    let approvedTickets;
    if(x.scopes.includes(IMAGE_SCOPE)&&!Object.hasOwn(x,'claim_minutes')){
      const numbers=x.ticket_numbers;
      if(x.scopes.length!==1||!Array.isArray(numbers)||!numbers.length||numbers.length>50||
        numbers.some(n=>typeof n!=='string'||!FB.test(n))||new Set(numbers).size!==numbers.length||
        !config.credentials.some(c=>c?.actor_id===x.actor_id&&Array.isArray(c.scopes)&&c.scopes.includes('read')))
        throw Error('Invalid Feedback image credential or ticket allowlist');
      approvedTickets=new Set(numbers);
    }
    digests.add(x.sha256);labels.add(x.label);
    return {approvedTickets,id:x.actor_id,label:x.label,scopes:new Set(x.scopes),digest:Buffer.from(x.sha256,'hex'),expires:Date.parse(x.expires_at)};
  });
  // Opt-in is exclusive of static grants. Only a separate progress-only
  // credential can mint a lease, never a legacy mixed credential.
  for(const x of config.credentials){
    if(!Object.hasOwn(x,'claim_minutes'))continue;
    const single=scope=>entries.filter(e=>e.id===x.actor_id&&e.scopes.size===1&&e.scopes.has(scope));
    const [image]=single(IMAGE_SCOPE),[progress]=single('progress'),[read]=single('read');
    if(x.scopes.length!==1||x.scopes[0]!==IMAGE_SCOPE||Object.hasOwn(x,'ticket_numbers')||
      !Number.isInteger(x.claim_minutes)||x.claim_minutes<1||x.claim_minutes>60||
      single('read').length!==1||single('progress').length!==1||single(IMAGE_SCOPE).length!==1)
      throw Error('Invalid Feedback image claim configuration');
    image.claim=progress.claim=Object.freeze({ttl:x.claim_minutes*60000,label:progress.label,
      expires:Math.min(progress.expires,image.expires,read.expires)});
  }
  return function authenticate({authorization,origin}){
    if(origin!==undefined)throw fail(403,'BROWSER_ORIGIN_FORBIDDEN','Automation is server-to-server only');
    const m=typeof authorization==='string'&&/^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(authorization);
    if(!m)throw fail(401,'AUTOMATION_AUTH_REQUIRED','Valid automation credential required');
    const candidate=createHash('sha256').update(m[1]).digest();
    const matched=entries.find(x=>timingSafeEqual(x.digest,candidate));
    if(!matched||matched.expires<=Date.now())throw fail(401,'AUTOMATION_AUTH_REQUIRED','Valid automation credential required');
    return {id:matched.id,label:matched.label,scopes:new Set(matched.scopes),claim:matched.claim,
      ...(matched.approvedTickets?{approvedTickets:new Set(matched.approvedTickets)}:{}),
      releaseGate:matched.scopes.has('link_release')?gate:null};
  };
}

function asFields(value,fields) {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!fields.includes(k)))
    throw fail(400,'INVALID_INPUT','Unknown or invalid fields');
  return value;
}
function ticket(r,{detail=false}={}){
  return {number:r.fb_number,status:r.status,category:r.category,priority:r.priority,module:r.classified_module,
    revision:r.revision,updated_at:r.updated_at,updated_at_vn:formatVietnamTime(r.updated_at),
    verified_at:r.verified_at,deployed_at:r.deployed_at,deployed_version:r.deployed_version,
    ...(detail?{untrusted_description:r.description}: {})};
}
function passing(x){return ['pass','passed','verified'].includes(String(x?.status).toLowerCase());}
function packageView(p){return {id:p.id,code:p.package_code,state:p.approval_state,
  release_version:p.release_version,commits:(p.linked_commits??[]).map(x=>x.sha).filter(x=>COMMIT.test(x)),
  passing_tests:(p.test_evidence??[]).filter(passing).length};}
function checkVersion(v){
  if(typeof v!=='string'||!VERSION.test(v))throw fail(400,'INVALID_INPUT','Invalid version');
  return v;
}

const claimFrom=['received','triage','planned','reopened'];
function eligible(r,actor){
  return r&&!r.duplicate_of_id&&!r.resolved_at&&(!r.assignee_id||r.assignee_id===actor);
}

async function authorizeClaim(repo,principal,number,now){
  const deny=()=>{throw fail(403,'AUTOMATION_SCOPE_REQUIRED','No current image claim')};
  const r=await repo.getReportByNumber(number);
  if(!eligible(r,principal.id)||r.fb_number!==number||r.status!=='in_progress')deny();
  const event=await repo.latestAutomationProgress(r.id);
  const start=Date.parse(event?.created_at),end=Date.parse(event?.metadata_json?.image_until);
  const {ttl,label,expires}=principal.claim;
  const deadline=Math.min(start+ttl,end,expires);
  if(event?.actor_role!=='feedback_automation'||event.actor_id!==principal.id||
    (event.metadata_json?.image_epoch??0)!==(principal.claim.epoch??0)||
    event.metadata_json?.credential!==label||!claimFrom.includes(event.before_json?.status)||
    event.before_json.revision!==r.revision-1||event.after_json?.revision!==r.revision||
    event.after_json.status!==r.status||event.created_at!==r.updated_at||
    !(start<=now.getTime()&&now.getTime()<deadline))deny();
  return {report:r,deadline};
}

export async function runFeedbackAutomation({repo,attachmentStore,verifyImage,principal,method,url,body,idempotencyKey,liveVersion,now:fixedTime,clock=()=>new Date()}) {
  const now=fixedTime??clock();
  const sub=url.pathname.slice(AUTOMATION_PREFIX.length);
  const target=/^\/tickets\/(FB-[0-9]{8}-[0-9]{4,12})(?:\/(progress|complete))?$/.exec(sub);
  const images=method==='GET'&&/^\/tickets\/(FB-[0-9]{8}-[0-9]{4,12})\/evidence-images(?:\/([a-f0-9-]{36})\/content)?$/.exec(sub);
  const operation=images?IMAGE_SCOPE:method==='POST'&&sub==='/packages/link-release'?'link_release':
    method==='GET'&&sub==='/tickets'?'list':
    target&&method==='GET'&&!target[2]?'get':
    target&&method==='POST'&&target[2]?target[2]:null;
  if(!operation)throw fail(404,'NOT_FOUND','Automation route not found');
  const scope=['list','get'].includes(operation)?'read':operation;
  if(!principal.scopes.has(scope))throw fail(403,'AUTOMATION_SCOPE_REQUIRED','Credential does not allow this operation');
  const actor=await repo.getUser(principal.id);
  if(!actor||Number(actor.enabled)!==1||actor.role!=='member'||await repo.getFeedbackRole(actor.id))
    throw fail(403,'AUTOMATION_ACTOR_REQUIRED','A dedicated active non-admin DICE identity is required');

  const q=Object.fromEntries(url.searchParams);
  if(operation==='list'){
    asFields(q,['limit','status','cursor']);
    if((q.limit!==undefined&&!/^(?:[1-9]|[1-4][0-9]|50)$/.test(q.limit))||
      (q.status&&!STATUSES.includes(q.status))||(q.cursor&&!UUID.test(q.cursor)))
      throw fail(400,'INVALID_INPUT','Invalid status, cursor or limit');
    const rows=await repo.listReports({status:q.status||null,limit:Number(q.limit??25),cursor:q.cursor||null});
    return {items:rows.items.map(r=>ticket(r)),next_cursor:rows.next_cursor};
  }
  asFields(q,[]);
  if(images){
    const [,number,id]=images;
    if(!principal.claim&&!principal.approvedTickets?.has(number))
      throw fail(403,'AUTOMATION_SCOPE_REQUIRED','Ticket outside approved image scope');
    if(id)assertUuid(id,'attachment_id');
    const {report,deadline}=principal.claim?await authorizeClaim(repo,principal,number,now):
      {report:await repo.getReportByNumber(number)};
    const result=await readEvidenceImages({repo,attachmentStore,verifyImage,report,number,id});
    if(principal.claim&&(fixedTime??clock()).getTime()>=deadline)
      throw fail(403,'AUTOMATION_SCOPE_REQUIRED','No current image claim');
    return result;
  }
  if(operation==='link_release'){
    asFields(body,['evidence_id','ticket_numbers','commit','live_version']);
    return linkRelease({repo,principal,body,idempotencyKey,liveVersion,now});
  }
  const number=target[1];
  if(!FB.test(number))throw fail(400,'INVALID_INPUT','Invalid ticket number');
  const r=await repo.getReportByNumber(number);
  if(!r)throw fail(404,'NOT_FOUND','Feedback report not found');
  if(operation==='get'){
    const packages=await repo.listDevPackagesForReport(r.id);
    return {ticket:ticket(r,{detail:true}),packages:packages.map(packageView)};
  }
  const key=assertIdempotencyKey(idempotencyKey);
  let input;
  if(operation==='progress'){
    asFields(body,['expected_revision','status','note']);
    if(!progressStates.includes(body.status))throw fail(400,'INVALID_INPUT','Unsupported progress status');
    input={expected_revision:assertRevision(body.expected_revision),status:body.status,
      note:assertText(body.note,{min:3,max:1000,fieldName:'note'})};
  }else{
    asFields(body,['expected_revision','package_id','commit','live_version','readback_note','public_summary']);
    if(typeof body.commit!=='string'||!COMMIT.test(body.commit))throw fail(400,'INVALID_INPUT','Full Git commit SHA required');
    input={expected_revision:assertRevision(body.expected_revision),package_id:assertUuid(body.package_id,'package_id'),
      commit:body.commit.toLowerCase(),live_version:checkVersion(body.live_version),
      readback_note:assertText(body.readback_note,{min:12,max:1000,fieldName:'readback_note'}),
      public_summary:assertText(body.public_summary,{min:5,max:500,fieldName:'public_summary'})};
  }
  const op='automation_'+operation, hash=hashRequestPayload(op,{number,...input});
  const old=await repo.getIdempotencyReceipt(actor.id,op,key);
  if(old){
    if(old.request_hash!==hash)throw fail(409,'IDEMPOTENCY_CONFLICT','Operation ID was used with different input');
    return old.response_json;
  }
  if(r.revision!==input.expected_revision)throw fail(409,'REVISION_CONFLICT','Report was changed; read current revision');
  const at=now.toISOString();
  let release=null,imageUntil;
  if(operation==='progress'){
    if(!(ADMIN_STATUS_TRANSITIONS[r.status]??[]).includes(input.status))
      throw fail(409,'STATUS_CONFLICT','Cannot move to this progress status');
    if(principal.claim&&input.status==='in_progress'&&claimFrom.includes(r.status)&&eligible(r,actor.id)){
      const end=Math.min(now.getTime()+principal.claim.ttl,principal.claim.expires);
      if(end>now.getTime())imageUntil=new Date(end).toISOString();
    }
  }else{
    if(r.status!=='verification')throw fail(409,'VERIFICATION_STAGE_REQUIRED','Ticket must be in verification');
    if(!VERSION.test(liveVersion??'')||VERSION_KEY(liveVersion)!==VERSION_KEY(input.live_version))
      throw fail(409,'LIVE_VERSION_MISMATCH','Readback version differs from this DICE instance');
    release=await repo.getDevPackage(input.package_id);
    if(!release?.report_ids?.includes(r.id)||release.approval_state!=='released'||
      !VERSION.test(release.release_version??'')||VERSION_KEY(release.release_version)!==VERSION_KEY(liveVersion)||
      !release.linked_commits?.some(c=>String(c.sha).toLowerCase()===input.commit)||
      !release.test_evidence?.some(passing))
      throw fail(409,'PACKAGE_RELEASE_EVIDENCE_REQUIRED','Linked released package, matching commit and passing tests required');
  }
  const {after}=await repo.updateReport(r.id,input.expected_revision,x=>{
    if(operation==='progress'){
      x.status=input.status;
      // A new/nonfinal review never inherits stale approval or deployment.
      x.verified_at=x.verified_by=x.verification_note=null;
      x.deployed_at=x.deployed_by=x.deployed_version=null;
      x.resolved_at=x.completion_notice_acked_at=null;x.completion_notice_pending=false;
    }else{
      x.status='resolved';x.verified_at=x.deployed_at=x.resolved_at=at;
      x.verified_by=x.deployed_by=actor.id;x.verification_note=input.readback_note;
      x.deployed_version=release.release_version;x.completion_notice_pending=true;x.completion_notice_acked_at=null;
    }
  },now);
  if(operation==='complete')await repo.addComment({report_id:r.id,author_id:actor.id,visibility:'public',
    kind:'public_response',body:input.public_summary,now});
  const metadata=release
    ?{package_id:release.id,commit:input.commit,live_version:input.live_version,readback_note:input.readback_note}
    :{note:input.note};
  if(imageUntil){
    metadata.image_until=imageUntil;
    if(principal.claim.epoch)metadata.image_epoch=principal.claim.epoch;
  }
  await repo.appendAudit({entity_type:'report',entity_id:r.id,actor_id:actor.id,actor_role:'feedback_automation',
    action:'report.'+op,before_json:{status:r.status,revision:r.revision},
    after_json:{status:after.status,revision:after.revision,deployed_version:after.deployed_version},
    metadata_json:{credential:principal.label,...metadata},created_at:at});
  const reply={ticket:ticket(after)};
  await repo.saveIdempotencyReceipt(actor.id,op,key,hash,200,reply);
  return reply;
}
