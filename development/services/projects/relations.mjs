import {authorizeTaskSource,authorizeProjectRoom} from '../postgres-messages.mjs';
import {assertProjectAccess,bumpProjectUsers} from './registry.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid project link');
const denied=()=>fail(403,'Project source access unavailable');
const conflict=()=>fail(409,'Project link changed; refresh and retry');
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!v.includes('\0');
const unavailable=e=>[403,404,409].includes(e.status);
export async function projectLinksReady(c){
 const {rows:[r]}=await c.query("SELECT to_regclass('dice_projects.schema_version') IS NOT NULL AS ready");
 return r?.ready===true&&(await c.query('SELECT version FROM dice_projects.schema_version')).rows.map(x=>x.version).join(',')==='1'
}
function state(r){return r?{active:r.active,source_revision:r.source_revision===null?null:Number(r.source_revision)}:null}
async function native(c,actor,link,{manage=false,expectedRevision}={}){
 if(link.kind==='room')return {title:(await authorizeProjectRoom(c,link.room_id,actor,{manage})).name};
 const revision=await authorizeTaskSource(c,link.room_id,actor,link.message_id,{expectedRevision});
 if(manage){const {rows:[r]}=await c.query('SELECT sender_id FROM public.messages WHERE room_id=$1 AND id=$2',[link.room_id,link.message_id]);if(r?.sender_id!==actor)throw denied()}
 return {current_revision:revision}
}
export async function changeMessengerLink(c,actor,projectId,d){
 if(!d||!['room','message'].includes(d.kind)||!text(d.room_id,200)||typeof d.active!=='boolean'||!Number.isSafeInteger(d.expected_revision)||d.expected_revision<0||!text(d.reason,500))throw bad();
 if(d.kind==='message'&&(!text(d.message_id,200)||(d.active&&(!Number.isSafeInteger(d.source_revision)||d.source_revision<0))))throw bad();
 if(d.kind==='room'&&(d.message_id!=null||d.source_revision!=null))throw bad();
 await assertProjectAccess(c,projectId,actor,{write:true});
 if(!await projectLinksReady(c))throw fail(503,'Project links unavailable');
 const msg=d.kind==='message'?d.message_id:null,link={kind:d.kind,room_id:d.room_id,message_id:msg};
 await native(c,actor,link,{manage:true,expectedRevision:d.kind==='message'&&d.active?d.source_revision:undefined});
 // Project lock serializes creation of links in the same project, including
 // nonexistent link identities. Native membership is checked above.
 await c.query('SELECT id FROM dice_tasks.projects WHERE id=$1 FOR NO KEY UPDATE',[projectId]);
 const {rows:[old]}=await c.query('SELECT * FROM dice_projects.messenger_links WHERE project_id=$1 AND kind=$2 AND room_id=$3 AND message_id IS NOT DISTINCT FROM $4::text FOR UPDATE',[projectId,d.kind,d.room_id,msg]);
 if((old?Number(old.revision):0)!==d.expected_revision||(!old&&!d.active))throw conflict();
 const sourceRevision=d.kind==='room'?null:d.active?d.source_revision:Number(old.source_revision);
 if(old&&old.active===d.active&&state(old).source_revision===sourceRevision)throw conflict();
 let next;
 if(old){({rows:[next]}=await c.query('UPDATE dice_projects.messenger_links SET active=$2,source_revision=$3,revision=revision+1,updated_by=$4,updated_at=clock_timestamp() WHERE id=$1 RETURNING *',[old.id,d.active,sourceRevision,actor]))}
 else{({rows:[next]}=await c.query('INSERT INTO dice_projects.messenger_links(project_id,kind,room_id,message_id,source_revision,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING *',[projectId,d.kind,d.room_id,msg,sourceRevision,actor]))}
 await c.query('INSERT INTO dice_projects.link_events(link_id,revision,actor_id,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6)',[next.id,next.revision,actor,old?JSON.stringify(state(old)):null,JSON.stringify(state(next)),d.reason.trim()]);
 // Invalidation only to the actor, never broadcasts source identity to project
 // members. Others obtain current links on authorized overview refresh.
 await bumpProjectUsers(c,[actor]);
 return {id:next.id,revision:Number(next.revision),...state(next)}
}
export async function getMessengerLink(c,actor,projectId,{kind,room_id,message_id=null}={}){
 if(!['room','message'].includes(kind)||!text(room_id,200)||(kind==='message'?!text(message_id,200):message_id!==null))throw bad();
 await assertProjectAccess(c,projectId,actor);
 if(!await projectLinksReady(c))throw fail(503,'Project links unavailable');
 await native(c,actor,{kind,room_id,message_id},{manage:true});
 const {rows:[r]}=await c.query('SELECT * FROM dice_projects.messenger_links WHERE project_id=$1 AND kind=$2 AND room_id=$3 AND message_id IS NOT DISTINCT FROM $4::text',[projectId,kind,room_id,message_id]);
 return {link:r?{id:r.id,revision:Number(r.revision),...state(r)}:null}
}
export async function listMessengerLinks(c,actor,projectId,kind,{limit,after,internalScan=false,includeAfter=false}){
 if(after!==null&&!uuid(after))throw bad();
 const {rows}=await c.query("SELECT l.* FROM dice_projects.messenger_links l JOIN public.members m ON m.room_id=l.room_id AND m.user_id=$2 JOIN public.member_epochs e ON e.room_id=m.room_id AND e.user_id=m.user_id WHERE l.project_id=$1 AND l.kind=$3 AND l.active AND ($4::uuid IS NULL OR l.id>$4 OR ($5::boolean AND l.id=$4)) AND NOT EXISTS(SELECT 1 FROM public.group_policies g WHERE g.room_id=l.room_id AND g.restrict_sharing=1) AND (l.kind='room' OR (NOT EXISTS(SELECT 1 FROM public.message_recalls x WHERE x.message_id=l.message_id) AND NOT EXISTS(SELECT 1 FROM public.message_visibility x WHERE x.message_id=l.message_id AND x.user_id=$2))) ORDER BY l.id LIMIT $6",[projectId,actor,kind,after,includeAfter,limit+1]);
 const items=[];
 for(const l of rows){
  try{
   const metadata=await native(c,actor,l);
   items.push({module:'messenger',object_id:l.kind==='room'?l.room_id:l.message_id,project_id:projectId,link_id:l.id,kind:l.kind,room_id:l.room_id,message_id:l.message_id,revision:Number(l.revision),source_revision:state(l).source_revision,...metadata,...(l.kind==='message'?{source_changed:metadata.current_revision!==Number(l.source_revision)}:{})})
  }catch(e){if(!unavailable(e))throw e}
 }
 // Native ACL filtering in SQL precedes pagination; unexpected denial during
 // final native check is reported as bounded rather than claiming complete.
 const more=items.length>limit,limited=rows.length!==items.length;
 return {items:items.slice(0,limit),next_cursor:more?items[limit-1].link_id:null,...(limited?{limited:true}:{}),...(internalScan?{scan_cursor:rows.length>limit?rows[limit-1]?.id:null,scan_more:rows.length>limit}:{})}
}
