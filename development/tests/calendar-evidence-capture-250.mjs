import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';

// Synthetic, in-memory API only. Run from the repository root; this is a
// candidate capture and does not claim that the archived original was replayed.
const actor='calendar-evidence-250-fixture',zone='Asia/Seoul',calendarId='calendar-evidence-250-personal';
const calendar={id:calendarId,ownerId:actor,kind:'personal',permission:'edit',name:'검증용 캘린더',zone};
const allDay={id:'e250-all-day',calendarId,kind:'event',title:'종일 기준 일정',canEdit:false,
 time:{allDay:true,zone,startDate:'2026-12-07',endDateExclusive:'2026-12-08'}};
const timed=(id,title,startsAt,endsAt)=>({id,calendarId,organizerId:actor,kind:'event',title,canEdit:true,state:'confirmed',revision:1,
 time:{allDay:false,zone,startsAt,endsAt}});
const events=[allDay,
 timed('e250-overlap-a','겹침 일정 A','2026-12-07T01:00:00+00:00','2026-12-07T02:00:00+00:00'),
 timed('e250-overlap-b','겹침 일정 B','2026-12-07T01:30:00+00:00','2026-12-07T02:30:00+00:00')];

function route({actor:requestActor,method,url}){
 assert.equal(requestActor,actor);
 const path=url.pathname.slice('/api/phase2/v1'.length);
 if(method!=='GET')throw Error(`Unexpected fixture write ${method} ${path}`);
 if(path==='/calendar/view-preferences')return {zone,defaultView:'week',options:{weekStart:1,weekNumbers:true,workingHours:{enabled:false,start:480,end:1080}}};
 if(path==='/calendars')return {calendars:[calendar]};
 if(path==='/calendar/availability')return {calendars:[{calendarId,state:'known',busy:[]}]};
 if(path==='/calendar/events'){
  assert.equal(url.searchParams.get('zone'),zone);
  assert.deepEqual(url.searchParams.getAll('calendarId'),[calendarId]);
  assert.equal(url.searchParams.get('invitationMode'),'include');
  const start=url.searchParams.get('startDate'),end=url.searchParams.get('endDateExclusive');
  return {events:events.filter(e=>e.time.allDay?e.time.startDate<end&&e.time.endDateExclusive>start:
   e.time.startsAt.slice(0,10)<end&&e.time.endsAt.slice(0,10)>=start)};
 }
 throw Error(`Unexpected fixture route ${method} ${path}`);
}

await withModuleBrowser({actor,route},async(page,base)=>{
 const observations={schema:'calendar-evidence-capture-250/v1',evidenceClass:'candidate synthetic mounted observation',
  conditions:{locale:'ko',weekStart:'Monday (1)',zone,anchor:'2026-12-07',viewports:[{width:1788,height:653},{width:1000,height:653}]},captures:[]};
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  const app=document.querySelector('#app');app.style.margin='6px 6px 6px 180px';app.style.height='calc(100dvh - 12px)';
 },{once:true}));
 await page.setViewportSize({width:1788,height:653});
 await page.goto(`${base}/?reference&actor=${actor}&locale=ko&fixture-now=2026-12-07T02:00:00Z`);
 const grid=page.locator('.dc-grid');await grid.locator('.dc-day').first().waitFor();
 const mode=name=>page.locator('.dc-modes').getByRole('button',{name,exact:true});
 const measureAxis=()=>grid.evaluate(g=>{
  const axis=g.querySelector('.dc-time-axis'),clip=axis.getBoundingClientRect(),root=g.getBoundingClientRect();
  const visible=e=>{const r=e.getBoundingClientRect(),top=Math.max(r.top,clip.top,root.top),bottom=Math.min(r.bottom,clip.bottom,root.bottom);
   return {text:e.textContent.trim(),box:{x:r.x,y:r.y,width:r.width,height:r.height},visibleBox:{x:Math.max(r.left,clip.left,root.left),y:top,width:Math.max(0,Math.min(r.right,clip.right,root.right)-Math.max(r.left,clip.left,root.left)),height:Math.max(0,bottom-top)},clipped:top>r.top||bottom<r.bottom,visible:bottom>top&&Math.min(r.right,clip.right,root.right)>Math.max(r.left,clip.left,root.left)};
  };
  return {scrollTop:g.scrollTop,scrollLeft:g.scrollLeft,gridBox:{x:root.x,y:root.y,width:root.width,height:root.height},
   axisBox:{x:clip.x,y:clip.y,width:clip.width,height:clip.height},labels:[...axis.querySelectorAll('.dc-hour')].map(visible),
   visibleLabels:[...axis.querySelectorAll('.dc-hour')].filter(e=>visible(e).visible).map(visible)};
 });
 const before=await measureAxis();
 await grid.evaluate(g=>{g.scrollTop=173});
 await page.waitForFunction(()=>document.querySelector('.dc-grid')?.scrollTop===173);
 const after=await measureAxis();
 assert.notEqual(after.scrollTop,before.scrollTop,'vertical scroll must change the measured offset');
 assert.ok(before.visibleLabels.length>0&&after.visibleLabels.length>0,'axis labels must actually intersect the clipped viewport');
 observations.captures.push({kind:'week-axis-scroll',viewport:{width:1788,height:653},before,after});

 await page.setViewportSize({width:1000,height:653});
 await mode('주').click();
 await page.waitForFunction(()=>document.querySelector('.dc-grid')?.dataset.mode==='week');
 await grid.evaluate(g=>{g.scrollTop=300});
 await page.waitForFunction(()=>document.querySelector('.dc-grid')?.scrollTop===300);
 const narrow=await grid.evaluate(g=>{
  const clip=g.getBoundingClientRect(),box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,
   intersectsViewport:r.right>clip.left&&r.left<clip.right&&r.bottom>clip.top&&r.top<clip.bottom}};
  const timed=[...g.querySelectorAll('.dc-timed:not(.dc-overflow-events)')].map(e=>({id:e.dataset.eventId??e.getAttribute('data-event-id')??e.textContent.trim(),label:e.getAttribute('aria-label')||e.textContent.trim(),box:box(e),trackDate:e.closest('.dc-time-track')?.dataset.date}));
  const tracks=[...g.querySelectorAll('.dc-day .dc-time-track')];
  return {gridBox:box(g),clientWidth:g.clientWidth,scrollWidth:g.scrollWidth,scrollTop:g.scrollTop,scrollLeft:g.scrollLeft,
   horizontalReachability:g.scrollWidth>g.clientWidth,dayDates:[...g.querySelectorAll('.dc-day')].map(e=>e.dataset.date),
   eventBoxes:timed,trackBounds:tracks.map(e=>({date:e.dataset.date,box:box(e)})),
   overlapCandidates:timed.filter(e=>e.trackDate==='2026-12-07')};
 });
 assert.equal(narrow.dayDates.length,7);
 assert.equal(narrow.overlapCandidates.length,2,'both same-day timed overlap events must be mounted');
 assert.ok(narrow.overlapCandidates.every(e=>e.box.intersectsViewport),'overlap event boxes must be reachable in the 1000px capture');
 observations.captures.push({kind:'narrow-week-overlap-reachability',viewport:{width:1000,height:653},...narrow});

 const dates=()=>grid.locator('.dc-day').evaluateAll(nodes=>nodes.map(n=>n.dataset.date));
 const state=async label=>({step:label,mode:await grid.getAttribute('data-mode'),anchor:await grid.getAttribute('data-anchor'),
  dates:await dates(),focusedDate:await page.evaluate(()=>document.activeElement?.matches('h4[role=button]')?document.activeElement.closest('.dc-day')?.dataset.date:null),
  focusedControl:await page.evaluate(()=>({tag:document.activeElement?.tagName,text:document.activeElement?.textContent?.trim()||'',aria:document.activeElement?.getAttribute('aria-label')||''})),
  range:await page.locator('.dc-toolbar strong').innerText()});
 const initial=await state('Week initial');
 const focusDate=grid.locator('.dc-day[data-date="2026-12-07"] h4[role=button]');await focusDate.focus();await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.dc-grid')?.dataset.mode==='day');
 const day=await state('Day via focused date Enter');
 assert.equal(day.focusedDate,'2026-12-07','keyboard date activation should retain focus on selected date');
 await mode('월').click();await page.waitForFunction(()=>document.querySelector('.dc-grid')?.dataset.mode==='month');
 const month=await state('Month');
 await mode('주').click();await page.waitForFunction(()=>document.querySelector('.dc-grid')?.dataset.mode==='week');
 const restored=await state('Week restored');
 assert.equal(restored.anchor,initial.anchor);assert.deepEqual(restored.dates,initial.dates);
 observations.captures.push({kind:'mode-date-focus-range-retention',viewport:{width:1000,height:653},states:[initial,day,month,restored]});
 console.log(JSON.stringify(observations,null,2));
});
