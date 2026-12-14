import {API_PREFIX,fail} from './constants.mjs';

export const ACCESS_PATH=API_PREFIX+'/admin/automation-access';
const key='feedback.automation.access';
const image='read_evidence_images';
const actions={progress:'report.automation_progress',complete:'report.automation_complete',link_release:'dev_package.automation_link_release'};
// Account IDs can originate outside DICE. Never reflect an arbitrary config string.
const displayAccount=id=>/^[a-zA-Z0-9][a-zA-Z0-9_.@-]{0,119}$/.test(id)&&
  !/^[a-zA-Z0-9_-]{43,}$/.test(id)?id:'—';
const labelPattern=/^[a-zA-Z0-9_-]{1,40}$/;
const fields=(o,names)=>o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));
const unavailable=()=>fail(503,'POLICY_UNAVAILABLE','Automation policy unavailable');
const conflict=()=>fail(409,'REVISION_CONFLICT','Refresh automation access and retry');
const invalid=()=>fail(400,'INVALID_INPUT','Invalid automation access change');
const idOf=({label,scope})=>label+':'+scope;
const manual=(policy,item)=>!policy.disabled.includes(idOf(item));

// A missing row is the original default only before the first audited change.
// The Feedback host holds its shared/exclusive transaction lock throughout.
async function load(client){
  try{
    const {rows:[row]}=await client.query(`SELECT
      (SELECT value FROM public.dice_meta WHERE key=$1) AS value,
      (SELECT details FROM public.admin_audit WHERE action=$1 ORDER BY seq DESC LIMIT 1) AS audit`,[key]);
    if(row.value===null&&row.audit===null)return {revision:0,enabled:true,disabled:[],epochs:{}};
    const p=JSON.parse(row.value);
    if(JSON.stringify(p)!==row.value||!fields(p,['revision','enabled','disabled','epochs'])||
      !Number.isSafeInteger(p.revision)||p.revision<1||p.revision!==JSON.parse(row.audit).revision||
      typeof p.enabled!=='boolean'||!Array.isArray(p.disabled)||new Set(p.disabled).size!==p.disabled.length||
      p.disabled.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,40}:(read|progress|complete|link_release|read_evidence_images)$/.test(x))||
      !p.epochs||typeof p.epochs!=='object'||Array.isArray(p.epochs)||
      Object.entries(p.epochs).some(([label,n])=>!labelPattern.test(label)||!Number.isSafeInteger(n)||n<1||n>p.revision))
      throw unavailable();
    return p;
  }catch{throw unavailable()}
}

// Snapshot only the validated, configured functions. Never retain bearer material here.
export function automationInventory(config){
  if(!config?.enabled)return [];
  const items=config.credentials.flatMap(c=>[...new Set(c.scopes)].map(scope=>({
    label:c.label,account:c.actor_id,scope,expires:Date.parse(c.expires_at),
    available:scope!=='link_release'||!!config.release_gate
  })));
  for(const c of config.credentials){
    if(!Object.hasOwn(c,'claim_minutes'))continue;
    const single=scope=>config.credentials.find(x=>x.actor_id===c.actor_id&&
      new Set(x.scopes).size===1&&x.scopes.includes(scope));
    const labels=[c.label,single('read').label,single('progress').label];
    const group=items.filter(x=>labels.includes(x.label));
    for(const x of group)x.lease=c.label;
  }
  return items;
}
function allowed(policy,items,item,now){
  const active=x=>manual(policy,x)&&x.expires>now;
  return policy.enabled&&active(item)&&(!item.lease||item.scope!==image||
    items.filter(x=>x.lease===item.lease).every(active));
}

async function summary(client,repo,items,policy){
  const accounts=new Map();
  for(const {account} of items){
    if(accounts.has(account))continue;
    const user=await repo.getUser(account);
    accounts.set(account,user?.role==='member'&&Number(user.enabled)===1&&!await repo.getFeedbackRole(account));
  }
  // Audit records successful mutations only. Replays and reads are not covered.
  const {rows}=await client.query(`SELECT actor_id,metadata_json->>'credential' AS label,action,max(created_at) AS at
    FROM dice_feedback.audit_log WHERE actor_role='feedback_automation' AND actor_id=ANY($1::text[])
    AND action=ANY($2::text[]) GROUP BY 1,2,3`,[[...accounts.keys()],Object.values(actions)]);
  const now=Date.now();
  return {revision:policy.revision,enabled:items.length>0&&policy.enabled,items:items.map(item=>{
    const {label,account,scope,expires}=item;
    const last=rows.find(r=>r.actor_id===account&&r.label===label&&r.action===actions[scope]);
    return {label,account:displayAccount(account),scope,enabled:manual(policy,item),
      effective:item.available&&accounts.get(account)&&allowed(policy,items,item,now),
      expires_at:new Date(expires).toISOString(),last_used_at:null,
      last_recorded_at:last?new Date(last.at).toISOString():null};
  })};
}

export async function manageAutomationAccess(client,repo,items,{actor,method,url},body){
  const user=await repo.getUser(actor);
  if(user?.role!=='super_admin'||Number(user.enabled)!==1||items.some(x=>x.account===actor))
    throw fail(403,'ROLE_REQUIRED','Super administrator permission required');
  if(url.search)throw invalid();
  if(method!=='GET'&&method!=='PATCH')throw fail(405,'METHOD_NOT_ALLOWED','Unsupported operation');
  const policy=await load(client);
  if(method==='GET')return summary(client,repo,items,policy);

  const master=fields(body,['revision','enabled']);
  if(!items.length||(!master&&!fields(body,['revision','enabled','label','scope']))||
    !Number.isSafeInteger(body.revision)||typeof body.enabled!=='boolean')throw invalid();
  const item=master?null:items.find(x=>x.label===body.label&&x.scope===body.scope);
  if(!master&&!item)throw invalid();
  if(policy.revision!==body.revision)throw conflict();
  const before=master?policy.enabled:manual(policy,item);
  if(before===body.enabled)return summary(client,repo,items,policy);

  const previous=JSON.stringify(policy);
  policy.revision++;
  if(!Number.isSafeInteger(policy.revision))throw unavailable();
  if(master)policy.enabled=body.enabled;
  else if(body.enabled)policy.disabled=policy.disabled.filter(x=>x!==idOf(item));
  else policy.disabled.push(idOf(item));
  // Re-enabling must never revive a lease, even via a replayed progress receipt.
  if(!body.enabled){
    for(const x of items){
      if(x.scope===image&&x.lease&&(master||item.lease===x.lease))
        policy.epochs={...policy.epochs,[x.lease]:policy.revision};
    }
  }
  const result=body.revision===0?
    await client.query('INSERT INTO public.dice_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',[key,JSON.stringify(policy)]):
    await client.query('UPDATE public.dice_meta SET value=$2 WHERE key=$1 AND value=$3',[key,JSON.stringify(policy),previous]);
  if(result.rowCount!==1)throw conflict();
  await client.query(`INSERT INTO public.admin_audit(actor_id,action,target_id,details,created_at)
    VALUES($1,$2,$3,$4,$5)`,[actor,key,'feedback',JSON.stringify({revision:policy.revision,
      scope:item?.scope??'master',...(item?{label:item.label}:{}),
      before,after:body.enabled,enabled:body.enabled}),new Date().toISOString()]);
  return summary(client,repo,items,policy);
}

export async function restrictAutomation(client,items,principal){
  const policy=await load(client);
  const own=items.filter(x=>x.label===principal.label&&x.account===principal.id);
  const now=Date.now();
  const scopes=new Set(own.filter(x=>principal.scopes.has(x.scope)&&allowed(policy,items,x,now)).map(x=>x.scope));
  let claim=principal.claim;
  if(claim){
    const lease=items.find(x=>x.label===own[0]?.lease&&x.scope===image);
    if(!lease)throw unavailable();
    if(!allowed(policy,items,lease,now))claim=undefined;
    else claim={...claim,epoch:Object.hasOwn(policy.epochs,lease.label)?policy.epochs[lease.label]:0};
  }
  return {...principal,scopes,claim};
}
