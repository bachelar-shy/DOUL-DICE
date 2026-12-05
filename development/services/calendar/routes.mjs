import {fail} from './validation.mjs';
// The existing DICE session adapter supplies actor and idempotency key. Never read actor from body.
export async function calendarRoute(service,{actor,method,url,body,idempotencyKey}){
 if(!url.pathname.startsWith('/api/phase2/v1/'))throw fail(404,'Not found');
 const path=url.pathname.replace(/^\/api\/phase2\/v1/,'');
 if(method==='GET'&&path==='/calendars')return service.listCalendars(actor);
 if(method==='POST'&&path==='/calendars')return service.createCalendar(actor,await body(),idempotencyKey);
 if(method==='GET'&&path==='/calendar/events')return service.listEvents(actor,{startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive'),zone:url.searchParams.get('zone'),calendarIds:url.searchParams.getAll('calendarId')});
 if(method==='GET'&&path==='/calendar/availability')return service.availability(actor,{startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive'),zone:url.searchParams.get('zone'),calendarIds:url.searchParams.getAll('calendarId')});
 let m=path.match(/^\/calendars\/([^/]+)\/events$/);
 if(m&&method==='POST')return service.createEvent(actor,m[1],await body(),idempotencyKey);
 m=path.match(/^\/calendars\/([^/]+)\/grants\/([^/]+)$/);
 if(m&&method==='PATCH')return service.setGrant(actor,m[1],decodeURIComponent(m[2]),await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)\/recurrence$/);
 if(m&&method==='GET')return service.recurrence.get(actor,m[1]);
 if(m&&method==='POST')return service.recurrence.create(actor,m[1],await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)\/occurrences\/([^/]+)$/);
 if(m&&method==='POST')return service.recurrence.exception(actor,m[1],m[2],await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)(?:\/(cancel|rsvp))?$/);
 if(m){if(method==='GET'&&!m[2])return service.getEvent(actor,m[1]);if(method==='PATCH'&&!m[2])return service.updateEvent(actor,m[1],await body(),idempotencyKey);if(method==='POST'&&m[2]==='cancel')return service.cancelEvent(actor,m[1],await body(),idempotencyKey);if(method==='POST'&&m[2]==='rsvp')return service.rsvp(actor,m[1],await body(),idempotencyKey)}
 throw fail(404,'Not found')
}
