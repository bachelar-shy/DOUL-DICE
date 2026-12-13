import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-phone-workflows-'));
const svc=createDice({database:join(dir,'fixture.sqlite'),mobilePreview:true,uiVersion:'v024'});
let browser;
const out='.data/mobile-host-check/round4',pass=s=>console.log('ROUND4_MESSENGER_PASS '+s);
try{
 await mkdir(out,{recursive:true});const base=await svc.start();
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const a=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'en-US'}),b=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,locale:'en-US'}),errors=[];
 for(const [p,id] of [[a,'minh'],[b,'jiwon']]){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/android');await p.locator('[data-user='+id+']').click();await p.locator('#app.rooms-open:not(.hidden)').waitFor();const h=p.locator('.mob-coachmark');if(await h.isVisible())await h.getByRole('button',{name:'Got it',exact:true}).click()}
 const name='Phone group '+randomUUID().slice(0,8);
 await a.locator('#mobile-create-button').click();await a.locator('#create-group').click();
 const d=a.locator('#new-chat-dialog[open]');await d.waitFor();await d.locator('#chat-name').fill(name);
 const search=d.locator('#mobile-people-search');await search.fill('Jiwon');const member=d.locator('#people-list label:visible').filter({hasText:'Jiwon'});await member.waitFor();await member.locator('input').check();
 await search.fill('NO_MATCH_SYNTHETIC');await d.getByText('No matching people',{exact:true}).waitFor();assert.ok((await d.locator('.mobile-people-search [role=status]').innerText()).includes('Jiwon'));
 await search.fill('');assert.equal(await member.locator('input').isChecked(),true);
 await a.screenshot({path:out+'/group-picker.png'});
 await d.getByRole('button',{name:'Create',exact:true}).click();await d.waitFor({state:'hidden'});
 await a.waitForFunction(name=>rooms.some(r=>r.name===name)&&rooms.find(r=>r.id===room)?.name===name&&!entryPending,name);
 const id=await a.evaluate(()=>room);await b.locator('#rooms [data-room='+JSON.stringify(id)+']').waitFor();await b.locator('#rooms [data-room='+JSON.stringify(id)+']').click();
 await b.waitForFunction(id=>room===id&&!entryPending,id);pass('group create through phone people picker, retained selection across search, second authorized user sees group');
 const token='Round4 synthetic root '+randomUUID().slice(0,8);await a.locator('#text').fill(token);await a.locator('#send').click();
 const sent=a.locator('.message').filter({has:a.locator('.bubble').getByText(token,{exact:true})});await sent.waitFor();const mid=await sent.getAttribute('data-message-id');assert.ok(mid);
 const other=b.locator('.message[data-message-id='+JSON.stringify(mid)+']');await other.waitFor();
 async function hold(p,loc,menu){
  await loc.scrollIntoViewIfNeeded();const q=await loc.boundingBox();assert.ok(q);const c=await p.context().newCDPSession(p);
  try{await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(q.x+q.width/2),y:Math.round(q.y+q.height/2)}]});await p.waitForTimeout(700);await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}finally{await c.detach()}
  await p.locator(menu+':not(.hidden)').waitFor()
 }
 await hold(a,sent.locator('.bubble'),'#message-menu');await a.locator('#message-menu').getByRole('menuitem',{name:'Pin message',exact:true}).click();
 await b.waitForFunction(mid=>isPinned(mid),mid);
 await hold(b,other.locator('.bubble'),'#message-menu');await b.locator('#message-menu').getByRole('menuitem',{name:'Unpin message',exact:true}).click();await a.waitForFunction(mid=>!isPinned(mid),mid);pass('pin and unpin propagated across two phone clients');
 await hold(a,sent.locator('.bubble'),'#message-menu');await a.locator('#message-menu').getByRole('menuitem',{name:'Reply in thread',exact:true}).click();
 await a.locator('#thread-panel:not(.hidden)').waitFor();const reply='Round4 synthetic thread reply';await a.locator('#thread-text').fill(reply);await a.locator('#thread-send').click();await a.locator('#thread-messages').getByText(reply,{exact:true}).waitFor();
 await hold(b,other.locator('.bubble'),'#message-menu');await b.locator('#message-menu').getByRole('menuitem',{name:'Reply in thread',exact:true}).click();await b.locator('#thread-messages').getByText(reply,{exact:true}).waitFor();
 await b.locator('#thread-close').click();await a.locator('#thread-close').click();pass('thread reply sent and retrieved on independent recipient phone');
 await hold(a,sent.locator('.bubble'),'#message-menu');await a.locator('#message-menu').getByRole('menuitem',{name:'Forward',exact:true}).click();
 const forward=a.locator('#forward-dialog[open]');await forward.waitFor();await forward.locator('#forward-preview').getByText(token,{exact:true}).waitFor();await forward.locator('#forward-rooms input[value=general]').check();await a.locator('#forward-send').click();await forward.waitFor({state:'hidden'});
 await b.locator('#back').click();await b.locator('#rooms .room[data-room=general]').click();await b.waitForFunction(()=>room==='general'&&!entryPending);await b.locator('.message').filter({hasText:token}).waitFor();pass('individual forward preview and explicit authorized destination, recipient sees forwarded content');
 await a.locator('#back').click();const group=a.locator('#rooms .room[data-room='+JSON.stringify(id)+']');await hold(a,group,'#room-context-menu');await a.locator('#room-context-menu').getByRole('menuitem',{name:'Mark as unread',exact:true}).click();await a.waitForFunction(id=>rooms.find(r=>r.id===id)?.marked_unread,id);await hold(a,group,'#room-context-menu');await a.locator('#room-context-menu').getByRole('menuitem',{name:'Clear unread mark',exact:true}).click();await a.waitForFunction(id=>!rooms.find(r=>r.id===id)?.marked_unread,id);pass('touch long press chat mark unread and restore');
 await a.screenshot({path:out+'/messenger-final.png'});assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
