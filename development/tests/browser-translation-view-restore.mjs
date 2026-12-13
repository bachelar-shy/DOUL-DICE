import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH||'playwright');
const dir=await mkdtemp(join(tmpdir(),'dice-translation-view-'));let calls=0;
const provider=Object.assign(async(text,target)=>{
 calls++;await new Promise(r=>setTimeout(r,80));return {text:target==='vi'?'Bản dịch kiểm thử bản vẽ':'번역된 도면 검토\n두 번째 줄',source:'en'}
},{providerName:'openai',cacheNamespace:'fixture-v1'});
const svc=createDice({database:join(dir,'test.sqlite'),translationProvider:provider});let browser;
try{
 const base=await svc.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const p=await browser.newPage({viewport:{width:1440,height:900},locale:'ko-KR'});p.setDefaultTimeout(12000);
 const errors=[],restores=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.url().endsWith('/translation')&&r.method()==='POST'){const d=r.postDataJSON();if(d.cache_only)restores.push(d)}});
 await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>!entryPending&&translationEnabled&&readers.length===2);
 await p.locator('#text').fill('QA original drawing review\nSecond line');await p.locator('#send').click();
 const msg=p.locator('.message').filter({hasText:'QA original drawing review'});await msg.locator('.bubble').waitFor();
 const id=await msg.getAttribute('data-message-id'),item=p.locator('.message[data-message-id="'+id+'"]');
 await item.locator('.bubble').click({button:'right'});await p.locator('#message-menu').getByRole('menuitem',{name:'번역',exact:true}).click();
 await item.locator('.translated-text').getByText(/번역된 도면 검토\s+두 번째 줄/).waitFor();
 assert.equal(calls,1);
 const spacing=await item.evaluate(el=>{
  const bubble=el.querySelector('.bubble'),box=el.querySelector('.translation-box'),translated=el.querySelector('.translated-text');
  const styles=[getComputedStyle(bubble),getComputedStyle(box)];
  return {originalVisible:bubble.getBoundingClientRect().height>0,originalText:bubble.textContent,originalBottom:Number.parseFloat(styles[0].paddingBottom),translationTop:Number.parseFloat(styles[1].paddingTop),divider:Number.parseFloat(styles[1].borderTopWidth),boxGap:box.getBoundingClientRect().top-bubble.getBoundingClientRect().bottom,translatedText:translated.textContent}
 });
 assert.ok(spacing.originalVisible);assert.ok(spacing.originalText.includes('QA original drawing review\nSecond line'));assert.equal(spacing.translatedText,'번역된 도면 검토\n두 번째 줄');
 assert.ok(spacing.originalBottom+spacing.translationTop+spacing.divider<=7,JSON.stringify(spacing));
 assert.ok(spacing.boxGap<=1,JSON.stringify(spacing));
 console.log('PASS compact original/translation spacing '+JSON.stringify(spacing));
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await p.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'translation-spacing.png')})}
 await item.locator('.translation-more').click();await item.getByRole('menuitem',{name:'원문 숨기기',exact:true}).click();
 assert.equal(await item.locator('.bubble.translation-original-hidden').count(),1);
 let records=await p.evaluate(()=>JSON.parse(localStorage.getItem('dice.translation.views.v1.minh')));
 assert.equal(records.length,1);assert.equal(records[0].id,id);assert.equal(records[0].original,false);
 assert.ok(!JSON.stringify(records).includes('QA original')&&!JSON.stringify(records).includes('번역된 도면'));
 async function chooseRoom(r){await p.locator('#rooms [data-room="'+r+'"]').click();await p.waitForFunction(x=>room===x&&!entryPending,r)}
 await chooseRoom('private-minh');assert.equal(await item.count(),0);
 await chooseRoom('general');await item.locator('.translated-text').getByText(/번역된 도면 검토\s+두 번째 줄/).waitFor();
 assert.equal(calls,1);assert.ok(restores.length>=1);assert.equal(await item.locator('.bubble.translation-original-hidden').count(),1);
 console.log('PASS room switch restores translated text, language and hidden-original preference with zero new provider calls');
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await p.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'translation-room-restored.png')})}
 await p.reload();await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>!!person&&!entryPending&&translationEnabled);
 if(await p.evaluate(()=>room)!=='general')await chooseRoom('general');
 await item.locator('.translated-text').getByText(/번역된 도면 검토\s+두 번째 줄/).waitFor();assert.equal(calls,1);
 console.log('PASS reload and same account login restore display preference without new API calls');
 // Check account-local display choices and no raw text persisted in localStorage.
 await p.reload();await p.locator('[data-user=jiwon]').click();await p.waitForFunction(()=>person?.id==='jiwon'&&!entryPending&&translationEnabled);
 if(await p.evaluate(()=>room)!=='general')await chooseRoom('general');
 await item.waitFor();assert.equal(await item.locator('.translated-text').count(),0);assert.equal(calls,1);
 assert.equal(await p.evaluate(()=>localStorage.getItem('dice.translation.views.v1.jiwon')),null);
 console.log('PASS other account does not inherit first account translation display choices');
 await p.reload();await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>person?.id==='minh'&&!entryPending&&translationEnabled);
 if(await p.evaluate(()=>room)!=='general')await chooseRoom('general');
 await item.locator('.translated-text').waitFor();
 // Server edit event invalidates the old display intent.
 await p.evaluate(async id=>{const result=await api('/api/rooms/general/messages/'+id+'/edit','POST',{edit_id:crypto.randomUUID(),expected_revision:0,text:'QA revised drawing review'});showMessage(result.message)},id);
 await p.waitForFunction(id=>!translationViews.has(translationViewKey('general',id)),id);
 assert.equal(await item.locator('.translated-text').count(),0);
 await chooseRoom('private-minh');await chooseRoom('general');await item.locator('.bubble').getByText('QA revised drawing review',{exact:true}).waitFor();
 assert.equal(await item.locator('.translated-text').count(),0);assert.equal(calls,1);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({status:'pass',providerCalls:calls,cachedRestoreRequests:restores.length,checks:['room revisit','reload','account isolation','no raw text stored','revision invalidation','no page errors']}));
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
