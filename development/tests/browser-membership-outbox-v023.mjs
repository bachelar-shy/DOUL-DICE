import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-membership-epoch-')),svc=createDice({database:join(dir,'fixture.sqlite')});let browser,base;
const pass=(name,m)=>console.log(JSON.stringify({name,status:'pass',...m}));
async function req(p,t,data,status=200){const r=await fetch(base+p,{method:data===undefined?'GET':'POST',headers:{...(t?{Authorization:'Bearer '+t}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});assert.equal(r.status,status,p);return r.json()}
try{
 base=await svc.start();const A=(await req('/api/dev/login',null,{user:'minh'})).token,B=(await req('/api/dev/login',null,{user:'jiwon'})).token;
 const g=(await req('/api/rooms',A,{kind:'group',name:'SYNTHETIC EPOCH LAB',members:['jiwon']},201)).room.id,p='/api/rooms/'+g;
 const epoch=async t=>(await req('/api/rooms',t)).rooms.find(x=>x.id===g).membership_epoch;
 const old=await epoch(B),owner=await epoch(A);
 assert.match(old,/^[a-f0-9]{32}$/);
 const root=(await req(p+'/messages',A,{client_id:randomUUID(),text:'SYNTHETIC THREAD ROOT',membership_epoch:owner},201)).message;
 await req(p+'/messages/'+root.id+'/thread',A,{client_id:randomUUID(),text:'SYNTHETIC initial reply',membership_epoch:owner},201);
 const bounce=async()=>{await req(p+'/management',A,{action:'remove',user_id:'jiwon'});await req(p+'/management',A,{action:'add',members:['jiwon']})};
 await bounce();const fresh=await epoch(B);assert.notEqual(old,fresh);assert.equal(await epoch(A),owner);
 const stale={client_id:randomUUID(),text:'SYNTHETIC stale',membership_epoch:old};
 await req(p+'/messages',B,stale,403);await req(p+'/messages/'+root.id+'/thread',B,stale,403);
 await req(p+'/messages',B,{...stale,membership_epoch:fresh},201);
 pass('server_old_membership_lifetime_denied',{new_epoch:true,unaffected_member_unchanged:true,stale_room_and_thread_denied:true,fresh_send_accepted:true});
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900}});const page=await ctx.newPage();page.setDefaultTimeout(10000);
 await page.goto(base);await page.locator('[data-user=jiwon]').click();await page.waitForFunction(()=>!entryPending&&!!room);
 await page.evaluate(id=>choose(rooms.find(r=>r.id===id)),g);
 await page.waitForFunction(id=>room===id&&!entryPending,g);
 await ctx.setOffline(true);
 await page.locator('#file-input').setInputFiles({name:'epoch-qa.txt',mimeType:'text/plain',buffer:Buffer.from('synthetic offline epoch')});
 await page.locator('#attachment-name').getByText('epoch-qa.txt',{exact:true}).waitFor();
 await page.locator('#text').fill('SYNTHETIC offline old membership');await page.locator('#send').click();
 await page.waitForFunction(()=>!sending&&!!queued[room]);
 const saved=(await page.evaluate(()=>queueOp('inspect')))[0];assert.equal(saved.payload.membership_epoch,fresh);
 await bounce();const newer=await epoch(B);assert.notEqual(newer,fresh);
 await ctx.setOffline(false);
 // Explicitly request the stale operation. It must be blocked even when revoke/rejoin was unobserved.
 const outcome=await page.evaluate(async({g,payload,path})=>{try{await sendPending('room',g,payload,path);return 'sent'}catch(e){return e.message}},{g,payload:saved.payload,path:p+'/messages'});
 assert.notEqual(outcome,'sent');const records=await page.evaluate(()=>queueOp('inspect'));assert.ok(records.find(x=>x.operation===saved.operation&&x.blocked));
 assert.equal((await req(p+'/messages',A)).messages.filter(x=>x.client_id===saved.operation).length,0);
 pass('offline_revoke_rejoin_pending_attachment',{both_transitions_missed:true,queued_payload_preserved:true,no_server_message:true});
 // Server-side check covers a permission change after an already successful preflight.
 const last=await epoch(B);await bounce();await req(p+'/messages',B,{client_id:randomUUID(),text:'SYNTHETIC preflight race',membership_epoch:last},403);
 pass('preflight_to_write_race',{stale_post_denied:true});
 const newEpoch=await epoch(B);const legacy={client_id:randomUUID(),text:'SYNTHETIC unversioned local record'};
 await page.evaluate(async({g,legacy})=>{await queueOp('put','room',g,legacy,g)},{g,legacy});
 const legacyResult=await page.evaluate(async({g,legacy,path})=>{try{await sendPending('room',g,legacy,path);return 'sent'}catch(e){return e.message}},{g,legacy,path:p+'/messages'});
 assert.notEqual(legacyResult,'sent');assert.ok((await page.evaluate(()=>queueOp('inspect'))).find(x=>x.operation===legacy.client_id&&x.blocked));
 await req(p+'/messages',B,{client_id:randomUUID(),text:'SYNTHETIC fresh epoch',membership_epoch:newEpoch},201);
 pass('legacy_local_queue_quarantine',{unversioned_record_blocked:true,new_epoch_accepted:true,legacy_http_contract_retained:true});
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
