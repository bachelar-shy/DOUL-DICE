// Read-only operator preflight. No MCP registration, side effects or approval output.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {readFileSync} from 'node:fs';
import {releaseGate} from '../../services/feedback/release-link.mjs';

const prefix='development/';
const launcher=prefix+'infra/run-pg-password-pilot.mjs';
const pkg=prefix+'package.json',lock=prefix+'package-lock.json';
const metadata=[pkg,lock,launcher];
const assets=new Set(['feedback.css','feedback-ui.js','navigation.css','navigation-ui.js',
  'conversation.css','panels.css','panels.js'].map(x=>prefix+'apps/web/v018/'+x));
const hash=data=>createHash('sha256').update(data).digest('hex');
const matches=(s,re)=>typeof s==='string'&&re.test(s);
function requireCheck(ok,message){if(!ok)throw Error(message)}
const full=s=>matches(s,/^[a-f0-9]{40}$/)&&!/^0+$/.test(s);
const patch=v=>matches(v,/^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/);

// Inputs come from the protected running inventory and independently confirmed
// release head. Inspect the entire Git tree, including paths outside development.
export function candidate(plan,cwd=process.cwd()){
  return inspectCandidate(plan,(...args)=>execFileSync('git',['--no-replace-objects','--no-optional-locks',...args],
    {cwd,stdio:['ignore','pipe','pipe'],maxBuffer:4*1024*1024}));
}

export function inspectCandidate(plan,git){
  const {base,head,version,ticket_number,verification_revision}=plan;
  requireCheck(full(base)&&full(head)&&base!==head&&patch(version)&&
    Number.isSafeInteger(verification_revision)&&verification_revision>0&&matches(ticket_number,/^FB-\d{8}-\d{4,12}$/),'Invalid release pins');
  function fresh(){
    requireCheck(git('rev-parse','HEAD').toString().trim()===head&&
      !git('status','--porcelain=v1','--untracked-files=all','--ignore-submodules=none').length,
      'Dirty checkout or changed HEAD');
  }
  fresh();
  requireCheck(git('merge-base',base,head).toString().trim()===base,'Base is not the running ancestor');
  const diff=git('diff','--raw','--no-abbrev','--no-ext-diff','--no-renames','--ignore-submodules=none','-z',base,head,'--')
    .toString().split('\0').slice(0,-1);
  const files=[];
  for(let i=0;i<diff.length;i+=2){
    const path=diff[i+1];
    requireCheck(/^:100644 100644 [0-9a-f]{40} [0-9a-f]{40} M$/.test(diff[i])&&
      (metadata.includes(path)||assets.has(path)),'Outside routine scope');
    const bytes=git('cat-file','blob',head+':'+path);
    requireCheck(!bytes.includes(0),'Binary change');
    files.push({path,sha256:hash(bytes)});
  }
  requireCheck(metadata.every(p=>files.some(f=>f.path===p))&&files.length>3&&files.length<=6,
    'Expected exact release metadata and one to three existing UI files');
  const source=(ref,path)=>git('cat-file','blob',ref+':'+path).toString();
  const prior=JSON.parse(source(base,pkg)).version;
  requireCheck(patch(prior)&&version===prior.split('.').slice(0,2).join('.')+'.'+(Number(prior.split('.')[2])+1),
    'Expected next patch version');
  for(const path of metadata){
    const old=source(base,path);
    const literal=v=>path===launcher?"releaseVersion:phase2?'"+v+"'":'"version": "'+v+'"';
    const count=path===lock?2:1;
    requireCheck(old.split(literal(prior)).length===count+1&&
      old.replaceAll(literal(prior),literal(version))===source(head,path),'Unexpected version or tooling edit');
  }
  const manifest={base,head,prior,version,ticket_number,verification_revision,files};
  fresh();
  return {...manifest,digest:hash(JSON.stringify(manifest))};
}

const stages=['presentation_review','regression','ticket_test','backup','restore','rollback_ready',
  'deployment','health','authenticated_readback'];
const reference=s=>matches(s,/^sha256:[a-f0-9]{64}$/)&&!/^sha256:0+$/.test(s);

// A checklist over references from a trusted operator journal. It cannot
// authenticate their contents, install a gate, write status or launch commands.
export function resume(manifest,{checks=[],gate,linked,view}={},now=Date.now()){
  requireCheck(Array.isArray(checks)&&checks.length<=stages.length,'Invalid journal');
  const refs=new Set();
  let previous=now-24*3600000;
  for(const [i,c] of checks.entries()){
    const fields=['stage','manifest','status','environment','ref','at'];
    if(i===0)fields.push('scope');
    if(i>=6)fields.push('commit','version');
    requireCheck(c&&isDeepStrictEqual(Object.keys(c).sort(),fields.sort()),'Unexpected evidence fields');
    const time=Date.parse(c.at);
    requireCheck(c?.stage===stages[i]&&c.manifest===manifest.digest&&c.status==='pass'&&
      c.environment==='operating'&&reference(c.ref)&&!refs.has(c.ref)&&
      time>=previous&&time<=now&&new Date(time).toISOString()===c.at,'Stale, unordered or invalid evidence');
    previous=time;
    refs.add(c.ref);
    if(i===0)requireCheck(c.scope==='presentation_only','Missing independent scope review');
    if(i>=6)requireCheck(c.commit===manifest.head&&c.version===manifest.version,'Live build mismatch');
  }
  if(checks.length<stages.length||!gate){
    requireCheck(!gate&&!linked&&!view,'Premature release evidence');
    return {next:stages[checks.length]??'verify_private_gate'};
  }
  const {head:commit,version:live_version,ticket_number}=manifest;
  const validated=releaseGate(gate);
  const [record]=validated.records.values();
  requireCheck(validated.records.size===1&&validated.runningCommit===commit&&record.commit===commit&&
    record.evidence_id==='release:'+manifest.digest&&
    record.version===live_version&&record.first_fixed_version===live_version&&
    isDeepStrictEqual(record.ticket_numbers,[ticket_number])&&record.deployment_ref===checks[6].ref&&
    record.readback_ref===checks[8].ref&&isDeepStrictEqual(record.test_refs,[checks[1].ref,checks[2].ref].sort()),
    'Private approval differs from verified candidate');
  if(!linked){
    requireCheck(!view,'Missing package receipt');
    return {next:'link_feedback_release',selectors:{commit,live_version,ticket_numbers:[ticket_number],evidence_id:record.evidence_id}};
  }
  const p=linked.package;
  requireCheck(matches(p?.id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/)&&p.state==='released'&&
    p.commit===commit&&p.release_version===live_version&&isDeepStrictEqual(p.ticket_numbers,[ticket_number]),
    'Package receipt mismatch');
  if(!view)return {next:'get_feedback',ticket_number};
  const t=view.ticket;
  requireCheck(t?.number===ticket_number&&Number.isSafeInteger(t.revision)&&t.revision>0&&
    view.packages?.some(x=>x.id===p.id&&x.state==='released'&&x.release_version===live_version&&
      isDeepStrictEqual(x.commits,[commit])&&x.passing_tests===2),'Refresh package and ticket');
  if(t.status==='resolved'&&t.deployed_version===live_version)return {next:'confirm_completion_audit'};
  requireCheck(t.status==='verification'&&t.revision===manifest.verification_revision,'Ticket no longer in verification');
  return {next:'complete_feedback_after_live_verification',selectors:{ticket_number,commit,live_version,
    package_id:p.id,expected_revision:t.revision}};
}

if(import.meta.main){
  try{
    const input=JSON.parse(readFileSync(0,'utf8'));
    const manifest=candidate(input);
    console.log(JSON.stringify({manifest,...resume(manifest,input.journal)}));
  }catch{
    console.error('Hold release. Check checkout, version, scope and private journal.');
    process.exitCode=1;
  }
}
