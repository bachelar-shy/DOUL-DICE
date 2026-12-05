import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-filter-resize-')),svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const p=await browser.newPage({viewport:{width:1600,height:900},locale:'en-US'});p.setDefaultTimeout(12000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>room==='general'&&!entryPending&&!workflowSyncBusy);
 const width=async s=>(await p.locator(s).boundingBox()).width;
 const initial={nav:await width('.rail'),list:await width('.sidebar'),feed:await width('#feed-column')};
 async function drag(dx,cancel=false){const b=await p.locator('#feed-divider').boundingBox();await p.mouse.move(b.x+b.width/2,b.y+100);await p.mouse.down();await p.mouse.move(b.x+b.width/2+dx,b.y+100,{steps:6});if(cancel)await p.locator('#feed-divider').evaluate(el=>el.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1,bubbles:true})));await p.mouse.up();await p.waitForFunction(()=>!workflowSyncBusy)}
 await p.locator('#text').fill('SYNTHETIC unchanged draft');
 await drag(40);
 const expanded=await width('#feed-column');assert.ok(Math.abs(expanded-initial.feed-40)<=1);
 assert.ok(Math.abs(await width('.rail')-initial.nav)<=1&&Math.abs(await width('.sidebar')-initial.list)<=1);
 await drag(-60,true);assert.ok(Math.abs(await width('#feed-column')-expanded)<=1);
 await drag(56-expanded);assert.equal(await p.locator('#app').getAttribute('data-feed'),'icons');assert.equal(await width('#feed-column'),48);
 await p.locator('#feed-divider').focus();await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>!workflowSyncBusy);assert.equal(await p.locator('#app').getAttribute('data-feed'),'full');assert.ok(Math.abs(await width('#feed-column')-expanded)<=1);
 await drag(15-expanded);assert.equal(await p.locator('#app').getAttribute('data-feed'),'hidden');assert.equal(await p.locator('#feed-column').isVisible(),false);
 assert.equal(await p.evaluate(()=>document.activeElement.id),'filter-toggle');
 await p.locator('#filter-toggle').click();await p.waitForFunction(()=>!workflowSyncBusy);assert.ok(Math.abs(await width('#feed-column')-expanded)<=1);
 assert.equal(await p.locator('#text').inputValue(),'SYNTHETIC unchanged draft');
 await p.reload();await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>room==='general'&&!entryPending&&!workflowSyncBusy);
 assert.ok(Math.abs(await width('#feed-column')-expanded)<=1);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({status:'pass',independent_filter_width:true,cancel_reverts:true,icons_restore_width:true,hidden_restore_width:true,keyboard_focus:true,reload_preserves:true,draft_preserved:true}));
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
