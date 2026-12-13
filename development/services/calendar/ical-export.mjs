import {createHash} from 'node:crypto';
import {bad,date,instant,uuid,rev} from './validation.mjs';
// RFC 5545 finite projection: UTC instants; all-day dates use exclusive end.
// Fold by UTF-8 octets, not UTF-16 units. No attendee or organizer identities.
const text=v=>String(v??'').replace(/\r\n|\r|\n/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const utc=v=>instant(v).replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
const day=v=>date(v).replace(/-/g,'');
function fold(line){let rows=[],chunk='',bytes=0;for(const ch of line){const size=Buffer.byteLength(ch);if(bytes+size>75){rows.push(chunk);chunk=' ';bytes=1}chunk+=ch;bytes+=size}rows.push(chunk);return rows.join('\r\n')}
export function exportCalendarProjection(events,{now=new Date().toISOString(),includeDetails=false}={}){
 if(!Array.isArray(events)||events.length>500||typeof includeDetails!=='boolean')throw bad();
 const stamp=utc(now),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DOUL//DICE Calendar Projection//EN','CALSCALE:GREGORIAN'];
 const seen=new Set();
 for(const e of events){
  if(e.kind!=='event'||e.state!=='confirmed')continue;
  const key=uuid(e.id)+(e.occurrenceKey?':'+date(e.occurrenceKey):'');
  if(seen.has(key))throw bad('Duplicate projection');seen.add(key);
  const uid=createHash('sha256').update('dice-calendar-export:v1:'+key).digest('hex')+'@dice.invalid';
  lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+stamp,'SEQUENCE:'+rev(e.revision),'SUMMARY:'+text(e.title),'CLASS:PRIVATE','TRANSP:'+(e.availability==='free'?'TRANSPARENT':'OPAQUE'));
  const allDay=e.time.allDay;
  const start=allDay?day(e.time.startDate):utc(e.time.startsAt);
  const end=allDay?day(e.time.endDateExclusive):utc(e.time.endsAt);
  // Compare the serialized values because iCalendar loses milliseconds.
  if(end<=start)throw bad('Invalid calendar export range');
  const suffix=allDay?';VALUE=DATE:':':';
  lines.push('DTSTART'+suffix+start,'DTEND'+suffix+end);
  if(includeDetails){if(e.description)lines.push('DESCRIPTION:'+text(e.description));if(e.location)lines.push('LOCATION:'+text(e.location))}
  lines.push('END:VEVENT')
 }
 lines.push('END:VCALENDAR');
 const content=lines.map(fold).join('\r\n')+'\r\n';if(Buffer.byteLength(content)>8*1024*1024)throw bad('Export too large');
 return {filename:'dice-calendar.ics',mediaType:'text/calendar;charset=utf-8',content,eventCount:seen.size,finiteProjection:true}
}
