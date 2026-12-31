// Host verification: real fixture SQLite, authorized HTTP and Chromium DOM.
// The bounded window is fixture-only; delays and position calls are controlled
// browser test stimuli, never a production change or a live-user action.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp,rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDice } from '../services/server.mjs';
const { chromium }=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH||'playwright');
const dir=await mkdtemp(join(tmpdir(),'dice-b24-workflows-'));
const dbPath=join(dir,'fixture.sqlite');
const svc=createDice({database:dbPath,uiVersion:'v018',standardWebCache:true});
let browser;
try{
 const base=await svc.start();
 assert.equal(new URL(base).hostname,'127.0.0.1');
 async function req(path,token,method='GET',data){
  const r=await fetch(base+'/api/'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  assert.ok(r.ok,path+' '+r.status);return r.json();
 }
 const owner=(await req('dev/login',null,'POST',{user:'minh'})).token;
 const reader=(await req('dev/login',null,'POST',{user:'jiwon'})).token;
 const group=async name=>(await req('rooms',owner,'POST',{kind:'group',name,members:['jiwon']})).room.id;
 const source=await group('Bounded source fixture'),dest=await group('Bounded destination fixture');
 const send=(room,text,attachments)=>req('rooms/'+room+'/messages',owner,'POST',{client_id:randomUUID(),text,...(attachments?{attachments}:{} )}).then(x=>x.message);
 const old=await send(source,'Old marker secret fixture');
 await req('rooms/'+source+'/messages/'+old.id+'/pin',owner,'POST',{active:true});
 await req('rooms/'+source+'/messages/'+old.id+'/flag',reader,'POST',{active:true});
 const db=new DatabaseSync(dbPath);
 try {
  db.exec('BEGIN');
  const ins=db.prepare('INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES(?,?,?,?,?,?)');
  for(let i=0;i<400;i++)ins.run(randomUUID(),source,'minh',randomUUID(),'Synthetic history '+i,new Date(Date.now()-400+i).toISOString());
  db.exec('COMMIT');
 }finally{db.close()}
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||undefined});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US'});
 page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<h1>Bounded actual PDF fixture</h1>');
 const pdf=await page.pdf();
 const root=await send(source,'Thread source fixture');
 await req('rooms/'+source+'/messages/'+root.id+'/thread',owner,'POST',{client_id:randomUUID(),text:'Thread body fixture'});
 const forward=await send(source,'Forward body fixture');
 const file=await send(source,'Attachment body fixture',[{filename:'note.txt',data:Buffer.from('Authorized text fixture').toString('base64')},{filename:'doc.pdf',data:pdf.toString('base64')}]);
 await req('rooms/'+source+'/read',reader,'POST',{seq:file.seq});
 await page.addInitScript(()=>{
  window.__diceTestBoundedEntry=true;
  const original=window.fetch.bind(window);
  window.b24={calls:[],hold:null,release:null};
  window.fetch=async (path,options)=>{
   const url=new URL(path,location.href);
   if(url.pathname.startsWith('/api/rooms/'))b24.calls.push({path:url.pathname,query:url.search,method:options?.method||'GET'});
   const res=await original(path,options);
   if(b24.hold!==url.pathname)return res;
   b24.hold=null;
   const gate=Promise.withResolvers();b24.release=gate.resolve;await gate.promise;return res;
  };
 });
 const settled=()=>page.waitForFunction(()=>!entryPending&&!syncing&&!windowVisit?.positionPending);
 const select=async id=>{await page.locator('#rooms [data-room="'+id+'"]').click();await page.waitForFunction(id=>room===id&&!entryPending&&!syncing,id);};
 const has=id=>page.evaluate(id=>rendered.has(id),id);
 const evict=async id=>{
  for(let i=0;i<5&&await has(id);i++){
   await page.evaluate(async()=>{await boundedPosition('before')});
   await settled();
  }
  assert.equal(await has(id),false,'target was genuinely evicted from resident DOM');
  assert.equal(await page.locator('#timeline [data-message-id="'+id+'"]').count(),0);
 };
 const reenter=async()=>{await select(dest);await select(source);console.log(JSON.stringify(await page.evaluate(()=>({fixture:'reenter',pref:workflowPrefs.entry,mode:windowVisit?.mode,room,entryPending,syncing,visit:windowVisit?.controller?.view().status,first:[...rendered.values()][0]?.m.seq,last: [...rendered.values()].at(-1)?.m.seq,hasNewer:windowVisit?.controller?.view().hasNewer,nav:$('app').dataset.nav}))));};
 const menu=async(id,label)=>{
  await page.locator('#timeline [data-message-id="'+id+'"] .bubble').click({button:'right'});
  await page.locator('#message-menu').getByRole('menuitem',{name:label,exact:true}).click();
 };
 const callCount=(suffix,method='GET')=>page.evaluate(([suffix,method])=>b24.calls.filter(c=>c.path.endsWith(suffix)&&c.method===method).length,[suffix,method]);
 await page.goto(base);await page.getByRole('button',{name:'Continue as Jiwon'}).click();
 // Login button click alone does not await activateSession/loading local prefs.
 await page.waitForFunction(()=>person?.id==='jiwon'&&!!room&&windowVisit?.controller?.view().status==='ready'&&!entryPending&&!syncing);
 await page.evaluate(()=>setWorkflowPreference('entry','latest'));
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(workflowKey('prefs'))).entry),'latest');
 await reenter();
 assert.equal(await has(old.id),false);
 await page.locator('#pins-toggle').click();
 await page.locator('#pins-list .pin-nonresident').waitFor();
 assert.ok(!(await page.locator('#pins-list').textContent()).includes(old.text));
 await page.locator('#pins-list .pin-nonresident').click();
 await page.locator('#timeline [data-message-id="'+old.id+'"].highlight').waitFor();
 await settled();
 assert.ok(await page.evaluate(id=>b24.calls.some(c=>c.path.endsWith('/messages/window')&&new URLSearchParams(c.query).get('anchor_id')===id),old.id));
 await reenter();
 assert.equal(await has(old.id),false,'fresh latest entry evicts the old pinned source again');
 await page.locator('#pins-toggle').click();
 await page.locator('#pins-list .pin-nonresident').waitFor();
 await page.locator('#pins-list').getByRole('button',{name:'Unpin message',exact:true}).click();
 await page.waitForFunction(()=>socialView.pins.length===0);
 await page.locator('#pins-close').click();
 await page.locator('#flags-toggle').click();
 await page.locator('#flags-list .pin-nonresident').waitFor();
 assert.ok(!(await page.locator('#flags-list').textContent()).includes(old.text));
 await page.locator('#flags-list .pin-nonresident').click();
 await page.locator('#timeline [data-message-id="'+old.id+'"].highlight').waitFor();
 await settled();
 await reenter();
 assert.equal(await has(old.id),false,'fresh latest entry evicts the old flagged source again');
 await page.locator('#flags-toggle').click();
 await page.locator('#flags-list .pin-nonresident').waitFor();
 await page.locator('#flags-list').getByRole('button',{name:'Unflag message',exact:true}).click();
 await page.waitForFunction(()=>socialView.flags.length===0);
 await page.locator('#flags-close').click();
 console.log('PASS actual nonresident pin/flag positioning, neutral placeholders and authorized removal');

 await menu(forward.id,'Forward');
 await page.locator('#forward-room-search').fill('Bounded destination fixture');
 await page.locator('#forward-rooms input').check();
 await page.locator('#forward-comment').fill('Authored forward comment fixture');
 await evict(forward.id);
 await page.locator('#forward-preview').getByText('Forward body fixture',{exact:true}).waitFor();
 assert.equal(await page.locator('#forward-send').isEnabled(),true);
 await page.locator('#forward-send').click();
 await page.locator('#forward-dialog').waitFor({state:'hidden'});
 assert.equal(await callCount('/forward','POST'),1);
 const forwarded=await req('rooms/'+dest+'/events?after=0',reader);
 assert.ok(JSON.stringify(forwarded).includes('Authored forward comment fixture'));
 assert.ok(JSON.stringify(forwarded).includes('Forward body fixture'));
 console.log('PASS actual authorized forward after source eviction and destination payload');

 await reenter();
 await menu(root.id,'Reply in thread');
 await page.locator('#thread-messages').getByText('Thread body fixture',{exact:true}).waitFor();
 await page.locator('#thread-text').fill('Keep authored thread draft');
 await evict(root.id);
 assert.ok((await page.locator('#thread-root').textContent()).includes(root.text));
 await req('rooms/'+source+'/messages/'+root.id+'/hide',reader,'POST',{});
 await page.evaluate(()=>requestSync());
 await page.waitForFunction(()=>socialIndex().hidden.has(threadRoot)&&!$('thread-root').textContent.includes('Thread source fixture')&&!$('thread-messages').textContent.includes('Thread body fixture'));
 assert.equal(await page.locator('#thread-text').inputValue(),'Keep authored thread draft');
 console.log('PASS evicted open thread wiped after accepted hide, authored draft retained');
 await page.locator('#thread-close').click();

 await reenter();
 const filename=name=>page.locator('#timeline [data-message-id="'+file.id+'"] .file-name').getByText(name,{exact:true});
 await page.evaluate(path=>{b24.hold=path;b24.release=null;},'/api/rooms/'+source+'/messages/'+file.id+'/text-preview');
 await filename('note.txt').click();
 await page.waitForFunction(()=>!!b24.release);
 await evict(file.id);
 await page.evaluate(()=>b24.release());
 await page.locator('#text-preview-body').getByText('Authorized text fixture',{exact:true}).waitFor();
 await page.locator('#text-preview-close').click();
 await reenter();
 await page.evaluate(path=>{b24.hold=path;b24.release=null;},'/api/rooms/'+source+'/messages/'+file.id+'/attachment');
 await filename('doc.pdf').click();
 await page.waitForFunction(()=>!!b24.release);
 await evict(file.id);
 await page.evaluate(()=>b24.release());
 await page.waitForFunction(()=>$('file-information-body').dataset.pdfPainted==='true');
 const ink=await page.locator('#file-information-body canvas').first().evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4!==3&&v<235));
 assert.ok(ink,'real PDF canvas contains ink');
 await req('rooms/'+source+'/messages/'+file.id+'/hide',reader,'POST',{});
 await page.evaluate(()=>requestSync());
 await page.waitForFunction(()=>$('file-information-dialog').open===false&&!$('file-information-body').querySelector('canvas'));
 assert.deepEqual(errors,[]);
 console.log('PASS delayed authorized text and real PDF after eviction, hide clears canvas');
}finally{try{await browser?.close();await svc.close()}finally{await rm(dir,{recursive:true,force:true})}}
