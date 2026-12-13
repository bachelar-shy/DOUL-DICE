// Authenticated adapter for the new native repository, not the legacy preview.
// The caller must supply the DICE session actor and recheck session after work.
export async function nativeTasksRoute(tasks,{actor,method,url,body}){
 const path=url.pathname;
 if(method==='GET'&&path==='/api/tasks/access'){
  await tasks.catalog(actor);return {available:true,native:true}
 }
 if(method==='GET'&&path==='/api/tasks/view')return tasks.view(actor,url.searchParams);
 if(method==='POST'&&path==='/api/tasks/personal-order')return tasks.savePersonalOrder(actor,await body());
 // Custom ordering is a read. Keep the preference out of request URLs.
 if(method==='POST'&&path==='/api/tasks/view'){
  const data=await body();
  if(url.searchParams.get('scope')!=='all'||url.searchParams.get('sort')!=='custom'||!Array.isArray(data?.order)||Object.keys(data).length!==1)throw Object.assign(Error('Invalid task order'),{status:400});
  return tasks.view(actor,url.searchParams,data.order);
 }
 if(method==='GET'&&path==='/api/tasks/replies'){const d=await tasks.detail(actor,url.searchParams.get('id'));return {rows:d.comments}}
 if(method==='GET'&&path==='/api/admin/tasks/ai')return tasks.aiUsage(actor);
 if(method==='GET'&&path==='/api/admin/tasks/projects')return tasks.adminProjects(actor);
 if(method==='GET'&&path==='/api/tasks/catalog')return tasks.catalog(actor);
 if(method==='GET'&&path==='/api/tasks/items')return tasks.list(actor);
 if(method==='GET'&&path==='/api/tasks/detail')return tasks.detail(actor,url.searchParams.get('id'));
 if(method==='POST'&&path==='/api/tasks/recurrence-preview')return tasks.previewRecurrence(actor,await body());
 if(method==='POST'&&path==='/api/tasks/analyze')return tasks.analyzeDraft(actor,await body());
 if(method==='POST'&&path==='/api/tasks/action'){
  const d=await body();
  if(!d||typeof d.action!=='string'||!d.data||typeof d.data!=='object'||Array.isArray(d.data))throw Object.assign(Error('Invalid task request'),{status:400});
  return tasks.command(actor,d.action,d.data,d.sources);
 }
 if(method==='POST'&&path==='/api/admin/tasks/categories'){const d=await body();return d?.id?tasks.updateCategory(actor,d):tasks.createCategory(actor,d)}
 if(method==='POST'&&path==='/api/admin/tasks/projects'){const d=await body();return d?.id?tasks.updateProject(actor,d):tasks.createProject(actor,d)}
 if(method==='POST'&&path==='/api/admin/tasks/membership-role')return tasks.setProjectMemberRole(actor,await body());
 if(method==='POST'&&path==='/api/admin/tasks/membership')return tasks.setProjectMembership(actor,await body());
 throw Object.assign(Error('Not found'),{status:404});
}
