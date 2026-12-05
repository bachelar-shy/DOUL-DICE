import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v016-workspace-'));const svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const pages=await Promise.all([browser.newPage({locale:'en-US',viewport:{width:1440,height:900}}),browser.newPage({locale:'en-US',viewport:{width:1440,height:900}}),browser.newPage({locale:'en-US',viewport:{width:1440,height:900}})]);
 const [a,b,c]=pages,errors=[];for(const p of pages){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all(pages.map(p=>p.goto(base)));await a.locator('[data-user=minh]').click();await b.locator('[data-user=jiwon]').click();await c.locator('[data-user=minh]').click();await Promise.all(pages.map(p=>p.waitForFunction(()=>!entryPending&&readers.length===2)));
 await a.locator('#text').fill('Cross device draft QA');
 await a.waitForFunction(()=>synced.get('general')?.base?.text==='Cross device draft QA');
 await c.waitForFunction(()=>document.getElementById('text').value==='Cross device draft QA');
 assert.equal(await b.locator('#text').inputValue(),'');
 await a.locator('#send').click();await b.locator('.bubble').getByText('Cross device draft QA',{exact:true}).waitFor();await c.waitForFunction(()=>document.getElementById('text').value==='');
 console.log('PASS account-scoped cross-browser draft synchronization and send clears current version');
 await a.locator('#text').fill('Scheduled browser QA');await a.locator('#send-options').click();await a.locator('#schedule-open').click();await a.locator('#schedule-dialog').waitFor();
 await a.locator('#schedule-form button[type=submit]').click();await a.locator('#scheduled-bar').getByText(/Scheduled message/).waitFor();
 await a.locator('#scheduled-bar').getByRole('button',{name:'Edit',exact:true}).click();await a.locator('#schedule-text').fill('Scheduled browser revised');await a.locator('#schedule-form button[type=submit]').click();await a.locator('#schedule-dialog').waitFor({state:'hidden'});
 await a.locator('#scheduled-bar').getByRole('button',{name:'Edit',exact:true}).click();a.once('dialog',d=>d.accept());await a.locator('#schedule-now').click();
 await b.locator('.bubble').getByText('Scheduled browser revised',{exact:true}).waitFor();await a.locator('#scheduled-bar').waitFor({state:'hidden'});
 console.log('PASS schedule creation, edit and send now');
 const msg=a.locator('.message').filter({has:a.locator('.bubble').getByText('Scheduled browser revised',{exact:true})});
 await msg.locator('.bubble').click({button:'right'});await a.locator('#message-menu').getByRole('menuitem',{name:'Flag message',exact:true}).click();
 await a.locator('#feed-list [data-filter=flagged]').click();await a.locator('#flagged-list').getByText(/Scheduled browser revised/).waitFor();await a.locator('#feed-list [data-filter=all]').click();
 await a.locator('#rooms [data-room=general]').click({button:'right'});await a.locator('#room-context-menu').getByRole('menuitem',{name:'Archive chat',exact:true}).click();await a.waitForFunction(()=>document.getElementById('room-mode').value==='archived');await a.locator('#rooms [data-room=general]').waitFor();assert.equal(await a.locator('#room-mode').inputValue(),'archived');
 await a.locator('#nav-messages').click();assert.equal(await a.locator('#rooms [data-room=general]').count(),0);
 await b.locator('#text').fill('Wake archived chat');await b.locator('#send').click();await a.locator('#rooms [data-room=general]').waitFor();
 console.log('PASS global important messages, archive and new-message return');
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'workspace.png')})}
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
