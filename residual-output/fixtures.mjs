export const actor='qa-owner',zone='Asia/Ho_Chi_Minh',calendarId='qa-calendar',clock='2026-12-08T02:30:00Z';
export const events=[['E1','08:30','12:00'],['E2','09:00','11:00']].map(([id,a,b])=>({
 id,title:id+' 일정 검증용 긴 제목',calendarId,kind:'event',organizerId:actor,revision:1,state:'confirmed',canEdit:false,attendees:[],
 time:{allDay:false,zone,startsAt:'2026-12-08T'+a+':00+07:00',endsAt:'2026-12-08T'+b+':00+07:00'}
}));
export const people=Array.from({length:20},(_,i)=>({id:'qa-'+String(i+1).padStart(2,'0'),name:i===8?'김하늘':'R'+String(i+1).padStart(2,'0'),role:i===19?'org_admin':'member',enabled:i!==18,status:i===18?'suspended':'active',department_id:'root',credential_state:'ready',can_reset_password:i!==19}));
export const departments=[{id:'root',name:'Organization',parent_id:null},{id:'design',name:'Design Team',parent_id:'root'}];
export function admin(restricted=false,extended=false){
 const calls=[],denied=[];
 const capabilities=restricted?['directory']:['directory','accounts','roles','org','bulk_department','messenger_policy','role_admin','invitations'];
 if(extended)capabilities.push('org_extension','org_group_policy');
 const replies={
 '/api/info':{mode:'pilot'},'/api/me':{role:restricted?'it_admin':'super_admin',capabilities},'/api/me/profile':{profile:{id:actor,name:'QA'}},
 '/api/admin/employees':{employees:people.map(p=>restricted?{...p,can_reset_password:false}:p)},'/api/admin/departments':{departments},
 '/api/admin/org-catalog':{available:true,groups:[{id:'policy',name:'Policy QA',user_ids:['qa-08'],effective_user_ids:['qa-08'],department_ids:['design'],group_limit:5,revision:1},{id:'empty',name:'Empty QA',user_ids:[],effective_user_ids:[],department_ids:[],group_limit:null,revision:1}]},
 '/api/admin/invitations':{available:true,invitations:[]},
 '/api/admin/custom-roles':{people,departments,parents:[],super_admin:true,permissions:['directory.read','delegate'],roles:[{id:'qa-view',name:'Viewer',permissions:['directory.read'],scope_roots:['root'],member_ids:['qa-08'],valid:true,manageable:true}]},
 '/api/admin/messenger-policy':{available:true,policy:{revision:3,edit_allowed:true,recall_allowed:true,edit_seconds:86400,recall_seconds:86400,group_limit:25}}
 };
 return {calls,denied,capabilities,read(path,method='GET'){
  calls.push([method,path]);if(method!=='GET'||!Object.hasOwn(replies,path)){denied.push([method,path]);throw Error(method+' '+path)}
  return structuredClone(replies[path])
 }}
}
export function calendar(items=events){
 const calls=[],denied=[];
 return {calls,denied,read({method,url}){
  const p=url.pathname.replace(/^\/api\/phase2\/v1/,'');calls.push([method,p,url.search]);
  if(method==='GET'){
   if(p==='/calendar/view-preferences')return {zone,defaultView:'week',options:{weekStart:1,weekNumbers:true,workingHours:{enabled:false}}};
   if(p==='/calendars')return {calendars:[{id:calendarId,kind:'personal',ownerId:actor,name:'검증',zone,permission:'edit'}]};
   if(p==='/calendar/events'){
    const q=url.searchParams,a=q.get('startDate'),b=q.get('endDateExclusive');
    if(q.get('zone')===zone&&q.get('calendarId')===calendarId)return {events:structuredClone(items.filter(({time:t})=>t.allDay?t.startDate<b&&t.endDateExclusive>a:t.startsAt.slice(0,10)<b&&t.endsAt.slice(0,10)>=a))};
   }
   if(p==='/calendar/resources')return {resources:[{id:'r1',name:'QA Room',kind:'room',capacity:8}]};
   if(p==='/calendar/resources/r1/busy')return {busy:[events[1].time]};
   if(p==='/calendar/availability')return {calendars:[{calendarId,state:'known',busy:[]}]};
   const e=items.find(e=>p==='/calendar/events/'+e.id);if(e)return structuredClone(e)
  }
  denied.push([method,p]);throw Error(method+' '+p)
 }}
}
