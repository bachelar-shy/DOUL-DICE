import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v010-browser-'));const svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light',acceptDownloads:true});
 const b=await browser.newPage({viewport:{width:393,height:852},locale:'en-US',colorScheme:'light',isMobile:true,hasTouch:true,acceptDownloads:true});
 const errors=[];for(const p of [a,b]){p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base)]);
 await a.getByRole('button',{name:'Continue as Minh'}).click();await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await a.waitForFunction(()=>!entryPending&&!!updateRevision);await b.waitForFunction(()=>!entryPending&&!!updateRevision);
 await a.locator('#text').fill('Bold then italic <tag>');await a.locator('#format-toggle').click();
 await a.locator('#text').evaluate(el=>{el.focus();el.setSelectionRange(0,4)});await a.locator('[data-format=bold]').click();
 await a.locator('#text').evaluate(el=>{el.focus();el.setSelectionRange(10,16)});await a.locator('[data-format=italic]').click();
 assert.equal(await a.locator('#format-preview .fmt-bold').textContent(),'Bold');
 const start=Date.now();await a.locator('#send').click();await b.locator('.bubble .fmt-bold').getByText('Bold',{exact:true}).waitFor();
 assert.equal(await b.locator('.bubble .fmt-italic').textContent(),'italic');
 assert.equal(await b.locator('.bubble').getByText('Bold then italic <tag>',{exact:true}).count(),1);
 assert.ok(Date.now()-start<8000);
 console.log('PASS two-user formatted delivery with authenticated change wake');
 await a.locator('#format-toggle').click();
 const bytes=Buffer.from('two-file QA');await a.locator('#file-input').setInputFiles([{name:'one.txt',mimeType:'text/plain',buffer:bytes},{name:'two.txt',mimeType:'text/plain',buffer:Buffer.from('two')}]);
 await a.locator('#attachment-name .attachment-chip').nth(1).waitFor();
 await a.locator('#send').click();await b.locator('.file-card .file-name').getByText('two.txt',{exact:true}).waitFor();
 assert.equal(await b.locator('.file-card').count(),2);
 const download=b.waitForEvent('download');await b.locator('.file-card').nth(1).getByRole('button',{name:'Download file'}).click();assert.deepEqual(await readFile(await(await download).path()),Buffer.from('two'));
 // Test clipboard-file handling and drop (synthetic file events, not actual OS clipboard).
 await a.locator('#text').evaluate(el=>{const dt=new DataTransfer();dt.items.add(new File(['paste-test'],'paste.png',{type:'image/png'}));el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))});
 await a.locator('#attachment-name').getByText('paste.png',{exact:true}).waitFor();
 await a.locator('.composer').evaluate(el=>{const dt=new DataTransfer();dt.items.add(new File(['drop-test'],'drop.txt',{type:'text/plain'}));el.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))});
 await a.locator('#attachment-name').getByText('drop.txt',{exact:true}).waitFor();await a.locator('#attachment-remove').click();
 console.log('PASS multi-file transfer, exact download, clipboard-file and drop entry');
 const bubble=a.locator('.message').filter({hasText:'Bold then italic'}).locator('.bubble');
 await bubble.click({button:'right'});await a.locator('#message-menu').getByRole('menuitem',{name:'Flag message',exact:true}).click();
 await a.locator('#flags-toggle').click();await a.locator('#flags-list .pin-text').getByText('Bold then italic <tag>',{exact:true}).waitFor();
 assert.equal(await b.locator('.flag-marker:not(.hidden)').count(),0);await a.locator('#flags-close').click();
 await a.locator('#rooms [data-room=general]').click({button:'right'});await a.locator('#room-context-menu').getByRole('menuitem',{name:'Mark as unread'}).click();await a.locator('#rooms [data-room=general] .room-marked').waitFor();
 await a.locator('#feed-list [data-filter=unread]').click();assert.equal(await a.locator('#rooms [data-room=general]').count(),1);
 await a.locator('#feed-list [data-filter=all]').click();
 await a.locator('#labels-open').click();await a.locator('#label-name').fill('Design QA');await a.locator('#label-create-form button').click();await a.locator('#labels-list input').check();await a.waitForFunction(()=>personalLabels[0]?.rooms.includes('general'));await a.locator('#labels-close').click();
 await a.locator('#feed-list [data-filter^=label-]').click();assert.equal(await a.locator('#rooms .room').count(),1);
 await a.locator('#nav-create').click();await a.locator('#create-self').click();await a.waitForFunction(()=>rooms.find(x=>x.id===room)?.kind==='self'&&!entryPending);
 await a.locator('#text').fill('Private self note');await a.locator('#send').click();await a.locator('.bubble').getByText('Private self note',{exact:true}).waitFor();
 await b.locator('#back').click();assert.equal(await b.locator('#rooms').getByText('Saved messages',{exact:true}).count(),0);
 await a.locator('#rooms [data-room=general]').click();await a.waitForFunction(()=>!entryPending);await a.waitForFunction(()=>!rooms.find(x=>x.id==='general').marked_unread);
 console.log('PASS private flags, read mark, custom label, self-chat and clear on entry');
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.locator('#text').fill('Review this package');await a.locator('#format-toggle').click();await a.locator('#text').evaluate(el=>{el.focus();el.setSelectionRange(0,6)});await a.locator('[data-format=bold]').click();await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'desktop-composer.png'),timeout:25000,animations:'disabled'});await b.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'mobile-list.png'),timeout:25000,animations:'disabled'})}
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
