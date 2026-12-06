// Native repositories own source ACL. This coordinator is never an alternate
// content store or a privileged search across private data.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {taskSources} from '../tasks/native-view.mjs';
import {assertProjectAccess,createProjectRegistry} from './registry.mjs';
import {projectLinksReady,changeMessengerLink,listMessengerLinks,getMessengerLink} from './relations.mjs';
const sections=['tasks','rooms','messages','calendar','mail','meetings'];
const fail=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const bad=()=>fail(400,'Invalid project query');
const empty=()=>({available:false,items:[],next_cursor:null});
function pageQuery(query){
 const raw=query.get('limit')??'20',limit=Number(raw);if(!/^\d+$/.test(raw)||!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();
 const after=Object.fromEntries(sections.map(s=>[s,query.get(s+'_after')||null]));
 if(Object.values(after).some(v=>v!==null&&v.length>512)||['tasks','rooms','messages'].some(s=>after[s]!==null&&!uuid(after[s])))throw bad();
 return {limit,after}
}
async function taskPage(c,actor,projectId,{limit,after}){
 // Existing Task ownership/requester/project-summary rules; never infer access
 // from an admin role. Exclude source-restricted items, even their titles.
 const {rows}=await c.query("SELECT i.id,i.title,i.status,i.due_at,i.revision,i.owner_id,a.requester_id FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id WHERE cat.project_id=$1 AND i.deleted_at IS NULL AND (i.owner_id=$2 OR a.requester_id=$2 OR i.visibility='project') AND ($3::uuid IS NULL OR i.id>$3) ORDER BY i.id LIMIT 501",[projectId,actor,after]);
 const items=[];
 for(const r of rows.slice(0,500)){
  if((await taskSources(c,r.id,actor)).restricted)continue;
  items.push({module:'tasks',object_id:r.id,project_id:projectId,revision:Number(r.revision),title:r.title,status:r.status,due:r.due_at.toISOString(),summary_only:r.owner_id!==actor&&r.requester_id!==actor});
  if(items.length>limit)break
 }
 const more=items.length>limit,limited=!more&&rows.length>500;
 return {items:items.slice(0,limit),next_cursor:more?items[limit-1].object_id:null,...(limited?{limited:true}:{})}
}
function validResult(result,module,projectId,limit){
 if(!result||!Array.isArray(result.items)||result.items.length>limit||!(result.next_cursor===null||typeof result.next_cursor==='string'&&result.next_cursor.length>0&&result.next_cursor.length<=512)||result.items.some(i=>!i||i.project_id!==projectId||typeof i.object_id!=='string'||i.module!==module||!Number.isSafeInteger(i.revision)||i.revision<0))throw Error('Invalid project adapter result');
 return {available:true,items:result.items,next_cursor:result.next_cursor,...(result.limited===true?{limited:true}:{})}
}
export function createProjectService(pool,{registry=createProjectRegistry(pool),messengerLinks=false,adapters={}}={}){
 if(Object.keys(adapters).some(k=>!['calendar','mail','meetings'].includes(k)||typeof adapters[k]?.list!=='function'))throw TypeError('Invalid project adapter');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 return Object.freeze({
  ...registry,
  async overview(actor,projectId,query=new URLSearchParams()){
   if(!uuid(projectId))throw bad();projectId=projectId.toLowerCase();const {limit,after}=pageQuery(query);
   return tx(async c=>{
    const p=await assertProjectAccess(c,projectId,actor),result={};
    const links=messengerLinks===true&&await projectLinksReady(c);
    for(const name of sections){
     const args={limit,after:after[name]};
     if(name==='tasks')result[name]=validResult(await taskPage(c,actor,projectId,args),'tasks',projectId,limit);
     else if(name==='rooms'||name==='messages')result[name]=links?validResult(await listMessengerLinks(c,actor,projectId,name==='rooms'?'room':'message',args),'messenger',projectId,limit):empty();
     else result[name]=adapters[name]?validResult(await adapters[name].list(c,actor,projectId,args),name,projectId,limit):empty()
    }
    return {contract_version:1,project:{id:p.id,code:p.code,name:p.name,archived_at:p.archived_at,revision:Number(p.revision),role:p.role},sections:result}
   })
  },
  async getMessengerLink(actor,projectId,query){
   if(!uuid(projectId))throw bad();if(!messengerLinks)throw fail(503,'Project links unavailable');
   return tx(c=>getMessengerLink(c,actor,projectId.toLowerCase(),{kind:query.get('kind'),room_id:query.get('room_id'),message_id:query.get('message_id')}))
  },
  async messengerLink(actor,projectId,data){
   if(!uuid(projectId))throw bad();if(!messengerLinks)throw fail(503,'Project links unavailable');
   return tx(c=>changeMessengerLink(c,actor,projectId.toLowerCase(),data))
  }
 })
}
