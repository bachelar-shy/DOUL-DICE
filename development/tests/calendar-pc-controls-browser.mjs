import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {actor,calendar,clock,events,zone} from '../../residual-output/fixtures.mjs';

const event={...events[1],canEdit:true,canManageRecurrence:true,
 time:{allDay:false,zone:'UTC',startsAt:'2026-12-08T02:00:34.123Z',endsAt:'2026-12-08T04:00:23.456Z'}};
const fixture=calendar([events[0],event]),writes=[],busyReads=[];
const guest={id:'qa-guest',name:'Fixture Guest'},unknown={id:'qa-unknown',name:'Fixture Unknown'};
const resources=[{id:'busy',name:'Busy room',kind:'room',capacity:8},{id:'review',name:'Approval room',kind:'room',capacity:6,approvalRequired:true,revision:2}];
const neighborCalendar='qa-neighbor';
await withModuleBrowser({actor,route:async req=>{
 const path=req.url.pathname.replace('/api/phase2/v1','');
 if(req.method!=='GET'){writes.push([req.method,path]);throw Error('Unexpected fixture write')}
 if(path==='/calendar/test-directory')return {people:[guest,unknown]};
 if(path==='/calendar/resources')return {resources};
 if(path==='/calendar/events/E2/bookings')return {bookings:[]};
 if(path==='/calendar/events/E2/resource-requests')return {requests:[]};
 if(/^\/calendar\/resources\/(busy|review)\/busy$/.test(path)){
  const {searchParams}=req.url;
  busyReads.push([path,searchParams.get('startsAt'),searchParams.get('endsAt')]);
  return {busy:[event.time]}
 }
 if(path==='/calendar/availability'&&req.url.searchParams.getAll('calendarId').includes(neighborCalendar))
  return {calendars:[{calendarId:neighborCalendar,state:'known',busy:[event.time]}]};
 const result=fixture.read(req);
 if(path==='/calendars')result.calendars.push({id:neighborCalendar,ownerId:guest.id,kind:'personal',name:'Neighbor',zone,permission:'busy'});
 return result
}},async(page,base)=>{
 const named=(root,name)=>root.getByRole('button',{name,exact:true});
 await page.goto(base+'/?'+new URLSearchParams({reference:'',actor,locale:'en','fixture-now':clock,directory:''}));
 const grid=page.locator('.dc-grid'),tabs=page.locator('.dc-section-tabs'),editor=page.locator('.dc-event-editor[open]');
 const dates=()=>grid.locator('.dc-day').evaluateAll(e=>e.map(n=>n.dataset.date));
 const toolbar=page.locator('.dc-toolbar strong');
 const active=()=>tabs.locator('[aria-pressed=true]').innerText();
 const open=()=>grid.locator('.dc-timed[data-event-id=E2]').click();
 await grid.locator('.dc-timed[data-event-id=E2]').waitFor();
 const week=await dates();assert.equal(week.length,7);assert.equal(await toolbar.innerText(),'2026-12-07 – 2026-12-13 · W50');
 for(const [view,count] of [['Day',1],['Month',35],['Week',7]]){
  await named(page.locator('.dc-modes'),view).click();
  await page.locator('.dc-grid[data-mode='+view.toLowerCase()+']').waitFor();
  assert.equal((await dates()).length,count)
 }
 assert.deepEqual(await dates(),week);
 const afternoon=grid.locator('.dc-day[data-date="2026-12-08"] > .dc-time-track');
 const track=await afternoon.elementHandle();
 assert.ok(track);
 try{
  const point=await track.evaluate(el=>{
   el.closest('.dc-grid').scrollTop=8*48-8;
   const box=el.getBoundingClientRect(),x=box.x+box.width*.72,y=box.y+box.height*795/1440+2;
   const target=document.elementFromPoint(x,y);
   return {x,y,onSlot:el.contains(target)&&!target.closest('button')}
  });
  assert.ok(point.onSlot,JSON.stringify(point));
  await page.mouse.move(point.x,point.y);
  await page.mouse.down();
  try{
   await page.evaluate(()=>window.__calendarModule.revalidate());
   assert.ok(await track.evaluate(el=>el.isConnected),'refresh detached the active pointer target')
  }finally{await page.mouse.up()}
  await editor.waitFor();
  assert.equal(await editor.getByLabel('Start time',{exact:true}).inputValue(),'13:15');
  await named(editor,'Cancel').click();
  await editor.waitFor({state:'detached'});
  assert.equal(await track.evaluate(el=>el.isConnected),false,'deferred refresh still needs to paint the grid');
  console.log('PASS CAL_SLOT_REFRESH 13:15 opens after refresh while the pointer is down');
 }finally{await track.dispose()}
 await open();await named(page.locator('.dc-event-detail'),'Edit').click();
 await named(editor,'Resource booking').click();
 const booking=page.locator('dialog[open]'),status=booking.getByRole('status');
 await status.filter({hasText:/^Busy$/}).waitFor();
 assert.ok(await named(booking,'Reserve').isDisabled());
 await booking.getByLabel('Resource booking',{exact:true}).selectOption('review');
 await status.filter({hasText:/^Busy$/}).waitFor();
 assert.ok(await named(booking,'Request approval').isEnabled());
 await named(booking,'Close').click();await booking.waitFor({state:'detached'});
 for(const id of ['busy','review'])assert.ok(busyReads.some(r=>r[0].endsWith('/'+id+'/busy')&&r[1]===event.time.startsAt&&r[2]===event.time.endsAt));
 await named(tabs,'Rooms').click();
 await page.locator('.dc-secondary .dc-availability-busy').first().waitFor();
 await named(tabs,'Scheduler').click();
 const search=page.getByRole('searchbox',{name:'Find attendees',exact:true});
 for(const person of [guest,unknown]){await search.fill(person.name);await named(page,person.name).click()}
 const secondary=page.locator('.dc-secondary');
 const coverage=secondary.locator('.dc-availability-row[data-coverage]');
 await coverage.nth(1).waitFor();
 assert.deepEqual(await coverage.evaluateAll(els=>els.map(e=>e.dataset.coverage)),['partial','unknown']);
 const date=secondary.getByLabel('Date',{exact:true}),draft=named(secondary,'Review event draft');
 await date.fill('');
 await secondary.getByText('Choose a date',{exact:true}).waitFor();assert.ok(await draft.isDisabled());
 await date.fill('2026-12-08');await draft.click();
 assert.equal(await editor.locator('.dc-guest-line').count(),2);
 const repeat=editor.getByLabel('Repeat',{exact:true}),end=editor.getByLabel('End condition',{exact:true});
 assert.equal(await repeat.inputValue(),'none');await repeat.selectOption('weekly');
 assert.equal(await repeat.locator('option:checked').innerText(),'Weekly / Tuesday');
 await end.selectOption('until');assert.equal(await editor.getByLabel('Until date',{exact:true}).getAttribute('min'),'2026-12-08');
 await editor.getByLabel('Until date',{exact:true}).fill('2026-12-29');
 await named(editor,'Cancel').click();await editor.waitFor({state:'detached'});assert.equal(await active(),'Scheduler');
 await page.waitForFunction(()=>document.activeElement?.textContent==='Review event draft');
 await named(tabs,'Calendar').click();await grid.waitFor();
 await grid.locator('.dc-timed[data-event-id=E2]').waitFor();
 assert.deepEqual(await dates(),week);assert.equal(await active(),'Calendar');
 assert.deepEqual(writes,[]);assert.deepEqual(fixture.denied,[]);
 console.log(JSON.stringify({pass:true,chrome:page.context().browser().version(),week,resourceReads:busyReads.length,coverage:['partial','unknown'],draftWrites:writes.length}));
});
