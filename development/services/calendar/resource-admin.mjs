// Separate, explicitly injected admin authority; no default elevated pool.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,object,choice,string,fingerprint} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const dto=r=>({id:r.id,name:r.name,kind:r.kind,capacity:r.capacity,active:r.active,approvalRequired:r.approval_required,revision:Number(r.revision)});
export function createResourceAdmin(pool,{authorizeAdmin}={}){
 if(typeof authorizeAdmin!=='function')throw TypeError('Authoritative resource admin adapter required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function access(c,actor){if(!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[actor])||await authorizeAdmin(c,actor)!==true)throw denied();if(!(await one(c,"SELECT to_regclass('dice_calendar.resource_admin_history') IS NOT NULL AS ready")).ready)throw fail(503,'Resource administration unavailable')}
 async function apply(c,actor,op,kind,payload,work,replay){
  await access(c,actor);op=uuid(op);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['calendar:'+actor+':'+op]);
  const fp=fingerprint([kind,payload]),old=await one(c,'SELECT fingerprint,result FROM dice_calendar.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
  if(old){if(old.fingerprint!==fp)throw conflict();return replay(old.result)}
  const v=await work(op);await c.query('INSERT INTO dice_calendar.resource_admin_history(resource_id,actor_id,operation_id,kind,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6)',[v.resourceId,actor,op,kind,v.before?JSON.stringify(v.before):null,JSON.stringify(v.value)]);
  await c.query('INSERT INTO dice_calendar.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fp,JSON.stringify(v.ref)]);return v.value
 }
 return {
  list:actor=>tx(async c=>{await access(c,actor);const {rows}=await c.query('SELECT * FROM dice_calendar.resources ORDER BY name,id LIMIT 201');if(rows.length>200)throw fail(422,'Narrow catalog');return {resources:rows.map(dto)}}),
  set:(actor,id,input,op)=>tx(c=>apply(c,actor,op,'resource.catalog',[id,input],async()=>{
   const d=object(input),prior=id?await one(c,'SELECT * FROM dice_calendar.resources WHERE id=$1 FOR UPDATE',[uuid(id)]):null;
   if(id&&!prior)throw missing();if(rev(d.expectedRevision,0)!==Number(prior?.revision??0))throw conflict();
   if(typeof d.active!=='boolean'||typeof d.approvalRequired!=='boolean'||d.capacity!==null&&(!Number.isSafeInteger(d.capacity)||d.capacity<1||d.capacity>10000))throw bad();
   const name=string(d.name,200),kind=choice(d.kind,['room','equipment']);
   if(prior&&!d.active&&prior.active&&await one(c,'SELECT 1 FROM dice_calendar.resource_bookings WHERE resource_id=$1 AND released_at IS NULL',[id]))throw fail(422,'Release active bookings before deactivation');
   const r=prior?await one(c,'UPDATE dice_calendar.resources SET name=$2,kind=$3,capacity=$4,active=$5,approval_required=$6,revision=revision+1 WHERE id=$1 RETURNING *',[id,name,kind,d.capacity,d.active,d.approvalRequired]):await one(c,'INSERT INTO dice_calendar.resources(name,kind,capacity,active,approval_required) VALUES($1,$2,$3,$4,$5) RETURNING *',[name,kind,d.capacity,d.active,d.approvalRequired]);
   return {resourceId:r.id,before:prior?dto(prior):null,value:dto(r),ref:{id:r.id}}
  },async ref=>{const r=await one(c,'SELECT * FROM dice_calendar.resources WHERE id=$1',[ref.id]);if(!r)throw missing();return dto(r)})),
  setAutoRelease:(actor,id,input,op)=>tx(c=>apply(c,actor,op,'resource.auto_release_policy',[id,input],async()=>{
   const r=await one(c,'SELECT * FROM dice_calendar.resources WHERE id=$1 FOR UPDATE',[uuid(id)]);if(!r)throw missing();
   if(rev(input.expectedRevision)!==Number(r.revision))throw conflict();
   const mins=input.minutes;if(mins!==null&&(!Number.isSafeInteger(mins)||mins<1||mins>120))throw bad();
   if(await one(c,'SELECT 1 FROM dice_calendar.resource_bookings WHERE resource_id=$1 AND released_at IS NULL',[id]))throw fail(422,'Release existing reservations before changing auto-release policy');
   const n=await one(c,'UPDATE dice_calendar.resources SET auto_release_after_minutes=$2,revision=revision+1 WHERE id=$1 RETURNING *',[id,mins]);
   return {resourceId:id,before:{...dto(r),autoReleaseAfterMinutes:r.auto_release_after_minutes},value:{...dto(n),autoReleaseAfterMinutes:n.auto_release_after_minutes},ref:{id}}
  },async ref=>{const r=await one(c,'SELECT * FROM dice_calendar.resources WHERE id=$1',[ref.id]);if(!r)throw missing();return {...dto(r),autoReleaseAfterMinutes:r.auto_release_after_minutes}})),
  setGrant:(actor,id,userId,input,op)=>tx(c=>apply(c,actor,op,'resource.grant',[id,userId,input],async()=>{
   const r=await one(c,'SELECT * FROM dice_calendar.resources WHERE id=$1 FOR UPDATE',[uuid(id)]);if(!r)throw missing();
   if(!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[string(userId,200)]))throw missing();
   if(typeof input.enabled!=='boolean'||rev(input.expectedResourceRevision)!==Number(r.revision))throw conflict();
   const prior=await one(c,'SELECT * FROM dice_calendar.resource_grants WHERE resource_id=$1 AND user_id=$2',[id,userId]);
   if(!prior&&!input.enabled)throw conflict();
   await c.query('INSERT INTO dice_calendar.resource_grants(resource_id,user_id,revoked_at) VALUES($1,$2,CASE WHEN $3 THEN NULL ELSE now() END) ON CONFLICT(resource_id,user_id) DO UPDATE SET revoked_at=EXCLUDED.revoked_at',[id,userId,input.enabled]);
   const changed=await one(c,'UPDATE dice_calendar.resources SET revision=revision+1 WHERE id=$1 RETURNING revision',[id]);
   const value={resourceId:id,userId,enabled:input.enabled,resourceRevision:Number(changed.revision)};
   await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[userId]);
   return {resourceId:id,before:prior?{enabled:!prior.revoked_at}:null,value,ref:{id,userId}}
  },async ref=>{const g=await one(c,'SELECT g.revoked_at,r.revision FROM dice_calendar.resource_grants g JOIN dice_calendar.resources r ON r.id=g.resource_id WHERE g.resource_id=$1 AND g.user_id=$2',[ref.id,ref.userId]);if(!g)throw missing();return {resourceId:ref.id,userId:ref.userId,enabled:!g.revoked_at,resourceRevision:Number(g.revision)}}))
 }
}
