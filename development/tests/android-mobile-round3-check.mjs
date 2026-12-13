import assert from 'node:assert/strict';
import {monthGridRange,addDays} from '../apps/web/calendar/time-grid.js';
export async function checkMobileRound3({page,nav,fixture:f,capture,pass}){
 const fails=[];
 async function track(name,fn){try{await fn()}catch(e){fails.push(name+': '+e.message);console.error('ROUND3_FAIL '+name+' '+e.message);await capture('r3-'+name+'-failure').catch(()=>{});await page.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();if(window.diceMobileBack&&document.getElementById('app').dataset.mobileSubpage==='true')window.diceMobileBack()})}}
 const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:15000});
 await track('tasks',async()=>{
  await nav('tasks');const fab=page.locator('#mobile-task-fab');await fab.waitFor();
  const filters=page.locator('#tasks-list-tools');await filters.waitFor({state:'hidden'});await page.locator('#mobile-task-filter-toggle').click();await filters.waitFor();await page.locator('#mobile-task-filter-toggle').click();await filters.waitFor({state:'hidden'});
  pass('round3 compact Tasks filter expand/collapse; shared desktop controls preserved');
  const title='Round3 action '+Date.now();await fab.click();const d=page.locator('#tasks-create-dialog[open]');await d.locator('#tasks-title').fill(title);await d.locator('#mobile-date-expression').fill('2026-12-21 15:00');await d.locator('#mobile-date-review button').first().click();await d.locator('#mobile-date-review button').last().click();await d.locator('#tasks-submit').click();await d.waitFor({state:'hidden'});
  if(await page.locator('#mobile-task-detail-back').isVisible())await page.locator('#mobile-task-detail-back').click();
  await page.locator('#tasks-search').fill(title);const row=page.locator('.task-row').filter({hasText:title});await row.waitFor();
  const id=await row.getAttribute('data-task-id');await row.click();await page.locator('#tasks-detail').getByRole('heading',{name:title,exact:true}).waitFor();
  const child=page.locator('#tasks-detail input[aria-label="Add subtask"]');await child.fill('Synthetic subtask');await page.locator('#tasks-detail').getByRole('button',{name:'Add subtask',exact:true}).click();
  const sub=page.locator('.task-subtask').filter({hasText:'Synthetic subtask'});await sub.waitFor();await sub.locator('input').check();
  await wait(id=>taskRows().find(x=>x.id===id)?.subtasks?.some(x=>x.title==='Synthetic subtask'&&x.done),id);
  await sub.getByRole('button',{name:'Delete subtask',exact:true}).click();await page.locator('#task-manage-dialog[open] #task-manage-submit').click();await sub.waitFor({state:'detached'});
  pass('round3 actual task detail, subtask creation/check/deletion using revisions');
  await page.locator('#mobile-task-detail-back').click();const check=page.locator('.mobile-task-check[data-task-id='+JSON.stringify(id)+']');await check.click();await wait(id=>!taskRows().some(x=>x.id===id),id);
  await page.locator('#mobile-task-controls').getByRole('button',{name:'Browse',exact:true}).click();await page.locator('#mobile-task-browse').getByRole('button',{name:'Completed tasks',exact:true}).click();
  await page.locator('#tasks-search').fill(title);const re=page.locator('.mobile-task-check[data-task-id='+JSON.stringify(id)+']');await re.waitFor();assert.equal(await re.getAttribute('aria-pressed'),'true');await re.click();await wait(id=>!taskRows().some(x=>x.id===id),id);
  await page.locator('#mobile-task-controls').getByRole('button',{name:'My tasks',exact:true}).click();await row.waitFor();
  pass('round3 accessible list completion and reopen persisted across archive scope');await capture('r3-01-task-list');
 });
 if(f){
 await track('calendar',async()=>{
  await nav('calendar');await page.locator('.dc-header .dc-primary').waitFor();
  await page.getByRole('button',{name:'Day',exact:true}).click();await page.locator('.dc-grid[data-mode=day] .dc-day').first().waitFor();assert.equal(await page.locator('.dc-grid[data-mode=day] .dc-day').count(),1);
  const dayAnchor=await page.locator('.dc-grid[data-mode=day] .dc-day').getAttribute('data-date');assert.match(dayAnchor,/^\d{4}-\d{2}-\d{2}$/);
  const preferences=await page.evaluate(()=>api('/api/phase2/v1/calendar/view-preferences'));const weekStart=preferences.options?.weekStart===0?0:1;
  const [monthFirst,monthEnd]=monthGridRange(dayAnchor,weekStart),expectedDates=[];for(let d=monthFirst;d<monthEnd;d=addDays(d,1))expectedDates.push(d);
  await page.getByRole('button',{name:'Month',exact:true}).click();await page.locator('.dc-grid[data-mode=month] .dc-day').first().waitFor();assert.deepEqual(await page.locator('.dc-grid[data-mode=month] .dc-day').evaluateAll(cells=>cells.map(c=>c.dataset.date)),expectedDates);
  await page.locator('.dc-more > summary').click();await page.getByRole('button',{name:'Agenda',exact:true}).click();await page.locator('.dc-grid[data-mode=agenda]').waitFor();pass('round3 Calendar day/month/agenda navigation');
  await page.getByRole('button',{name:'Create event',exact:true}).click();const d=page.locator('.dc-event-editor[open]');await d.waitFor();
  const title='Round3 synthetic calendar '+Date.now();
  await d.getByLabel('Title',{exact:true}).fill(title);await d.getByLabel('Calendar',{exact:true}).selectOption(f.calendarId);
  const date=await d.getByLabel('Start',{exact:true}).inputValue();await d.getByLabel('Location',{exact:true}).fill('Fixture office');
  await d.locator('textarea[aria-label=Description]').fill('Fixture notes');await d.getByLabel('Repeat',{exact:true}).selectOption('daily');
  await d.getByLabel('End condition',{exact:true}).selectOption('count');await d.getByLabel('Repeat count',{exact:true}).fill('3');
  await capture('r3-02-calendar-editor');await d.getByRole('button',{name:'Save',exact:true}).click();await d.waitFor({state:'hidden'});
  const events=await page.evaluate(async({date,id,title})=>{const end=new Date(date+'T12:00Z');end.setUTCDate(end.getUTCDate()+4);const q=new URLSearchParams({startDate:date,endDateExclusive:end.toISOString().slice(0,10),zone:'Asia/Bangkok',calendarId:id});return (await api('/api/phase2/v1/calendar/events?'+q)).events.filter(e=>e.title===title)},{date,id:f.calendarId,title});
  assert.equal(events.length,3);assert.ok(events.every(e=>e.seriesRevision===1));
  pass('round3 full-screen recurring event editor, three occurrences confirmed by server');
 });
 await track('mail',async()=>{
  await nav('mail');await page.locator('.dm-native-header .mobile-drawer-toggle').waitFor();await page.locator('.dm-native-header').getByRole('button',{name:'Compose',exact:true}).click();
  const d=page.locator('.dm-native-compose[open]');await d.waitFor();const subject='Round3 synthetic draft '+Date.now();await d.getByLabel('To',{exact:true}).fill('review@example.test');await d.getByLabel('Subject',{exact:true}).fill(subject);await d.getByLabel('Message',{exact:true}).fill('Synthetic draft content');
  page.once('dialog',e=>e.dismiss());await d.getByRole('button',{name:'Cancel',exact:true}).click();await d.waitFor();assert.equal(await d.getByLabel('Message',{exact:true}).inputValue(),'Synthetic draft content');pass('round3 mobile mail cancel confirmation preserves unsaved text');
  await capture('r3-03-mail-compose');await d.getByRole('button',{name:'Save draft',exact:true}).click();await d.waitFor({state:'hidden'});
  const item=page.locator('.dm-row').filter({hasText:subject});await item.waitFor();await item.click();await d.waitFor();assert.equal(await d.getByLabel('Subject',{exact:true}).inputValue(),subject);assert.equal(await d.getByLabel('Message',{exact:true}).inputValue(),'Synthetic draft content');
  await d.getByRole('button',{name:'Cancel',exact:true}).click();await d.waitFor({state:'hidden'});pass('round3 mobile mail draft save and exact reopen (no external sending)');
 });
 await track('projects',async()=>{
  await nav('projects');const w=page.locator('#phase2-workspace.dice-execution');await w.locator('.execution-project-row[data-project-id='+JSON.stringify(f.projectId)+']').click();
  if(!await w.locator('nav').getByRole('button',{name:'Plan',exact:true}).isVisible())await w.locator('.mobile-project-toggle').click();await w.locator('nav').getByRole('button',{name:'Plan',exact:true}).click();await w.getByRole('table').getByText('Lead integrated phase',{exact:true}).waitFor();assert.equal(await w.getByRole('button',{name:'Add phase',exact:true}).count(),0);
  await w.locator('nav').getByRole('button',{name:'Overview',exact:true}).click();await w.getByRole('heading',{name:'Recorded states',exact:true}).waitFor();await capture('r3-04-projects');pass('round3 mobile Projects plan and dashboard member permissions');
 });
 }
 if(fails.length)throw Error(fails.join('\n'));
}
