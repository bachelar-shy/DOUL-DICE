import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-chat-list-sync-'));
const database=join(dir,'fixture.sqlite');
let server=createDice({database}),browser;
async function login(page,base,name){
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as '+name}).click();
 await page.locator('#app').waitFor({state:'visible'});
}
const muted=page=>page.locator('#feed-list [data-filter=muted]');
const filterMode=page=>page.locator('#app').getAttribute('data-feed');

try {
 let base=await server.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const context=()=>browser.newContext({viewport:{width:1440,height:900},locale:'en-US'});
 const first=await context(),second=await context(),other=await context();
 const a=await first.newPage(),b=await second.newPage(),c=await other.newPage();
 await first.addInitScript(()=>{
  const key='dice.ui.workflow.minh.prefs';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({feed:'icons',disabled:['muted'],feedWidth:204}));
 });
 await login(a,base,'Minh');
 await login(b,base,'Minh');
 await login(c,base,'Jiwon');
 assert.equal(await filterMode(a),'icons');
 assert.equal(await filterMode(b),'icons');
 assert.equal(await muted(b).count(),0);
 assert.equal(await filterMode(c),'full');
 assert.equal(await muted(c).count(),1);
 assert.equal(await b.locator('#app').evaluate(e=>e.style.getPropertyValue('--dice-feed-preference')),'166px');

 await a.locator('#text').fill('Independent filter draft');
 await b.locator('#feed-edit').click();
 await b.locator('#filter-edit-list [data-mode=muted] input').check();
 await b.getByRole('button',{name:'Move up Mentions',exact:true}).click();
 await b.locator('#filter-edit-save').click();
 await muted(a).waitFor();
 assert.equal(await a.locator('#feed-list [data-filter]').nth(1).getAttribute('data-filter'),'mentions');
 assert.equal(await a.locator('#text').inputValue(),'Independent filter draft');

 await second.setOffline(true);
 await b.locator('#rail-profile').click();
 await b.locator('#settings-open').click();
 await b.locator('#ui-feed-mode').selectOption('full');
 await b.locator('#settings-close').click();
 assert.equal(await filterMode(b),'full');
 assert.equal(await filterMode(a),'icons');
 await second.setOffline(false);
 await a.waitForFunction(()=>document.querySelector('#app').dataset.feed==='full');
 assert.equal(await c.locator('#app').getAttribute('data-feed'),'full');
 assert.equal(await muted(c).count(),1);

 const token=(await (await fetch(base+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'minh'})})).json()).token;
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const api=async(method='GET',body)=>fetch(base+'/api/me/chat-list',{method,headers,body:body&&JSON.stringify(body)});
 assert.equal((await fetch(base+'/api/me/chat-list')).status,401);
 assert.equal((await api('POST',{changes:{owner:'jiwon'}})).status,400);
 assert.equal((await api('POST',{changes:{filters:{order:['all'],disabled:['all']}}})).status,400);
 const snapshot=await (await api()).json();
 const ignored=await (await api('POST',{initialize:true,changes:{feed:'hidden'}})).json();
 assert.deepEqual({version:ignored.version,preferences:ignored.preferences},snapshot);
 await browser.close();browser=null;
 await server.close();server=null;
 server=createDice({database});base=await server.start();
 assert.deepEqual(await (await api()).json(),snapshot);
 console.log('PASS legacy import, per-account cross-browser updates, local width, offline retry, draft preservation, validation and restart');
} finally {
 if(browser)await browser.close();
 if(server)await server.close();
 await rm(dir,{recursive:true,force:true});
}
