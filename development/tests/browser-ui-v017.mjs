import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v017-ui-'));let browser;
const calls=[];
const svc=createDice({database:join(dir,'test.sqlite'),translationProvider:async(text,target)=>{calls.push({text,target});await new Promise(r=>setTimeout(r,text==='Stale text'?700:180));return {text:'QA '+target+': '+text,source:'en'}}});
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light',acceptDownloads:true}),b=await browser.newPage({viewport:{width:390,height:844},locale:'en-US',colorScheme:'dark',isMobile:true,hasTouch:true});
 const errors=[];for(const p of [a,b]){p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base)]);await a.locator('[data-user=minh]').click();await b.locator('[data-user=jiwon]').click();await a.waitForFunction(()=>!entryPending&&translationEnabled&&readers.length===2);await b.waitForFunction(()=>!entryPending&&translationEnabled&&readers.length===2);
 await a.locator('#compose-more').click();await a.locator('#compose-more-menu').getByRole('button',{name:'Translate as you type',exact:true}).click();
 await a.locator('#draft-translation-dialog').waitFor();assert.equal(await a.locator('dialog[open]').count(),0);
 await a.locator('#text').fill('Stale text');await a.waitForFunction(()=>draftTranslationInFlight);
 await a.locator('#text').fill('Current text');await a.waitForFunction(()=>document.getElementById('draft-translation-apply').disabled);
 await a.locator('#draft-translation-result').getByText('QA en: Current text',{exact:true}).waitFor();assert.ok(!((await a.locator('#draft-translation-result').textContent()).includes('Stale')));
 await a.locator('#draft-translation-mode').selectOption('both');assert.equal(await a.locator('#draft-translation-apply').textContent(),'Insert');
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'inline-translation.png')})}
 await a.locator('#draft-translation-apply').click();assert.equal(await a.locator('#text').inputValue(),'Current text\n\nQA en: Current text');assert.equal(await a.locator('#draft-translation-dialog').isVisible(),false);
 // Re-enable translation and replace; no implicit send.
 await a.locator('#text').fill('Replace me');await a.locator('#draft-translate').click();await a.locator('#draft-translation-mode').selectOption('translation');await a.locator('#draft-translation-target').selectOption('ko');await a.locator('#draft-translation-result').getByText('QA ko: Replace me',{exact:true}).waitFor();await a.locator('#draft-translation-apply').click();assert.equal(await a.locator('#text').inputValue(),'QA ko: Replace me');assert.equal(await a.locator('.message').count(),0);
 console.log('PASS inline composer translation: stale result rejected, original+translation insert, replace, no automatic send');
 await a.locator('#send-options').click();await a.locator('#send-with-modifier').click();assert.equal(await a.evaluate(()=>workflowPrefs.send),'modifier-enter');await a.locator('#text').press('Enter');assert.ok((await a.locator('#text').inputValue()).includes('\n'));await a.locator('#text').fill('Mobile long press QA');await a.locator('#text').press('Control+Enter');
 const message=b.locator('.message').filter({has:b.locator('.bubble').getByText('Mobile long press QA',{exact:true})});await message.locator('.bubble').waitFor();assert.equal(await message.locator('.msg-actions').isVisible(),false);
 // Use Chrome's real touch input dispatch, not direct DOM listener calls.
 const rect=await message.locator('.bubble').boundingBox();const cdp=await b.context().newCDPSession(b);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});await b.locator('#message-menu').waitFor();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 if(process.env.DICE_UI_EVIDENCE)await b.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'mobile-long-press.png')});
 await b.locator('#message-menu').getByRole('menuitem',{name:'React',exact:true}).tap();await b.locator('#reaction-picker').getByRole('button',{name:'🤝',exact:true}).tap();
 const chip=a.locator('.reaction-chip').filter({hasText:'🤝'});await chip.getByRole('button',{name:'Jiwon',exact:true}).waitFor();await chip.getByRole('button',{name:'Jiwon',exact:true}).click();
 await a.locator('#reaction-profile-body').getByText('Jiwon',{exact:true}).waitFor();await a.locator('#reaction-profile-close').click();assert.equal(await chip.getByRole('button',{name:'🤝',exact:true}).getAttribute('aria-pressed'),'false');
 console.log('PASS mobile touch long press, full reaction picker, reaction name profile without changing reaction');
 await a.locator('#file-input').setInputFiles([{name:'QA.txt',mimeType:'text/plain',buffer:Buffer.from('Bounded text preview QA')},{name:'QA.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nSynthetic file metadata fixture')}]);await a.locator('#attachment-name').getByText('QA.pdf',{exact:true}).waitFor();await a.locator('#send').click();
 await a.locator('.file-name').getByText('QA.txt',{exact:true}).waitFor();await a.locator('.file-name').getByText('QA.txt',{exact:true}).click();await a.waitForFunction(()=>document.getElementById('text-preview-body').textContent==='Bounded text preview QA');await a.locator('#text-preview-close').click();
 await a.locator('.file-name').getByText('QA.pdf',{exact:true}).click();await a.locator('#file-information-body').getByText('QA.pdf',{exact:true}).waitFor();assert.ok(await a.locator('#file-information-body').getByText('Preview is not available for this file type.',{exact:true}).isVisible());await a.locator('#file-information-close').click();
 if(process.env.DICE_UI_EVIDENCE)await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'desktop-v017.png')});
 console.log('PASS clickable file cards, existing safe text preview, unsupported type explicitly indicated');
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
