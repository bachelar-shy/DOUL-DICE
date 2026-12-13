import {filterViewRows,parseViewQuery} from './view-query.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const unavailable=()=>fail(409,'Task order changed. Refresh and try again.');
const isView=value=>value==='list'||value==='board';

export async function loadPersonalOrder(c,actor,presentation){
 if(!isView(presentation))throw fail(400,'Invalid task order');
 const {rows:[schema]}=await c.query("SELECT to_regclass('dice_tasks.personal_order') IS NOT NULL AS available");
 if(!schema?.available)return null;
 const {rows:[saved]}=await c.query('SELECT revision,task_ids FROM dice_tasks.personal_order WHERE owner_id=$1 AND presentation=$2',[actor,presentation]);
 return {revision:saved?.revision??0,order:saved?.task_ids??[]};
}

export async function savePersonalOrder(c,actor,data,{now,loadRows,authorize}){
 if(!data||Object.keys(data).length!==5||!isView(data.presentation)||!Number.isSafeInteger(data.revision)||data.revision<0||
    typeof data.after!=='boolean'||data.id===data.target)throw fail(400,'Invalid task order');
 const query=new URLSearchParams({scope:'all',sort:'custom'});
 parseViewQuery(query,[data.id,data.target]);
 const saved=await loadPersonalOrder(c,actor,data.presentation);
 if(!saved)throw fail(503,'Task order unavailable');
 if(saved.revision!==data.revision)throw unavailable();
 const rows=await loadRows();
 const {custom_order:order}=await filterViewRows(rows,{filter:parseViewQuery(query,saved.order),actor,now,authorize,scope:'active',size:100,pageNum:1});
 if(!order)throw unavailable();
 const byId=new Map(rows.map(row=>[row.id,row]));
 const boardColumn=row=>row.status==='active'&&+new Date(row.due_at)<+now?'overdue':row.status;
 const from=order.indexOf(data.id),to=order.indexOf(data.target);
 if(from<0||to<0)throw unavailable();
 const column=boardColumn(byId.get(data.id));
 const slots=[];
 for(let index=Math.min(from,to);index<=Math.max(from,to);index++){
  const row=byId.get(order[index]);
  if(row.owner_id!==actor||row.deleted_at||row.project_archived_at||!row.revision||!['active','hold'].includes(row.status)||
     !row.tracked_assignment_id&&['cancelled','declined'].includes(row.assignment_state)||
     data.presentation==='board'&&boardColumn(row)!==column)continue;
  if(row.has_source&&(await authorize(row.id)).restricted)continue;
  slots.push(index);
 }
 if(!slots.includes(from)||!slots.includes(to))throw unavailable();
 const moved=slots.map(index=>order[index]).filter(id=>id!==data.id);
 moved.splice(moved.indexOf(data.target)+(data.after?1:0),0,data.id);
 if(slots.every((index,i)=>order[index]===moved[i]))return {revision:saved.revision};
 slots.forEach((index,i)=>{order[index]=moved[i]});
 const {rows:[written]}=await c.query(`INSERT INTO dice_tasks.personal_order(owner_id,presentation,revision,task_ids)
 VALUES($1,$2,1,$3) ON CONFLICT(owner_id,presentation) DO UPDATE
 SET revision=dice_tasks.personal_order.revision+1,task_ids=excluded.task_ids
 WHERE dice_tasks.personal_order.revision=$4 RETURNING revision`,[actor,data.presentation,order,saved.revision]);
 if(!written)throw unavailable();
 return written;
}
