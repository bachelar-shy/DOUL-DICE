import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
import {createTaskPreview} from '../services/task-integration/preview.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-task-management-ui-'));
const preview=await createTaskPreview({source:process.env.DICE_TASK_SOURCE,python:process.env.DICE_TASK_PYTHON,accounts:{minh:'demo1',jiwon:'demo2'}});
const svc=createDice({database:join(dir,'dice.sqlite'),taskPreview:preview});let browser,base;
const local=hours=>new Date(Date.now()+(hours+7)*3600000).toISOString().slice(0,16);
try{
 base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const p=await browser.newPage({viewport:{width:1500,height:900},locale:'en-US'});p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>room==='general'&&!entryPending);await p.locator('#nav-tasks').click();await p.locator('.task-row').first().waitFor();
 const button=name=>p.getByRole('button',{name,exact:true});const dialog=p.locator('#task-manage-dialog');const field=name=>dialog.locator('[name='+name+']');
 const open=async name=>{await button(name).click();await dialog.waitFor({state:'visible'})};
 const save=async()=>{await dialog.locator('#task-manage-submit').click();await dialog.waitFor({state:'hidden'});await p.waitForFunction(()=>!taskBusy)};
 await p.locator('#tasks-new').click();await p.locator('#tasks-title').fill('SYNTHETIC lifecycle');await p.locator('#tasks-submit').click();await p.getByRole('heading',{name:'SYNTHETIC lifecycle'}).waitFor();
 await open('Edit task');await field('title').fill('SYNTHETIC updated');await save();await p.getByRole('heading',{name:'SYNTHETIC updated'}).waitFor();
 await p.locator('#tasks-detail select[name=priority]').selectOption('high');await p.waitForFunction(()=>!taskBusy&&taskView.tasks.find(x=>x.id===taskSelected)?.task_priority==='high');
 const day=local(48).slice(0,10);await p.locator('#tasks-detail input[name=planned_on]').fill(day);await p.locator('#tasks-detail input[name=planned_on]').press('Tab');await p.waitForFunction(()=>!taskBusy&&taskView.tasks.find(x=>x.id===taskSelected)?.planned_on);
 await open('Hold task');await field('reason').selectOption({index:1});await save();await button('Resume task').click();await p.waitForFunction(()=>!taskBusy&&taskView.tasks.find(x=>x.id===taskSelected)?.status==='active');
 await open('Change deadline');await field('custom').fill(local(5));await save();
 await open('Save template');await field('name').fill('SYNTHETIC template');await save();await button('SYNTHETIC template').waitFor();
 await open('Task history');await dialog.locator('.task-history-line').first().waitFor();await save();
 await open('Create recurring tasks');await field('first_due').fill(local(30));await field('count').fill('3');await dialog.getByRole('button',{name:'Preview dates'}).click();await dialog.locator('#task-recurrence-preview div').nth(2).waitFor();await save();await p.waitForFunction(()=>taskView.tasks.filter(x=>x.title==='SYNTHETIC updated').length===4);
 await open('Create recurring tasks');await field('mode').selectOption('rule');await field('first_due').fill(local(25));await field('last_due').fill(local(24*31));await dialog.getByRole('button',{name:'Preview dates'}).click();await dialog.locator('#task-recurrence-preview div').nth(1).waitFor();await save();await p.waitForFunction(()=>taskView.recurrence_rules.length===1&&taskView.recurrence_rules[0].generated===1&&taskView.tasks.some(x=>x.recurrence_rule_id===taskView.recurrence_rules[0].id));
 await button('Calendar').click();await p.locator('#tasks-calendar .task-calendar-grid button').first().waitFor();await open('Save filter');await field('name').fill('SYNTHETIC filter');await save();await button('SYNTHETIC filter').waitFor();
 if(process.env.DICE_TASK_EVIDENCE){await mkdir(process.env.DICE_TASK_EVIDENCE,{recursive:true});await p.screenshot({path:join(process.env.DICE_TASK_EVIDENCE,'tasks-calendar-management.png')})}
 await button('My tasks').click();await p.locator('.task-row').filter({hasText:'SYNTHETIC updated'}).first().click();
 const id=await p.evaluate(()=>taskSelected);await open('Delete task');await field('note').fill('SYNTHETIC removal reason');await save();await button('Deleted tasks').click();await p.locator('.task-row[data-task-id="'+id+'"]').click();await p.getByText('SYNTHETIC removal reason',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,edit:true,priority:true,planned:true,holdResume:true,deadline:true,template:true,history:true,batchRecurrence:true,ruleDefinition:true,firstOccurrenceGenerated:true,calendar:true,savedFilter:true,twoStageDelete:true,deletedHistory:true,pageErrors:errors}));
}finally{if(browser)await browser.close();if(base)await svc.close();await rm(dir,{recursive:true,force:true});await rm(preview.root,{recursive:true,force:true})}
