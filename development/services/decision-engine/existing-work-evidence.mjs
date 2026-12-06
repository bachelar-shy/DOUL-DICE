// Deterministic, bounded retrieval evidence, not an identity or risk classifier.
export const EXISTING_WORK_RULESET='doul.existing-work-retrieval.v1';
const stop=new Set(['the','and','for','with','from','this','that','are','was','please','review','check','fixture','검토','확인','관련','요청','대한','및','các','của','và','cho','với','kiểm','tra']);
function tokens(value){return new Set((String(value).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}-]*/gu)??[]).filter(x=>x.length>=2&&!stop.has(x)))}
export function rankExistingWork(text,tasks,{limit=10}={}){
 if(typeof text!=='string'||text.length>20000||!Array.isArray(tasks)||tasks.length>500||!Number.isSafeInteger(limit)||limit<1||limit>20)throw TypeError('Invalid bounded work evidence');
 const source=tokens(text),out=[];
 for(const t of tasks){
  const title=tokens(t.title),overlap=[...title].filter(x=>source.has(x));
  // At least two distinct words required; a project code alone is insufficient.
  if(overlap.length<2)continue;
  const coverage=Math.round(100*overlap.length/title.size);
  if(coverage<50)continue;
  out.push({task_id:t.task_id,revision:t.revision,matched_term_count:overlap.length,title_token_coverage:coverage,identity_confirmed:false})
 }
 return out.sort((a,b)=>b.title_token_coverage-a.title_token_coverage||b.matched_term_count-a.matched_term_count||a.task_id.localeCompare(b.task_id)).slice(0,limit)
}
export function deadlineEvidence(task,asOf){
 if(typeof asOf!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(asOf)||!Number.isFinite(Date.parse(asOf)))throw TypeError('Explicit UTC observation time required');
 if(!['active','hold'].includes(task.status))return null;
 const due=Date.parse(task.due_at);
 if(!Number.isFinite(due))throw TypeError('Invalid task due time');
 if(due>=Date.parse(asOf))return null;
 return {kind:'outstanding_deadline_review',task_id:task.task_id,revision:task.revision,task_status:task.status,due_at:new Date(due).toISOString(),as_of:new Date(asOf).toISOString(),confirmed_risk:false}
}
