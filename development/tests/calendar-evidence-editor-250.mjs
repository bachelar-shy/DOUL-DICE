import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';

// Synthetic canonical event/API only. This capture exercises the mounted
// editor against an in-memory fixture; it does not establish source parity.
const actor='calendar-editor-evidence-250-fixture',zone='Asia/Seoul',calendarId='calendar-editor-evidence-250-personal';
const calendar={id:calendarId,ownerId:actor,kind:'personal',permission:'edit',name:'Synthetic calendar',zone};
const event=(id,title,time,extra={})=>({id,title,calendarId,organizerId:actor,kind:'event',canEdit:true,state:'confirmed',revision:1,
 visibility:'default',location:'Room A',description:'Synthetic fixture',attendees:[],time:{zone,...time},...extra});
const timed=event('editor-timed','Canonical timed fixture',{
 allDay:false,startsAt:'2026-12-07T01:00:27.123Z',endsAt:'2026-12-07T01:45:42.456Z'
});
const repeat=event('editor-repeat','Canonical repeat fixture',{
 allDay:false,startsAt:'2026-12-14T01:00:31.789Z',endsAt:'2026-12-14T02:00:48.321Z'
},{seriesId:'editor-series',occurrenceKey:'2026-12-14',seriesRevision:3,exceptionRevision:0,canEditOccurrence:true,canManageRecurrence:true});
const events=new Map([[timed.id,timed],[repeat.id,repeat]]);
const initialSeries={id:'editor-series',revision:3,rule:{frequency:'weekly',interval:1,count:4}};
let occurrenceState='active';
const writes=[],transitions=[];
function copy(value){return JSON.parse(JSON.stringify(value))}
function route({actor:requestActor,method,url,body}){
 assert.equal(requestActor,actor);
 const path=url.pathname.slice('/api/phase2/v1'.length);
 if(method==='GET'){
  if(path==='/calendar/view-preferences')return {zone,defaultView:'day',options:{weekStart:1,weekNumbers:true}};
  if(path==='/calendars')return {calendars:[calendar]};
  if(path==='/calendar/availability')return {calendars:[{calendarId,state:'known',busy:[]}]};
  if(path==='/calendar/events'){
   assert.equal(url.searchParams.get('zone'),zone);
   assert.deepEqual(url.searchParams.getAll('calendarId'),[calendarId]);
   assert.equal(url.searchParams.get('invitationMode'),'include');
   const start=url.searchParams.get('startDate'),end=url.searchParams.get('endDateExclusive');
   return {events:[...events.values()].filter(e=>e.id!=='editor-repeat'||occurrenceState==='active')
    .filter(e=>{const day=e.time.startsAt.slice(0,10);return start<=day&&day<end})};
  }
  const id=path.match(/^\/calendar\/events\/([^/]+)$/)?.[1];
  if(id&&events.has(id))return copy(events.get(id));
  if(path==='/calendar/events/editor-repeat/recurrence')return copy(initialSeries);
  if(path==='/calendar/events/editor-repeat/occurrences/2026-12-14/details'){
   return {eventRevision:events.get('editor-repeat').revision,seriesRevision:initialSeries.revision,exceptionRevision:0};
  }
  throw Error(`Unexpected fixture GET ${path}`);
 }
 if(method==='PATCH'){
  const id=path.match(/^\/calendar\/events\/([^/]+)$/)?.[1],current=events.get(id);
  assert.ok(current,`Unknown event update ${path}`);
  return Promise.resolve(body()).then(({expectedRevision,patch})=>{
   assert.equal(expectedRevision,current.revision);
   const before=copy(current);const saved={...current,...patch,revision:current.revision+1};
   events.set(id,saved);writes.push({method,path,before:before.time,after:copy(saved.time),patch:copy(patch)});
   transitions.push({kind:'event-patch',id,before,after:copy(saved)});return copy(saved);
  });
 }
 if(method==='POST'&&path==='/calendar/events/editor-repeat/occurrences/2026-12-14'){
  return Promise.resolve(body()).then(command=>{
   assert.equal(command.state,'cancelled');
   assert.equal(command.expectedEventRevision,repeat.revision);
   assert.equal(command.expectedSeriesRevision,initialSeries.revision);
   assert.equal(command.expectedRevision,repeat.exceptionRevision);
   const before={event:copy(events.get('editor-repeat')),series:copy(initialSeries),state:occurrenceState};
   occurrenceState='cancelled';writes.push({method,path,command:copy(command)});
   transitions.push({kind:'occurrence-cancel',before,after:{event:copy(events.get('editor-repeat')),series:copy(initialSeries),state:occurrenceState}});
   return {state:occurrenceState};
  });
 }
 throw Error(`Unexpected fixture write ${method} ${path}`);
}

await withModuleBrowser({actor,route},async(page,base)=>{
 const editor=page.locator('.dc-event-editor[open]'),grid=page.locator('.dc-grid');
 const getValues=locator=>locator.evaluateAll(nodes=>nodes.map(n=>n.value));
 const visibleEditor=()=>editor.evaluate(el=>({
  title:el.querySelector('h3')?.textContent,
  controls:[...el.querySelectorAll('input,select,textarea,button')].filter(e=>{
   const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';
  }).map(e=>({tag:e.tagName,type:e.type||null,label:e.labels?.[0]?.innerText?.trim()||e.getAttribute('aria-label')||e.textContent.trim(),value:'value'in e?e.value:null,checked:'checked'in e?e.checked:null,disabled:e.disabled})),
  focused:(()=>{const e=document.activeElement;return {tag:e?.tagName||null,type:e?.type||null,label:e?.labels?.[0]?.innerText?.trim()||e?.getAttribute('aria-label')||e?.textContent?.trim()||'',value:e&&'value'in e?e.value:null}})()
 }));
 const snapshot=async(label)=>({label,visibleControls:await visibleEditor(),canonical:copy(events.get(timed.id)),series:copy(initialSeries)});
 const openTimed=async(title='Canonical timed fixture')=>{
  await grid.getByRole('button',{name:new RegExp(title)}).click();
  await page.locator('.dc-event-detail[open]').getByRole('button',{name:'Edit',exact:true}).click();
  await editor.waitFor();
 };
 const cancel=async()=>{await editor.getByRole('button',{name:'Cancel',exact:true}).click();await editor.waitFor({state:'detached'})};
 const save=async()=>{await editor.getByRole('button',{name:'Save',exact:true}).click();await editor.waitFor({state:'detached'})};
 await page.goto(`${base}/?reference&actor=${actor}&locale=en&fixture-now=2026-12-07T02:00:00Z`);
 await grid.locator('.dc-day[data-date="2026-12-07"]').waitFor();

 // Blank-create Cancel evidence also satisfies the queue's assigned blank/cancel states.
 const beforeBlank={writes:writes.length,events:[...events.values()].map(e=>({id:e.id,revision:e.revision,time:copy(e.time)}))};
 await grid.locator('.dc-day[data-date="2026-12-07"] .dc-all-day-add').click();await editor.waitFor();
 const blank=await visibleEditor();
 assert.equal(await editor.getByLabel('Title',{exact:true}).inputValue(),'');
 await editor.getByLabel('Title',{exact:true}).fill('Discarded blank event');
 await cancel();
 assert.equal(writes.length,beforeBlank.writes);
 assert.deepEqual([...events.values()].map(e=>({id:e.id,revision:e.revision,time:e.time})),beforeBlank.events);
 const blankCancel={controls:blank,writesBefore:beforeBlank.writes,writesAfter:writes.length,canonicalBefore:beforeBlank.events,
  canonicalAfter:[...events.values()].map(e=>({id:e.id,revision:e.revision,time:copy(e.time)}))};

 await openTimed();
 const original=await snapshot('opened exact canonical event');
 assert.deepEqual(await getValues(editor.locator('input[type=date]')),['2026-12-07','2026-12-07']);
 assert.deepEqual(await getValues(editor.locator('input[type=time]')),['10:00','10:45']);
 // Dirty endpoint and metadata, then cancel. Neither should reach the fixture API.
 await editor.locator('input[type=date]').nth(0).fill('2026-12-08');
 await editor.getByLabel('Start time',{exact:true}).fill('11:15');
 await editor.getByLabel('Title',{exact:true}).fill('Cancelled edit');
 const cancelState=await snapshot('edited then cancelled');
 const writeCountBeforeCancel=writes.length;await cancel();
 assert.equal(writes.length,writeCountBeforeCancel);
 assert.deepEqual(events.get(timed.id).time,timed.time);
 const afterCancel=copy(events.get(timed.id)),writesAfterCancel=writes.length;
 await openTimed();
 const reopened=await snapshot('reopened after cancel');
 assert.deepEqual(await getValues(editor.locator('input[type=date]')),['2026-12-07','2026-12-07']);
 assert.deepEqual(await getValues(editor.locator('input[type=time]')),['10:00','10:45']);
 await cancel();

 // Metadata-only update must preserve canonical exact instants and the event's own zone.
 await openTimed();
 const metadataBefore=copy(events.get(timed.id));
 await editor.getByLabel('Title',{exact:true}).fill('Metadata saved fixture');
 const metadataControls=await visibleEditor();await save();
 const metadataAfter=copy(events.get(timed.id));
 assert.deepEqual(metadataAfter.time,metadataBefore.time);
 assert.equal(metadataAfter.time.zone,zone);
 assert.equal(metadataAfter.time.startsAt,'2026-12-07T01:00:27.123Z');
 assert.equal(metadataAfter.time.endsAt,'2026-12-07T01:45:42.456Z');
 await openTimed('Metadata saved fixture');
 const reopenedAfterMetadata=await snapshot('reopened after metadata save');
 assert.deepEqual(reopenedAfterMetadata.canonical.time,metadataBefore.time);
 await editor.locator('input[type=date]').nth(1).fill('2026-12-08');
 await editor.locator('input[type=time]').nth(1).fill('12:00');
 await editor.locator('input[type=date]').nth(0).fill('2026-12-08');
 await editor.locator('input[type=time]').nth(0).fill('11:15');
 const changedControls=await visibleEditor();await save();
 const changedAfter=copy(events.get(timed.id));
 assert.deepEqual(changedAfter.time,{allDay:false,zone,startsAt:'2026-12-08T02:15:00.000Z',endsAt:'2026-12-08T03:00:00.000Z'});
 // The event left Dec 7. Day view must navigate to its new date before reopening.
 await grid.locator('[data-event-id="editor-timed"]').first().waitFor({state:'detached'});
 await page.locator('.dc-date-arrow[aria-label="Next"]').click();
 await grid.locator('.dc-day[data-date="2026-12-08"]').waitFor();
 await openTimed('Metadata saved fixture');
 const reopenedAfterTimeEdit=await snapshot('reopened after date and minute edit');
 assert.deepEqual(await getValues(editor.locator('input[type=date]')),['2026-12-08','2026-12-08']);
 assert.deepEqual(await getValues(editor.locator('input[type=time]')),['11:15','12:00']);
 await cancel();

 // One existing supported occurrence: cancel only the selected occurrence;
 // canonical series and its event instants remain unchanged.
 await page.goto(`${base}/?reference&actor=${actor}&locale=en&fixture-now=2026-12-14T02:00:00Z`);
 await grid.locator('.dc-day[data-date="2026-12-14"]').waitFor();
 const repeatBefore={event:copy(events.get('editor-repeat')),series:copy(initialSeries),state:occurrenceState};
 await grid.getByRole('button',{name:'10:00 · Canonical repeat fixture',exact:true}).click();
 const occurrence=page.locator('dialog[open][data-occurrence-key="2026-12-14"]');
 // The event button routes a recurring occurrence to its occurrence dialog.
 await occurrence.waitFor();
 const occurrenceControls=await occurrence.evaluate(el=>({text:el.innerText.trim(),buttons:[...el.querySelectorAll('button')].map(b=>({label:b.getAttribute('aria-label')||b.textContent.trim(),disabled:b.disabled})),focused:{tag:document.activeElement?.tagName||null,label:document.activeElement?.textContent?.trim()||''}}));
 await occurrence.getByRole('button',{name:'Cancel this occurrence',exact:true}).click();
 await occurrence.waitFor({state:'detached'});
 await grid.locator('[data-event-id="editor-repeat"]').first().waitFor({state:'detached'});
 assert.equal(occurrenceState,'cancelled');
 assert.deepEqual(events.get('editor-repeat'),repeatBefore.event);
 assert.deepEqual(initialSeries,repeatBefore.series);
 assert.deepEqual(events.get('editor-repeat').time,repeatBefore.event.time);

 const result={schema:'calendar-editor-capture-250/v1',evidenceClass:'candidate synthetic mounted observation',
  criterionIds:['CAL-G05/blank#5','CAL-G05/edit#0','CAL-G05/cancel#2','CAL-G06/persist#0','CAL-G07/repeat#0','CAL-G07/cancel#0','CAL-G07/persist#0'],
  conditions:{locale:'en',viewerZone:zone,calendarZone:zone,syntheticActor:actor,fixtureDates:['2026-12-07','2026-12-14']},
  blankCreateCancel:blankCancel,
  timed:{original,rejectedEditCancel:{editor:cancelState,canonicalAfter:afterCancel,writesAfter:writesAfterCancel},reopenedAfterCancel:reopened,
   metadataOnly:{before:metadataBefore,visibleControls:metadataControls,after:metadataAfter,reopened:reopenedAfterMetadata},
   changedDateAndMinutes:{visibleControls:changedControls,after:changedAfter,reopened:reopenedAfterTimeEdit},
   writeLog:writes.filter(w=>w.path==='/calendar/events/editor-timed')},
  recurrenceOccurrence:{visibleControls:occurrenceControls,before:repeatBefore,after:{event:copy(events.get('editor-repeat')),series:copy(initialSeries),state:occurrenceState},
   command:writes.find(w=>w.path==='/calendar/events/editor-repeat/occurrences/2026-12-14')},
  assertions:{cancelNoMutation:true,metadataSavePreservesExactUtcMilliseconds:true,changedDateAndMinutesPersistAtMinutePrecision:true,
   occurrenceCancellationLeavesSeriesAndCanonicalInstantsUnchanged:true},
  sourceStatus:'candidate observation only; original replay remains required for criterion equivalence'};
 console.log(JSON.stringify(result,null,2));
});
