import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v016-activity-'));const svc=createDice({database:join(dir,'test.sqlite'),translationProvider:async(text,target)=>({text:'QA '+target+': '+text,source:'en'})});let browser;
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'}),b=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'dark'});
 const errors=[];for(const p of [a,b]){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base)]);await a.locator('[data-user=minh]').click();await b.locator('[data-user=jiwon]').click();await a.waitForFunction(()=>!entryPending&&readers.length===2);await b.waitForFunction(()=>!entryPending&&readers.length===2);
 await a.locator('#text').fill('Activity test text');await a.locator('#text').focus();await b.locator('#activity-typing').getByText(/Minh/).waitFor();
 await a.locator('#send').click();await b.locator('.bubble').getByText('Activity test text',{exact:true}).waitFor();await b.locator('#rail-profile').click();await b.locator('#inbox-open').click();await b.locator('#inbox-list').getByText('Activity test text',{exact:true}).waitFor();
 await b.locator('#inbox-close').click();
 await b.locator('#rail-profile').click();await b.locator('#settings-open').click();
 await b.locator('#inbox-show-details').uncheck();await b.locator('#inbox-display-count').selectOption('dot');
 await b.locator('#settings-close').click();await b.locator('#rail-profile').click();
 await b.locator('#inbox-count.inbox-count-dot:not(.hidden)').waitFor();await b.locator('#inbox-open').click();
 await b.locator('#inbox-list').getByText('You have received a message.',{exact:true}).first().waitFor();
 assert.equal(await b.locator('#inbox-list').getByText('Activity test text',{exact:true}).count(),0);
 await b.locator('#inbox-close').click();await b.locator('#rail-profile').click();await b.locator('#settings-open').click();
 assert.equal(await b.locator('#inbox-show-details').isChecked(),false);
 await b.locator('#inbox-show-details').check();await b.locator('#inbox-display-count').selectOption('number');await b.locator('#settings-close').click();
 await b.locator('#rail-profile').click();await b.locator('#inbox-open').click();await b.locator('#inbox-list').getByText('Activity test text',{exact:true}).waitFor();
 console.log('PASS actual inbox detail masking, dot/number display and preference restoration');
 await b.locator('#inbox-read-all').click();await b.waitForFunction(()=>document.getElementById('inbox-count').classList.contains('hidden'));await b.locator('#inbox-close').click();
 console.log('PASS typing activity and inbox read');
 const msg=b.locator('.message').filter({has:b.locator('.bubble').getByText('Activity test text',{exact:true})});
 await msg.locator('.bubble').hover();await msg.locator('.reaction-trigger').hover();await b.locator('#reaction-picker').waitFor();await b.locator('#reaction-picker').getByRole('button',{name:'🤝',exact:true}).click();
 await a.locator('.reaction-chip').filter({hasText:'🤝'}).getByText('Jiwon',{exact:true}).waitFor();
 console.log('PASS expanded reaction catalogue');
 await a.locator('#file-input').setInputFiles({name:'QA-preview.txt',mimeType:'text/plain',buffer:Buffer.from('QA preview\n<script>plain text</script>')});await a.locator('#attachment-name').getByText('QA-preview.txt',{exact:true}).waitFor();await a.locator('#send').click();
 const file=b.locator('.file-card').filter({hasText:'QA-preview.txt'});await file.getByRole('button',{name:'Preview',exact:true}).click();
 await b.waitForFunction(()=>document.getElementById('text-preview-body').textContent.includes('QA preview'));assert.equal(await b.locator('#text-preview-body script').count(),0);
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await b.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'text-preview.png')})}
 await b.locator('#text-preview-close').click();
 await b.locator('#details-toggle').click();const section=b.locator('.group-manage').filter({has:b.getByRole('heading',{name:'Translation Assistant',exact:true})});await section.waitFor();await section.getByLabel('Auto-translate incoming messages',{exact:true}).selectOption('on');await section.getByLabel('Translate into',{exact:true}).selectOption('vi');await section.getByLabel('Translation display',{exact:true}).selectOption('translation');await section.getByRole('button',{name:'Save',exact:true}).click();
 await b.waitForFunction(()=>effectiveTranslation().target==='vi'&&effectiveTranslation().auto);await b.locator('#details-close').click();
 await msg.locator('.translated-text').getByText('QA vi: Activity test text',{exact:true}).waitFor();assert.equal(await msg.locator('.bubble').isVisible(),false);
 console.log('PASS safe text preview and per-chat automatic translation/display (deterministic provider)');
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
