import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v012-browser-'));const svc=createDice({database:join(dir,'test.sqlite'),translationProvider:async(text,target)=>({text:'QA '+target+': '+text,source:'ko'})});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'});
 const b=await browser.newPage({viewport:{width:393,height:852},locale:'en-US',colorScheme:'light',isMobile:true,hasTouch:true});
 const c=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'});
 const errors=[];for(const p of [a,b,c]){p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base)]);await a.getByRole('button',{name:'Continue as Minh'}).click();await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await a.waitForFunction(()=>!entryPending&&readers.length===2);await b.waitForFunction(()=>!entryPending&&readers.length===2);
 await a.locator('#text').fill('QA draft survives reload');await a.reload();await a.getByRole('button',{name:'Continue as Minh'}).click();await a.waitForFunction(()=>!entryPending&&readers.length===2);assert.equal(await a.locator('#text').inputValue(),'QA draft survives reload');
 await a.locator('#text').fill('도면 검토');await a.locator('#draft-translate').click();await a.locator('#draft-translation-result').getByText('QA en: 도면 검토',{exact:true}).waitFor();await a.locator('#draft-translation-apply').click();assert.equal(await a.locator('#text').inputValue(),'QA en: 도면 검토');await a.locator('#text').fill('도면 검토');await a.locator('#send').click();
 await b.locator('.bubble').getByText('도면 검토',{exact:true}).waitFor();await b.locator('.message').filter({hasText:'도면 검토'}).locator('.bubble').click({button:'right'});
 await b.locator('#message-menu').getByRole('menuitem',{name:'Translate',exact:true}).click();
 await b.locator('.translated-text').getByText('QA en: 도면 검토',{exact:true}).waitFor();
 await b.locator('.translation-more').click();await b.getByRole('menuitem',{name:'Hide original text',exact:true}).click();assert.equal(await b.locator('.bubble.translation-original-hidden').count(),1);
 await b.locator('.translation-more').click();await b.getByRole('menuitem',{name:'Show original text',exact:true}).click();assert.equal(await b.locator('.bubble.translation-original-hidden').count(),0);
 console.log('PASS session draft reload, confirmed draft translation, incoming translation and original toggle (stub provider)');
 const mid=await a.evaluate(()=>[...rendered.values()].find(x=>x.m.text==='도면 검토')?.m.id);
 await c.goto(base+'/?room=general&message='+mid);await c.getByRole('button',{name:'Continue as Jiwon'}).click();await c.locator('.message.highlight').getByText('도면 검토',{exact:true}).waitFor();console.log('PASS authenticated deep link');
 const png=Buffer.from(await a.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;return canvas.toDataURL().split(',')[1]}),'base64');
 await a.locator('#file-input').setInputFiles([{name:'one.png',mimeType:'image/png',buffer:png},{name:'two.png',mimeType:'image/png',buffer:png}]);await a.locator('#attachment-name').getByText('one.png',{exact:true}).waitFor();
 await a.locator('#text').fill('QA image pair');await a.locator('#send').click();
 await b.locator('.image-thumb').first().waitFor();await b.locator('.image-thumb').first().click();await b.locator('#image-dialog').waitFor();await b.locator('#viewer-image').waitFor();
 assert.equal(await b.locator('#viewer-counter').textContent(),'1 / 2');await b.locator('#viewer-next').click();await b.locator('#viewer-image').waitFor();assert.equal(await b.locator('#viewer-name').textContent(),'two.png');
 const fitWidth=await b.locator('#viewer-image').evaluate(img=>img.getBoundingClientRect().width);assert.equal(fitWidth,160);
 await b.locator('#viewer-in').click();assert.equal(await b.locator('#viewer-zoom').textContent(),'125%');assert.equal(await b.locator('#viewer-image').evaluate(img=>img.getBoundingClientRect().width),200);
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await b.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'v012-mobile-image.png')});}
 await b.locator('#viewer-close').click();console.log('PASS authenticated mobile image gallery, next and zoom');
 await a.locator('#details-toggle').click();await a.getByRole('button',{name:'Save announcement',exact:true}).waitFor();await a.getByRole('textbox',{name:'Announcement',exact:true}).fill('QA announcement');await a.getByRole('button',{name:'Save announcement',exact:true}).click();
 await b.locator('#announcement-text').getByText('QA announcement',{exact:true}).waitFor();
 await a.getByLabel('Restrict forwarding and downloads',{exact:true}).check();await a.getByRole('button',{name:'Save policy',exact:true}).click();
 await b.waitForFunction(()=>document.querySelector('.chat').dataset.sharing==='restricted');assert.equal(await b.locator('.file-download:visible').count(),0);
 await b.locator('.message').filter({hasText:'QA image pair'}).locator('.bubble').click({button:'right'});assert.equal(await b.locator('#message-menu').getByRole('menuitem',{name:'Forward',exact:true}).count(),0);
 await a.locator('#details-close').click();
 if(process.env.DICE_UI_EVIDENCE)await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'v012-desktop.png')});
 console.log('PASS announcement and app-level sharing controls');
 await c.goto(base+'/admin');await c.getByRole('button',{name:'Continue as Minh'}).click();await c.getByText('Translation service',{exact:true}).waitFor();await c.getByRole('button',{name:'Departments',exact:true}).click();await c.getByText('Organization structure',{exact:true}).waitFor();
 if(process.env.DICE_UI_EVIDENCE)await c.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'v012-admin-tree.png')});
 assert.deepEqual(errors,[]);console.log('PASS admin translation metrics and organization tree');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
