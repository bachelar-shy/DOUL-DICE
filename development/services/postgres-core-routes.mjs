// A deliberately exclusive core fixture API. Unmigrated routes fail closed rather
// than reading or writing a conflicting SQLite projection.
const fail=(status,message)=>Object.assign(Error(message),{status});
export function createCoreRoutes(core,{adminEnabled=false,sessionAdmin=false}={}){
 const waiting=new Map();let count=0;
 async function wait(actor,params,res){
  const raw=params.get('after'),epoch=params.get('epoch');
  if(raw!==null&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))))throw fail(400,'Invalid update cursor');
  let version=core.notificationVersion(),current=await core.update(actor);
  if(raw===null||epoch!==current.epoch||Number(raw)!==current.revision)return current;
  if(count>=256||(waiting.get(actor)||0)>=32)throw fail(429,'Too many update connections');
  count++;waiting.set(actor,(waiting.get(actor)||0)+1);
  try{
   const end=Date.now()+10000;
   while(!res.destroyed&&Date.now()<end){
    await core.waitForChange(version,end-Date.now());if(res.destroyed)break;version=core.notificationVersion();await core.authorize(actor);current=await core.update(actor);
    if(current.epoch!==epoch||current.revision!==Number(raw))break;
   }
   return current;
  }finally{count--;const n=(waiting.get(actor)||1)-1;if(n)waiting.set(actor,n);else waiting.delete(actor)}
 }
 return async ({req,res,url,actor,method,body,json,identity})=>{
  await core.authorize(actor);
  const auth=async()=>{if(identity.user(req)!==actor)throw fail(401,'Login required');await core.authorize(actor)};
  if(adminEnabled&&url.pathname.startsWith('/api/admin/')){
   const action=url.pathname.slice('/api/admin/'.length);
   if(action==='invitations'&&!sessionAdmin)throw fail(501,'Invitation registration unavailable');
   if(sessionAdmin&&action==='employees'){
    const inventory=()=>identity.lifecycleInventory(req,actor);
    if(method==='GET'){json(res,200,await core.domainAdmin.employeeInventory(actor,inventory));return}
    if(method==='POST'){
     const data=await body(req);
     if(['create','create-batch','enabled','password'].includes(data?.action)){
      const result=await core.domainAdmin.lifecycle(actor,data,{
       check:()=>{if(identity.user(req)!==actor)throw fail(401,'Login required')},
       stage:(entries,op)=>identity.stageRegistration(req,actor,entries,op),
       activate:(ids,op)=>identity.activateRegistration(req,actor,ids,op),
       reset:(target,password)=>identity.resetEmployeePassword(req,actor,target,password),
       access:(id,enabled)=>identity.setEmployeeAccess(req,actor,id,enabled)
      });
      json(res,200,result);return
     }
     json(res,200,await core.domainAdmin.modify(actor,action,data,()=>{if(identity.user(req)!==actor)throw fail(401,'Login required')}));return
    }
   }
   if(sessionAdmin&&action==='sessions'){
    if(method==='GET'){
     json(res,200,await core.domainAdmin.sessions(actor,url.searchParams.get('user_id'),target=>identity.sessionInventory(req,actor,target)));return
    }
    if(method==='POST'){
     json(res,200,await core.domainAdmin.revokeSessions(actor,await body(req),(target,handle)=>identity.revokeSessions(req,actor,target,handle)));return
    }
   }
   if(method==='GET'){
    const result=await core.domainAdmin.get(actor,action,url.searchParams);
    if(sessionAdmin&&action==='system')result.active_sessions=await core.domainAdmin.activeSessionCount(actor,()=>identity.lifecycleInventory(req,actor));
    if(sessionAdmin&&action==='audit')result.logs=[...result.logs,...identity.sessionAudit(req,actor)]
      .sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.seq-a.seq).slice(0,200);
    json(res,200,result);return
   }
   if(method==='POST'){json(res,200,await core.domainAdmin.modify(actor,action,await body(req),()=>{if(identity.user(req)!==actor)throw fail(401,'Login required')}));return}
  }
  if(url.pathname==='/api/me'&&method==='GET'){json(res,200,adminEnabled?await core.domainAdmin.me(actor,sessionAdmin):await core.me(actor));return}
  if(url.pathname==='/api/directory'&&method==='GET'){json(res,200,await core.directory(actor));return}
  if(url.pathname==='/api/me/profile'){
   if(method==='GET'){json(res,200,{profile:await core.profile(actor)});return}
   if(method==='POST'){json(res,200,{profile:await core.saveProfile(actor,await body(req,1400000))});return}
  }
  if(url.pathname==='/api/me/starred-contacts'&&method==='POST'){json(res,200,await core.star(actor,await body(req)));return}
  const avatar=url.pathname.match(/^\/api\/people\/([a-z][a-z0-9_-]{2,39})\/avatar$/);
  if(avatar&&method==='GET'){const a=await core.avatar(actor,avatar[1]);res.writeHead(200,{'Content-Type':a.mime,'Content-Length':a.content.length,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});res.end(a.content);return}
  if(url.pathname==='/api/labels'){
   if(method==='GET'){json(res,200,{labels:await core.labels(actor)});return}
   if(method==='POST'){json(res,200,await core.label(actor,await body(req)));return}
  }
  if(url.pathname==='/api/activity'&&method==='POST'){json(res,200,await core.heartbeat(actor,await body(req)));return}
  if(url.pathname==='/api/inbox'){
   if(method==='GET'){json(res,200,await core.inbox(actor));return}
   if(method==='POST'){json(res,200,await core.inboxRead(actor,await body(req)));return}
  }
  const scheduled=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(scheduled|activity)$/);
  if(scheduled){
   const [,r,k]=scheduled;
   if(k==='activity'&&method==='GET'){json(res,200,await core.activity(r,actor));return}
   if(k==='scheduled'&&method==='GET'){json(res,200,{scheduled:await core.scheduled(r,actor)});return}
   if(k==='scheduled'&&method==='POST'){const data=await body(req);json(res,data.action==='create'?201:200,await core.modifySchedule(r,actor,data));return}
  }
  if(url.pathname==='/api/important'&&method==='GET'){json(res,200,await core.important(actor));return}
  if(url.pathname==='/api/translation/status'&&method==='GET'){json(res,200,core.translationStatus());return}
  if(url.pathname==='/api/translation/draft'&&method==='POST'){json(res,200,await core.translateDraft(actor,await body(req),auth));return}
  const trans=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/([a-f0-9-]+)\/translation$/);
  if(trans&&method==='POST'){json(res,200,await core.translateMessage(trans[1],actor,trans[2],await body(req),auth));return}

  if(url.pathname==='/api/rooms'&&method==='GET'){json(res,200,{rooms:await core.rooms(actor)});return}
  if(url.pathname==='/api/rooms'&&method==='POST'){const r=await core.createRoom(actor,await body(req));json(res,r.replayed?200:201,r);return}
  if(url.pathname==='/api/people'&&method==='GET'){json(res,200,{people:await core.people(actor)});return}
  if(url.pathname==='/api/self-chat'&&method==='POST'){const r=await core.selfChat(actor);json(res,r.replayed?200:201,r);return}
  const management=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/management$/);
  if(management){
   if(method==='GET'){json(res,200,await core.management(management[1],actor,url.searchParams));return}
   if(method==='POST'){json(res,200,await core.modifyGroup(management[1],actor,await body(req)));return}
  }
  const preference=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(preferences|chat-flag|marked-unread|archive|translation-preferences)$/);
  if(preference){
   const [,r,k]=preference;
   if(k==='translation-preferences'&&method==='GET'){json(res,200,await core.translationPreferences(r,actor));return}
   if(method==='POST'){const names={'chat-flag':'chatFlag','marked-unread':'markedUnread','translation-preferences':'translationPreferences'};json(res,200,await core[names[k]||k](r,actor,await body(req)));return}
  }

  if(url.pathname==='/api/updates'&&method==='GET'){const r=await wait(actor,url.searchParams,res);if(res.destroyed)return;identity.user(req);if(sessionAdmin){const s=identity.sessionInfo(req),seconds=await core.domainAdmin.sessionSeconds();if(Date.now()>=(s.issued_at??s.expires_at-86400000)+seconds*1000){identity.logout(req);throw fail(401,'Session expired by organization policy')}}json(res,200,r);return}
  if(url.pathname==='/api/me/chat-list'){
   if(method==='GET'){json(res,200,await core.chatList(actor));return}
   if(method==='POST'){const r=await core.saveChatList(actor,await body(req));json(res,200,r);return}
  }
  if(url.pathname==='/api/search'&&method==='GET'){json(res,200,await core.searchGlobal(actor,url.searchParams));return}
  const extra=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(social|search|forward|bulk-hide)$/);
  if(extra){
   const [,r,action]=extra;
   if(action==='social'&&method==='GET'){json(res,200,await core.social(r,actor));return}
   if(action==='search'&&method==='GET'){json(res,200,await core.searchRoom(r,actor,url.searchParams));return}
   if(action==='bulk-hide'&&method==='POST'){json(res,200,await core.bulkHide(r,actor,await body(req,32768)));return}
   if(action==='forward'&&method==='POST'){const result=await core.forward(r,actor,await body(req,32768));json(res,result.replayed?200:201,result);return}
  }
  const msg=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/([a-f0-9-]+)\/(reaction|hide|recall|pin|flag|thread|thread-read|link-check|text-preview|recall-permission)$/);
  if(msg){
   const [,r,id,action]=msg;
   if(method==='GET'&&action==='recall-permission'){json(res,200,await core.recallPermission(r,actor,id));return}
   if(method==='GET'&&action==='thread'){json(res,200,await core.thread(r,actor,id));return}
   if(method==='GET'&&action==='text-preview'){json(res,200,await core.textPreview(r,actor,id,url.searchParams.get('part')));return}
   if(method==='GET'&&action==='link-check'){json(res,200,await core.linkCheck(r,actor,id,url.searchParams.get('thread')));return}
   if(method==='POST'&&action==='thread'){const result=await core.reply(r,actor,id,await body(req));json(res,result.replayed?200:201,result);return}
   if(method==='POST'&&action==='thread-read'){json(res,200,await core.threadRead(r,actor,id,await body(req)));return}
   if(method==='POST'&&['reaction','pin','flag','hide','recall'].includes(action)){
    const data=await body(req);json(res,200,await core[action](r,actor,id,data));return
   }
  }
  const windowMatch=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/window$/);
  if(windowMatch){
   if(method!=='GET')throw fail(405,'Method not allowed');
   json(res,200,await core.window(windowMatch[1],actor,url.searchParams));return;
  }
  const galleryMatch=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\/gallery$/);
  if(galleryMatch){
   if(method!=='GET')throw fail(405,'Method not allowed');
   json(res,200,await core.gallery(galleryMatch[1],actor,url.searchParams));return;
  }
  const match=url.pathname.match(/^\/api\/rooms\/([a-z0-9-]+)\/(messages|events|read|draft)(?:\/([a-f0-9-]+)\/(attachment|edit))?$/);
  if(match){
   const [,room,route,id,action]=match;
   if(route==='messages'&&id){
    if(action==='edit'&&method==='POST'){json(res,200,await core.edit(room,actor,id,await body(req)));return}
    if(action==='attachment'&&method==='GET'){
     const file=await core.attachment(room,actor,id,url.searchParams.get('part'),url.searchParams.get('preview')==='1');
     res.writeHead(200,{'Content-Type':file.mime,'Content-Disposition':file.disposition,'Content-Length':String(file.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});res.end(file.content);return
    }
   }else if(!id){
    if(route==='messages'&&method==='GET'){json(res,200,await core.history(room,actor,url.searchParams.get('after')??'0'));return}
    if(route==='messages'&&method==='POST'){const r=await core.send(room,actor,await body(req,7*1024*1024));json(res,r.replayed?200:201,r);return}
    if(route==='events'&&method==='GET'){json(res,200,await core.events(room,actor,url.searchParams.get('after')??'0'));return}
    if(route==='read'&&method==='GET'){json(res,200,{readers:await core.read(room,actor)});return}
    if(route==='read'&&method==='POST'){const {seq}=await body(req);json(res,200,await core.markRead(room,actor,seq));return}
    if(route==='draft'&&method==='GET'){json(res,200,{draft:await core.draft(room,actor)});return}
    if(route==='draft'&&method==='POST'){json(res,200,await core.saveDraft(room,actor,await body(req,65536)));return}
   }
  }
  throw fail(501,'This route is not migrated to PostgreSQL');
 };
}
