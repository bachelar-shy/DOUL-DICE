// Optional read-only visual capture inside an authenticated synthetic fixture.
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {addDays,monthGridRange,startOfWeek} from '../apps/web/calendar/time-grid.js';
export async function captureParity(page,name,selectors={}){
 const dir=process.env.DICE_PARITY_CAPTURE_DIR;if(!dir)return;
 const geometry=await page.evaluate(selectors=>{const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(n=>Math.round(n*10)/10)};
 return {viewport:[innerWidth,innerHeight],rects:Object.fromEntries(Object.entries(selectors).map(([k,s])=>[k,[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).slice(0,50).map(e=>({frame:box(e),selected:e.getAttribute('aria-selected')??e.getAttribute('aria-pressed'),disabled:e.disabled??null}))])),documentOverflow:document.documentElement.scrollWidth>innerWidth}},selectors);
 await writeFile(join(dir,name+'.json'),JSON.stringify(geometry,null,2));await page.screenshot({path:join(dir,name+'.png')})
}
export const calendarGeometrySelectors={
 rail:'#app>.rail',sidebar:'.dc-sidebar',header:'.dc-header',toolbar:'.dc-toolbar',modes:'.dc-modes button',
 axis:'.dc-time-axis',grid:'.dc-grid',days:'.dc-day',dayHeader:'.dc-day-head',events:'.dc-timed',
 monthWeekdays:'.dc-month-weekday',monthWeeks:'.dc-month-week',monthDates:'[data-mode=month] .dc-day>h4'
};
export async function captureCalendarGeometry(page,name,selectors=calendarGeometrySelectors,rootSelector='#phase2-workspace'){
 const dir=process.env.DICE_PARITY_CAPTURE_DIR;if(!dir)return;
 const geometry=await page.locator(rootSelector).evaluate((root,selectors)=>{
  const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(n=>Math.round(n*10)/10)};
  const grid=root.querySelector('.dc-grid'),focused=document.activeElement,editor=root.querySelector('.dc-event-editor[open]');
  const label=e=>e.getAttribute('aria-label')??(e.labels?.length?[...e.labels].map(x=>x.innerText).join(' ')
   :e.matches('button:not(.dc-event),h3,h4,.dc-month-weekday')?e.innerText.trim():null);
  const rects=Object.fromEntries(Object.entries(selectors).map(([key,selector])=>[key,[...document.querySelectorAll(selector)]
   .filter(e=>e.getClientRects().length).slice(0,50).map(e=>({
    frame:box(e),selected:e.getAttribute('aria-selected')??e.getAttribute('aria-pressed'),disabled:e.disabled??null,
    label:label(e)||null,date:e.dataset.date??e.closest('.dc-day')?.dataset.date??null,
    text:['monthDates','monthWeeks','monthWeekdays'].includes(key)?e.innerText.trim():undefined
   }))]));
  const context={
   anchor:grid.dataset.anchor,weekStart:Number(grid.dataset.weekStart),locale:grid.lang,viewerZone:grid.dataset.zone,
   mode:grid.dataset.mode,selectedMode:root.querySelector('.dc-modes [aria-pressed=true]')?.textContent??null,
   weekNumbers:root.querySelector('.dc-toolbar strong')?.textContent.includes(' · W')??false,
   editor:editor?(root.classList.contains('dc-editor-only')?'dedicated':'in-place'):null,
   focused:root.contains(focused)?label(focused)||null:null,
   gridScroll:[grid.scrollLeft,grid.scrollTop],gridClient:[grid.clientWidth,grid.clientHeight]
  };
  if(editor){
   context.blankTitle=editor.querySelector('.dc-event-title input').value==='';
   context.allDay=editor.querySelector('input[type=checkbox]').checked;
   context.dates=[...editor.querySelectorAll('input[type=date]')].map(e=>e.value);
   context.times=[...editor.querySelectorAll('input[type=time]')].map(e=>e.value);
   context.formScroll=editor.querySelector('form').scrollTop;
  }
  return {viewport:[innerWidth,innerHeight],context,rects,documentOverflow:document.documentElement.scrollWidth>innerWidth};
 },selectors);
 await writeFile(join(dir,name+'.json'),JSON.stringify(geometry,null,2));
 await page.screenshot({path:join(dir,name+'.png')});
}
export async function captureCalendarParity(page){
 if(!process.env.DICE_PARITY_CAPTURE_DIR)return;
 const root=page.locator('#phase2-workspace'),old=page.viewportSize();
 const selectors=calendarGeometrySelectors;
 // Read the selected date from the sidebar and the week start from fixture preferences.
 const anchor=await root.locator('.dc-mini-day[aria-pressed=true]').getAttribute('aria-label');
 assert.match(anchor,/^\d{4}-\d{2}-\d{2}$/);
 const weekStart=await page.evaluate(async ()=>(await api('/api/phase2/v1/calendar/view-preferences')).options.weekStart);
 assert.ok(weekStart===0||weekStart===1);
 const weekFirst=startOfWeek(anchor,weekStart);
 const [monthFirst,monthEnd]=monthGridRange(anchor,weekStart);
 const expected={Day:[anchor],Week:Array.from({length:7},(_,i)=>addDays(weekFirst,i)),Month:[]};
 for(let day=monthFirst;day<monthEnd;day=addDays(day,1))expected.Month.push(day);
 const inspectMode = async mode => {
  const dates=expected[mode];
  const state = await root.evaluate(el => {
   const grid = el.querySelector('.dc-grid');
   const cells = [...grid.querySelectorAll(':scope > .dc-day')];
   return {
    dates:cells.map(d=>d.dataset.date),mode:grid.dataset.mode,axisTicks:grid.querySelectorAll('.dc-time-axis .dc-hour').length,tracks:grid.querySelectorAll('.dc-day > .dc-time-track').length,
    context:{anchor:grid.dataset.anchor,weekStart:Number(grid.dataset.weekStart),locale:grid.lang,zone:grid.dataset.zone},
    monthHeadings:grid.dataset.mode==='month'?cells.map(d=>d.querySelector(':scope > h4').getAttribute('aria-label')):null,
    monthWeekdays:[...grid.querySelectorAll('.dc-month-weekday')].map(d=>d.textContent),
    monthWeeks:[...grid.querySelectorAll('.dc-month-week')].map(d=>Number(d.textContent)),
    selected:[...el.querySelectorAll('.dc-modes [aria-pressed=true]')].map(b=>b.textContent),
    header:el.querySelector('.dc-toolbar strong').textContent,
    eventCount:grid.querySelectorAll('[data-event-id]').length
   };
  });
  assert.deepEqual(state.selected,[mode]);
  assert.equal(state.mode,mode.toLowerCase());
  assert.equal(state.context.anchor,anchor);
  assert.equal(state.context.weekStart,weekStart);
  assert.deepEqual(state.dates,dates);
  assert.equal(state.axisTicks,mode==='Month'?0:24);
  assert.equal(state.tracks,mode==='Month'?0:dates.length);
  if(mode==='Month'){
   assert.ok(state.header.startsWith(anchor.slice(0,7)));
   const weekday=new Intl.DateTimeFormat(state.context.locale,{weekday:'short',timeZone:'UTC'});
   const dateHeading=new Intl.DateTimeFormat(state.context.locale,{weekday:'short',month:'numeric',day:'numeric',timeZone:'UTC'});
   assert.deepEqual(state.monthWeekdays,dates.slice(0,7).map(day=>weekday.format(new Date(day+'T12:00:00Z'))));
   assert.deepEqual(state.monthHeadings,dates.map(day=>dateHeading.format(new Date(day+'T12:00:00Z'))));
  }else assert.ok(state.header.startsWith(dates[0]) && state.header.includes(dates.at(-1)));
  return state;
 };
 const audit = {anchor,weekStart,before:await inspectMode('Week'),states:{}};
 for(const mode of ['Day','Month','Week']){
  await page.setViewportSize({width:1788,height:653});
  await root.locator('.dc-modes').getByRole('button',{name:mode,exact:true}).click();
  await page.waitForFunction(({mode,count})=>{
   const root=document.querySelector('#phase2-workspace');
   const grid=root.querySelector('.dc-grid');
   return grid.dataset.mode===mode.toLowerCase()&&grid.querySelectorAll(':scope > .dc-day').length===count&&
    [...root.querySelectorAll('.dc-modes button[aria-pressed=true]')].some(b=>b.textContent===mode);
  },{mode,count:expected[mode].length});
  audit.states[mode]=await inspectMode(mode);
  const name='calendar-'+mode.toLowerCase();
  await captureCalendarGeometry(page,name+(mode==='Week'?'-1788':''),selectors);
  if(mode==='Month'){
   for(const width of [1920,1000]){
    await page.setViewportSize({width,height:653});
    await captureCalendarGeometry(page,name+'-'+width,selectors);
   }
  }
 }
 for(const width of [1920,1400,1000]){await page.setViewportSize({width,height:653});await captureCalendarGeometry(page,'calendar-week-'+width,selectors)}

 assert.deepEqual(audit.states.Week.dates,audit.before.dates);
 assert.equal(audit.states.Week.header,audit.before.header);
 await writeFile(join(process.env.DICE_PARITY_CAPTURE_DIR,'mode-audit.json'),JSON.stringify(audit,null,2));
 await page.setViewportSize({width:1788,height:653});
 for(const [label,selector,name] of [['Rooms','text=Room availability','rooms'],['Scheduler','.dc-availability-table','scheduler']]){await root.getByRole('button',{name:label,exact:true}).click();await root.locator(selector).first().waitFor();await captureParity(page,'calendar-'+name,{...selectors,table:'.dc-availability-table',rows:'.dc-availability-table tr'})}
 await root.getByRole('button',{name:'Calendar',exact:true}).click();await root.locator('.dc-time-axis').waitFor();await captureParity(page,'calendar-return',selectors);await page.setViewportSize(old)
}
export async function captureMailParity(page){
 if(!process.env.DICE_PARITY_CAPTURE_DIR)return;
 const old=page.viewportSize(),selectors={rail:'#app>.rail',folder:'.dm-folders',list:'.dm-list',reader:'.dm-reader',rows:'.dm-row',toolbar:'.dm-reader-actions',icons:'.dm-reader-icon'};
 for(const width of [1788,1400,1000]){await page.setViewportSize({width,height:653});const panes=await page.locator('.dm-native-shell').evaluate(e=>['.dm-folders','.dm-reader'].map(s=>e.querySelector(s).getBoundingClientRect().y));assert.ok(panes.every(y=>Math.abs(y-6)<=1),JSON.stringify({width,panes}));await captureParity(page,'mail-'+width,selectors)}
 await page.setViewportSize(old)
}
