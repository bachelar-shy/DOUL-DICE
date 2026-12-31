// Real authenticated Chromium fixture: stored ID-only draft, source outside latest window.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH||'playwright');
const dir=await mkdtemp(join(tmpdir(),'dice-saved-reply-')),database=join(dir,'fixture.sqlite');
const svc=createDice({database,uiVersion:'v018',standardWebCache:true});let browser;
try{
 const base=await svc.start();assert.equal(new URL(base).hostname,'127.0.0.1');
 async function req(path,tok,method='GET',body){const r=await fetch(base+'/api/'+path,{method,headers:{...(tok?{Authorization:'Bearer '+tok}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.ok(r.ok,path+' '+r.status);return r.json()}
 const owner=(await req('dev/login',null,'POST',{user:'minh'})).token,reader=(await req('dev/login',null,'POST',{user:'jiwon'})).token;
 const source=(await req('rooms/general/messages',owner,'POST',{client_id:randomUUID(),text:'Alpha BETA Gamma'})).message;
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||undefined});
 const page=await browser.newPage({viewport:{width:1350,height:860},locale:'en-US'}),errors=[];
 page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.__diceTestBoundedEntry=true;window.replyProbe=[];const old=window.fetch.bind(window);window.fetch=async(p,o)=>{let u=new URL(p,location.href);if(u.pathname.includes('/messages/window'))replyProbe.push({path:u.pathname,params:Object.fromEntries(u.searchParams),method:o?.method||'GET'});return old(p,o)}});
 const login=async()=>{await page.getByRole('button',{name:'Continue as Jiwon'}).click();await page.waitForFunction(()=>room==='general'&&!entryPending&&!syncing);};
 await page.goto(base);await login();
 await page.evaluate(()=>setWorkflowPreference('entry','latest'));
 await page.locator('#timeline [data-message-id="'+source.id+'"] .bubble').waitFor();
 await page.evaluate(id=>{const m=rendered.get(id).m;setReply(m,{start:6,end:10,revision:m.revision||0})},source.id);
 await page.locator('#text').fill('Authored saved reply fixture');
 await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem(draftStorageKey())||'[]').some(([r,d])=>r==='general'&&d.text==='Authored saved reply fixture'&&d.reply?.id));
 const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem(draftStorageKey())).find(([r])=>r==='general')[1].reply);
 assert.equal(saved.id,source.id);assert.equal(saved.seq,undefined,'session persistence stores only ID and range');
 const db=new DatabaseSync(database);let tail;
 try{db.exec('BEGIN');const ins=db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES(?,?,?,?,?,?)');for(let i=0;i<160;i++)ins.run(randomUUID(),'general','minh',randomUUID(),'Later fixture '+i,new Date(Date.now()+i).toISOString());db.exec('COMMIT');tail=db.prepare("SELECT max(seq) seq FROM messages WHERE room_id='general'").get().seq}finally{db.close()}
 await req('rooms/general/read',reader,'POST',{seq:tail});
 await page.reload();await login();
 await page.waitForFunction(id=>reply?.id===id&&!reply.pending,source.id);
 assert.equal(await page.evaluate(id=>rendered.has(id),source.id),false,'source must remain nonresident, lookup cannot publish a timeline page');
 assert.equal(await page.locator('#text').inputValue(),'Authored saved reply fixture');
 assert.equal(await page.locator('#reply-label').textContent(),'Reply to Minh: BETA');
 assert.equal(await page.locator('#send').isEnabled(),true);
 const around=await page.evaluate(id=>replyProbe.filter(x=>x.params.mode==='around'&&x.params.anchor_id===id),source.id);
 assert.equal(around.length,1);assert.equal(around[0].params.limit,'1');
 assert.equal(around[0].method,'GET');
 await req('rooms/general/messages/'+source.id+'/hide',reader,'POST',{});
 await page.evaluate(()=>requestSync());
 await page.waitForFunction(()=>reply?.pending&&!$('reply-label').textContent.includes('BETA'));
 assert.equal(await page.locator('#text').inputValue(),'Authored saved reply fixture');
 assert.equal(await page.locator('#send').isEnabled(),false);
 await page.locator('#cancel-reply').click();
 assert.equal(await page.locator('#text').inputValue(),'Authored saved reply fixture');
 assert.equal(await page.locator('#send').isEnabled(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS real stored ID-only quote source, nonpublishing authorized lookup, later hide blocks send and preserves typed draft');
}finally{try{await browser?.close();await svc.close()}finally{await rm(dir,{recursive:true,force:true})}}
