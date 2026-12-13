// Disposable SQLite only. No external identity, browser profile, or message transport.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-communication-'));
const viewport={width:1788,height:755},marker='[DICE REA draft check 2026-12-02]';
const output={viewport,locale:'en-US',actor:'fixture Minh',steps:[],errors:[]};
let app,browser;
try{
 app=createDice({database:join(dir,'session.sqlite')});
 const base=await app.start();
 assert.equal(new URL(base).hostname,'127.0.0.1');
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 output.browser=browser.version();
 const page=await browser.newPage({viewport,locale:output.locale,deviceScaleFactor:1});
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>output.errors.push(e.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as Minh',exact:true}).click();
 await page.waitForFunction(()=>room==='general'&&!entryPending&&!workflowSyncBusy);
 await page.locator('#nav-create').click();await page.locator('#create-self').click();
 await page.waitForFunction(()=>rooms.find(r=>r.id===room)?.kind==='self'&&!entryPending);
 const self=await page.evaluate(()=>room);
 const text=page.locator('#text'),cdp=await page.context().newCDPSession(page);
 async function note(label){
  const value=await page.evaluate(()=>({
   room,kind:rooms.find(r=>r.id===room)?.kind,nav:document.querySelector('#app').dataset.nav,
   viewport:[innerWidth,innerHeight],focus:document.activeElement.id,feed:document.querySelector('#app').dataset.feed,
   panes:['.rail','.sidebar','.chat'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()),
   messages:document.querySelectorAll('#timeline .message').length,
   actions:[...document.querySelectorAll('.msg-actions button,#message-menu button')].filter(b=>b.getClientRects().length).map(b=>[b.ariaLabel||b.textContent,b.disabled]),
  }));
  output.steps.push({label,...value});assert.equal(value.room,self);assert.equal(value.kind,'self');
  return output.steps.at(-1);
 }
 async function read(label,expected){
  const s=await note(label);
  const {root}=await cdp.send('DOM.getDocument',{depth:1});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#text'});
  const {nodes}=await cdp.send('Accessibility.getPartialAXTree',{nodeId,fetchRelatives:false});
  const ax=nodes.find(n=>!n.ignored&&n.role?.value==='textbox');assert.ok(ax);
  s.ax=ax.value?.value??'';s.dom=await text.inputValue();s.utf8=Buffer.from(s.dom).toString('hex');
  assert.equal(s.dom,expected);assert.equal(s.ax,s.dom);assert.equal(s.messages,0);
 }
 // Match the four archived 700 ms checkpoints. DOM fill is a different mechanism from native AXValue.
 await text.fill(marker);await page.waitForTimeout(700);await read('input',marker);
 await page.locator('#nav-contacts').click();await page.waitForTimeout(700);await page.locator('#directory-title').waitFor();await note('contacts');
 await page.locator('#nav-messages').click();await page.waitForTimeout(700);await read('return',marker);
 await text.fill('');await page.waitForTimeout(700);await read('clear','');
 if(await page.locator('#app').getAttribute('data-feed')!=='hidden')await page.locator('#filter-toggle').press('Enter');
 await page.locator('#feed-column').waitFor({state:'hidden'});
 for(const [width,height] of [[1788,755],[900,650],[700,600],[1788,755]]){
  await page.setViewportSize({width,height});await note('empty selected self');
 }
 // A separate local scenario after the no-send draft round trip.
 const original='__DICE_REA_SELF_TEST_20261202__';
 await text.fill(original);await page.locator('#send').click();
 const row=page.locator('#timeline .message').filter({hasText:original});
 const bubble=row.locator('.bubble');await bubble.hover();await row.locator('.reply-button').waitFor();await note('hover');
 await bubble.click({button:'right'});await page.locator('#message-menu').waitFor();await note('context');
 await page.keyboard.press('Escape');await page.locator('#message-menu').waitFor({state:'hidden'});await note('dismiss');
 async function reply(){await bubble.hover();await row.locator('.reply-button').click();await page.locator('#reply-context').waitFor()}
 const dot=row.locator('.quote-draft-dot');
 await reply();await page.locator('#cancel-reply').click();assert.equal(await dot.isVisible(),false);
 await reply();await text.fill('Reply fixture');await page.locator('#cancel-reply').click();
 await dot.waitFor();await bubble.hover();await row.locator('.reply-button').waitFor();assert.equal(await row.locator('.reply-button').evaluate(b=>getComputedStyle(b,'::after').backgroundColor),'rgb(223, 51, 77)');assert.equal(await text.inputValue(),'');await note('stashed');
 await reply();assert.equal(await text.inputValue(),'Reply fixture');assert.equal(await dot.isVisible(),false);
 await note('restored');assert.deepEqual(output.errors,[]);output.status='pass';
}finally{
 try{await browser?.close();await app?.close()}finally{await rm(dir,{recursive:true,force:true});console.log(JSON.stringify(output))}
}
