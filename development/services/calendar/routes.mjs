import {fail} from './validation.mjs';
// The existing DICE session adapter supplies actor and idempotency key. Never read actor from body.
export async function calendarRoute(service,{actor,method,url,body,idempotencyKey}){
 if(!url.pathname.startsWith('/api/phase2/v1/'))throw fail(404,'Not found');
 const path=url.pathname.replace(/^\/api\/phase2\/v1/,'');
 if(method==='GET'&&path==='/calendars')return service.listCalendars(actor);
 if(method==='POST'&&path==='/calendars/ensure-personal')return service.ensurePersonal(actor);
 if(method==='POST'&&path==='/calendars')return service.createCalendar(actor,await body(),idempotencyKey);
 if(path==='/calendar/view-preferences'){if(method==='GET')return service.getViewPreferences(actor);if(method==='PATCH')return service.setViewPreferences(actor,await body(),idempotencyKey)}
 let transfer=path.match(/^\/calendar\/events\/([^/]+)\/organizer-transfers$/);
 if(transfer){if(method==='GET')return service.listTransfers(actor,transfer[1]);if(method==='POST')return service.requestTransfer(actor,transfer[1],await body(),idempotencyKey)}
 transfer=path.match(/^\/calendar\/organizer-transfers\/([^/]+)$/);
 if(transfer&&method==='POST')return service.resolveTransfer(actor,transfer[1],await body(),idempotencyKey);
 transfer=path.match(/^\/calendars\/([^/]+)\/grants$/);
 if(transfer&&method==='GET')return service.listGrants(actor,transfer[1]);
 if(method==='GET'&&path==='/calendar/search')return service.searchEvents(actor,{query:url.searchParams.get('query'),startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive'),zone:url.searchParams.get('zone'),calendarIds:url.searchParams.getAll('calendarId'),...(url.searchParams.has('invitationMode')?{invitationMode:url.searchParams.get('invitationMode')}:{ }),...(url.searchParams.has('projectId')?{projectId:url.searchParams.get('projectId')==='unassigned'?null:url.searchParams.get('projectId')}:{})});
 let lifecycle=path.match(/^\/calendar\/events\/([^/]+)\/(duplicate|move-calendar)$/);
 if(method==='POST'&&lifecycle)return lifecycle[2]==='duplicate'?service.duplicateEvent(actor,lifecycle[1],await body(),idempotencyKey):service.moveCalendar(actor,lifecycle[1],await body(),idempotencyKey);
 if(method==='POST'&&path==='/calendar/export')return service.exportCalendar(actor,await body());
 let reference=path.match(/^\/calendar\/events\/([^/]+)\/references$/);
 if(reference&&method==='POST')return service.createEventReference(actor,reference[1],await body(),idempotencyKey);
 reference=path.match(/^\/calendar\/references\/([^/]+)(?:\/(revoke))?$/);
 if(reference){if(method==='GET'&&!reference[2])return service.resolveEventReference(actor,reference[1]);if(method==='POST'&&reference[2]==='revoke')return service.revokeEventReference(actor,reference[1],await body(),idempotencyKey)}
 let check=path.match(/^\/calendar\/events\/([^/]+)\/check-in$/);
 if(check&&method==='POST')return service.checkInEvent(actor,check[1],await body(),idempotencyKey);
 if(method==='GET'&&path==='/calendar/events')return service.listEvents(actor,{startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive'),zone:url.searchParams.get('zone'),calendarIds:url.searchParams.getAll('calendarId'),...(url.searchParams.has('invitationMode')?{invitationMode:url.searchParams.get('invitationMode')}:{ }),...(url.searchParams.has('projectId')?{projectId:url.searchParams.get('projectId')==='unassigned'?null:url.searchParams.get('projectId')}:{})});
 if(method==='GET'&&path==='/calendar/availability')return service.availability(actor,{startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive'),zone:url.searchParams.get('zone'),calendarIds:url.searchParams.getAll('calendarId')});
 if(path==='/calendar/booking-offers'){if(method==='GET')return service.bookingOffers.list(actor);if(method==='POST')return service.bookingOffers.set(actor,await body(),idempotencyKey)}
 let offer=path.match(/^\/calendar\/booking-offers\/([^/]+)\/proposals$/);if(offer&&method==='POST')return service.bookingOffers.request(actor,offer[1],await body(),idempotencyKey);
 offer=path.match(/^\/calendar\/booking-proposals\/([^/]+)\/(accept|resolve)$/);if(offer&&method==='POST')return offer[2]==='accept'?service.bookingOffers.accept(actor,offer[1],await body(),idempotencyKey):service.bookingOffers.resolve(actor,offer[1],await body(),idempotencyKey);
 if(method==='GET'&&path==='/calendar/resources')return service.resources.listResources(actor);
 if(method==='GET'&&path==='/calendar/occurrence-reminders/due')return service.occurrence.due(actor);
 let occurrence=path.match(/^\/calendar\/events\/([^/]+)\/occurrences\/([^/]+)\/(details|attendance|reminder|reminder-ack|booking)$/);
 if(occurrence){const [,id,k,part]=occurrence;if(method==='GET'&&part==='details')return service.occurrence.get(actor,id,k);if(method==='POST'){if(part==='attendance')return service.occurrence.setAttendance(actor,id,k,await body(),idempotencyKey);if(part==='reminder')return service.occurrence.setReminder(actor,id,k,await body(),idempotencyKey);if(part==='reminder-ack')return service.occurrence.acknowledge(actor,id,k,await body(),idempotencyKey);if(part==='booking')return service.resources.reserveOccurrence(actor,id,k,await body(),idempotencyKey)}}
 let approval=path.match(/^\/calendar\/events\/([^/]+)\/resource-requests$/);
 if(approval){if(method==='GET')return service.approvals.list(actor,approval[1]);if(method==='POST')return service.approvals.request(actor,approval[1],await body(),idempotencyKey)}
 approval=path.match(/^\/calendar\/resource-requests\/([^/]+)$/);
 if(approval&&method==='POST')return service.approvals.decide(actor,approval[1],await body(),idempotencyKey);
 approval=path.match(/^\/calendar\/resources\/([^/]+)\/pending-requests$/);
 if(approval&&method==='GET')return service.approvals.pending(actor,approval[1]);
 if(method==='GET'&&path==='/calendar/reminders/due')return service.resources.dueReminders(actor);
 let extra=path.match(/^\/calendar\/resources\/([^/]+)\/busy$/);
 if(extra&&method==='GET')return service.resources.resourceBusy(actor,extra[1],{startsAt:url.searchParams.get('startsAt'),endsAt:url.searchParams.get('endsAt')});
 extra=path.match(/^\/calendar\/events\/([^/]+)\/(bookings|reminder|reminder-ack)$/);
 if(extra){if(method==='GET'&&extra[2]==='bookings')return service.resources.listBookings(actor,extra[1]);if(method==='POST'&&extra[2]==='bookings')return service.resources.reserve(actor,extra[1],await body(),idempotencyKey);if(method==='GET'&&extra[2]==='reminder')return service.resources.getReminder(actor,extra[1]);if(method==='POST'&&extra[2]==='reminder')return service.resources.setReminder(actor,extra[1],await body(),idempotencyKey);if(method==='POST'&&extra[2]==='reminder-ack')return service.resources.acknowledge(actor,extra[1],await body(),idempotencyKey)}
 extra=path.match(/^\/calendar\/bookings\/([^/]+)\/check-in-challenge$/);
 if(extra&&method==='POST')return service.resources.issueCheckInChallenge(actor,extra[1],await body(),idempotencyKey);
 extra=path.match(/^\/calendar\/bookings\/([^/]+)\/check-in$/);
 if(extra&&method==='POST')return service.resources.checkIn(actor,extra[1],await body(),idempotencyKey);
 extra=path.match(/^\/calendar\/bookings\/([^/]+)\/release$/);
 if(extra&&method==='POST')return service.resources.release(actor,extra[1],await body(),idempotencyKey);
 let m=path.match(/^\/calendars\/([^/]+)\/events$/);
 if(m&&method==='POST')return service.createEvent(actor,m[1],await body(),idempotencyKey);
 m=path.match(/^\/calendars\/([^/]+)\/grants\/([^/]+)$/);
 if(m&&method==='PATCH')return service.setGrant(actor,m[1],decodeURIComponent(m[2]),await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)\/recurrence\/split$/);
 if(m&&method==='POST')return service.splitSeries(actor,m[1],await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)\/recurrence$/);
 if(m&&method==='GET')return service.recurrence.get(actor,m[1]);
 if(m&&method==='POST')return service.recurrence.create(actor,m[1],await body(),idempotencyKey);
 if(m&&method==='PATCH')return service.recurrence.update(actor,m[1],await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)\/occurrences\/([^/]+)$/);
 if(m&&method==='POST')return service.recurrence.exception(actor,m[1],m[2],await body(),idempotencyKey);
 m=path.match(/^\/calendar\/events\/([^/]+)(?:\/(cancel|rsvp))?$/);
 if(m){if(method==='GET'&&!m[2])return service.getEvent(actor,m[1]);if(method==='PATCH'&&!m[2])return service.updateEvent(actor,m[1],await body(),idempotencyKey);if(method==='POST'&&m[2]==='cancel')return service.cancelEvent(actor,m[1],await body(),idempotencyKey);if(method==='POST'&&m[2]==='rsvp')return service.rsvp(actor,m[1],await body(),idempotencyKey)}
 throw fail(404,'Not found')
}
