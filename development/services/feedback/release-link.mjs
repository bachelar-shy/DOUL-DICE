import {isDeepStrictEqual} from 'node:util';
import {LIMITS,fail} from './constants.mjs';
import {assertIdempotencyKey,hashRequestPayload,validateCreatePackagePayload,validatePackageLinksPayload} from './validation.mjs';

const operation='automation_link_release';
const action='dev_package.'+operation;
const reconstruction='14e521a70aba111e941e520d53f9523f54bc31bb';
const matches=(v,re)=>typeof v==='string'&&re.test(v);
const ref=v=>matches(v,/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/);
const sha=v=>matches(v,/^[a-f0-9]{40}$/)&&!/^0+$/.test(v);
const version=v=>matches(v,/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/)&&v.length<=39;
const tickets=v=>Array.isArray(v)&&v.length>0&&v.length<=LIMITS.maxReportsPerPackage&&
  v.every(n=>matches(n,/^FB-\d{8}-\d{4,12}$/))&&new Set(v).size===v.length;

// Snapshot private deployment-gate input once. Never merge HTTP fields into a record.
export function releaseGate(config){
  if(config===undefined)return null;
  const invalid=()=>{throw Error('Invalid Feedback release gate')};
  if(!sha(config?.running_commit)||!Array.isArray(config.records)||!config.records.length)invalid();
  const records=new Map();
  for(const r of config.records){
    if(r?.approved!==true||!ref(r.evidence_id)||records.has(r.evidence_id)||!tickets(r.ticket_numbers)||
      !sha(r.commit)||!version(r.version)||!version(r.first_fixed_version)||
      (r.version==='0.9.4')!==(r.commit===reconstruction)||
      !ref(r.deployment_ref)||!ref(r.readback_ref)||r.deployment_ref===r.readback_ref||
      !Array.isArray(r.tests)||!r.tests.length||r.tests.length>100||
      !r.tests.every(t=>t?.status==='pass'&&ref(t.ref)))invalid();
    records.set(r.evidence_id,{
      evidence_id:r.evidence_id,ticket_numbers:[...r.ticket_numbers].sort(),commit:r.commit,
      version:r.version,first_fixed_version:r.first_fixed_version,
      source_kind:r.commit===reconstruction?'post_deploy_reconstruction':'release_commit',
      deployment_ref:r.deployment_ref,readback_ref:r.readback_ref,test_refs:r.tests.map(t=>t.ref).sort()
    });
  }
  return {runningCommit:config.running_commit,records};
}

export async function linkRelease({repo,principal,body,idempotencyKey,liveVersion,now}){
  const key=assertIdempotencyKey(idempotencyKey);
  const {ticket_numbers,commit,live_version,evidence_id}=body;
  if(!tickets(ticket_numbers)||!sha(commit)||!version(live_version)||!ref(evidence_id))
    throw fail(400,'INVALID_INPUT','Exact ticket set, evidence ID, full commit and version required');
  const numbers=[...ticket_numbers].sort();
  const gate=principal.releaseGate;
  const record=gate?.records.get(evidence_id);
  if(!record||!isDeepStrictEqual(record.ticket_numbers,numbers))
    throw fail(403,'RELEASE_APPROVAL_REQUIRED','No matching approval');
  if(commit!==gate.runningCommit||commit!==record.commit||live_version!==liveVersion||live_version!==record.version)
    throw fail(409,'RELEASE_BUILD_MISMATCH','Approved and running build must match');

  const hash=hashRequestPayload(operation,record);
  const old=await repo.getIdempotencyReceipt(principal.id,operation,key);
  if(old&&old.request_hash!==hash)throw fail(409,'IDEMPOTENCY_CONFLICT','Operation ID was used with different input');
  const ids=await repo.releaseReportIds(numbers);
  if(ids.length!==numbers.length)throw fail(409,'REPORT_SET_MISMATCH','Approved report missing');
  const {first_fixed_version,source_kind,deployment_ref,readback_ref}=record;
  const {patch}=validatePackageLinksPayload({expected_revision:1,approval_state:'released',release_version:live_version,
    linked_commits:[{sha:commit,repo:'DICE'}],
    test_evidence:record.test_refs.map(ref=>({name:'Release verification',status:'pass',ref}))});

  // The host holds the Feedback write lock through package, audit and receipt.
  const existing=await repo.findReleaseLinks(evidence_id,live_version,ids);
  let pkg;
  if(existing.length||old){
    const prior=existing[0];
    if(existing.length===1&&prior.hash===hash)pkg=await repo.getDevPackage(prior.id);
    if(!pkg||!isDeepStrictEqual([...pkg.report_ids].sort(),[...ids].sort())||
      Object.entries(patch).some(([k,v])=>!isDeepStrictEqual(pkg[k],v))||
      (old&&old.response_json.package.id!==pkg.id))
      throw fail(409,'PACKAGE_CONFLICT','Existing package or evidence differs');
    if(old)return old.response_json;
  }else{
    const data=validateCreatePackagePayload({title:'Release verification '+live_version,report_ids:ids,
      priority:'p2',accountable_lane:'G_integration',
      scope_summary:`First fixed in ${first_fixed_version}. Verified on ${live_version} (${source_kind}).`,
      observed_behavior:`Deployment ${deployment_ref}. Operating readback ${readback_ref}.`});
    const draft=await repo.createDevPackage({data,created_by:principal.id,sanitized_environments:[],now});
    ({after:pkg}=await repo.updateDevPackage(draft.id,draft.revision,patch,now));
    await repo.appendAudit({entity_type:'dev_package',entity_id:pkg.id,action,actor_id:principal.id,
      actor_role:'feedback_automation',before_json:null,after_json:{state:pkg.approval_state,revision:pkg.revision},
      metadata_json:{credential:principal.label,hash,...record},created_at:now.toISOString()});
  }
  const reply={package:{id:pkg.id,code:pkg.package_code,state:pkg.approval_state,release_version:pkg.release_version,
    first_fixed_version,source_kind,commit,ticket_numbers:numbers}};
  await repo.saveIdempotencyReceipt(principal.id,operation,key,hash,200,reply);
  return reply;
}
