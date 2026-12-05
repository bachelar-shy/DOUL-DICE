import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const folder=await mkdtemp(join(tmpdir(),'dice-profile-'));
const app=createDice({database:join(folder,'fixture.sqlite')});
let browser;
try{
 const base=await app.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({locale:'en-US',viewport:{width:1400,height:900}});
 const b=await browser.newPage({locale:'en-US',viewport:{width:1400,height:900}});
 async function login(page,name){
  await page.goto(base);
  await page.getByRole('button',{name:'Continue as '+name}).click();
  await page.locator('#app').waitFor();
 }
 async function editor(){
  await a.locator('#rail-profile').click();
  await a.locator('#my-profile-open').click();
  await a.locator('#profile-name').waitFor();
  await a.locator('#profile-save:enabled').waitFor();
 }
 await Promise.all([login(a,'Minh'),login(b,'Jiwon')]);
 await b.locator('#nav-contacts').click();
 await editor();
 await a.locator('#profile-name').fill('Minh QA profile');
 await a.locator('#profile-bio').fill('Architecture coordination');
 const png=await a.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=80;canvas.height=80;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#4096b2';ctx.fillRect(0,0,80,80);
  return canvas.toDataURL().split(',')[1];
 });
 await a.locator('#profile-photo-input').setInputFiles({name:'qa-profile.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await a.locator('#profile-photo-preview img').waitFor();
 await a.locator('#profile-save').click();
 await a.locator('#my-profile-dialog').waitFor({state:'hidden'});
 await a.locator('#rail-profile img').waitFor();
 await b.locator('#contact-directory [data-profile-avatar=minh] img').first().waitFor();
 const directory=await b.evaluate(()=>api('/api/directory'));
 assert.equal(directory.people.find(p=>p.id==='minh').bio,'Architecture coordination');
 assert.equal((await fetch(base+'/api/people/minh/avatar')).status,401);
 const bad=await a.evaluate(async()=>{
  try{await api('/api/me/profile','POST',{name:'Bad photo test',bio:'',avatar:btoa('<svg/>')});return true}
  catch{return false}
 });
 assert.equal(bad,false);
 await editor();
 assert.equal(await a.locator('#profile-name').inputValue(),'Minh QA profile');
 await a.locator('#profile-photo-remove').click();
 await a.locator('#profile-save').click();
 await a.locator('#my-profile-dialog').waitFor({state:'hidden'});
 await a.locator('#rail-profile img').waitFor({state:'detached'});
 await b.locator('#contact-directory [data-profile-avatar=minh] img').first().waitFor({state:'detached'});
 await login(a,'Minh');
 assert.match(await a.locator('#user').textContent(),/Minh QA profile/);
 console.log('PASS passwordless fixture sign-in name, own profile save, two-session avatar, removal, invalid uploads and authenticated access');
}finally{
 if(browser)await browser.close();
 await app.close();
 await rm(folder,{recursive:true,force:true});
}

