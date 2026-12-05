import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-native-search-')),svc=createDice({database:join(dir,'qa.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900}});
 await ctx.addInitScript(()=>window.__diceNativeShell=true);
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>room==='general'&&!entryPending);
 await p.locator('#text').fill('SYNTHETIC searchable message');await p.locator('#send').click();await p.locator('.bubble').getByText('SYNTHETIC searchable message',{exact:true}).waitFor();
 await p.locator('#text').fill('SYNTHETIC preserved composer');await p.locator('#text').evaluate(e=>{e.focus();e.setSelectionRange(7,7)});
 const popupPromise=p.waitForEvent('popup');await p.keyboard.press('Meta+f');const child=await popupPromise;
 await child.locator('#global-dialog').waitFor({state:'visible'});
 assert.equal(await child.evaluate(()=>document.activeElement.id),'global-query');
 assert.equal(await p.locator('#global-dialog').evaluate(e=>e.open),false);
 await child.locator('#global-query').fill('searchable message');
 await child.locator('#global-results').getByText('Minh: SYNTHETIC searchable message',{exact:true}).waitFor();
 // Escape destroys the child during keydown; a subsequent Playwright keyup can race the close.
 await Promise.all([child.waitForEvent('close'),child.keyboard.down('Escape')]);await p.waitForFunction(()=>nativeSearchEntry===null);
 assert.equal(await p.locator('#text').inputValue(),'SYNTHETIC preserved composer');
 assert.equal(await p.locator('#text').evaluate(e=>e.selectionStart),7);
 assert.equal(await p.evaluate(()=>document.activeElement.id),'text');
 console.log(JSON.stringify({name:'desktop_search_separate_window_escape',status:'pass',child_authenticated:true,query_results:true,exact_draft:true,caret_restored:true}));
 const next=p.waitForEvent('popup');await p.keyboard.press('Meta+k');const second=await next;
 await second.locator('#global-dialog').waitFor({state:'visible'});await second.locator('#global-query').fill('searchable message');
 await second.locator('#global-results').getByText('Minh: SYNTHETIC searchable message',{exact:true}).click();
 await p.waitForFunction(()=>nativeSearchEntry===null);
 assert.equal(await p.locator('#text').inputValue(),'SYNTHETIC preserved composer');
 console.log(JSON.stringify({name:'desktop_search_result_returns_to_chat',status:'pass',message_selected:true,draft_preserved:true}));
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
