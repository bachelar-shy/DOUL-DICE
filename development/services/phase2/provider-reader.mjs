// Explicitly authorized, read-only provider transport. No account discovery,
// token persistence, automatic sync, remote mutation, or default network client.
import {planGoogleCalendarPage,planGraphCalendarPage,calendarSyncFailure} from '../calendar/provider-change-plan.mjs';
import {planGmailHistory,planGraphMailDelta,classifySyncFailure,approvedGraphLink} from '../mail/provider-change-plan.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const str=(v,max=4096)=>{if(typeof v!=='string'||!v||v.length>max||/[\x00-\x1f\x7f]/.test(v))throw fail(400,'Invalid provider scope');return v};
const scopeKinds=['google-calendar','gmail-history','graph-calendar','graph-mail'];
export function createProviderReader({authorize,resolveAccessToken,request,timeoutMs=10000,maxBytes=4*1024*1024}={}){
 if(typeof authorize!=='function'||typeof resolveAccessToken!=='function'||typeof request!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>30000||!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>8*1024*1024)throw TypeError('Explicit provider authority and transport required');
 const pending=new Set();
 async function page({actor,connectionId,kind,scope,cursor=null}){
  str(actor,200);str(connectionId,200);if(!scopeKinds.includes(kind)||!scope||typeof scope!=='object')throw fail(400,'Invalid provider scope');
  // Authorize the exact account/collection/cursor before token resolution.
  if(await authorize({actor,connectionId,kind,scope,cursor})!==true)throw fail(403,'Provider connection unavailable');
  const lock=actor+'\0'+connectionId+'\0'+kind;if(pending.has(lock)||pending.size>=4)throw fail(429,'Provider request busy');
  let url,plan;
  if(kind==='google-calendar'){
   const id=str(scope.calendarId,500),u=new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(id)+'/events');
   u.searchParams.set('showDeleted','true');u.searchParams.set('singleEvents','false');u.searchParams.set('maxResults','250');
   if(cursor?.syncToken)u.searchParams.set('syncToken',str(cursor.syncToken));if(cursor?.pageToken)u.searchParams.set('pageToken',str(cursor.pageToken));url=u;plan=x=>planGoogleCalendarPage(x,scope)
  }else if(kind==='gmail-history'){
   const u=new URL('https://gmail.googleapis.com/gmail/v1/users/me/history');const id=str(scope.startHistoryId,100);if(!/^\d+$/.test(id))throw fail(400,'Invalid history cursor');
   u.searchParams.set('startHistoryId',id);u.searchParams.set('maxResults','250');if(cursor?.pageToken)u.searchParams.set('pageToken',str(cursor.pageToken));url=u;plan=x=>planGmailHistory(x,scope)
  }else if(kind==='graph-calendar'){
   const path='/v1.0/me/calendarView/delta';if(cursor?.link){url=new URL(str(cursor.link,8192));if(url.origin!=='https://graph.microsoft.com'||url.username||url.password||url.hash||url.pathname!==path)throw fail(400,'Invalid continuation')}
   else{url=new URL('https://graph.microsoft.com'+path);const a=str(scope.startDateTime,100),b=str(scope.endDateTime,100);if(!/(Z|[+-]\d\d:\d\d)$/.test(a)||!/(Z|[+-]\d\d:\d\d)$/.test(b)||!(Date.parse(b)>Date.parse(a))||Date.parse(b)-Date.parse(a)>93*86400000)throw fail(400,'Bounded calendar view required');url.searchParams.set('startDateTime',a);url.searchParams.set('endDateTime',b)}plan=x=>planGraphCalendarPage(x,{collectionPath:path})
  }else{
   const folder=str(scope.folderId,500),path='/v1.0/me/mailFolders/'+encodeURIComponent(folder)+'/messages/delta';
   url=cursor?.link?new URL(approvedGraphLink(cursor.link,path)):new URL('https://graph.microsoft.com'+path);plan=x=>planGraphMailDelta(x,{collectionPath:path})
  }
  pending.add(lock);
  try{
   const token=await resolveAccessToken({actor,connectionId,kind,scope});if(typeof token!=='string'||token.length<10||token.length>16384||/[\s\x00-\x1f]/.test(token))throw fail(503,'Provider connection unavailable');
   let response;
   try{response=await request(url.href,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(kind.startsWith('graph-')?{Prefer:'odata.maxpagesize=100'+(kind==='graph-calendar'?', outlook.timezone="UTC"':'')}: {})},signal:AbortSignal.timeout(timeoutMs)})}catch{throw fail(503,'Provider request unavailable')}
   if(!response||!Number.isSafeInteger(response.status))throw fail(503,'Provider request unavailable');
   if(response.status!==200)return {status:kind.includes('calendar')?calendarSyncFailure(response.status):classifySyncFailure(kind==='gmail-history'?'gmail':'microsoft',response.status),page:null,checkpointCommitted:false};
   const length=Number(response.headers?.get?.('content-length'));if(length>maxBytes)throw fail(413,'Provider page too large');
   if(!response.body?.getReader)throw fail(503,'Provider response unavailable');
   const reader=response.body.getReader(),chunks=[];let size=0;
   try{while(true){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>maxBytes){await reader.cancel();throw fail(413,'Provider page too large')}chunks.push(Buffer.from(x.value))}}finally{reader.releaseLock()}
   let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw fail(422,'Provider response invalid')}
   return {status:'planned',page:plan(data),checkpointCommitted:false}
  }finally{pending.delete(lock)}
 }
 return Object.freeze({page})
}
