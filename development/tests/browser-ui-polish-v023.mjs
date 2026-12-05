import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-ui-polish-'));
const svc=createDice({database:join(dir,'test.sqlite'),uiVersion:'v018',translationProvider:async()=>({text:'Drawing review',source:'vi'})});
let browser;
const errors=[],failures=[];
async function check(name,fn){try{await fn();console.log('PASS '+name)}catch(e){failures.push(name+': '+e.message);console.log('FAIL '+name+': '+e.message)}}
try{
 const base=await svc.start();
 async function post(path,data,token){const res=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});assert.ok(res.ok,path+' '+res.status);return res.json()}
 const {token}=await post('/api/dev/login',{user:'jiwon'});
 const msg=(await post('/api/rooms/general/messages',{client_id:randomUUID(),text:'QA edge translation'},token)).message;
 for(let i=0;i<20;i++)await post('/api/rooms/general/messages',{client_id:randomUUID(),text:'QA filler '+i+' '+('drawing coordination '.repeat(8))},token);
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 for(const [locale,width,theme] of [['en-US',1440,'light'],['ko-KR',900,'dark'],['vi-VN',1200,'light']]){
  const p=await browser.newPage({viewport:{width,height:720},locale,colorScheme:theme});
  p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base);await p.locator('[data-user=minh]').click();await p.waitForFunction(()=>!entryPending&&translationEnabled);
  const m=p.locator('[data-message-id="'+msg.id+'"]'),more=m.locator('.translation-more'),menu=m.locator('.translation-menu');
  await m.waitFor();await p.evaluate(id=>translateMessage(id,true,'en'),msg.id);await more.waitFor();
  const label=locale+' '+width+'px '+theme;
  await check(label+' translation menu fully clickable at top edge',async()=>{
   await m.evaluate(el=>el.scrollIntoView({block:'start'}));await more.click();
   const geometry=await menu.evaluate(el=>{const r=el.getBoundingClientRect();return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},visible:[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length).every(b=>{const bRect=b.getBoundingClientRect();return b.contains(document.elementFromPoint(bRect.x+bRect.width/2,bRect.y+bRect.height/2))})}});
   assert.ok(geometry.visible,JSON.stringify(geometry));
   await menu.locator('button').nth(1).click();
   assert.ok(await menu.locator('[data-language=vi]').evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'expanded options clipped');
   await p.keyboard.press('Escape');assert.ok(await more.evaluate(el=>el===document.activeElement),'translation focus not restored');
  });
  if(await menu.isVisible())await p.locator('#text').click();
  await check(label+' keyboard context menu navigation and return',async()=>{
   await m.focus();await p.keyboard.press('Shift+F10');
   const ctx=p.locator('#message-menu');await ctx.waitFor();
   await p.keyboard.press('ArrowDown');
   assert.ok(await ctx.locator('button').nth(1).evaluate(el=>el===document.activeElement),'ArrowDown did not move focus');
   await p.keyboard.press('End');assert.ok(await ctx.locator('button').last().evaluate(el=>el===document.activeElement),'End did not move focus');
   await p.keyboard.press('Escape');assert.ok(await m.evaluate(el=>el===document.activeElement),'context focus not restored');
  });
  if(await p.locator('#message-menu').isVisible())await p.keyboard.press('Escape');
  await check(label+' keyboard account menu entry and return',async()=>{
   const trigger=p.locator('#rail-profile'),pop=p.locator('#profile-menu');await trigger.focus();await p.keyboard.press('Enter');await pop.waitFor();
   const first=pop.locator('button:visible').first();assert.ok(await first.evaluate(el=>el===document.activeElement),'focus did not enter menu');
   await p.keyboard.press('ArrowDown');assert.ok(await pop.locator('button:visible').nth(1).evaluate(el=>el===document.activeElement),'ArrowDown did not move focus');
   await p.keyboard.press('Escape');assert.ok(await trigger.evaluate(el=>el===document.activeElement),'account focus not restored');
  });
  if(await p.locator('#profile-menu').isVisible())await p.keyboard.press('Escape');
  const focused=el=>el.evaluate(b=>b===document.activeElement);
  async function menuKeys(trigger,menu,openKey='Enter'){
   await trigger.focus();await p.keyboard.press(openKey);await menu.waitFor();
   const buttons=menu.locator('button:visible:not(:disabled)');
   assert.ok(await focused(buttons.first()),'first enabled item not focused');
   await p.keyboard.press('End');assert.ok(await focused(buttons.last()),'End did not focus last item');
   await p.keyboard.press('ArrowDown');assert.ok(await focused(buttons.first()),'ArrowDown did not wrap');
   await p.keyboard.press('ArrowUp');assert.ok(await focused(buttons.last()),'ArrowUp did not wrap');
   await p.keyboard.press('Home');assert.ok(await focused(buttons.first()),'Home did not focus first item');
   await p.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);assert.ok(await focused(trigger),'focus not restored');
  }
  await check(label+' room context keyboard and return',async()=>menuKeys(p.locator('#rooms [data-room="general"]'),p.locator('#room-context-menu'),'Shift+F10'));
  await check(label+' create menu keyboard and return',async()=>menuKeys(p.locator('#nav-create'),p.locator('#create-menu')));
  await check(label+' composer more keyboard and return',async()=>menuKeys(p.locator('#compose-more'),p.locator('#compose-more-menu')));
  await check(label+' send options keyboard and return',async()=>menuKeys(p.locator('#send-options'),p.locator('#send-options-menu')));
  await check(label+' translation keyboard and return',async()=>menuKeys(more,menu));
  if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await p.screenshot({path:join(process.env.DICE_UI_EVIDENCE,locale+'.png'),animations:'disabled'})}
  await p.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
