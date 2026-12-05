import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v009-browser-'));const svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();
 async function req(path,tok,method='GET',body){const r=await fetch(base+path,{method,headers:{...(tok?{Authorization:'Bearer '+tok}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.ok(r.ok,path+' '+r.status);return r.json()}
 const A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token;
 const B=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const dest=(await req('/api/rooms',A,'POST',{kind:'group',members:['jiwon'],name:'Forward QA target'})).room.id;
 for(const [tok,txt] of [[A,'QA first'],[B,'QA middle'],[A,'QA last']])await req('/api/rooms/general/messages',tok,'POST',{client_id:randomUUID(),text:txt});
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light',acceptDownloads:true});
 const b=await browser.newPage({viewport:{width:393,height:852},locale:'en-US',colorScheme:'light',isMobile:true,hasTouch:true,acceptDownloads:true});
 const errors=[];for(const p of [a,b]){p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message))}
 async function login(page,name){await page.goto(base);await page.getByRole('button',{name:'Continue as '+name}).click();await page.locator('#app').waitFor({state:'visible'});await page.waitForFunction(()=>!entryPending&&rendered.size>=3)}
 await Promise.all([login(a,'Minh'),login(b,'Jiwon')]);
 const message=(p,txt)=>p.locator('#timeline .message').filter({has:p.locator('.bubble').getByText(txt,{exact:true})});
 const menu=async(p,txt,label)=>{await message(p,txt).locator('.bubble').click({button:'right'});await p.locator('#message-menu').getByRole('menuitem',{name:label,exact:true}).click()};
 await menu(a,'QA first','Pin message');
 await b.locator('#pins-toggle').click();await b.locator('#pins-list .pin-text').getByText('QA first',{exact:true}).waitFor();
 await menu(a,'QA last','Pin message');await b.locator('#pins-list .pin-entry').nth(1).waitFor();
 assert.equal(await b.locator('#pins-list .pin-text').first().textContent(),'QA last');
 await b.locator('#pins-list .pin-entry').last().getByRole('button',{name:'Unpin message',exact:true}).click();await a.waitForFunction(()=>document.querySelectorAll('.pinned-marker:not(.hidden)').length===1);
 await b.locator('#pins-close').click();
 console.log('PASS room-wide pins, ordering and cross-user unpin on mobile');
 await a.locator('#text').fill('Preserve unsent draft');
 await menu(a,'QA first','Multiselect');
 await message(a,'QA last').locator('.message-select').click({modifiers:['Shift']});
 assert.equal(await a.locator('#selection-count').textContent(),'3 selected');
 await a.locator('#selection-forward').click();
 await a.locator('#forward-mode').selectOption('combined');
 await a.locator('#forward-room-search').fill('Forward QA target');await a.locator('#forward-rooms input').check();
 await a.locator('#forward-comment').fill('Combined forwarding QA');
 assert.equal(await a.locator('#forward-preview .forward-preview-row').count(),3);
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'forward-dialog.png'),timeout:25000})}
 await a.locator('#forward-send').click();await a.locator('#forward-dialog').waitFor({state:'hidden'});assert.equal(await a.locator('#text').inputValue(),'Preserve unsent draft');
 await b.locator('#back').click();await b.locator('#rooms [data-room="'+dest+'"]').click();await b.locator('.forward-card').waitFor();
 await b.locator('.forward-card').click();assert.equal(await b.locator('#forwarded-body .forward-preview-row').count(),3);await b.locator('#forwarded-close').click();
 await b.locator('#timeline .bubble').getByText('Combined forwarding QA',{exact:true}).waitFor();
 console.log('PASS shift range, combined preview, target selection, optional comment, recipient card and preserved draft');
 const bytes=Buffer.from('file content from v009');
 await a.locator('#text').fill('');await a.locator('#file-input').setInputFiles({name:'forward-test.txt',mimeType:'text/plain',buffer:bytes});await a.locator('#attachment-name').getByText('forward-test.txt').waitFor();await a.locator('#send').click();
 await a.locator('.file-card .file-name').getByText('forward-test.txt',{exact:true}).waitFor();await a.locator('.file-card').filter({hasText:'forward-test.txt'}).click({button:'right'});await a.locator('#message-menu').getByRole('menuitem',{name:'Forward',exact:true}).click();await a.locator('#forward-room-search').fill('Forward QA target');await a.locator('#forward-rooms input').check();await a.locator('#forward-send').click();
 await b.locator('.file-card .file-name').getByText('forward-test.txt',{exact:true}).waitFor();
 const event=b.waitForEvent('download');await b.locator('.file-card').getByRole('button',{name:'Download file'}).click();assert.deepEqual(await readFile(await (await event).path()),bytes);
 assert.equal(await b.locator('.forwarded-tag:not(.hidden)').count(),1);
 console.log('PASS individual attachment forwarding and byte-identical download');
 await menu(a,'QA first','Multiselect');await message(a,'QA middle').locator('.message-select').check();await a.locator('#selection-delete').click();await a.locator('#bulk-delete-confirm').click();
 await a.waitForFunction(()=>document.querySelectorAll('.message.hidden-message').length===2);
 await b.locator('#back').click();await b.locator('#rooms [data-room=general]').click();await message(b,'QA first').waitFor();await message(b,'QA middle').waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS atomic personal bulk hide; other client history retained');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
