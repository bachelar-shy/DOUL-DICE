import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-panel-focus-'));
const service=createDice({database:join(dir,'fixture.sqlite'),uiVersion:'v018'});
let browser;
const failures=[],errors=[];
async function check(name,fn){
 try{await fn();console.log('PASS '+name)}
 catch(error){failures.push(name+': '+error.message);console.log('FAIL '+name+': '+error.message)}
}
try{
 const base=await service.start();
 const login=await fetch(base+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'jiwon'})});
 assert.equal(login.status,200);
 const {token}=await login.json();
 const text='QA panel focus '+randomUUID();
 const sent=await fetch(base+'/api/rooms/general/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({text,client_id:randomUUID()})});
 assert.equal(sent.status,201);
 const {message}=await sent.json();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 for(const [locale,width,colorScheme] of [['en-US',1440,'light'],['ko-KR',900,'dark'],['vi-VN',1200,'light']]){
  const page=await browser.newPage({locale,viewport:{width,height:720},colorScheme});
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);
  await page.locator('[data-user=minh]').click();
  await page.waitForFunction(()=>!entryPending&&room==='general');
  const search=page.locator('#search-toggle'),details=page.locator('#details-toggle'),profile=page.locator('#rail-profile');
  const field=page.locator('#search-query'),keyboard=page.keyboard;
  const searchPanel=page.locator('#search-panel'),detailPanel=page.locator('#details-panel');
  const active=el=>el.evaluate(e=>e===document.activeElement);
  const expectFocus=async(el)=>assert.ok(await active(el),'focus is '+await page.evaluate(()=>document.activeElement.id||document.activeElement.tagName));
  const keyclick=async el=>{await el.focus();await keyboard.press('Enter')};
  const find=async()=>{
   if(!await searchPanel.isVisible())await keyclick(search);
   await field.fill(text);
   await field.press('Enter');
   return page.locator('#search-results .search-result').filter({hasText:text});
  };
  await check(locale+' room search Escape closes panel and returns focus',async()=>{
   await keyclick(search);await expectFocus(field);
   await keyboard.press('Escape');
   assert.equal(await searchPanel.isVisible(),false);
   await expectFocus(search);
  });
  if(await searchPanel.isVisible())await page.locator('#search-close').click();
  await check(locale+' details opens and closes with deterministic focus',async()=>{
   const close=page.locator('#details-close');
   await keyclick(details);await expectFocus(close);
   await keyboard.press('Escape');assert.equal(await detailPanel.isVisible(),false);
   await expectFocus(details);
  });
  if(await detailPanel.isVisible())await page.locator('#details-close').click();
  await check(locale+' room search keyboard result places focus on selected message',async()=>{
   const result=await find();await keyclick(result);
   await page.waitForFunction(id=>document.activeElement.dataset.messageId===id,message.id,{timeout:5000});
   assert.equal(await searchPanel.isVisible(),false);
  });
  if(await searchPanel.isVisible())await page.locator('#search-close').click();
  await check(locale+' global search result places focus and preserves the composer draft',async()=>{
   const composer=page.locator('#text'),searchDialog=page.locator('#global-dialog');
   await composer.fill('QA unsent draft');
   await keyclick(page.locator('#rail-search'));
   const globalField=page.locator('#global-query');
   await expectFocus(globalField);
   await globalField.fill(text);
   await globalField.press('Enter');
   await keyclick(page.locator('#global-results .global-result').filter({hasText:text}));
   await searchDialog.waitFor({state:'hidden'});
   await expectFocus(page.locator('[data-message-id="'+message.id+'"]'));
   assert.equal(await composer.inputValue(),'QA unsent draft');
  });
  await check(locale+' settings Escape from account popover returns to account trigger',async()=>{
   await keyclick(profile);await keyclick(page.locator('#settings-open'));
   const dialog=page.locator('#settings-dialog');
   await dialog.waitFor();await keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement.id==='rail-profile');
  });
  await page.close();
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(failures,[]);
}finally{
 if(browser)await browser.close();
 await service.close();
 await rm(dir,{recursive:true,force:true});
}
