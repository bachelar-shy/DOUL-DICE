import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v011-browser-'));const svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'});
 const b=await browser.newPage({viewport:{width:393,height:852},locale:'en-US',colorScheme:'light',isMobile:true,hasTouch:true});
 const c=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'});
 const errors=[];for(const p of [a,b,c]){p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base),c.goto(base+'/admin')]);await a.getByRole('button',{name:'Continue as Minh'}).click();await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await a.waitForFunction(()=>!entryPending&&readers.length===2);await b.waitForFunction(()=>!entryPending&&readers.length===2);
 // User-reported defect: actual typed @ (not toolbar).
 await a.locator('#text').pressSequentially('@Ji',{delay:50});await a.locator('#mention-picker').getByRole('option',{name:'Jiwon',exact:true}).waitFor();
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'typed-mention.png'),timeout:25000})}
 await a.locator('#text').press('ArrowDown');await a.locator('#text').press('Enter');assert.equal(await a.locator('#text').inputValue(),'@Jiwon ');
 assert.equal(await a.locator('#mention-picker').isVisible(),false);assert.equal(await a.locator('.message').count(),0);
 await a.locator('#text').pressSequentially('please review');await a.locator('#send').click();await b.locator('.mention-token').getByText('@Jiwon',{exact:true}).waitFor();await b.locator('.mention-flag').getByText('Mentioned you',{exact:true}).waitFor();
 await b.locator('#text').fill('@Mi');await b.locator('#mention-picker').getByRole('option',{name:'Minh',exact:true}).click();await b.locator('#text').pressSequentially(' mobile reply');await b.locator('#send').click();await a.locator('.mention-token').getByText('@Minh',{exact:true}).waitFor();
 // Plain text, including user name, must not turn into an explicit mention without selection.
 await a.locator('#text').fill('@Jiwon');await a.locator('#mention-picker').waitFor();await a.locator('#text').press('Escape');await a.locator('#send').click();await b.locator('.message .bubble').getByText('@Jiwon',{exact:true}).last().waitFor();assert.equal(await b.locator('.mention-flag:not(.hidden)').count(),1);
 console.log('PASS typed @, filter, keyboard and pointer selection, separate send, recipient highlight and plain-text negative');
 // Non-administrator cannot enter; fixture admin accesses isolated console.
 await c.getByRole('button',{name:'Continue as Jiwon'}).click();await c.locator('#login-error').getByText('Administrator permission required').waitFor();
 await c.getByRole('button',{name:'Continue as Minh'}).click();await c.locator('#console').waitFor();await c.locator('.metric').first().waitFor();
 await c.getByRole('button',{name:'Departments',exact:true}).click();await c.getByRole('button',{name:'Create department',exact:true}).click();await c.locator('[name=name]').fill('Synthetic Design');await c.locator('#edit-form button[type=submit]').click();await c.getByRole('cell',{name:'Synthetic Design',exact:true}).waitFor();
 await c.getByRole('button',{name:'Employees & roles',exact:true}).click();const row=c.locator('tbody tr').filter({hasText:'Jiwon'});await row.getByRole('button',{name:'Edit profile'}).click();await c.locator('[name=department_id]').selectOption({label:'Synthetic Design'});await c.locator('[name=job_title]').fill('QA architect');await c.locator('#edit-form button[type=submit]').click();await row.getByText('QA architect',{exact:true}).waitFor();
 if(process.env.DICE_UI_EVIDENCE)await c.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'admin-employees.png'),timeout:25000});
 await c.getByRole('button',{name:'Audit log',exact:true}).click();await c.getByRole('cell',{name:'employee.profile',exact:true}).waitFor();console.log('PASS admin console, permission denial, department and employee edit/audit');
 // Group owner edits only; announcement propagates.
 await a.locator('#details-toggle').click();await a.getByRole('button',{name:'Save group name',exact:true}).waitFor();await a.getByRole('textbox',{name:'Announcement',exact:true}).fill('Synthetic announcement QA');await a.getByRole('button',{name:'Save announcement',exact:true}).click();
 await b.locator('#details-toggle').click();await b.locator('.group-announcement').getByText('Synthetic announcement QA',{exact:true}).waitFor();assert.equal(await b.getByRole('button',{name:'Save announcement',exact:true}).count(),0);
 await b.locator('#details-close').click();a.on('dialog',d=>d.accept());await a.getByRole('button',{name:'Remove member',exact:true}).click();
 await b.waitForFunction(()=>!rooms.some(r=>r.id==='general')&&rendered.size===0);
 assert.equal(await b.locator('#timeline .bubble').count(),0);console.log('PASS group owner controls, announcement, permission and removal clears recipient view');
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
