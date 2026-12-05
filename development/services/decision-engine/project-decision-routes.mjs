// Host must authenticate and authorize the DICE session first; no production mount here.
export async function projectDecisionRoute(service,{actor,method,url,body,idempotencyKey}){
 if(method==='POST'&&url.pathname==='/api/phase2/v1/project-decisions')return service.propose(actor,await body(),idempotencyKey);
 const m=url.pathname.match(/^\/api\/phase2\/v1\/project-decisions\/([^/]+)(?:\/(review))?$/);
 if(m&&method==='GET'&&!m[2])return service.get(actor,m[1]);
 if(m&&method==='POST'&&m[2])return service.review(actor,m[1],await body(),idempotencyKey);
 throw Object.assign(Error('Not found'),{status:404})
}
