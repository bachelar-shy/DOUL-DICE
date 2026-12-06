// Session actor is supplied by the established server, never the JSON body.
export async function documentRoute(repo,{actor,method,url,body}){
 if(url.pathname==='/api/documents'){
  if(method==='GET'){
   const raw=url.searchParams.get('limit')??'20';
   if(!/^\d+$/.test(raw))throw Object.assign(Error('Invalid document query'),{status:400});
   return repo.list(actor,{limit:Number(raw),after:url.searchParams.get('after')})
  }
  if(method==='POST')return repo.create(actor,await body())
 }
 const m=url.pathname.match(/^\/api\/documents\/([^/]+)(?:\/versions(?:\/(\d+))?)?$/);
 if(m){
  if(method==='POST'&&url.pathname.endsWith('/versions'))return repo.addVersion(actor,m[1],await body());
  if(method==='GET'&&m[2])return repo.readVersion(actor,m[1],Number(m[2]));
  if(method==='GET'&&url.pathname==='/api/documents/'+m[1])return repo.detail(actor,m[1])
 }
 throw Object.assign(Error('Not found'),{status:404})
}
