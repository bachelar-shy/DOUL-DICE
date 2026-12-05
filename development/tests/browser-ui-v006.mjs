import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v006-ui-'));const svc=createDice({database:join(dir,'test.sqlite')});
let browser;
try{
 const base=await svc.start();
 async function req(path,token,method='GET',body){
  const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.ok(res.ok);return res.json();
 }
 const aToken=(await req('/api/dev/login',null,'POST',{user:'minh'})).token,bToken=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const shared='/api/rooms/general',secret='/api/rooms/private-minh';
 async function send(path,token,text){return (await req(path+'/messages',token,'POST',{client_id:randomUUID(),text})).message}
 const msg=await send(shared,aToken,'Coordination review — synthetic design QA');
 await send(shared,aToken,'Please review the equipment plan.');
 await send(shared,bToken,'I will review it this afternoon.');
 await send(secret,aToken,'CONFIDENTIAL-SYNTHETIC-NEEDLE');
 await req(shared+'/preferences',aToken,'POST',{pinned:true,muted:false});
 for(const name of ['Design coordination','Project QA','Site team','Architecture','MEP coordination','Weekly review']){
  const r=(await req('/api/rooms',aToken,'POST',{kind:'group',members:['jiwon'],name})).room;
  await send('/api/rooms/'+r.id,aToken,'Synthetic preview · '+name);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'light'});
 const a=await ctx.newPage();
 const b=await (await browser.newContext({viewport:{width:393,height:852},locale:'en-US',isMobile:true,hasTouch:true})).newPage();
 const errors=[];for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
 await Promise.all([a.goto(base),b.goto(base)]);
 await a.getByRole('button',{name:'Continue as Minh'}).click();await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await a.getByRole('button',{name:'General',exact:true}).click();await b.locator('#back').click();await b.getByRole('button',{name:'General',exact:true}).click();
 await a.locator('.bubble').getByText('Please review the equipment plan.',{exact:true}).waitFor();
 assert.equal(await a.locator('.message.grouped').count(),1);assert.equal(await a.locator('.date-separator').count(),1);
 assert.ok(await a.locator('#favorites .favorite').count()>=1);
 await a.locator('#rooms .room').filter({hasText:'General'}).locator('.room-preview').getByText('Jiwon: I will review it this afternoon.',{exact:true}).waitFor();
 await a.locator('#text').fill('Unsent synthetic design draft');
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'desktop-light.png')});await b.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'mobile-light.png')})}
 const row=a.locator('.message').filter({hasText:'Coordination review — synthetic design QA'});
 await row.locator('.bubble').click({button:'right'});
 await a.locator('#message-menu').getByRole('menuitem',{name:'Reply',exact:true}).click();
 await a.locator('#reply-context').waitFor({state:'visible'});assert.equal(await a.locator('#text').inputValue(),'Unsent synthetic design draft');await a.locator('#cancel-reply').click();
 await row.locator('.bubble').click({button:'right'});assert.equal(await a.locator('#message-menu').getByRole('menuitem',{name:'Edit',exact:true}).count(),1);await a.keyboard.press('Escape');
 await a.locator('#details-toggle').click();await a.locator('#details-panel').waitFor({state:'visible'});assert.equal(await a.locator('#details-body .member-row').count(),2);
 await a.locator('#details-close').click();
 await a.locator('#search-toggle').click();await a.locator('#search-query').fill('review');await a.locator('#search-sender').selectOption('jiwon');await a.getByRole('button',{name:'Find',exact:true}).click();
 await a.locator('#search-results .search-result').first().waitFor();assert.equal(await a.locator('#search-results .search-result').count(),1);
 await a.locator('#search-close').click();
 await a.locator('#rail-search').click();await a.locator('#global-query').fill('equipment');await a.locator('#global-form').getByRole('button',{name:'Search',exact:true}).click();
 await a.locator('#global-results .global-result').first().waitFor();
 assert.equal(await a.locator('#global-results .global-result').count(),1);
 await a.locator('#global-results .global-result').first().click();await a.locator('.message.highlight').waitFor();
 assert.equal(await a.locator('#text').inputValue(),'Unsent synthetic design draft');
 await b.locator('#back').click();await b.locator('#mobile-global-search').click();await b.locator('#global-query').fill('CONFIDENTIAL-SYNTHETIC-NEEDLE');
 await b.locator('#global-results').getByText('No results',{exact:true}).waitFor();await b.locator('#global-close').click();await b.getByRole('button',{name:'General',exact:true}).click();
 // Use both canonical encodings and mixed case across the page boundary.
 for(let i=0;i<52;i++)await send(shared,bToken,
  (i%2?'PHÂN TRANG':'phân trang'.normalize('NFD'))+' '+String(i).padStart(2,'0'));
 await a.locator('#search-toggle').click();
 await a.locator('#search-query').fill('phân trang');await a.locator('#search-sender').selectOption('jiwon');
 await a.getByRole('button',{name:'Find',exact:true}).click();
 const moreRoom=a.locator('#search-results').getByRole('button',{name:'Load more'});
 await moreRoom.waitFor();assert.equal(await a.locator('#search-results .search-result').count(),50);
 await moreRoom.click();
 await a.locator('#search-results .search-result').nth(51).waitFor();
 assert.equal(await a.locator('#search-results .search-result').count(),52);assert.equal(await moreRoom.count(),0);
 await a.locator('#search-close').click();
 await a.locator('#rail-search').click();await a.locator('#global-query').fill('PHÂN TRANG'.normalize('NFD'));
 const moreGlobal=a.locator('#global-results').getByRole('button',{name:'Load more'});
 await moreGlobal.waitFor();assert.equal(await a.locator('#global-results .global-result').count(),50);
 await moreGlobal.click();
 await a.locator('#global-results .global-result').nth(51).waitFor();
 assert.equal(await a.locator('#global-results .global-result').count(),52);assert.equal(await moreGlobal.count(),0);
 await a.locator('#global-close').click();
 await a.locator('#expand-compose').click();assert.equal(await a.locator('.composer').evaluate(el=>el.classList.contains('expanded')),true);
 await a.locator('#text').fill('Emoji insertion ');await a.locator('#text').press('End');await a.locator('#emoji-toggle').click();await a.locator('#emoji-grid').getByRole('button',{name:'👍',exact:true}).click();
 assert.equal(await a.locator('#text').inputValue(),'Emoji insertion 👍');await a.locator('#expand-compose').click();
 await a.locator('#rail-profile').click();await a.locator('#settings-open').click();await a.locator('#ui-language').selectOption('ko');
 await a.locator('#settings-close').click();assert.equal(await a.locator('#nav-messages').getAttribute('aria-label'),'메신저');
 await a.locator('#rail-profile').click();await a.locator('#settings-open').click();await a.locator('#ui-theme').selectOption('dark');await a.locator('#ui-language').selectOption('vi');await a.locator('#settings-close').click();
 assert.equal(await a.locator('html').getAttribute('data-theme'),'dark');assert.equal(await a.locator('#nav-messages').getAttribute('aria-label'),'Tin nhắn');
 assert.equal(await a.locator('#text').inputValue(),'Emoji insertion 👍');
 if(process.env.DICE_UI_EVIDENCE)await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'desktop-dark-vi.png')});
 await a.reload();assert.equal(await a.locator('html').getAttribute('data-theme'),'dark');assert.equal(await a.locator('html').getAttribute('lang'),'vi');
 await a.locator('#login-language').selectOption('en');await a.locator('#login-theme').selectOption('light');
 await a.getByRole('button',{name:'Continue as Minh'}).click();await a.locator('#app').waitFor({state:'visible'});
 if(await a.locator('#feed-column').isVisible()){await a.locator('#feed-list [data-filter=pinned]').click()}else{await a.locator('#filter-toggle').click();await a.locator('#filter-panel [data-filter=pinned]').click()}assert.equal(await a.locator('#rooms .room').count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS v0.0.6 UI: previews, favorites, grouped/date display, hover/context actions, member details, scoped/global search, mobile privacy, composer tools, KO/VI/EN, dark mode and persisted settings');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
