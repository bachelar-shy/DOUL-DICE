const missing=()=>Object.assign(Error('Not found'),{status:404});
export async function projectRoute(projects,{actor,method,url,body}){
 const path=url.pathname;
 if(method==='GET'&&path==='/api/projects')return projects.list(actor);
 if(path==='/api/projects/registration'){
  if(method==='GET')return projects.registration(actor,url.searchParams.get('offset'));
  if(method==='POST')return projects.requestRegistration(actor,await body())
 }
 if(path==='/api/admin/projects/registration-requests'){
  if(method==='GET')return projects.adminRegistrationRequests(actor,url.searchParams.get('offset'));
  if(method==='POST')return projects.reviewRegistration(actor,await body())
 }

 const match=path.match(/^\/api\/projects\/([^/]+)\/(overview|messenger-link)$/);
 if(match&&method==='GET'&&match[2]==='overview')return projects.overview(actor,match[1],url.searchParams);
 if(match&&method==='GET'&&match[2]==='messenger-link')return projects.getMessengerLink(actor,match[1],url.searchParams);
 if(match&&method==='POST'&&match[2]==='messenger-link')return projects.messengerLink(actor,match[1],await body());
 if(path==='/api/admin/projects'){
  if(method==='GET')return projects.adminProjects(actor);
  if(method==='POST'){const data=await body();return data?.id?projects.updateProject(actor,data):projects.createProject(actor,data)}
 }
 if(method==='POST'&&path==='/api/admin/projects/membership')return projects.setProjectMembership(actor,await body());
 if(method==='POST'&&path==='/api/admin/projects/membership-role')return projects.setProjectMemberRole(actor,await body());
 throw missing()
}
