import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const directory=await mkdtemp(join(tmpdir(),'dice-chat-window-'));
const service=createDice({database:join(directory,'test.sqlite')});
let browser;
try{
 const base=await service.start();
 async function post(path,data,token=''){
  const headers={'content-type':'application/json'};
  if(token)headers.authorization='Bearer '+token;
  const response=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(data)});
  const result=await response.json();
  assert.ok(response.ok,JSON.stringify(result));
  return result;
 }
 const {token}=await post('/api/dev/login',{user:'minh'});
 const {room}=await post('/api/rooms',{kind:'group',name:'Window QA',members:['jiwon']},token);
 const roomPath='/api/rooms/'+room.id;
 await post(roomPath+'/messages',{client_id:randomUUID(),text:'Verified chat window message'},token);
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const context=await browser.newContext({viewport:{width:1440,height:900},locale:'en-US'});
 const errors=[];
 context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
 const source=await context.newPage();
 await source.goto(base);
 await source.getByRole('button',{name:'Continue as Jiwon',exact:true}).click();
 const roomRow=source.locator('#rooms').getByRole('button',{name:room.name,exact:true});
 await roomRow.click();
 const sourceDraft=source.locator('#text');
 await sourceDraft.fill('Keep my original draft');
 const openWindow=async()=>{
  await roomRow.click({button:'right'});
  await source.getByRole('menuitem',{name:'Open in new window',exact:true}).click();
 };
 const popupReady=source.waitForEvent('popup');
 await openWindow();
 const popup=await popupReady;
 await popup.locator('#roomname').getByText(room.name,{exact:true}).waitFor();
 await popup.locator('#timeline').getByText('Verified chat window message',{exact:true}).waitFor();
 assert.deepEqual([...new URL(popup.url()).searchParams],[['chat-window',room.id]]);
 assert.equal(await popup.getByRole('button',{name:'Continue as Jiwon',exact:true}).isVisible(),false);
 assert.equal(await popup.locator('.sidebar').isVisible(),false);
 assert.equal(await popup.locator('#text').inputValue(),'Keep my original draft');
 assert.equal(await popup.evaluate(()=>window.opener),null);
 await openWindow();
 assert.equal(context.pages().length,2);
 await popup.close();
 assert.equal(await sourceDraft.inputValue(),'Keep my original draft');

 const reopenedReady=source.waitForEvent('popup');
 await openWindow();
 const reopened=await reopenedReady;
 await reopened.locator('#roomname').getByText(room.name,{exact:true}).waitFor();
 assert.equal(await reopened.locator('#text').inputValue(),'Keep my original draft');
 console.log('PASS chat window opens directly to the selected room, reuses one window, and preserves the source draft');

 // A plain copied destination has no registered window and cannot receive the source session.
 const unregisteredReady=source.waitForEvent('popup');
 await source.evaluate(()=>window.open('/?chat-window=private-minh','_blank'));
 const unregistered=await unregisteredReady;
 await unregistered.getByRole('button',{name:'Continue as Jiwon',exact:true}).click();
 await unregistered.locator('#loginerr').getByText('Message unavailable',{exact:true}).waitFor();
 assert.equal(await unregistered.locator('#app').isVisible(),false);
 await unregistered.close();

 await post(roomPath+'/management',{action:'remove',user_id:'jiwon'},token);
 await reopened.locator('#roomname').getByText('Message unavailable',{exact:true}).waitFor();
 assert.equal(await reopened.title(),'Message unavailable · DICE');
 assert.equal(await reopened.locator('#timeline .message').count(),0);
 assert.equal(await reopened.locator('#text').inputValue(),'');
 assert.equal(await reopened.locator('#send').isDisabled(),true);
 await roomRow.waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('PASS unregistered launch needs sign-in, nonmember room is denied, and membership removal clears both windows');
}finally{
 if(browser)await browser.close();
 await service.close();
 await rm(directory,{recursive:true,force:true});
}
