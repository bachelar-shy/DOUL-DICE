// Inspect an empty thread on a disposable self message. Never submit a thread reply.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-thread-observe-'));
let app,browser;
try{
 app=createDice({database:join(dir,'fixture.sqlite')});
 const base=await app.start();assert.equal(new URL(base).hostname,'127.0.0.1');
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1788,height:755},locale:'en-US'}),errors=[];
 page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));

 await page.goto(base);await page.getByRole('button',{name:'Continue as Minh',exact:true}).click();
 await page.waitForFunction(()=>room==='general'&&!entryPending&&!workflowSyncBusy);
 await page.locator('#nav-create').click();await page.locator('#create-self').click();
 await page.waitForFunction(()=>rooms.find(r=>r.id===room)?.kind==='self'&&!entryPending);
 const marker='__DICE_REA_SELF_TEST_20261202__';
 await page.locator('#text').fill(marker);await page.locator('#send').click();
 await page.locator('#timeline .message').filter({hasText:marker}).locator('.bubble').click({button:'right'});
 await page.locator('#message-menu').getByRole('menuitem',{name:'Reply in thread',exact:true}).click();
 const panel=page.locator('#thread-panel');await panel.locator('.empty-list').waitFor();await page.waitForTimeout(1000);
 const detail=await panel.evaluate(el=>({focus:document.activeElement.id,composer:el.querySelector('textarea').value,
  controls:Array.from(el.querySelectorAll('input,textarea,button,[role=checkbox]'),b=>[b.id,b.type,b.getAttribute('aria-label')]),
  checkboxes:el.querySelectorAll('input[type=checkbox],[role=checkbox]').length}));
 assert.equal(detail.composer,'');assert.equal(detail.checkboxes,1);assert.equal(await page.locator('#thread-share-to-chat').isChecked(),false);
 await page.locator('#thread-text').fill('Fixture unsent reply');
 await page.keyboard.press('Escape');
 await panel.waitFor({state:'hidden'});
 const afterEscape=await page.evaluate(()=>({visible:!document.getElementById('thread-panel').classList.contains('hidden'),
  focusedRoot:document.activeElement.closest('[data-message-id]')?.dataset.messageId??null}));
 const root=page.locator('#timeline .message').filter({hasText:marker});
 assert.equal(afterEscape.focusedRoot,await root.getAttribute('data-message-id'));
 await root.locator('.bubble').click({button:'right'});
 await page.locator('#message-menu').getByRole('menuitem',{name:'Reply in thread',exact:true}).click();
 assert.equal(await page.locator('#thread-text').inputValue(),'Fixture unsent reply');
 await page.locator('#thread-text').fill('Synthetic shared browser reply');
 await page.locator('#thread-share-to-chat').check();
 await page.locator('#thread-send').click();
 await page.locator('#thread-messages').getByText('Synthetic shared browser reply',{exact:true}).waitFor();
 await page.locator('#timeline').getByText('Synthetic shared browser reply',{exact:true}).waitFor();
 assert.equal(await page.locator('#timeline').getByText('Synthetic shared browser reply',{exact:true}).count(),1);
 assert.equal(await page.locator('#thread-share-to-chat').isChecked(),false);
 await page.locator('#thread-text').fill('Synthetic thread only browser reply');
 await page.locator('#thread-send').click();
 await page.locator('#thread-messages').getByText('Synthetic thread only browser reply',{exact:true}).waitFor();
 assert.equal(await page.locator('#timeline').getByText('Synthetic thread only browser reply',{exact:true}).count(),0);
 await page.locator('#thread-close').click();
 await panel.waitFor({state:'hidden'});assert.deepEqual(errors,[]);
 console.log('PASS explicit thread share and thread-only browser delivery',JSON.stringify({browser:browser.version(),detail,afterEscape}));
}finally{try{await browser?.close();await app?.close()}finally{await rm(dir,{recursive:true,force:true})}}
