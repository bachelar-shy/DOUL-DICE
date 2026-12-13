import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
const dir=await mkdtemp(join(tmpdir(),'dice-phone-messenger-'));
const svc=createDice({database:join(dir,'fixture.sqlite'),mobilePreview:true,uiVersion:'v024'});let browser;
const output='.data/mobile-host-check/round3';
const pass=s=>console.log('PHONE_MESSENGER_PASS '+s);
try{
 const base=await svc.start();
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const ca=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true,locale:'en-US',acceptDownloads:true});
 const cb=await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,locale:'en-US',acceptDownloads:true});
 const a=await ca.newPage(),b=await cb.newPage(),errors=[];
 for(const p of [a,b]){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))}
 const login=async(p,id)=>{await p.goto(base+'/android');await p.locator('[data-user='+id+']').click();await p.locator('#app.rooms-open:not(.hidden)').waitFor();const hint=p.locator('.mob-coachmark');if(await hint.isVisible())await hint.getByRole('button',{name:'Got it',exact:true}).click()};
 await Promise.all([login(a,'minh'),login(b,'jiwon')]);
 const enter=async p=>{await p.locator('#rooms .room[data-room=general]').click();await p.waitForFunction(()=>room==='general'&&!entryPending)};
 await enter(a);
 const tag='Phone synthetic '+randomUUID().slice(0,8);
 await a.locator('#text').fill(tag);await a.locator('#send').click();
 let sent=a.locator('.message').filter({has:a.locator('.bubble').getByText(tag,{exact:true})});
 await sent.locator('.bubble').waitFor();
 const id=await sent.getAttribute('data-message-id');assert.ok(id);sent=a.locator('.message[data-message-id='+JSON.stringify(id)+']');
 await enter(b);const received=b.locator('.message[data-message-id='+JSON.stringify(id)+']');await received.locator('.bubble').getByText(tag,{exact:true}).waitFor();
 await sent.locator('.receipt[data-state=all]').waitFor();
 pass('two authenticated phone views, text delivery and all-read receipt');
 async function longPress(p,loc){
  await loc.scrollIntoViewIfNeeded();const q=await loc.boundingBox();assert.ok(q);
  const c=await p.context().newCDPSession(p);const xy={x:Math.round(q.x+q.width/2),y:Math.round(q.y+q.height/2)};
  try{await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[xy]});await p.waitForTimeout(700);await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}finally{await c.detach()}
  await p.locator('#message-menu:not(.hidden)').waitFor();
 }
 await longPress(a,sent.locator('.bubble'));await a.locator('#message-menu').getByRole('menuitem',{name:'Edit',exact:true}).click();
 await a.locator('.message-editor textarea').fill(tag+' edited');await a.locator('.message-editor').getByRole('button',{name:'Save edit',exact:true}).click();
 await received.locator('.bubble').getByText(tag+' edited',{exact:true}).waitFor();pass('actual touch message menu, edit propagation to recipient');
 await longPress(b,received.locator('.bubble'));await b.locator('#message-menu').getByRole('menuitem',{name:'React',exact:true}).click();
 await b.locator('#reaction-picker').getByRole('button',{name:'👍',exact:true}).click();await sent.locator('.reaction-chip').getByText('Jiwon',{exact:true}).waitFor();pass('recipient reaction appears on sender');
 await longPress(b,received.locator('.bubble'));await b.locator('#message-menu').getByRole('menuitem',{name:'Reply',exact:true}).click();
 const response=tag+' response';await b.locator('#text').fill(response);await b.locator('#send').click();
 const reply=a.locator('.message').filter({has:a.locator('.bubble').getByText(response,{exact:true})});await reply.waitFor();assert.ok((await reply.innerText()).includes(tag+' edited'));pass('quoted reply delivered with original context');
 const file=Buffer.from('Synthetic phone attachment bytes only');
 await a.locator('#file-input').setInputFiles({name:'phone-fixture.txt',mimeType:'text/plain',buffer:file});await a.locator('#attachment-name').getByText('phone-fixture.txt',{exact:true}).waitFor();await a.locator('#send').click();
 const card=b.locator('.file-card').filter({hasText:'phone-fixture.txt'});await card.waitFor();
 const dl=b.waitForEvent('download');await card.locator('.file-download').click();assert.deepEqual(await readFile(await(await dl).path()),file);pass('file upload and authorized recipient download exact bytes');
 await ca.setOffline(true);const offline=tag+' reconnect';await a.locator('#text').fill(offline);await a.locator('#send').click();
 await a.waitForFunction(()=>!sending&&!!queued[room]);const pending=await a.evaluate(()=>queued[room].client_id);await ca.setOffline(false);
 await a.waitForFunction(()=>!sending&&!queued[room]&&!autoRetryRunning,null,{timeout:25000});
 const r=await b.evaluate(async id=>(await api('/api/rooms/general/messages')).messages.filter(x=>x.client_id===id),pending);assert.equal(r.length,1);assert.equal(r[0].text,offline);pass('offline queue and automatic reconnect delivered exactly once');
 await longPress(a,sent.locator('.bubble'));await a.locator('#message-menu').getByRole('menuitem',{name:'Recall message',exact:true}).click();await a.locator('#action-confirm[open]').waitFor();await a.locator('#confirm-ok').click();
 await b.waitForFunction(id=>{const x=rendered.get(id);return !!x?.m?.recalled},id);pass('recall removes original content on second phone');
 await b.screenshot({path:output+'/messenger-two-client.png'});assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
