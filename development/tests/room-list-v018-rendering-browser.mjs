import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH||'playwright');
const roomShell=await readFile(process.env.DICE_V018_SHELL_SOURCE||new URL('../apps/web/v018/shell.js',import.meta.url),'utf8');
const dir=await mkdtemp(join(tmpdir(),'dice-v018-room-list-'));
const svc=createDice({database:join(dir,'test.sqlite'),uiVersion:'v018'});
let browser;
try{
 const base=await svc.start();
 async function req(path,token,method='GET',data){
  const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const body=await response.json();assert.ok(response.ok,path+' '+JSON.stringify(body));return body
 }
 const A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token,B=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const groups=[];
 for(let i=0;i<22;i++)groups.push((await req('/api/rooms',A,'POST',{kind:'group',name:`Synthetic room ${String(i+1).padStart(2,'0')}`,members:['jiwon']})).room);
 for(let i=0;i<18;i++)await req('/api/rooms/'+groups[i].id+'/preferences',A,'POST',{pinned:true,muted:i===0});
 await req('/api/rooms/'+groups[2].id+'/chat-flag',A,'POST',{active:true});
 await req('/api/rooms/'+groups[3].id+'/draft',A,'POST',{version:0,text:'Synthetic retained draft',format:[],mentions:[],mention_spans:[]});
 await req('/api/rooms/'+groups[19].id+'/messages',B,'POST',{client_id:randomUUID(),text:'Synthetic unpinned ordering fixture'});
 const revokedText='Synthetic content must clear after revocation';
 await req('/api/rooms/'+groups[21].id+'/messages',A,'POST',{client_id:randomUUID(),text:revokedText});

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||undefined});
 const a=await browser.newPage({viewport:{width:1365,height:900},locale:'en-US'});a.setDefaultTimeout(15000);
 const errors=[];a.on('pageerror',error=>errors.push(error.message));
 await a.route('**/ui/v018/shell.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:roomShell}));
 await a.goto(base);await a.getByRole('button',{name:'Continue as Minh'}).click();await a.waitForFunction(()=>!!person&&!entryPending);await a.locator('#app:not(.hidden)').waitFor();
 for(const r of groups)await a.locator('#rooms [data-room="'+r.id+'"]').waitFor();
 await a.locator('#rooms [data-room="'+groups[5].id+'"]').click();await a.locator('#roomname').getByText(groups[5].name,{exact:true}).waitFor();
 await req('/api/rooms/'+groups[1].id+'/marked-unread',A,'POST',{active:true});
 const mentionText='@Minh please review';
 await req('/api/rooms/'+groups[4].id+'/messages',B,'POST',{client_id:randomUUID(),text:mentionText,mentions:['minh'],mention_spans:[{user_id:'minh',start:0,end:5,label:'@Minh'}]});
 const apiRooms=(await req('/api/rooms',A)).rooms;
 assert.equal(apiRooms.find(r=>r.id===groups[4].id)?.mentions,1,'real explicit mention payload produces an unread room-list mention count');
 await a.evaluate(()=>refreshRooms());
 await a.waitForFunction(async ({markedId,flaggedId,draftId,mentionId})=>{const data=await api('/api/rooms'),byId=id=>data.rooms.find(item=>item.id===id);return !!byId(markedId)?.marked_unread&&!!byId(flaggedId)?.flagged_at&&!!byId(draftId)?.has_draft&&byId(mentionId)?.mentions===1&&!!document.querySelector('#rooms [data-room="'+markedId+'"] .room-marked')&&!!document.querySelector('#rooms [data-room="'+flaggedId+'"] .flagged-avatar-mark')&&!!document.querySelector('#rooms [data-room="'+draftId+'"] .draft-tag')&&document.querySelector('#rooms [data-room="'+mentionId+'"] .room-mention')?.textContent==='@1'},{markedId:groups[1].id,flaggedId:groups[2].id,draftId:groups[3].id,mentionId:groups[4].id},{timeout:10000});
 assert.equal(await a.locator('#rooms [data-room="'+groups[1].id+'"] .room-marked').count(),1,'marked-unread marker renders');
 assert.equal(await a.locator('#rooms [data-room="'+groups[2].id+'"] .flagged-avatar-mark').count(),1,'chat flag avatar badge renders');
 assert.equal(await a.locator('#rooms [data-room="'+groups[3].id+'"] .draft-tag').textContent(),'Draft','draft badge renders');
 assert.equal(await a.locator('#rooms [data-room="'+groups[4].id+'"] .room-mention').textContent(),'@1','mention badge renders');
 assert.equal(await a.locator('#favorites .favorite').count(),18,'pinned favorites render');
 assert.ok(await a.locator('#rooms [data-room="'+groups[4].id+'"] .count').count(),'unread count badge renders');

 const focusedId=groups[20].id,focusRow=a.locator('#rooms [data-room="'+focusedId+'"]');
 await focusRow.focus();
 const before=await a.evaluate(id=>{const list=document.getElementById('rooms'),node=list.querySelector('[data-room="'+id+'"]');list.scrollTop=170;window.__roomFocusNode=node;return {scroll:list.scrollTop,active:document.activeElement===node,selected:document.querySelector('#rooms .room[aria-current="true"]')?.dataset.room,order:Array.from(list.querySelectorAll('.room')).map(row=>row.dataset.room)}},focusedId);
 assert.ok(before.scroll>0,'desktop fixture has a scrolled room list');assert.equal(before.active,true);
 await new Promise(resolve=>setTimeout(resolve,25));
 const focusMessage='Synthetic movement update '+randomUUID();
 await req('/api/rooms/'+focusedId+'/messages',B,'POST',{client_id:randomUUID(),text:focusMessage});
 await a.evaluate(()=>refreshRooms());
 const after=await a.evaluate(id=>({same:window.__roomFocusNode===document.querySelector('#rooms [data-room="'+id+'"]'),focused:document.activeElement===document.querySelector('#rooms [data-room="'+id+'"]'),scroll:document.getElementById('rooms').scrollTop,order:Array.from(document.querySelectorAll('#rooms .room')).map(row=>row.dataset.room),selected:document.querySelector('#rooms .room[aria-current="true"]')?.dataset.room}),focusedId);
 assert.equal(after.same,true,'room row node is reconciled instead of reconstructed');assert.equal(after.focused,true,'focused room survives a moved row');assert.equal(after.scroll,before.scroll,'list scroll is preserved');assert.ok(after.order.indexOf(focusedId)<before.order.indexOf(focusedId),'updated focused row moves up within server order');assert.deepEqual(after.order,(await req('/api/rooms',A)).rooms.map(r=>r.id),'rendered order matches the actual room-list API');assert.equal(after.selected,before.selected,'active room selection is preserved');

 const added=(await req('/api/rooms',A,'POST',{kind:'group',name:'Synthetic room added after login',members:['jiwon']})).room;
 await a.evaluate(()=>refreshRooms());await a.locator('#rooms [data-room="'+added.id+'"]').waitFor();
 await a.evaluate(()=>{renderRooms();renderRooms();renderRooms()});
 assert.equal(await a.locator('#rooms [data-room="'+added.id+'"]').count(),1,'new room appears once after refresh');
 assert.equal(await a.locator('#rooms [data-room="'+focusedId+'"]').evaluate(node=>node===window.__roomFocusNode),true,'repeated render calls retain existing room nodes');

 await a.evaluate(()=>{window.__roomMenuItemsAdded=0;new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===Node.ELEMENT_NODE&&node.matches('[role="menuitem"]'))window.__roomMenuItemsAdded++}).observe(document.getElementById('room-context-menu'),{childList:true})});
 await a.locator('#rooms [data-room="'+focusedId+'"]').click({button:'right'});
 const menu=a.locator('#room-context-menu');await menu.waitFor({state:'visible'});
 const menuItemCount=await menu.locator('[role="menuitem"]').count();
 await a.waitForFunction(count=>window.__roomMenuItemsAdded===count,menuItemCount);
 await menu.locator('[data-room-action="pinned"]').focus();
 await a.evaluate(async id=>{await api('/api/rooms/'+id+'/preferences','POST',{pinned:true,muted:false});await refreshRooms()},focusedId);
 await a.getByRole('menuitem',{name:'Unpin from top',exact:true}).waitFor();
 assert.equal(await menu.locator('[data-room-action="pinned"]').evaluate(node=>node===document.activeElement),true,'open menu focus follows updated item');
 assert.equal(await a.evaluate(()=>window.__roomMenuItemsAdded),menuItemCount*2,'reused row has one context-menu listener across open and refresh');
 await menu.getByRole('menuitem',{name:'Unpin from top',exact:true}).click();
 await a.locator('#favorites [data-favorite="'+focusedId+'"]').waitFor({state:'detached'});
 assert.equal(await a.locator('#rooms [data-room="'+focusedId+'"]').evaluate(node=>node===window.__roomFocusNode),true,'menu updates retain the room node');

 await a.evaluate(()=>setUiPreference('language','ko'));
 assert.equal(await a.locator('#list-title').textContent(),'채팅','locale change updates room-list labels');
 assert.equal(await a.locator('#rooms [data-room="'+groups[4].id+'"] .room-mention').textContent(),'@1');
 await a.setViewportSize({width:390,height:844});
 await a.locator('#back').click();await a.waitForFunction(()=>document.getElementById('app').classList.contains('rooms-open'));
 await a.locator('#favorites').evaluate(node=>{node.style.maxHeight='42px'});
 await a.waitForFunction(()=>!document.getElementById('favorites-more').classList.contains('hidden'));
 assert.equal(await a.locator('#favorites-more').isVisible(),true,'mobile-sized favorites resize observer exposes overflow control');
 await a.locator('#favorites-more').click();assert.equal(await a.locator('#favorites-more').getAttribute('aria-expanded'),'true');

 const b=await browser.newPage({viewport:{width:1365,height:900},locale:'en-US'});b.setDefaultTimeout(15000);b.on('pageerror',error=>errors.push(error.message));
 await b.goto(base);await b.getByRole('button',{name:'Continue as Jiwon'}).click();await b.waitForFunction(()=>!!person&&!entryPending);await b.locator('#app:not(.hidden)').waitFor();
 const revokedId=groups[21].id;await b.locator('#rooms [data-room="'+revokedId+'"]').click();await b.locator('#roomname').getByText(groups[21].name,{exact:true}).waitFor();await b.locator('#timeline').getByText(revokedText,{exact:true}).waitFor();
 await b.locator('#rooms [data-room="'+revokedId+'"]').click({button:'right'});await b.locator('#room-context-menu').waitFor({state:'visible'});
 await req('/api/rooms/'+revokedId+'/management',A,'POST',{action:'remove',user_id:'jiwon'});
 await b.evaluate(()=>refreshRooms());
 await b.waitForFunction(async ({id,title,content})=>{const data=await api('/api/rooms'),timeline=document.getElementById('timeline');return !data.rooms.some(item=>item.id===id)&&room===''&&!document.querySelector('#rooms [data-room="'+id+'"]')&&document.getElementById('roomname').textContent==='Create a chat to start'&&timeline.childElementCount===0&&!timeline.textContent.includes(title)&&!timeline.textContent.includes(content)&&document.getElementById('room-context-menu').classList.contains('hidden')},{id:revokedId,title:groups[21].name,content:revokedText},{timeout:10000});
 assert.equal(await b.locator('#rooms [data-room="'+revokedId+'"]').count(),0,'revoked room is removed from the authoritative and rendered active list');
 assert.equal(await b.locator('#room-context-menu').isVisible(),false,'context menu closes when its room is revoked');
 assert.equal(await b.locator('#roomname').textContent(),'Create a chat to start','existing revoke cleanup resets the current conversation');
 assert.equal(await b.locator('#timeline').textContent(),'','revoked conversation content is cleared');
 const leavingId=groups[20].id;await b.locator('#rooms [data-room="'+leavingId+'"]').click();await b.locator('#roomname').getByText(groups[20].name,{exact:true}).waitFor();
 await b.evaluate(async id=>{await api('/api/rooms/'+id+'/management','POST',{action:'leave'});await refreshRooms()},leavingId);
 await b.waitForFunction(async ({id})=>{const data=await api('/api/rooms'),timeline=document.getElementById('timeline');return !data.rooms.some(item=>item.id===id)&&room===''&&!document.querySelector('#rooms [data-room="'+id+'"]')&&document.getElementById('roomname').textContent==='Create a chat to start'&&timeline.childElementCount===0},{id:leavingId},{timeout:10000});
 assert.equal(await b.locator('#rooms [data-room="'+leavingId+'"]').count(),0,'left room is removed from the authoritative and rendered active list');
 assert.equal(await b.locator('#roomname').textContent(),'Create a chat to start','existing leave cleanup resets the current conversation');
 assert.equal(await b.locator('#timeline').textContent(),'','left conversation content is cleared');

 await a.setViewportSize({width:1365,height:900});await a.evaluate(()=>setUiPreference('language','en'));
 await a.locator('#rail-profile').click();
 const logoutResponsePending=a.waitForResponse(response=>response.url().endsWith('/api/auth/logout')&&response.request().method()==='POST');
 await a.locator('#logout').click();
 const logoutResponse=await logoutResponsePending;assert.equal(logoutResponse.status(),200,'logout endpoint completes before sign-in probe');
 const signIn= a.getByRole('button',{name:'Continue as Jiwon'});await signIn.waitFor({state:'visible'});
 const loginResponsePending=a.waitForResponse(response=>response.url().endsWith('/api/dev/login')&&response.request().method()==='POST');
 await signIn.click();const loginResponse=await loginResponsePending;assert.equal(loginResponse.status(),200,'new fixture login request succeeds');
 await a.waitForFunction(()=>!!token&&person?.id==='jiwon'&&!entryPending,{timeout:15000});await a.locator('#app:not(.hidden)').waitFor();
 const switchedRooms=await a.evaluate(async ()=>(await api('/api/rooms')).rooms);
 assert.ok(switchedRooms.every(item=>item.id!=='private-minh'),'authenticated new-session API list excludes prior account room');
 assert.equal(await a.locator('#rooms [data-room="private-minh"]').count(),0,'new session does not retain prior account room rows');
 assert.deepEqual(errors,[]);
 console.log('PASS v018 room reconciliation: focus/scroll/reorder, actual context menu, badges, favorites, locale, mobile overflow observer, leave cleanup and user switch');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
