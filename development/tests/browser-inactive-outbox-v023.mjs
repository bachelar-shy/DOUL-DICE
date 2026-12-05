import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH),dir=await mkdtemp(join(tmpdir(),'dice-inactive-recovery-')),svc=createDice({database:join(dir,'qa.sqlite')});let browser,base;
async function req(path,t,data,status=200){const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(t?{Authorization:'Bearer '+t}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});assert.equal(r.status,status,path);return r.json()}
function pass(name,info){console.log(JSON.stringify({name,status:'pass',...info}))}
try{
 base=await svc.start();const A=(await req('/api/dev/login',null,{user:'minh'})).token,B=(await req('/api/dev/login',null,{user:'jiwon'})).token;
 const create=async name=>(await req('/api/rooms',A,{kind:'group',name,members:['jiwon']},201)).room.id;
 const r1=await create('SYNTHETIC INACTIVE FILE'),r2=await create('SYNTHETIC INACTIVE THREAD'),r3=await create('SYNTHETIC REVOKED INACTIVE');
 const root=(await req('/api/rooms/'+r2+'/messages',A,{client_id:randomUUID(),text:'SYNTHETIC root'},201)).message;
 await req('/api/rooms/'+r2+'/messages/'+root.id+'/thread',B,{client_id:randomUUID(),text:'SYNTHETIC seed'},201);
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});const ctx=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900}}),p=await ctx.newPage();p.setDefaultTimeout(15000);
 await p.goto(base);await p.locator('[data-user=jiwon]').click();await p.waitForFunction(()=>!entryPending&&!!room);
 await p.evaluate(()=>choose(rooms.find(x=>x.id==='general')));await p.waitForFunction(()=>room==='general'&&!entryPending);
 const files=Buffer.from('SYNTHETIC background file');
 await ctx.setOffline(true);
 const payload=await p.evaluate(async({r1,r2,r3,root,file})=>{
  const data=(id,text,extra={})=>({client_id:crypto.randomUUID(),membership_epoch:rooms.find(x=>x.id===id).membership_epoch,text,...extra});
  const a=data(r1,'SYNTHETIC queued file',{attachment:{filename:'inactive.txt',data:file}});
  const b=data(r2,'SYNTHETIC queued thread'),c=data(r3,'SYNTHETIC old membership');
  // Admit through the same durable application function used by actual send.
  for(const [k,id,record,roomId] of [['room',r1,a,r1],['thread',root,b,r2],['room',r3,c,r3]])await persistPending(k,id,record,roomId);
  await loadQueue();return {a,b,c};
 },{r1,r2,r3,root:root.id,file:files.toString('base64')});
 await p.locator('#text').fill('SYNTHETIC UNSENT ACTIVE DRAFT');
 await req('/api/rooms/'+r3+'/management',A,{action:'remove',user_id:'jiwon'});await req('/api/rooms/'+r3+'/management',A,{action:'add',members:['jiwon']});
 await ctx.setOffline(false);
 let settled=false;
 for(let i=0;i<150;i++){
  const done=await p.evaluate(async({a,b,c})=>{const rows=await queueOp('inspect');return !inactiveRetryRunning&&!rows.some(x=>[a.client_id,b.client_id].includes(x.operation))&&rows.some(x=>x.operation===c.client_id&&x.blocked)},payload);
  if(done){settled=true;break}await new Promise(r=>setTimeout(r,100))
 }
 assert.ok(settled,'Inactive durable queue did not settle');
 assert.equal(await p.evaluate(()=>room),'general');assert.equal(await p.locator('#text').inputValue(),'SYNTHETIC UNSENT ACTIVE DRAFT');
 const first=(await req('/api/rooms/'+r1+'/messages',A)).messages.filter(x=>x.client_id===payload.a.client_id);assert.equal(first.length,1);assert.equal(first[0].attachments[0].sha256,createHash('sha256').update(files).digest('hex'));
 const replies=(await req('/api/rooms/'+r2+'/messages/'+root.id+'/thread',A)).replies;assert.equal(replies.filter(x=>x.client_id===payload.b.client_id).length,1);
 assert.equal((await req('/api/rooms/'+r3+'/messages',A)).messages.filter(x=>x.client_id===payload.c.client_id).length,0);
 pass('inactive_room_file_and_thread_recovered',{active_chat_unchanged:true,unsent_draft_unchanged:true,attachment_hash_match:true,thread_reply_once:true});
 pass('inactive_membership_revoked_rejoined',{stale_message_blocked:true,payload_retained:true});
 await p.locator('#outbox-open').click();await p.locator('.outbox-entry').getByText('SYNTHETIC old membership',{exact:true}).waitFor();await p.locator('#outbox-close').click();
 await p.evaluate(id=>choose(rooms.find(x=>x.id===id)),r1);await p.waitForFunction(id=>room===id&&!entryPending,r1);
 assert.equal(await p.locator('#text').inputValue(),'');
 pass('background_ack_reconciles_room_composer',{no_stale_pending_text:true});
 // A different tab's admitted operation may have the same text as a separate local draft.
 await p.evaluate(()=>choose(rooms.find(x=>x.id==='general')));await p.waitForFunction(()=>room==='general'&&!entryPending);
 await ctx.setOffline(true);
 const independent=await p.evaluate(async id=>{
  const text='SYNTHETIC identical independent draft',item={client_id:crypto.randomUUID(),membership_epoch:rooms.find(r=>r.id===id).membership_epoch,text};
  drafts.set(id,{text,reply:null});fileDrafts.set(id,[{filename:'unsent-local.txt',data:btoa('different local file'),size:20}]);
  await persistPending('room',id,item,id);queued[id]=item;return item;
 },r1);
 await ctx.setOffline(false);let done=false;
 for(let i=0;i<150;i++){if(await p.evaluate(async id=>!inactiveRetryRunning&&!(await queueOp('inspect')).some(x=>x.operation===id),independent.client_id)){done=true;break}await new Promise(r=>setTimeout(r,100))}
 assert.ok(done);
 assert.equal((await req('/api/rooms/'+r1+'/messages',A)).messages.filter(x=>x.client_id===independent.client_id).length,1);
 assert.deepEqual(await p.evaluate(id=>({text:drafts.get(id)?.text,file:fileDrafts.get(id)?.[0]?.filename}),r1),{text:independent.text,file:'unsent-local.txt'});
 pass('separate_same_text_draft_not_erased',{admitted_operation_sent:true,independent_text_and_file_preserved:true});
 await ctx.setOffline(true);
 const independentThread=await p.evaluate(async({r2,root})=>{
  const text='SYNTHETIC identical independent thread draft',item={client_id:crypto.randomUUID(),membership_epoch:rooms.find(r=>r.id===r2).membership_epoch,text};
  threadDrafts.set(root,text);await persistPending('thread',root,item,r2);threadPending.set(root,item);return item;
 },{r2,root:root.id});
 await ctx.setOffline(false);done=false;
 for(let i=0;i<150;i++){if(await p.evaluate(async id=>!inactiveRetryRunning&&!(await queueOp('inspect')).some(x=>x.operation===id),independentThread.client_id)){done=true;break}await new Promise(r=>setTimeout(r,100))}
 assert.ok(done);assert.equal((await req('/api/rooms/'+r2+'/messages/'+root.id+'/thread',A)).replies.filter(x=>x.client_id===independentThread.client_id).length,1);
 assert.equal(await p.evaluate(id=>threadDrafts.get(id),root.id),independentThread.text);
 pass('separate_same_text_thread_draft_preserved',{queued_reply_sent:true,independent_thread_draft_preserved:true});
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
