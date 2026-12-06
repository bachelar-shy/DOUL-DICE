import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDice } from '../services/server.mjs';

const { chromium }=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const temporary=await mkdtemp(join(tmpdir(),'dice-starred-contacts-'));
const database=join(temporary,'fixture.sqlite');
let service,browser;
try{
  service=createDice({database});
  let base=await service.start();
  async function request(path,{token,body,status=200}={}){
    const response=await fetch(base+path,{
      method:body?'POST':'GET',
      headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},
      body:body&&JSON.stringify(body)
    });
    assert.equal(response.status,status,path);
    return response.json();
  }
  const login=async user=>(await request('/api/dev/login',{body:{user}})).token;
  const getStars=async token=>(await request('/api/directory',{token})).starred_contact_ids;
  const setStar=(token,user_id,starred,status=200)=>request('/api/me/starred-contacts',{token,body:{user_id,starred},status});
  let owner=await login('minh');
  const peer=await login('jiwon');
  await setStar(undefined,'jiwon',true,401);
  await setStar(owner,'minh',true,400);
  await setStar(owner,'unknown-contact',true,404);
  await setStar(owner,'jiwon','yes',400);
  assert.deepEqual(await getStars(owner),[]);

  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
  async function newOwnerPage(){
    const page=await browser.newPage({locale:'en-US',viewport:{width:1200,height:760}});
    page.setDefaultTimeout(12000);
    await page.goto(base);
    await page.getByRole('button',{name:'Continue as Minh'}).click();
    await page.locator('#text').waitFor();
    return page;
  }
  const page=await newOwnerPage();
  const otherSession=await newOwnerPage();
  const localDirectory=page.locator('#directory-title');
  const otherDirectory=otherSession.locator('#directory-title');
  await page.locator('#text').fill('Draft remains after viewing starred contacts');
  for(const session of [page,otherSession]){
    await session.locator('#rail-profile').click();
    await session.locator('#settings-open').click();
    const settings=session.getByRole('dialog',{name:'Settings'});
    const jump=settings.getByRole('button',{name:'View all starred contacts'});
    await jump.click();
    await session.getByText('No starred contacts',{exact:true}).waitFor();
  }
  assert.equal(await localDirectory.textContent(),'Starred Contacts');
  assert.equal(await otherDirectory.textContent(),'Starred Contacts');
  assert.equal(await localDirectory.evaluate(el=>el===document.activeElement),true);

  await page.getByRole('button',{name:'All members',exact:true}).click();
  const profileButton=page.getByRole('button',{name:'Open Jiwon',exact:true}),quick=page.getByRole('tooltip').filter({hasText:'Jiwon'});
  await profileButton.hover();await quick.waitFor();assert.ok(await profileButton.getAttribute('aria-describedby'));
  await profileButton.focus();await page.keyboard.press('Escape');await quick.waitFor({state:'hidden'});assert.equal(await profileButton.getAttribute('aria-describedby'),null);
  await page.getByRole('button',{name:'All members',exact:true}).focus();await profileButton.focus();await quick.waitFor();
  await profileButton.click();await quick.waitFor({state:'hidden'});console.log('PASS CONTACT_QUICK_PROFILE hover, keyboard, dismiss and authorized detail handoff');
  const card=page.getByRole('dialog',{name:'Jiwon'});
  const star=card.getByRole('button',{name:'Star contact'});
  assert.equal(await star.getAttribute('aria-pressed'),'false');
  await star.click();
  await card.locator('[data-star-contact][aria-pressed="true"]').waitFor();
  await card.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Starred Contacts',exact:true}).click();
  await page.getByRole('button',{name:'Open Jiwon',exact:true}).waitFor();
  await otherSession.getByRole('button',{name:'Open Jiwon',exact:true}).waitFor();
  assert.deepEqual(await getStars(owner),['jiwon']);
  assert.deepEqual(await getStars(peer),[]);
  assert.equal((await setStar(owner,'jiwon',true)).changed,false);

  await page.locator('#contact-filter').fill('missing');
  await page.getByText('No contacts found',{exact:true}).waitFor();
  await page.locator('#contact-filter').fill('jiwon');
  await page.getByRole('button',{name:'Open Jiwon',exact:true}).waitFor();
  await page.locator('#contact-filter').fill('');
  await page.getByRole('button',{name:'Open Jiwon',exact:true}).click();
  assert.equal(await star.getAttribute('aria-pressed'),'true');
  await star.click();
  await card.locator('[data-star-contact][aria-pressed="false"]').waitFor();
  await card.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByText('No starred contacts',{exact:true}).waitFor();
  await otherSession.getByText('No starred contacts',{exact:true}).waitFor();
  await page.locator('#directory-title:focus').waitFor();
  await page.locator('#contacts-back').click();
  assert.equal(await page.locator('#text').inputValue(),'Draft remains after viewing starred contacts');
  await setStar(owner,'jiwon',true);
  await browser.close();browser=null;
  await service.close();service=null;

  service=createDice({database});
  base=await service.start();
  owner=await login('minh');
  assert.deepEqual(await getStars(owner),['jiwon']);
  assert.equal((await setStar(owner,'jiwon',false)).changed,true);
  assert.deepEqual(await getStars(owner),[]);
  console.log('PASS private and durable starred contacts, authentication and contact validation, Settings and profile actions, search and same-account session sync');
}finally{
  await browser?.close();
  await service?.close();
  await rm(temporary,{recursive:true,force:true});
}
