import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {captureCalendarGeometry,calendarGeometrySelectors} from './rea-parity-capture.mjs';

const actor='calendar-stage123-fixture',zone='Asia/Seoul',calendarId='calendar-stage123-personal';
const calendar={id:calendarId,ownerId:actor,kind:'personal',permission:'edit',name:'검증용 캘린더',zone};
const allDay={
 id:'calendar-stage123-all-day',kind:'event',calendarId,title:'검증용 종일 일정',canEdit:false,
 time:{allDay:true,zone,startDate:'2026-12-05',endDateExclusive:'2026-12-06'}
};
const ranges=[];
function route({actor:requestActor,method,url}){
 assert.equal(requestActor,actor);
 assert.equal(method,'GET');
 switch(url.pathname){
  case '/api/phase2/v1/calendar/view-preferences':
   return {zone,defaultView:'week',options:{weekStart:1,weekNumbers:true}};
  case '/api/phase2/v1/calendars':
   return {calendars:[calendar]};
  case '/api/phase2/v1/calendar/availability':
   return {calendars:[{calendarId,state:'known',busy:[]}]};
  case '/api/phase2/v1/calendar/events':{
   const q=url.searchParams,start=q.get('startDate'),end=q.get('endDateExclusive');
   assert.equal(q.get('zone'),zone);
   assert.deepEqual(q.getAll('calendarId'),[calendarId]);
   assert.equal(q.get('invitationMode'),'include');
   ranges.push([start,end]);
   return {events:allDay.time.startDate<end&&allDay.time.endDateExclusive>start?[allDay]:[]};
  }
  default:throw Error('Unexpected Calendar route: '+url.pathname);
 }
}

await withModuleBrowser({actor,route},async(page,base)=>{
 const grid=page.locator('.dc-grid'),day=date=>grid.locator('.dc-day[data-date="'+date+'"]');
 const choose=name=>page.locator('.dc-modes').getByRole('button',{name,exact:true}).click();
 const mount=(date,extra='')=>page.goto(base+'?reference&actor='+actor+'&locale=ko&fixture-now='+date+'T02:00:00Z'+extra);
 const checkRange=async(mode,start,last,end,days)=>{
  await page.waitForFunction(({mode,start,last,days})=>{
   const g=document.querySelector('.dc-grid'),cells=g.querySelectorAll('.dc-day');
   return g.dataset.mode===mode&&cells.length===days&&cells[0]?.dataset.date===start&&cells[days-1]?.dataset.date===last;
  },{mode,start,last,days});
  assert.deepEqual(ranges.at(-1),[start,end]);
 };
 const setOptions=options=>page.evaluate(options=>window.__calendarModule.applyPreferences({options}),options);
 const weekdays=()=>grid.locator('.dc-month-weekday').allTextContents();
 const weeks=()=>grid.locator('.dc-month-week').allTextContents();
 const allDayEntry=()=>grid.getByRole('button',{name:'종일 · 검증용 종일 일정',exact:true});
 const captureMonth=width=>captureCalendarGeometry(page,'calendar-stage123-month-ko-'+width,calendarGeometrySelectors,'#app');
 const near=(a,b)=>Math.abs(a-b)<0.15;

 // Match the known 1788px main-window content origin in this module-only mount.
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  const q=new URLSearchParams(location.search);
  if(!q.has('mobile')&&!q.has('editor-only')){
   const app=document.querySelector('#app');
   app.style.margin='6px 6px 6px 180px';
   app.style.height='calc(100dvh - 12px)';
  }
 },{once:true}));
 await page.setViewportSize({width:1788,height:653});
 await mount('2026-12-05');
 await grid.locator('.dc-day').first().waitFor();
 await choose('월');
 await checkRange('month','2026-11-30','2027-01-03','2027-01-04',35);
 assert.deepEqual(await weekdays(),['월','화','수','목','금','토','일']);
 assert.deepEqual(await weeks(),['49','50','51','52','53']);
 assert.equal(await day('2026-12-05').locator('h4').innerText(),'5');
 assert.equal(await allDayEntry().count(),1);

 for(const width of [1788,1920,1000]){
  await page.setViewportSize({width,height:653});
  const geometry=await grid.evaluate(g=>{
   const box=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
   return {
    grid:box(g),clientWidth:g.clientWidth,weekdays:[...g.querySelectorAll('.dc-month-weekday')].map(box),
    dates:[...g.querySelectorAll('.dc-day')].map(box),weeks:[...g.querySelectorAll('.dc-month-week')].map(box),
    overflow:g.scrollWidth>g.clientWidth||document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.deepEqual(geometry.grid.slice(0,3),[456,127,width-462]);
  assert.deepEqual(geometry.dates[0].slice(0,2),[484,159]);
  assert.equal(geometry.overflow,false);
  for(const [i,[x,y,w,h]] of geometry.weekdays.entries()){
   assert.ok(near(x,geometry.dates[i][0])&&near(w,geometry.dates[i][2]));
   assert.deepEqual([y,h],[127,32]);
  }
  for(const [i,week] of geometry.weeks.entries()){
   assert.deepEqual(week,[456,geometry.dates[i*7][1],28,geometry.dates[i*7][3]]);
  }
  const [lastX,,lastW]=geometry.dates[6];
  assert.ok(near(lastX+lastW,geometry.grid[0]+geometry.clientWidth));
  await captureMonth(width);
 }

 const heading=day('2026-12-05').locator('h4');
 await heading.press('Enter');
 await checkRange('day','2026-12-05','2026-12-05','2026-12-06',1);
 assert.equal(await heading.evaluate(e=>e===document.activeElement),true);
 assert.equal(await allDayEntry().count(),1);
 await page.locator('.dc-more summary[aria-label="캘린더 추가 기능"]').click();
 await page.locator('.dc-more-menu').getByRole('button',{name:'일정 목록',exact:true}).click();
 await checkRange('agenda','2026-12-05','2026-12-05','2027-01-04',1);
 assert.equal(await allDayEntry().count(),1);
 await choose('월');
 await setOptions({weekStart:0});
 await checkRange('month','2026-11-29','2027-01-02','2027-01-03',35);
 assert.deepEqual(await weekdays(),['일','월','화','수','목','금','토']);
 assert.deepEqual(await weeks(),['49','50','51','52','53']);
 await setOptions({weekNumbers:false});
 await grid.locator('.dc-month-week').first().waitFor({state:'detached'});
 assert.deepEqual(await weekdays(),['일','월','화','수','목','금','토']);
 const noGutter=await grid.evaluate(g=>{
  const box=e=>e.getBoundingClientRect(),first=box(g.querySelector('.dc-day')),outer=box(g);
  return [first.x-outer.x,first.y-outer.y];
 });
 assert.deepEqual(noGutter,[0,32]);

 for(const [anchor,start,last,end,count] of [
  ['2021-02-19','2021-02-01','2021-02-28','2021-03-01',4],
  ['2026-08-31','2026-07-27','2026-09-06','2026-09-07',6]
 ]){
  await mount(anchor);
  await grid.locator('.dc-day').first().waitFor();
  await choose('월');
  await checkRange('month',start,last,end,count*7);
  assert.equal((await weeks()).length,count);
 }
 console.log('PASS CAL-REA-MONTH-EDITOR-02 Month geometry, week preference, 4/5/6 rows, all-day and keyboard Day/Agenda');

 await page.setViewportSize({width:960,height:680});
 await mount('2026-12-05','&editor-only');
 const editor=page.locator('.dc-event-editor[open]');
 await editor.waitFor();
 await editor.locator('.dc-editor-hours').waitFor();
 assert.equal(await editor.getByLabel('제목',{exact:true}).inputValue(),'');
 assert.equal(await editor.getByLabel('종일',{exact:true}).isChecked(),false);
 const cancel=editor.getByRole('button',{name:'취소',exact:true}),save=editor.getByRole('button',{name:'저장',exact:true});
 const [c,s,footer]=await Promise.all([cancel.boundingBox(),save.boundingBox(),editor.locator('.dc-dialog-actions').boundingBox()]);
 assert.ok(near(s.x-c.x-c.width,12)&&near(c.y,s.y)&&near(s.x+s.width,footer.x+footer.width));
 await captureCalendarGeometry(page,'calendar-stage123-blank-ko-960',{
  editor:'.dc-event-editor',titlebar:'.dc-editor-titlebar',fields:'.dc-event-editor :is(input,textarea,select)',
  actions:'.dc-event-editor button',footer:'.dc-dialog-actions',footerActions:'.dc-dialog-actions button',availability:'.dc-editor-availability'
 },'#app');
 await cancel.focus();
 await page.keyboard.press('Tab');
 assert.equal(await save.evaluate(e=>e===document.activeElement),true);
 await cancel.click();
 await editor.waitFor({state:'detached'});
 console.log('PASS CAL-REA-MONTH-EDITOR-02 Korean blank editor, grouped footer and keyboard order at 960x680');

 await page.setViewportSize({width:390,height:844});
 await mount('2026-12-05','&mobile');
 await grid.locator('.dc-day').first().waitFor();
 await choose('삼일');
 await checkRange('three','2026-12-05','2026-12-07','2026-12-08',3);
 assert.equal(await allDayEntry().count(),1);
 assert.deepEqual(await grid.evaluate(g=>({
  axis:g.querySelector('.dc-time-axis').getBoundingClientRect().width,
  tracks:g.querySelectorAll('.dc-day>.dc-time-track').length,
  monthChrome:g.querySelectorAll('.dc-month-weekday,.dc-month-week').length
 })),{axis:44,tracks:3,monthChrome:0});
 console.log('PASS CAL-REA-MONTH-EDITOR-02 mobile three-day and all-day fixture');
});
