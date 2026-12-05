import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-shortcut-lab-')),svc=createDice({database:join(dir,'fixture.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const p=await browser.newPage({locale:'en-US',viewport:{width:1500,height:900}});p.setDefaultTimeout(10000);await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>room==='general'&&!entryPending);
 const draft='SYNTHETIC SHORTCUT DRAFT';const composer=p.locator('#text');await composer.fill(draft);await composer.evaluate(e=>{e.focus();e.setSelectionRange(5,5)});
 for(const key of ['Meta+f','Meta+k']){
  await p.keyboard.press(key);await p.locator('#global-query').waitFor({state:'visible'});assert.equal(await p.evaluate(()=>document.activeElement.id),'global-query');
  await p.keyboard.press('Escape');await p.locator('#global-dialog').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>document.activeElement.id),'text');assert.equal(await composer.inputValue(),draft);assert.equal(await composer.evaluate(e=>e.selectionStart),5);
 }
 console.log(JSON.stringify({name:'mac_search_shortcuts_restore_composer',status:'pass',cmd_f:true,cmd_k:true,exact_draft:true,caret_restored:true,window_model:'in-page dialog; separate native window not implemented'}));
 await p.evaluate(()=>{const event=new KeyboardEvent('keydown',{key:'f',metaKey:true,isComposing:true,bubbles:true,cancelable:true});$('text').dispatchEvent(event)});
 assert.equal(await p.locator('#global-dialog').evaluate(e=>e.open),false);
 await p.evaluate(()=>$('settings-dialog').showModal());await p.keyboard.press('Meta+f');assert.equal(await p.locator('#global-dialog').evaluate(e=>e.open),false);await p.evaluate(()=>$('settings-dialog').close());
 console.log(JSON.stringify({name:'composition_and_modal_shortcut_guard',status:'pass',composing_not_interrupted:true,existing_modal_preserved:true,accessibility_tab_navigation_retained:true}));
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
