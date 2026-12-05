import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-social-browser-'));const svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await (await browser.newContext({viewport:{width:1440,height:900},locale:'en-US',acceptDownloads:true})).newPage();
 const b=await (await browser.newContext({viewport:{width:393,height:852},locale:'en-US',isMobile:true,hasTouch:true,acceptDownloads:true})).newPage();
 const errors=[];for(const p of [a,b]){p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base)]);await a.getByRole('button',{name:'Continue as Minh'}).click();await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await a.locator('#roomname').getByText('General',{exact:true}).waitFor();await b.locator('#roomname').getByText('General',{exact:true}).waitFor();
 await a.locator('#text').fill('Synthetic QA root ');await a.locator('#text').press('End');
 await a.locator('#mention-toggle').click();await a.locator('#mention-picker').getByRole('button',{name:'Jiwon',exact:true}).click();
 const first=await a.locator('#text').inputValue();assert.ok(first.includes('@Jiwon'));await a.locator('#send').click();
 const am=a.locator('.message').filter({has:a.locator('.bubble').getByText(first.trim(),{exact:true})});
 const bm=b.locator('.message').filter({hasText:'Synthetic QA root'});
 await bm.locator('.mention-flag').getByText('Mentioned you',{exact:true}).waitFor();
 await bm.locator('.bubble').click({button:'right'});await b.locator('#message-menu').getByRole('menuitem',{name:'React',exact:true}).click();await b.locator('#reaction-picker').getByRole('button',{name:'👍',exact:true}).click();
 await a.locator('.reaction-chip').getByText('Jiwon',{exact:true}).waitFor();
 await a.locator('.reaction-chip').getByRole('button',{name:'👍',exact:true}).click();
 await b.waitForFunction(()=>[...document.querySelectorAll('.reaction-chip')].some(x=>x.textContent.includes('Minh')&&x.textContent.includes('Jiwon')));
 await b.locator('.reaction-chip').filter({hasText:'Minh'}).getByRole('button',{name:'👍',exact:true}).click();
 await a.locator('.reaction-chip').getByText('Minh',{exact:true}).waitFor();
 console.log('PASS mention and two-user reaction add/remove');
 await a.locator('#text').fill('Main draft stays');
 await a.locator('.message').filter({hasText:'Synthetic QA root'}).locator('.bubble').click({button:'right'});
 await a.locator('#message-menu').getByRole('menuitem',{name:'Reply in thread',exact:true}).click();
 await a.locator('#thread-panel').waitFor({state:'visible'});
 await a.locator('#thread-text').fill('Separate thread text');await a.locator('#thread-send').click();
 await b.locator('.thread-link').getByText('1 thread replies',{exact:true}).waitFor();
 await b.locator('.thread-link').click();
 await b.locator('#thread-messages').getByText('Separate thread text',{exact:true}).waitFor();
 assert.equal(await a.locator('#text').inputValue(),'Main draft stays');
 assert.equal(await a.locator('#timeline .bubble').getByText('Separate thread text',{exact:true}).count(),0);
 await b.locator('#thread-text').fill('Mobile thread reply');await b.locator('#thread-send').click();
 await a.locator('#thread-messages').getByText('Mobile thread reply',{exact:true}).waitFor();
 await a.locator('#thread-close').click();await b.locator('#thread-close').click();
 console.log('PASS independent thread panel, two-user replies, preserved main draft');
 await a.locator('#text').fill('');const bytes=Buffer.from('synthetic file body');
 await a.locator('#file-input').setInputFiles({name:'qa.txt',mimeType:'text/plain',buffer:bytes});
 await a.locator('#attachment-name').getByText('qa.txt',{exact:true}).waitFor();
 await a.locator('#send').click();
 await b.locator('.file-card .file-name').getByText('qa.txt',{exact:true}).waitFor();
 const downloadEvent=b.waitForEvent('download');await b.locator('.file-card').getByRole('button',{name:'Download file'}).click();
 const downloaded=await downloadEvent;assert.equal(downloaded.suggestedFilename(),'qa.txt');assert.deepEqual(await readFile(await downloaded.path()),bytes);
 console.log('PASS file picker, send and authenticated byte-for-byte download');
 // Hide the root only for the recipient. Sender keeps the message and thread.
 await bm.locator('.bubble').click({button:'right'});
 await b.locator('#message-menu').getByRole('menuitem',{name:'Delete for me',exact:true}).click();
 await b.locator('#confirm-ok').click();await bm.waitFor({state:'hidden'});
 assert.equal(await a.locator('#timeline .bubble').getByText(first.trim(),{exact:true}).count(),1);
 await b.locator('#search-toggle').click();await b.locator('#search-query').fill('Synthetic QA root');await b.locator('#search-form').getByRole('button',{name:'Find'}).click();
 await b.locator('#search-results').getByText('No results',{exact:true}).waitFor();await b.locator('#search-close').click();
 // Recall attachment: both clients see a tombstone and no download control.
 const file=a.locator('.message').filter({has:a.locator('.file-card .file-name').getByText('qa.txt',{exact:true})});
 await file.locator('.file-card').click({button:'right'});await a.locator('#message-menu').getByRole('menuitem',{name:'Recall message',exact:true}).click();
 await a.locator('#confirm-ok').click();await b.locator('.message.recalled .bubble').getByText('Message recalled',{exact:true}).waitFor();
 assert.equal(await b.locator('.file-card').count(),0);
 await a.locator('#search-toggle').click();await a.locator('#search-query').fill('qa.txt');await a.locator('#search-form').getByRole('button',{name:'Find'}).click();
 await a.locator('#search-results').getByText('No results',{exact:true}).waitFor();await a.locator('#search-close').click();
 console.log('PASS per-user hide, recipient recall, removed file and search visibility');
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'social-desktop.png')});await b.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'social-mobile.png')})}
 assert.deepEqual(errors,[]);console.log('PASS v0.0.7 browser social scenario');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
