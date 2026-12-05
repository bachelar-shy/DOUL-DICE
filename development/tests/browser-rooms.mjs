import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-room-browser-'));
const svc=createDice({database:join(dir,'test.sqlite'),mode:'pilot'});
let browser;
try{
  const password='synthetic-browser-password';
  await svc.provision({id:'alpha',name:'Alpha',password});
  await svc.provision({id:'bravo',name:'Bravo',password});
  const base=await svc.start();
  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
  const a=await (await browser.newContext({locale:"en-US",colorScheme:"light",viewport:{width:1280,height:800}})).newPage();
  const b=await (await browser.newContext({locale:"en-US",colorScheme:"light",viewport:{width:393,height:852},isMobile:true,hasTouch:true})).newPage();
  const errors=[];for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
  async function login(p,id){
    await p.goto(base);await p.locator('#pilot-login').waitFor({state:'visible'});
    await p.locator('#login-user').fill(id);await p.locator('#login-password').fill(password);
    await p.getByRole('button',{name:'Sign in',exact:true}).click();await p.locator('#app').waitFor({state:'visible'});
  }
  await Promise.all([login(a,'alpha'),login(b,'bravo')]);
  await a.locator('#new-chat').click();await a.getByText('Bravo',{exact:true}).waitFor();
  await a.locator('#people-list input').check();await a.getByRole('button',{name:'Create',exact:true}).click();
  await a.locator('#roomname').getByText('Bravo',{exact:true}).waitFor();
  await a.locator('#text').fill('Hello from Alpha');await a.locator('#send').click();
  await b.locator('.bubble').getByText('Hello from Alpha',{exact:true}).waitFor({timeout:8000});
  await a.locator('#pin').click();await a.locator('#pin[aria-pressed=true]').waitFor();
  if(await a.locator('#feed-column').isVisible()){await a.locator('#feed-list [data-filter=pinned]').click()}else{await a.locator('#filter-toggle').click();await a.locator('#filter-panel [data-filter=pinned]').click()}assert.equal(await a.locator('#rooms .room').count(),1);
  assert.equal(await b.locator('#pin').getAttribute('aria-pressed'),'false');
  await a.locator('#new-chat').click();await a.locator('#chat-kind').selectOption('group');await a.locator('#chat-name').fill('Design group');
  await a.locator('#people-list input').check();await a.getByRole('button',{name:'Create',exact:true}).click();
  await a.locator('#roomname').getByText('Design group',{exact:true}).waitFor();
  await a.locator('#logout').click();await a.locator('#pilot-login').waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  console.log('PASS local pilot sign-in, direct/group chat creation, mobile receive, private pin, filter and logout');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true});}
