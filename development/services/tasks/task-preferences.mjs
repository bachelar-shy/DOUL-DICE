import {randomBytes,createHash} from 'node:crypto';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid task request');
const id=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw bad();return v};
const text=(v,max,min=1)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max||v.includes('\0'))throw bad();return v.trim()};
const choose=(v,a)=>{if(!a.includes(v))throw bad();return v};
const hash=s=>createHash('sha256').update(s).digest('hex');
export const preferenceOperations=new Set(['template_save','template_remove','filter_save','filter_remove','favorite_project']);
export async function loadTaskPreferences(c,actor,categoryIds){
 const templates=await c.query('SELECT id,name,title,kind AS task_type,category_id AS category FROM dice_tasks.templates WHERE owner_id=$1 AND category_id=ANY($2::uuid[]) ORDER BY name,id',[actor,categoryIds]);
 const filters=await c.query('SELECT id,name,mode,kind,sort,compact,query FROM dice_tasks.saved_filters WHERE owner_id=$1 ORDER BY name,id',[actor]);
 const favorites=await c.query('SELECT category_id FROM dice_tasks.favorites WHERE owner_id=$1 AND category_id=ANY($2::uuid[])',[actor,categoryIds]);
 return {task_templates:templates.rows,saved_filters:filters.rows,favorite_projects:favorites.rows.map(r=>r.category_id)};
}
export async function mutatePreference(c,actor,operation,d,{item,category,bump}){
 if(operation==='template_save'){
  const row=await item(c,id(d.task_id),actor);if(row.owner_id!==actor||row.assignment||row.requesterCheck)throw fail(403,'Task access unavailable');
  if((await c.query('SELECT 1 FROM dice_tasks.message_links WHERE item_id=$1',[row.id])).rowCount)throw fail(403,'Message-linked tasks cannot be templates');
  await category(c,row.category_id,actor,{write:true});
  await c.query('INSERT INTO dice_tasks.templates(owner_id,category_id,name,title,kind) VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner_id,name) DO UPDATE SET category_id=excluded.category_id,title=excluded.title,kind=excluded.kind',[actor,row.category_id,text(d.name,60),row.title,row.kind]);
 }else if(operation==='filter_save'){
  if(typeof d.compact!=='boolean')throw bad();
  await c.query('INSERT INTO dice_tasks.saved_filters(owner_id,name,mode,kind,sort,compact,query) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(owner_id,name) DO UPDATE SET mode=excluded.mode,kind=excluded.kind,sort=excluded.sort,compact=excluded.compact,query=excluded.query',[actor,text(d.name,60),choose(d.mode,['all','today','upcoming','calendar']),choose(d.kind,['all','action','followup']),choose(d.sort,['due','urgency','priority','title']),d.compact,text(d.query??'',100,0)]);
 }else if(operation==='favorite_project'){
  const cat=await category(c,id(d.id),actor);if(!cat.project_id||typeof d.favorite!=='boolean')throw bad();
  if(d.favorite)await c.query('INSERT INTO dice_tasks.favorites VALUES($1,$2) ON CONFLICT DO NOTHING',[actor,cat.id]);else await c.query('DELETE FROM dice_tasks.favorites WHERE owner_id=$1 AND category_id=$2',[actor,cat.id]);
 }else if(operation==='template_remove'||operation==='filter_remove'){
  const table=operation==='template_remove'?'templates':'saved_filters';
  if(!(await c.query('DELETE FROM dice_tasks.'+table+' WHERE owner_id=$1 AND id=$2',[actor,id(d.id)])).rowCount)throw fail(404,'Task not found');
 }else throw bad();
 await bump(c,[actor]);return {saved:true}
}
export async function prepareDelete(c,row,actor){
 if(row.assignment)throw fail(409,'Assigned tasks require cancellation policy');
 const token=randomBytes(32).toString('hex');
 await c.query("INSERT INTO dice_tasks.delete_confirmations VALUES($1,$2,$3,$4,clock_timestamp()+interval '5 minutes') ON CONFLICT(item_id) DO UPDATE SET actor_id=excluded.actor_id,item_revision=excluded.item_revision,nonce_hash=excluded.nonce_hash,expires_at=excluded.expires_at",[row.id,actor,row.revision,hash(token)]);
 return {delete_confirmation:token}
}
export async function consumeDelete(c,row,actor,d){
 if(row.assignment)throw fail(409,'Assigned tasks require cancellation policy');
 const note=text(d.note,500);
 if(typeof d.confirmation!=='string'||!/^[0-9a-f]{64}$/.test(d.confirmation))throw bad();
 const result=await c.query('DELETE FROM dice_tasks.delete_confirmations WHERE item_id=$1 AND actor_id=$2 AND item_revision=$3 AND nonce_hash=$4 AND expires_at>clock_timestamp() RETURNING item_id',[row.id,actor,row.revision,hash(d.confirmation)]);
 if(!result.rowCount)throw fail(409,'Deletion confirmation expired or changed');
 return note
}
