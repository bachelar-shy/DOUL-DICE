// Host must authenticate and authorize the DICE session first; no production mount here.
const bad=()=>Object.assign(Error('Invalid project decision request'),{status:400});
const execCtxParams=['decision_revision','project_id','kind','object_id','revision','purpose'];
function parsePositiveInt(v){
 if(typeof v!=='string'||!/^[1-9]\d*$/.test(v))throw bad();
 const n=Number(v);if(!Number.isSafeInteger(n))throw bad();return n;
}
export async function projectDecisionRoute(service,{actor,method,url,body,idempotencyKey},{nativeTasks=null,provider=null,enableExecutionContext=false}={}){
 if(method==='POST'&&url.pathname==='/api/phase2/v1/project-decisions')return service.propose(actor,await body(),idempotencyKey);
 const execCtx=url.pathname.match(/^\/api\/phase2\/v1\/project-decisions\/([^/]+)\/internal-execution-context$/);
 if(execCtx&&method==='GET'&&enableExecutionContext===true){
  const q=url.searchParams;
  if([...q.keys()].length!==execCtxParams.length||!execCtxParams.every(k=>q.getAll(k).length===1))throw bad();
  const decisionRevision=parsePositiveInt(q.get('decision_revision')),revision=parsePositiveInt(q.get('revision')),projectId=q.get('project_id');
  return service.getInternalExecutionContext(actor,execCtx[1],decisionRevision,projectId,{project_id:projectId,kind:q.get('kind'),object_id:q.get('object_id'),revision,purpose:q.get('purpose')});
 }
 const task=url.pathname.match(/^\/api\/phase2\/v1\/project-work-advisories\/([^/]+)\/confirmed-task$/);
 if(task&&method==='POST')return service.createConfirmedTask(actor,task[1],await body(),idempotencyKey,nativeTasks);
 const handoff=url.pathname.match(/^\/api\/phase2\/v1\/project-task-handoffs\/([^/]+)$/);
 if(handoff&&method==='GET')return service.getTaskHandoff(actor,handoff[1]);
 const assess=url.pathname.match(/^\/api\/phase2\/v1\/project-decisions\/([^/]+)\/assess$/);
 if(assess&&method==='POST'){if(!provider)throw Object.assign(Error('Approved provider unavailable'),{status:503});const d=await body();if(d.confirmProvider!==true)throw Object.assign(Error('Explicit assessment confirmation required'),{status:400});return provider.propose({actor,decisionId:assess[1],decisionRevision:d.decisionRevision,projectId:d.projectId,language:d.language,now:new Date().toISOString(),taskRefs:d.taskRefs??[],operationId:idempotencyKey})}
 const obligations=url.pathname.match(/^\/api\/phase2\/v1\/project-work-advisories\/([^/]+)\/obligations$/);
 if(obligations){if(method==='GET')return service.getObligationReviews(actor,obligations[1]);if(method==='POST')return service.saveObligationReview(actor,obligations[1],await body(),idempotencyKey)}
 const advisory=url.pathname.match(/^\/api\/phase2\/v1\/project-work-advisories\/([^/]+)(?:\/(risk-review))?$/);
 if(advisory&&method==='GET')return advisory[2]?service.getRiskReview(actor,advisory[1],{asOf:new Date().toISOString()}):service.getWorkAdvisory(actor,advisory[1]);
 const m=url.pathname.match(/^\/api\/phase2\/v1\/project-decisions\/([^/]+)(?:\/(review))?$/);
 if(m&&method==='GET'&&!m[2])return service.get(actor,m[1]);
 if(m&&method==='POST'&&m[2])return service.review(actor,m[1],await body(),idempotencyKey);
 throw Object.assign(Error('Not found'),{status:404})
}
