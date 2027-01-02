// Operational facts about a committed mutation, not semantic assertions.
// Whitelisted fields only; never serialize an account, session, raw request,
// AI prompt, provider response or arbitrary DB row into the event stream.
export const HISTORY_FORMAT=1;
const itemFields=['category_id','owner_id','created_by','title','description','kind','visibility','counterparty','status','priority','planned_on','due_at','completed_at','deleted_at','delete_reason'];
const assignmentFields=['id','requester_id','assignee_id','state','previous_state','requested_due','committed_due','proposed_due','proposal_note','revision'];
function normalize(key,value){
 if(value==null)return null;
 if(key==='planned_on')return value instanceof Date?value.toISOString().slice(0,10):String(value).slice(0,10);
 if(value instanceof Date)return value.toISOString();
 if(typeof value==='bigint')return value.toString();
 if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')return value;
 throw Error('Invalid operational history field');
}
function select(row,keys){return Object.fromEntries(keys.map(k=>[k,normalize(k,row[k])]))}
function changes(before,after,keys){
 const old=select(before,keys),next=select(after,keys);
 return Object.fromEntries(keys.filter(k=>old[k]!==next[k]).map(k=>[k,{before:old[k],after:next[k]}]));
}
export function taskHistory({before=null,after,assignmentBefore=null,assignmentAfter=undefined}={}){
 if(!after||!after.id||before&&before.id!==after.id)throw Error('Operational identity mismatch');
 const revision=Number(after.revision);
 if(!Number.isSafeInteger(revision)||revision<1||(before?revision!==Number(before.revision)+1:revision!==1))throw Error('Operational revision mismatch');
 const payload={history_version:HISTORY_FORMAT,operation_at:normalize('updated_at',after.updated_at),...(before?{changes:changes(before,after,itemFields)}:{initial:select(after,itemFields)})};
 if(assignmentAfter!==undefined&&assignmentAfter!==null){
  if(assignmentBefore&&assignmentBefore.id!==assignmentAfter.id)throw Error('Assignment identity mismatch');
  payload.assignment=assignmentBefore?{changes:changes(assignmentBefore,assignmentAfter,assignmentFields)}:{initial:select(assignmentAfter,assignmentFields)};
 }
 return payload
}
