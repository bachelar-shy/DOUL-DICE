// Atomic canonical project intake. Client and profile use the existing domain owners.
// Contract preview proposes only non-financial explicitly labelled registration fields.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {projectAccount,createCanonicalProject,bumpProjectUsers} from '../projects/registry.mjs';
import {accessV8} from './v8-common.mjs';
import {createMasterData} from './master-data.mjs';
import {createExecutionConfiguration} from './configuration.mjs';
import {setupTemplates} from './setup-templates.mjs';
import {contractSource,extractRegistration} from './contract-intake.mjs';
import {actorId,uuid,ver,date,exact,digest,bad,missing,conflict,denied,one,str,writeConflict,fail} from './v4-common.mjs';
const S='dice_project_execution.',T=S+'project_intake_versions';
const admin=async(c,actor)=>{if((await projectAccount(c,actor)).role!=='super_admin')throw denied()};
const nullable=(v,f)=>v===null?null:f(v);
const nullableBool=v=>{if(v!==null&&typeof v!=='boolean')throw bad();return v};
const color=v=>{if(v===null)return null;if(typeof v!=='string'||!/^#[0-9A-F]{6}$/i.test(v))throw bad();return v.toUpperCase()};
const child=(op,label)=>{const h=createHash('sha256').update('dice/intake/v1/'+op+'/'+label).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32)};
const dto=r=>{if(!r)return null;const {request_hash,operation_id,...v}=r;return {...v,revision:Number(v.revision),start_date:v.start_date?String(v.start_date).slice(0,10):null}};
const columns='project_id,revision,color,start_date::text, billable,creation_method,preferred_template,reason,actor_id,recorded_at,request_hash,operation_id';
const latest=(c,p)=>one(c,'SELECT '+columns+' FROM '+T+' WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[p]);
const replay=(c,a,op)=>one(c,'SELECT '+columns+' FROM '+T+' WHERE actor_id=$1 AND operation_id=$2',[a,op]);
async function append(c,p,rev,values,actor,op,hash){return dto(await one(c,'INSERT INTO '+T+'(project_id,revision,color,start_date,billable,creation_method,preferred_template,reason,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING '+columns,[p,rev,values.color,values.start_date,values.billable,values.creation_method,values.preferred_template,values.reason,actor,op,hash]))}
function metadata(raw){return {color:color(raw.color),start_date:date(raw.start_date),billable:nullableBool(raw.billable)}}
export function createProjectIntake(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}),write=fn=>writeConflict(tx,fn);
 return {
  preview:async(actor,raw)=>{
   await tx(c=>admin(c,actor));const source=await contractSource(raw),result=extractRegistration(source);
   await tx(c=>admin(c,actor));return result
  },
  options:(actor,locale)=>tx(async c=>{
   await admin(c,actor);const source=await createMasterData(pool,{transaction:f=>f(c)}).parties(actor),clients=source.parties.filter(r=>r.active&&r.is_client);
   const ids=new Set(clients.map(r=>r.id));
   return {clients:clients.map(r=>({id:r.id,code:r.code,name:r.display_name})),contacts:source.contacts.filter(r=>r.active&&ids.has(r.party_id)).map(r=>({id:r.id,party_id:r.party_id,name:r.display_name})),templates:setupTemplates(locale).map(t=>({key:t.key,name:t.name,version:t.version,phaseNames:t.phases.map(p=>p.name)}))}
  }),
  create:async(actor,raw)=>{
   exact(raw,['operation_id','code','name','members','creation_method','preferred_template','color','start_date','billable','project_type','client_id','contact_id']);
   const op=uuid(raw.operation_id),code=str(raw.code,80),name=str(raw.name,150);
   if(!Array.isArray(raw.members)||raw.members.length>200)throw bad();
   const members=[...new Set(raw.members.map(x=>str(x,100)))].sort();
   if(!['manual','template','contract_review'].includes(raw.creation_method))throw bad();
   const preferred=nullable(raw.preferred_template,x=>str(x,80));if(raw.creation_method==='template'?!setupTemplates('en').some(x=>x.key===preferred):preferred!==null)throw bad();
   const client=nullable(raw.client_id,uuid),contact=nullable(raw.contact_id,uuid),type=nullable(raw.project_type,x=>str(x,100));
   if(contact&&!client)throw bad();
   const values={...metadata(raw),creation_method:raw.creation_method,preferred_template:preferred,reason:'Initial project registration'},hash=digest({code,name,members,client,contact,type,values});
   return write(async c=>{
    await admin(c,actor);
    const old=await replay(c,actor,op);if(old){if(old.request_hash!==hash||Number(old.revision)!==1)throw conflict();await accessV8(c,actor,old.project_id);return {project_id:old.project_id,revision:1,finance_status:'explicit_grant_required'}}
    const created=await createCanonicalProject(c,actor,code,name,members);
    const transaction=f=>f(c),p=created.project_id;
    if(type)await createExecutionConfiguration(pool,{transaction}).saveProfile(actor,p,{expected_revision:0,project_type:type,location_label:null,service_scope:null,note:null,reason:values.reason},child(op,'profile'));
    if(client)await createMasterData(pool,{transaction}).linkParty(actor,p,client,{expected_revision:0,value:{party_role:'client',contact_id:contact,active:true,reason:values.reason}},child(op,'client'));
    await append(c,p,1,values,actor,op,hash);
    return {project_id:p,revision:1,finance_status:'explicit_grant_required'}
   })
  },
  read:(actor,p)=>tx(async c=>{const project=await accessV8(c,actor,p);return {intake:dto(await latest(c,project.id)),can_write:project.role==='manager'&&!project.archived_at,finance_status:'explicit_grant_required'}}),
  update:(actor,p,raw,operation)=>{
   exact(raw,['expected_revision','color','start_date','billable','reason']);const op=uuid(operation),expected=ver(raw.expected_revision,0),meta=metadata(raw),why=str(raw.reason,500);
   return write(async c=>{
    const project=await accessV8(c,actor,p,{write:true,manager:true}),hash=digest({project:project.id,expected,meta,why}),old=await replay(c,actor,op);
    if(old){if(old.request_hash!==hash||old.project_id!==project.id)throw conflict();return dto(old)}
    const prior=await latest(c,project.id);if(Number(prior?.revision??0)!==expected)throw conflict();
    const result=await append(c,project.id,expected+1,{...meta,creation_method:prior?.creation_method??'existing',preferred_template:prior?.preferred_template??null,reason:why},actor,op,hash);
    await bumpProjectUsers(c,(await c.query('SELECT user_id FROM dice_tasks.project_members WHERE project_id=$1',[project.id])).rows.map(r=>r.user_id));return result
   })
  }
 }
}
export async function adminIntakeRoute(s,{actor,method,url,body}){
 actorId(actor);if(url.pathname==='/api/admin/projects/intake/preview'&&method==='POST')return s.preview(actor,await body());if(url.pathname!=='/api/admin/projects/intake')throw missing();
 if(method==='GET')return s.options(actor,url.searchParams.get('locale')??'en');
 if(method==='POST')return s.create(actor,await body());throw missing()
}
export async function projectIntakeRoute(s,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/intake$/);if(!m)throw missing();
 if(method==='GET')return s.read(actor,m[1]);if(method==='PATCH')return s.update(actor,m[1],await body(),operationId);throw missing()
}
