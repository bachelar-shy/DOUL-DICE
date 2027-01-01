import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

// These are dice usability checks. They do not establish Lark layout parity.
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-layout-'));
const svc=createDice({database:join(dir,'test.sqlite')});
let browser;
try{
 const base=await svc.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await (await browser.newContext({locale:"en-US",colorScheme:"light",viewport:{width:1440,height:900}})).newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as Minh'}).click();
 await page.locator('#app').waitFor({state:'visible'});
 await page.locator('#roomname').getByText('General',{exact:true}).waitFor();
 const draft='Unsent layout check — resize must preserve this draft.';
 await page.locator('#text').fill(draft);

 async function visibleWithinViewport(selector){
  const element=page.locator(selector);
  assert.equal(await element.isVisible(),true,selector+' must be visible');
  const box=await element.boundingBox();
  const viewport=page.viewportSize();
  assert.ok(box&&box.width>0&&box.height>0,selector+' must have usable bounds');
  assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,
   selector+' must remain inside the viewport: '+JSON.stringify({box,viewport}));
  return box;
 }
 async function noPageOverflow(){
  const size=await page.evaluate(()=>({
   width:innerWidth,height:innerHeight,
   scrollWidth:document.documentElement.scrollWidth,
   scrollHeight:document.documentElement.scrollHeight
  }));
  assert.ok(size.scrollWidth<=size.width+1,'Page must not scroll horizontally: '+JSON.stringify(size));
  assert.ok(size.scrollHeight<=size.height+1,'Messenger shell must fit vertically: '+JSON.stringify(size));
 }
 async function desktopUsable(){
  if(await page.locator('#list-search-toggle').isVisible()&&!await page.locator('#room-filter').isVisible())await page.locator('#list-search-toggle').click();
  const rail=await visibleWithinViewport('.rail');
  const list=await visibleWithinViewport('.sidebar');
  const chat=await visibleWithinViewport('.chat');
  assert.ok(rail.x+rail.width<=list.x+1,'Navigation and list must not overlap');
  assert.ok(list.x+list.width<=chat.x+1,'List and conversation must not overlap');
  for(const selector of ['#nav-messages','#nav-contacts','#room-filter','#text','#send','#search-toggle']){
   await visibleWithinViewport(selector);
  }
  await noPageOverflow();
 }

 // A single pixel snapshot cannot specify a resizable application's behavior.
 // Exercise changes in width and height while retaining the same conversation.
 const desktopViewports=[
  {width:1440,height:900},
  {width:1024,height:768},
  {width:768,height:700},
  {width:681,height:600},
  {width:1788,height:755}
 ];
 for(const viewport of desktopViewports){
  await page.setViewportSize(viewport);
  await desktopUsable();
  assert.equal(await page.locator('#text').inputValue(),draft,'Resize must preserve unsent draft');
  assert.equal(await page.locator('#roomname').textContent(),'General','Resize must preserve selected conversation');
 }

 // Top-level navigation is the only interaction currently observed in live Lark.
 // The directory and direct-chat checks below validate dice's current behavior.
 await page.locator('#nav-contacts').click();
 await page.getByRole('button',{name:'Chat with Jiwon'}).waitFor();
 assert.equal(await page.locator('#nav-contacts').getAttribute('aria-current'),'page');
 assert.equal(await page.locator('#message-list-panel').isVisible(),false);
 assert.equal(await page.locator('#text').inputValue(),draft,'Navigation must preserve conversation draft');
 await page.locator('#contacts-back').click();
 await page.locator('#message-list-panel').waitFor({state:'visible'});
 assert.equal(await page.locator('#nav-messages').getAttribute('aria-current'),'page');
 assert.equal(await page.locator('#contacts-panel').isVisible(),false);
 await page.locator('#rail-search').click();
 await page.locator('#global-dialog').waitFor({state:'visible'});
 assert.equal(await page.locator('#global-query').evaluate(el=>el===document.activeElement),true);
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('#global-dialog').isVisible(),false);
 assert.equal(await page.locator('#text').inputValue(),draft);
 await page.locator('#nav-contacts').click();
 await page.getByRole('button',{name:'Chat with Jiwon'}).click();
 await page.locator('#roomname').getByText('Jiwon',{exact:true}).waitFor();
 assert.equal(await page.locator('#nav-messages').getAttribute('aria-current'),'page');

 // On a small viewport, one panel is visible at a time and the user can return
 // from a conversation to its list and select that conversation again.
 for(const viewport of [{width:390,height:844},{width:360,height:740}]){
  await page.setViewportSize(viewport);
  assert.equal(await page.locator('.rail').isVisible(),false);
  assert.equal(await page.locator('.sidebar').isVisible(),false);
  for(const selector of ['.chat','#back','#text','#send','#search-toggle']){
   await visibleWithinViewport(selector);
  }
  await noPageOverflow();
  await page.locator('#back').click();
  assert.equal(await page.locator('.chat').isVisible(),false);
  await visibleWithinViewport('.sidebar');
  await visibleWithinViewport('#room-filter');
  // The accessible room button also contains its preview and timestamp. Match the exact visible room title within the actual room row.
  const selected=page.locator('#rooms button.room').filter({has:page.locator('.room-name').filter({hasText:/^Jiwon$/})});
  await selected.click();
  assert.equal(await page.locator('.sidebar').isVisible(),false);
  assert.equal(await page.locator('#roomname').textContent(),'Jiwon');
  await visibleWithinViewport('#text');
 }
 await page.setViewportSize({width:1440,height:900});
 await desktopUsable();
 assert.equal(await page.locator('#roomname').textContent(),'Jiwon','Returning to desktop must retain the conversation');
 assert.deepEqual(errors,[]);
 console.log('PASS dice responsive usability across 5 desktop and 2 mobile viewports, draft retention on resize, navigation and direct-chat action; no Lark geometry-parity claim');
}finally{
 if(browser)await browser.close();
 await svc.close();
 await rm(dir,{recursive:true,force:true});
}
