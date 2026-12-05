import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-workflow-'));const svc=createDice({database:join(dir,'test.sqlite')});
let browser;
try{
 const base=await svc.start();
 async function request(path,token,method='GET',body){
  const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  assert.ok(r.ok,path+' '+r.status);return r.json()
 }
 const j=(await request('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const general='/api/rooms/general';
 for(let i=1;i<=30;i++)await request(general+'/messages',j,'POST',{client_id:randomUUID(),text:'Fixture unread '+String(i).padStart(2,'0')});
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'}),page=await ctx.newPage();
 page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 async function login(){await page.goto(base);await page.getByRole('button',{name:'Continue as Minh'}).click();await page.locator('#app').waitFor({state:'visible'});await page.locator('.message').filter({hasText:'Fixture unread 30'}).waitFor()}
 const settings=async changes=>{await page.locator('#rail-profile').click();await page.locator('#settings-open').click();for(const [id,val] of Object.entries(changes))await page.locator('#'+id).selectOption(val);await page.locator('#settings-close').click()};
 await login();
 await page.locator('.unread-marker').waitFor();
 assert.equal(await page.evaluate(()=>document.getElementById('timeline').scrollHeight-document.getElementById('timeline').scrollTop-document.getElementById('timeline').clientHeight>200),true);
 let rs=await request(general+'/read',j);assert.equal(rs.readers.find(x=>x.user_id==='minh').last_seq,0,'Unread history must not be acknowledged on entry without seeing the latest');
 await page.locator('#timeline').evaluate(el=>el.scrollTop=el.scrollHeight);
 await page.waitForFunction(()=>[...document.querySelectorAll('#feed-list [data-filter=unread] .feed-unread')].length===0);
 rs=await request(general+'/read',j);assert.ok(rs.readers.find(x=>x.user_id==='minh').last_seq>=30);
 console.log('PASS first-unread entry and no premature read receipt');
 assert.equal(await page.locator('#feed-column').isVisible(),true);
 await page.locator('#feed-list [data-filter=group]').click();assert.equal(await page.locator('#room-mode').inputValue(),'group');
 await page.keyboard.press('Control+ArrowUp');assert.equal(await page.locator('#room-mode').inputValue(),'mentions');
 await page.locator('#filter-toggle').click();assert.equal(await page.locator('#feed-column').isVisible(),false);
 await page.locator('#filter-toggle').hover();await page.locator('#filter-panel [data-filter=all]').waitFor();
 await page.locator('#filter-panel [data-filter=all]').click();
 await page.keyboard.press('Control+g');assert.equal(await page.locator('#feed-column').isVisible(),true);
 await page.locator('#feed-edit').click();await page.locator('#filter-edit-list [data-mode=muted] input').uncheck();
 await page.getByRole('button',{name:'Move up Mentions',exact:true}).click();await page.locator('#filter-edit-save').click();
 assert.equal(await page.locator('#feed-list [data-filter=muted]').count(),0);
 await settings({'ui-feed-mode':'icons','ui-alignment':'split','ui-send-key':'modifier-enter','ui-entry-position':'latest'});
 assert.equal(await page.locator('#app').getAttribute('data-feed'),'icons');
 const feedWidth=(await page.locator('#feed-column').boundingBox()).width;assert.ok(feedWidth<=52);
 await page.locator('#text').fill('Configured shortcut');
 await page.locator('#text').press('Enter');assert.equal(await page.locator('#text').inputValue(),'Configured shortcut\n');
 await page.locator('#text').press('Control+Enter');
 await page.locator('.message.own').filter({hasText:'Configured shortcut'}).waitFor();
 assert.equal(await page.locator('.message.own').last().evaluate(e=>getComputedStyle(e).flexDirection),'row-reverse');
 assert.ok(await page.locator('.message.own .bubble').last().getAttribute('title'));
 console.log('PASS filter column, hide/hover restore, keyboard navigation, filter edit, icon-only, alignment and configured send');
 await login();assert.equal(await page.locator('#app').getAttribute('data-feed'),'icons');assert.equal(await page.locator('#timeline').getAttribute('data-alignment'),'split');assert.equal(await page.locator('#feed-list [data-filter=muted]').count(),0);
 await page.locator('#rail-profile').click();await page.locator('#settings-open').click();assert.equal(await page.locator('#ui-send-key').inputValue(),'modifier-enter');assert.equal(await page.locator('#ui-entry-position').inputValue(),'latest');await page.locator('#settings-close').click();
 await page.locator('#text').fill('Draft survives resize');
 await page.setViewportSize({width:820,height:720});assert.equal(await page.locator('#feed-column').isVisible(),false);
 await page.locator('#filter-toggle').click();await page.locator('#filter-panel [data-filter=all]').click();
 assert.equal(await page.locator('#text').inputValue(),'Draft survives resize');
 await page.setViewportSize({width:1440,height:900});assert.equal(await page.locator('#feed-column').isVisible(),true);
 await settings({'ui-feed-mode':'full','ui-alignment':'left','ui-send-key':'enter','ui-entry-position':'previous'});
 // Verify previous scroll anchor persists across room changes and reload.
 await page.locator('#timeline').evaluate(el=>el.scrollTop=220);
 await page.waitForTimeout(300);
 const before=await page.locator('#timeline').evaluate(el=>el.scrollTop);
 await page.locator('#rooms [data-room=private-minh]').click();
 await page.waitForFunction(()=>room==='private-minh'&&!entryPending);
 await page.locator('#rooms [data-room=general]').click();
 await page.waitForFunction(()=>!entryPending&&rendered.size>=30);
 const after=await page.locator('#timeline').evaluate(el=>el.scrollTop);
 assert.ok(Math.abs(after-before)<30,'previous scroll position '+before+' -> '+after);
 assert.equal(await page.locator('#text').inputValue(),'Draft survives resize');
 await page.setViewportSize({width:393,height:852});
 await page.locator('#back').click();await page.locator('#filter-toggle').click();await page.locator('#filter-panel [data-filter=all]').click();
 assert.equal(await page.locator('#feed-column').isVisible(),false);
 await page.locator('#rooms [data-room=general]').click();
 assert.equal(await page.locator('#text').inputValue(),'Draft survives resize');
 console.log('PASS persistent per-account settings, responsive behavior, previous anchor, drafts and mobile');
 assert.deepEqual(errors,[]);if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await page.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'workflow-mobile.png'),timeout:30000,animations:'disabled'});await page.setViewportSize({width:1440,height:900});await page.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'workflow-desktop.png'),timeout:30000,animations:'disabled'})}
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
