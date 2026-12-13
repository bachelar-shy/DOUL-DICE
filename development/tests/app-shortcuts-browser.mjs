import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';

const dir=await mkdtemp(join(tmpdir(),'dice-launcher-'));
const server=createDice({database:join(dir,'fixture.sqlite'),mode:'pilot',uiVersion:'v024'});
let browser;
try{
 const password=randomUUID();
 for(const id of ['rail-one','rail-two'])await server.provision({id,name:id,password});
 const base=await server.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({locale:'en-US',viewport:{width:1440,height:900},colorScheme:'dark'});
 page.setDefaultTimeout(6000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const find=s=>page.locator(s), box=find('.app-shortcuts'), menu=find('.shortcut-menu');
 const editor=find('.shortcut-editor'), input=editor.locator('input');
 const pin=id=>find('[data-shortcut="nav-'+id+'"]');
 const action=name=>page.getByRole('menuitem',{name,exact:true});
 const right=locator=>locator.click({button:'right'});
 const login=async id=>{
  await find('#login-user').fill(id);
  await find('#login-password').fill(password);
  await find('#pilot-login button[type=submit]').click();
  await box.waitFor();
 };
 const edit=async name=>{
  await input.fill(name);await input.press('Enter');
  await editor.waitFor({state:'detached'});
 };
 await page.goto(base);await login('rail-one');
 await right(find('#rail-search'));assert.equal(await menu.count(),0);
 // Exercise the original chat handler with a transient synthetic row and no room writes.
 await page.evaluate(()=>{
  const row=document.createElement('button');row.id='fixture-row';row.textContent='Synthetic';
  document.querySelector('.sidebar').prepend(row);attachRoomMenu(row,{id:'synthetic'});
 });
 await find('#fixture-row').dispatchEvent('contextmenu',{bubbles:true,cancelable:true});await find('#room-context-menu').waitFor();
 assert.equal(await menu.count(),0);
 await page.keyboard.press('Escape');
 await right(find('#nav-contacts'));await action('Pin shortcut').click();
 const contact=pin('contacts');
 await right(contact);
 assert.deepEqual(await menu.locator('button').allTextContents(),['Unpin','Rename','Move to Group','Reopen Closed Tab','Collapse']);
 assert.equal(await action('Reopen Closed Tab').isDisabled(),true);
 await page.evaluate(()=>renderMessengerBadge());
 assert.ok(await menu.isVisible());
 await page.keyboard.press('Escape');
 assert.ok(await contact.evaluate(b=>b===document.activeElement));
 await contact.press('Shift+F10');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 assert.ok(await input.evaluate(i=>i===document.activeElement));
 await input.fill('https://example.invalid');
 await input.press('Enter');
 assert.ok(await input.evaluate(i=>i===document.activeElement&&!i.validity.valid));
 assert.equal(await contact.textContent(),'Contacts');
 // Force a launcher rerender during the invalid edit by changing another target's availability.
 const replaced=await contact.evaluate(async old=>{
  const messenger=document.getElementById('nav-messages');
  messenger.disabled=true;
  await Promise.resolve(); // Deliver the launcher MutationObserver before inspecting the old node.
  const replaced=!old.isConnected;
  messenger.disabled=false;
  return replaced;
 });
 assert.equal(replaced,true);
 assert.ok(await input.evaluate(i=>i===document.activeElement&&!i.validity.valid));
 await edit('My team');
 assert.equal(await contact.textContent(),'My team');
 assert.ok(await contact.evaluate(b=>b===document.activeElement));
 await right(contact);
 assert.ok(await menu.isVisible());
 assert.match(await menu.ariaSnapshot(),/menuitem "Move to Group"(?:\s|$)/);
 await action('Move to Group').press('ArrowRight');
 await action('New shortcut group').click();await edit('Daily');
 await right(contact);await action('Rename').click();
 await input.fill('Discard this');
 await input.press('Escape');await editor.waitFor({state:'detached'});
 assert.equal(await contact.textContent(),'My team');
 assert.ok(await contact.evaluate(b=>b===document.activeElement));
 await box.getByRole('button',{name:'Pin shortcut'}).click();await action('Messenger').click();
 await right(pin('messages'));await action('Move to Group').click();await action('Daily').click();
 await page.reload();await contact.waitFor();
 assert.deepEqual(await box.locator('.shortcut-group,[data-shortcut]').allTextContents(),['Daily','My team','Messenger']);
 await right(contact);await action('Unpin').click();
 assert.equal(await contact.count(),0);
 await find('#nav-contacts').click();await find('#app[data-nav=contacts]').waitFor();
 await find('#nav-messages').click();
 await page.reload();await box.waitFor();
 await find('#nav-contacts').evaluate(b=>b.disabled=true);
 await right(find('#nav-messages'));assert.ok(await action('Reopen Closed Tab').isDisabled());
 await page.keyboard.press('Escape');
 await find('#nav-contacts').evaluate(b=>b.disabled=false);
 await right(find('#nav-messages'));await action('Reopen Closed Tab').click();
 await find('#app[data-nav=contacts]').waitFor();
 assert.equal(await contact.textContent(),'My team');
 await right(contact);assert.ok(await action('Reopen Closed Tab').isDisabled());
 await action('Collapse').click();
 assert.equal((await find('.rail').boundingBox()).width,48);
 await pin('messages').click();await find('#app[data-nav=messages]').waitFor();
 const expand=box.getByRole('button',{name:'Expand',exact:true});
 await expand.evaluate(button=>{
  const children=[...button.children];
  button.addEventListener('pointerdown',event=>{
   const hitButton=event.target===button;
   applyPanels();
   renderMessengerBadge();
   queueMicrotask(()=>{
    button.dataset.fixtureStablePress=String(hitButton&&button.isConnected&&
     button.children.length===children.length&&children.every((child,i)=>button.children[i]===child));
   });
  },{once:true});
 });
 await expand.click({delay:50});
 assert.ok((await find('.rail').boundingBox()).width>80);
 assert.equal(await box.getByRole('button',{name:'Collapse',exact:true}).getAttribute('data-fixture-stable-press'),'true');
 await page.emulateMedia({colorScheme:'light'});
 await contact.dispatchEvent('contextmenu',{clientX:1438,clientY:898,bubbles:true,cancelable:true});
 const rect=await menu.boundingBox();
 assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=1440&&rect.y+rect.height<=900);
 await page.mouse.click(600,300);assert.equal(await menu.count(),0);
 await right(find('.sidebar'));assert.equal(await menu.count(),0);
 // Simulate only the existing horizontal project's CSS state.
 await page.evaluate(()=>{
  document.querySelector('#app').dataset.nav='projects';
  document.querySelector('#phase2-workspace').classList.add('execution-monograph');
 });
 assert.ok(await box.isHidden());
 await right(find('#nav-contacts'));assert.equal(await menu.count(),0);
 await page.evaluate(()=>{
  document.querySelector('#app').dataset.nav='messages';
  document.querySelector('#phase2-workspace').classList.remove('execution-monograph');
 });
 for(const [lang,name] of [['ko','고정 해제'],['vi','Bỏ ghim'],['en','Unpin']]){
  await page.evaluate(lang=>setUiPreference('language',lang),lang);
  await right(contact);assert.ok(await action(name).isVisible());await page.keyboard.press('Escape');
 }
 await page.setViewportSize({width:650,height:800});assert.ok(await box.isHidden());
 await page.setViewportSize({width:1440,height:900});
 await right(contact);await action('Rename').click();
 // Refresh the fixture's existing session without loading a new document.
 await page.evaluate(()=>activateSession(token));
 assert.equal(await box.count(),1);
 assert.equal(await editor.count(),0);
 assert.equal(await contact.textContent(),'My team');
 // Two rail listeners could create two menus in sequence and still leave only one in the DOM.
 await page.evaluate(()=>{
  window.fixtureShortcutMenus=0;
  document.addEventListener('contextmenu',()=>{
   const observer=new MutationObserver(records=>{
    observer.disconnect();
    for(const record of records)for(const node of record.addedNodes){
     if(node.classList?.contains('shortcut-menu'))window.fixtureShortcutMenus++;
    }
   });
   observer.observe(document.body,{childList:true});
  },{capture:true,once:true});
 });
 await right(contact);assert.ok(await action('Rename').isVisible());
 assert.equal(await page.evaluate(()=>window.fixtureShortcutMenus),1);
 await page.keyboard.press('Escape');
 let logoutShortcutNodes;
 await page.route('**/api/auth/logout',async route=>{
  logoutShortcutNodes=await find('.app-shortcuts,.shortcut-menu,.shortcut-editor').count();
  await route.continue();
 },{times:1});
 await find('#rail-profile').click();await find('#logout').click();
 await find('#pilot-login button[type=submit]').waitFor();
 assert.equal(logoutShortcutNodes,0);
 await login('rail-two');
 assert.equal(await box.locator('[data-shortcut]').count(),0);
 await right(find('#nav-contacts'));assert.ok(await action('Reopen Closed Tab').isDisabled());
 assert.deepEqual(errors,[]);
 console.log('PASS FB-20261214-0005 PC launcher shortcuts');
}finally{
 await browser?.close();await server.close();await rm(dir,{recursive:true,force:true});
}
