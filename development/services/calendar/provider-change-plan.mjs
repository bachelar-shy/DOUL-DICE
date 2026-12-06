// Read-only normalized provider delta plan. No OAuth token storage or writes.
// Cursors are opaque and scoped to the approved calendar collection.
import {date,instant,zone,fail} from './validation.mjs';
const invalid=()=>fail(422,'Invalid external calendar page');
function str(x,n=4096){if(typeof x!=='string'||!x||x.length>n||/[\x00-\x1f\x7f]/.test(x))throw invalid();return x}
function list(x){if(!Array.isArray(x)||x.length>1000)throw invalid();return x}
function optional(x){return x==null?null:str(x)}
function timed(a,b,z){const startsAt=instant(a),endsAt=instant(b);if(endsAt<=startsAt)throw invalid();return {allDay:false,zone:zone(z),startsAt,endsAt}}
function allday(a,b,z){const startDate=date(a),endDateExclusive=date(b);if(endDateExclusive<=startDate)throw invalid();return {allDay:true,zone:zone(z),startDate,endDateExclusive}}
function googleTime(e,fallback){const a=e.start,b=e.end,z=a?.timeZone??fallback;if(a?.date&&b?.date&&!a.dateTime&&!b.dateTime)return allday(a.date,b.date,z);if(a?.dateTime&&b?.dateTime&&!a.date&&!b.date)return timed(a.dateTime,b.dateTime,z);throw invalid()}
export function planGoogleCalendarPage(page,{calendarId,calendarZone}={}){
 str(calendarId,500);zone(calendarZone);if(!page||typeof page!=='object')throw invalid();
 const changes=list(page.items??[]).map(e=>{
  const remoteId=str(e.id,500);
  if(e.status==='cancelled')return {remoteId,action:'reconcile_missing',recurringEventId:optional(e.recurringEventId)};
  // Preserve recurrence identity and do not mistake a master for an occurrence.
  if(e.recurrence?.length)return {remoteId,action:'review_series',remoteVersion:optional(e.etag)};
  return {remoteId,action:'upsert_candidate',remoteVersion:optional(e.etag),recurringEventId:optional(e.recurringEventId),originalStart:e.originalStartTime?e.originalStartTime.date?date(e.originalStartTime.date):instant(e.originalStartTime.dateTime):undefined,title:typeof e.summary==='string'?e.summary.slice(0,300):'',time:googleTime(e,calendarZone)}
 });
 const next=optional(page.nextPageToken),checkpoint=optional(page.nextSyncToken);
 if(!!next===!!checkpoint)throw invalid();
 return {provider:'google',calendarId,changes,nextPageToken:next,checkpoint:next?null:checkpoint,mayDelete:false,mayWrite:false}
}
function graphLink(value,path){if(path!=='/v1.0/me/calendarView/delta')throw invalid();const u=new URL(str(value,8192));if(u.origin!=='https://graph.microsoft.com'||u.username||u.password||u.hash||u.pathname!==path)throw invalid();return u.href}
export function planGraphCalendarPage(page,{collectionPath='/v1.0/me/calendarView/delta'}={}){
 if(!page||typeof page!=='object')throw invalid();
 const changes=list(page.value??[]).map(e=>{
  const remoteId=str(e.id,500);if(e['@removed']||e.isCancelled)return {remoteId,action:'reconcile_missing'};
  if(e.type==='seriesMaster'||e.isAllDay||e.start?.timeZone!=='UTC'||e.end?.timeZone!=='UTC')return {remoteId,action:'review_time_or_series'};
  const offset=v=>{v=str(v,100);if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,7})?$/.test(v))throw invalid();return v.replace(/(\.\d{3})\d+$/,'$1')+'Z'};
  return {remoteId,action:'upsert_candidate',remoteVersion:optional(e.changeKey),seriesMasterId:optional(e.seriesMasterId),title:typeof e.subject==='string'?e.subject.slice(0,300):'',time:timed(offset(e.start.dateTime),offset(e.end.dateTime),'UTC')}
 });
 const n=page['@odata.nextLink'],d=page['@odata.deltaLink'];if(!!n===!!d)throw invalid();
 return {provider:'microsoft',changes,nextPageToken:n?graphLink(n,collectionPath):null,checkpoint:d?graphLink(d,collectionPath):null,mayDelete:false,mayWrite:false}
}
export function calendarSyncFailure(status){return status===410?'full_reconciliation_required':status===401||status===403?'reauthorize':status===429||status>=500?'retry_backoff':'review_required'}
