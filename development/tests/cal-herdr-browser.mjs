import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';

// Mounted candidate regression with a synthetic actor and no database.
const actor='cal-herdr-fixture',calendarId='cal-herdr-personal',zone='Asia/Bangkok';
const calendar={id:calendarId,ownerId:actor,kind:'personal',permission:'edit',name:'Synthetic calendar',zone};
const event=(id,title,time)=>({id,title,calendarId,kind:'event',canEdit:false,time:{zone,...time}});
const timed=(id,title,start,end)=>event(id,title,{allDay:false,startsAt:start+'+07:00',endsAt:end+'+07:00'});
const allDay=(id,title,startDate,endDateExclusive)=>event(id,title,{allDay:true,startDate,endDateExclusive});
const events=[
 allDay('leading','Leading all-day spillover','2026-11-28','2026-11-30'),
 timed('overnight','Overnight spillover','2026-11-29T23:30:00','2026-11-30T01:00:00'),
 allDay('trailing','Trailing all-day spillover','2027-01-01','2027-01-03'),
 allDay('boundary','January 3 all-day event','2027-01-03','2027-01-04'),
 ...[1,2,3].map(i=>allDay('all-'+i,'All-day fixture '+i,'2026-12-06','2026-12-08')),
 timed('lane-a','First lane','2026-12-06T10:00:00','2026-12-06T11:00:00'),
 timed('lane-b','Second lane','2026-12-06T10:15:00','2026-12-06T11:00:00'),
 timed('last-day','Read me','2026-12-12T10:00:00','2026-12-12T11:00:00'),
 ...[1,2,3,4,5].map(i=>timed('dense-'+i,'Dense fixture '+i,'2026-12-06T13:00:00','2026-12-06T14:00:00'))
];
const ranges=[];
function route({actor:requestActor,method,url}){
 assert.equal(requestActor,actor);
 assert.equal(method,'GET');
 if(url.pathname==='/api/phase2/v1/calendar/view-preferences')return {zone,defaultView:'week',options:{weekStart:1}};
 if(url.pathname==='/api/phase2/v1/calendars')return {calendars:[calendar]};
 assert.equal(url.pathname,'/api/phase2/v1/calendar/events');
 const q=url.searchParams,start=q.get('startDate'),end=q.get('endDateExclusive');
 assert.equal(q.get('zone'),zone);
 assert.deepEqual(q.getAll('calendarId'),[calendarId]);
 assert.equal(q.get('invitationMode'),'include');
 ranges.push([start,end]);
 return {events:events.filter(({time})=>time.allDay
  ? time.startDate<end&&time.endDateExclusive>start
  : Date.parse(time.startsAt)<Date.parse(end+'T00:00:00+07:00')&&Date.parse(time.endsAt)>Date.parse(start+'T00:00:00+07:00'))};
}

await withModuleBrowser({actor,route},async(page,base)=>{
 const grid=page.locator('.dc-grid'),day=date=>grid.locator('.dc-day[data-date="'+date+'"]');
 const modeButton=mode=>page.locator('.dc-modes').getByRole('button',{name:mode,exact:true});
 const choose=mode=>modeButton(mode).click();
 const weekStart=value=>page.evaluate(weekStart=>window.__calendarModule.applyPreferences({options:{weekStart}}),value);
 const mount=date=>page.goto(base+'?reference&actor='+actor+'&fixture-now='+date+'T02:00:00Z');
 async function expectRange(mode,start,last,endExclusive,count){
  await page.waitForFunction(({mode,start,last,count})=>{
   const grid=document.querySelector('.dc-grid'),days=grid?.querySelectorAll('.dc-day');
   return grid?.dataset.mode===mode.toLowerCase()&&days.length===count&&days[0].dataset.date===start&&days[count-1].dataset.date===last;
  },{mode,start,last,count});
  assert.deepEqual(ranges.at(-1),[start,endExclusive]);
  assert.equal(await modeButton(mode).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.dc-modes button[aria-pressed=true]').count(),1);
 }

 await mount('2026-12-12');
 await expectRange('Week','2026-12-07','2026-12-13','2026-12-14',7);
 await weekStart(0);
 await expectRange('Week','2026-12-06','2026-12-12','2026-12-13',7);
 await choose('Day');
 await expectRange('Day','2026-12-12','2026-12-12','2026-12-13',1);
 await choose('Month');
 await expectRange('Month','2026-11-29','2027-01-02','2027-01-03',35);
 assert.match(await day('2026-11-29').innerText(),/Leading all-day spillover/);
 assert.match(await day('2026-11-29').innerText(),/Overnight spillover/);
 assert.match(await day('2026-11-30').innerText(),/Overnight spillover/);
 assert.match(await day('2027-01-02').innerText(),/Trailing all-day spillover/);
 assert.equal(await grid.locator('[data-event-id=boundary]').count(),0);
 for(const width of [1000,1400,1788]){
  await page.setViewportSize({width,height:653});
  const geometry=await grid.evaluate(el=>({
   rows:new Set([...el.querySelectorAll('.dc-day')].map(cell=>cell.offsetTop)).size,
   overflow:document.documentElement.scrollWidth>innerWidth
  }));
  assert.deepEqual(geometry,{rows:5,overflow:false});
 }
 await choose('Week');
 await expectRange('Week','2026-12-06','2026-12-12','2026-12-13',7);
 await choose('Day');
 await expectRange('Day','2026-12-12','2026-12-12','2026-12-13',1);

 await choose('Month');
 await expectRange('Month','2026-11-29','2027-01-02','2027-01-03',35);
 await weekStart(1);
 await expectRange('Month','2026-11-30','2027-01-03','2027-01-04',35);
 assert.equal(await day('2027-01-03').locator('[data-event-id=boundary]').count(),1);
 const spilloverHeading=day('2027-01-03').getByRole('button',{name:/1\/3/});
 await spilloverHeading.press('Space');
 await expectRange('Day','2027-01-03','2027-01-03','2027-01-04',1);
 assert.equal(await spilloverHeading.evaluate(el=>el===document.activeElement),true);
 const miniDay=page.locator('.dc-mini-day[aria-label="2027-01-04"]');
 await miniDay.press('Enter');
 await expectRange('Day','2027-01-04','2027-01-04','2027-01-05',1);
 assert.equal(await miniDay.getAttribute('aria-pressed'),'true');
 assert.equal(await miniDay.evaluate(el=>el===document.activeElement),true);

 for(const [date,start,last,end,count] of [
  ['2021-02-19','2021-02-01','2021-02-28','2021-03-01',28],
  ['2026-08-31','2026-07-27','2026-09-06','2026-09-07',42]
 ]){
  await mount(date);
  await grid.locator('.dc-day').first().waitFor();
  await choose('Month');
  await expectRange('Month',start,last,end,count);
 }
 console.log('PASS CAL-HERDR-01 synthetic month ranges, spillover, mode context and keyboard date focus');

 await mount('2026-12-06');
 await expectRange('Week','2026-11-30','2026-12-06','2026-12-07',7);
 await weekStart(0);
 await expectRange('Week','2026-12-06','2026-12-12','2026-12-13',7);
 assert.equal(await day('2026-12-06').locator('.dc-current-time').count(),1);
 assert.equal(await day('2026-12-06').getAttribute('data-today'),'true');
 const expand=page.getByRole('button',{name:'Expand all-day events',exact:true});
 const allDayList=day('2026-12-06').locator('.dc-all-day');
 assert.equal(await expand.getAttribute('aria-expanded'),'false');
 const listHeight=await allDayList.evaluate(el=>el.clientHeight);
 assert.ok(await allDayList.evaluate(el=>el.scrollHeight>el.clientHeight));
 await expand.press('Enter');
 const collapse=page.getByRole('button',{name:'Collapse all-day events',exact:true});
 assert.equal(await collapse.getAttribute('aria-expanded'),'true');
 const expanded=await allDayList.evaluate(el=>({height:el.clientHeight,content:el.scrollHeight}));
 assert.ok(expanded.height>listHeight&&expanded.content===expanded.height);
 const controlled=(await collapse.getAttribute('aria-controls')).split(' ');
 assert.equal(controlled.length,7);
 assert.ok(controlled.includes(await allDayList.getAttribute('id')));
 assert.equal(await day('2026-12-06').getByRole('button',{name:'All day · All-day fixture 3',exact:true}).count(),1);
 await collapse.press('Space');
 assert.equal(await allDayList.evaluate(el=>el.clientHeight),listHeight);
 assert.equal(await expand.evaluate(el=>el===document.activeElement),true);

 for(const width of [1000,1400,1788]){
  await page.setViewportSize({width,height:653});
  const geometry=await grid.evaluate(el=>{
   const axis=el.querySelector('.dc-time-axis'),head=el.querySelector('.dc-day>.dc-day-head');
   const before=axis.getBoundingClientRect().left;
   el.scrollLeft=120;
   el.scrollTop=400;
   const first=el.querySelector('[data-event-id=lane-a]').getBoundingClientRect();
   const second=el.querySelector('[data-event-id=lane-b]').getBoundingClientRect();
   return {horizontal:el.scrollLeft,vertical:el.scrollTop,axisShift:axis.getBoundingClientRect().left-before,
    headerOffset:head.getBoundingClientRect().top-el.getBoundingClientRect().top,
    lanesSeparate:first.right<=second.left+1,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.ok(geometry.vertical>0&&Math.abs(geometry.headerOffset)<=1&&Math.abs(geometry.axisShift)<=1,JSON.stringify(geometry));
  assert.ok(geometry.lanesSeparate&&!geometry.overflow,JSON.stringify(geometry));
 }
 const dense=grid.getByRole('button',{name:/Overlapping events \(5\)/});
 await dense.press('Enter');
 const dialog=page.locator('.dc-dense-dialog[open]');
 await dialog.waitFor();
 assert.equal(await dialog.getByRole('button',{name:/Dense fixture/}).count(),5);
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'detached'});
 assert.equal(await dense.evaluate(el=>el===document.activeElement),true);
 console.log('PASS CAL-HERDR-01 synthetic all-day expansion, pinned scroll and keyboard overlap inspection');

 const weekViewport=()=>grid.evaluate(el=>{
  const bounds=el.getBoundingClientRect();
  const axis=el.querySelector('.dc-time-axis').getBoundingClientRect();
  const right=bounds.left+el.clientLeft+el.clientWidth;
  const heads=[...el.querySelectorAll('.dc-day>.dc-day-head')].map(head=>head.getBoundingClientRect());
  return {width:bounds.width,axisWidth:axis.width,scrollLeft:el.scrollLeft,overflow:el.scrollWidth-el.clientWidth,
   visible:heads.filter(head=>head.left>=axis.right-1&&head.right<=right+1).length};
 });

 // The synthetic mount has no application chrome. Reserve the observed 180px rail and 6px inset.
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  document.querySelector('#app').style.marginInline='180px 6px';
 },{once:true}));
 await page.setViewportSize({width:1000,height:653});
 await mount('2026-12-06');
 await expectRange('Week','2026-11-30','2026-12-06','2026-12-07',7);
 const fitted={width:538,axisWidth:57,scrollLeft:0,overflow:0,visible:7};
 assert.deepEqual(await weekViewport(),fitted);
 await weekStart(0);
 await expectRange('Week','2026-12-06','2026-12-12','2026-12-13',7);
 assert.equal(await grid.getByRole('button',{name:/Overlapping events \(5\)/}).count(),1);
 const compactLanes=await day('2026-12-06').evaluate(el=>{
  const first=el.querySelector('[data-event-id=lane-a]'),second=el.querySelector('[data-event-id=lane-b]');
  return {separate:first.getBoundingClientRect().right<=second.getBoundingClientRect().left+1,titles:[first.title,second.title]};
 });
 assert.deepEqual(compactLanes,{separate:true,titles:['10:00 · First lane','10:15 · Second lane']});
 const lastDayEvent=day('2026-12-12').getByRole('button',{name:/Read me$/});
 assert.ok(await lastDayEvent.evaluate(el=>{
  const box=el.getBoundingClientRect(),title=document.createRange();
  title.setStart(el.firstChild,el.textContent.indexOf('Read me'));
  title.setEnd(el.firstChild,el.textContent.length);
  const text=title.getBoundingClientRect();
  return text.width>0&&text.left>=box.left&&text.right<=box.right&&text.bottom<=box.bottom;
 }));
 const lastHeading=day('2026-12-12').locator('.dc-day-head h4');
 await lastHeading.press('Enter');
 await expectRange('Day','2026-12-12','2026-12-12','2026-12-13',1);
 assert.equal(await lastHeading.evaluate(el=>el===document.activeElement),true);
 await choose('Week');
 await expectRange('Week','2026-12-06','2026-12-12','2026-12-13',7);

 await page.setViewportSize({width:900,height:653});
 const smaller=await grid.evaluate(el=>{
  const bounds=el.getBoundingClientRect(),right=bounds.left+el.clientLeft+el.clientWidth;
  const axis=el.querySelector('.dc-time-axis'),last=el.querySelector('.dc-day:last-child>.dc-day-head');
  const axisStart=axis.getBoundingClientRect().left;
  const lastStart=last.getBoundingClientRect().left;
  el.scrollLeft=el.scrollWidth;
  const lastEnd=last.getBoundingClientRect();
  return {scrollLeft:el.scrollLeft,axisShift:axis.getBoundingClientRect().left-axisStart,
   lastStartsOutside:lastStart>=right,lastFits:lastEnd.left>=axis.getBoundingClientRect().right-1&&lastEnd.right<=right+1,
   documentOverflow:document.documentElement.scrollWidth>innerWidth};
 });
 assert.ok(smaller.scrollLeft>0&&Math.abs(smaller.axisShift)<=1&&smaller.lastStartsOutside&&smaller.lastFits&&!smaller.documentOverflow,
  JSON.stringify(smaller));
 await page.setViewportSize({width:1000,height:653});
 assert.deepEqual(await weekViewport(),fitted);
 console.log('PASS CAL-REA-NARROW-01 seven Week bands at 1000px, visible timed title, keyboard selection and smaller desktop scrolling');
});
