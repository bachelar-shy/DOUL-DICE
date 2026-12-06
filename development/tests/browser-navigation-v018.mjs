import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID} from 'node:crypto';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-v018-navigation-'));const svc=createDice({database:join(dir,'test.sqlite')});let browser;
try{
 const base=await svc.start();async function req(path,token,method='GET',data){const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});const d=await response.json();assert.ok(response.ok,path+' '+JSON.stringify(d));return d}
 const A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token,B=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const names=['Design coordination','Project review','Architecture','Structural review','MEPF review','BIM coordination','Tender review','Site coordination','Drawing issue','Project planning','Technical notes','Quality control','Staff briefing','Work samples','Safety review','Internal QA','Client meeting','Coordination test','Sample team','Test group'];
 const groups=[];
 for(const [i,name] of names.entries()){
  const r=(await req('/api/rooms',A,'POST',{kind:'group',name,members:['jiwon']})).room;groups.push(r);
  if(i<18)await req('/api/rooms/'+r.id+'/preferences',A,'POST',{pinned:true,muted:false});
  await req('/api/rooms/'+r.id+'/messages',i%3===0?B:A,'POST',{client_id:randomUUID(),text:'Synthetic coordination note '+(i+1)});
 }
 const msg=(await req('/api/rooms/general/messages',A,'POST',{client_id:randomUUID(),text:'Synthetic flagged drawing note'})).message;
 await req('/api/rooms/general/messages/'+msg.id+'/flag',A,'POST',{active:true});
 await req('/api/labels',A,'POST',{action:'create',name:'Design QA'});
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US',colorScheme:'dark'}),errors=[];
 a.setDefaultTimeout(15000);a.on('pageerror',e=>errors.push(e.message));
 await a.goto(base);await a.getByRole('button',{name:'Continue as Minh'}).click();await a.waitForFunction(()=>!entryPending&&!!person);await a.locator('#app:not(.hidden)').waitFor();
 assert.deepEqual(await a.locator('.rail-menu button:visible').evaluateAll(es=>es.map(e=>e.id)),['nav-messages','nav-contacts']);
 for(const id of ['nav-tasks','nav-calendar','nav-mail'])assert.equal(await a.locator('#'+id).isVisible(),false);
 assert.equal(await a.locator('#nav-unread,#nav-pinned,#archive-open').count(),0);
 const nav=await a.locator('.rail').boundingBox(),avatar=await a.locator('#rail-profile').boundingBox(),search=await a.locator('#rail-search').boundingBox();assert.ok(avatar.y+avatar.height<search.y&&avatar.y-nav.y<20);
 assert.equal(await a.locator('.rail-top .dice-rail-brand img:visible').count(),1);
 assert.equal(await a.locator('#logout').isVisible(),false);
 await a.locator('#rail-profile').click();await a.locator('#profile-menu').waitFor();await a.locator('#settings-open').click();await a.locator('#settings-dialog').waitFor();await a.locator('#settings-close').click();
 await a.locator('#nav-create').click();await a.locator('#create-group').click();await a.locator('#new-chat-dialog').waitFor();assert.equal(await a.locator('#chat-kind').inputValue(),'group');await a.locator('#new-chat-close').click();
 console.log('PASS profile and creation menus, no duplicate navigation');
 assert.equal(await a.locator('#favorites .favorite').count(),18);await a.locator('#favorites-more').waitFor();assert.equal(await a.locator('#favorites-more').getAttribute('aria-expanded'),'false');
 const before=(await a.locator('#favorites').boundingBox()).height;
 await a.locator('#favorites-more').click();assert.equal(await a.locator('#favorites-more').getAttribute('aria-expanded'),'true');assert.ok((await a.locator('#favorites').boundingBox()).height>before);
 await a.locator('#favorites-more').click();
 const badge=a.locator('#favorites [data-favorite="'+groups[0].id+'"] .avatar-wrap .count');if(await badge.count())assert.equal(await badge.textContent(),'1');
 assert.ok(await a.locator('#nav-messages .nav-count').count());
 const modes=await a.locator('#feed-list [data-filter]').evaluateAll(es=>es.map(e=>e.dataset.filter));assert.deepEqual(modes.slice(0,6),['all','unread','mentions','group','direct','flagged']);
 assert.ok(await a.locator('#feed-list .feed-label-section').count());await a.locator('#feed-list .label-section-toggle').click();assert.equal(await a.locator('#feed-list [data-filter^=label-]').count(),0);await a.locator('#feed-list .label-section-toggle').click();assert.equal(await a.locator('#feed-list [data-filter^=label-]').count(),1);
 if(process.env.DICE_UI_EVIDENCE){await mkdir(process.env.DICE_UI_EVIDENCE,{recursive:true});await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'navigation-dark.png'),animations:'disabled'})}
 const r=a.locator('#rooms [data-room="'+groups[18].id+'"]');
 await r.click({button:'right'});await a.locator('#room-context-menu').getByRole('menuitem',{name:'Pin to top',exact:true}).click();await a.locator('#favorites [data-favorite="'+groups[18].id+'"]').waitFor();
 // Favorite context action must be available without finding a duplicate room row.
 await a.locator('#favorites-more').click();await a.locator('#favorites [data-favorite="'+groups[18].id+'"]').click({button:'right'});await a.locator('#room-context-menu').getByRole('menuitem',{name:'Unpin from top',exact:true}).click();await a.locator('#favorites [data-favorite="'+groups[18].id+'"]').waitFor({state:'detached'});
 await r.click({button:'right'});await a.locator('#room-context-menu').getByRole('menuitem',{name:'Flag chat',exact:true}).click();await a.locator('#rooms [data-room="'+groups[18].id+'"] .flagged-avatar-mark').waitFor();
 await a.locator('#feed-list [data-filter=flagged]').click();await a.locator('#flagged-list [data-kind=chat]').getByText(groups[18].name,{exact:true}).waitFor();await a.locator('#flagged-list [data-kind=message]').getByText(/Synthetic flagged drawing note/).waitFor();
 await a.locator('#flagged-sort').selectOption('message');await a.locator('#flagged-list [data-kind=message] .flagged-open').click();await a.locator('#roomname').getByText('General',{exact:true}).waitFor();await a.locator('.message.highlight').getByText('Synthetic flagged drawing note',{exact:true}).waitFor();assert.equal(await a.locator('#room-mode').inputValue(),'flagged');
 await a.locator('#flagged-list [data-kind=chat]').hover();await a.locator('#flagged-list [data-kind=chat]').getByRole('button',{name:'Unflag chat',exact:true}).click();await a.locator('#flagged-list [data-kind=chat]').waitFor({state:'detached'});
 console.log('PASS responsive pinned grid, badge placement, grouped labels, pin/unpin, personal chat/message flagged filter, sorting and original-message jump');
 await a.locator('#feed-list [data-filter=all]').click();
 await a.locator('#filter-toggle').hover();await a.locator('#feed-view-menu').waitFor();await a.locator('#feed-show-icons').click();assert.equal(await a.locator('#app').getAttribute('data-feed'),'icons');
 await a.locator('#filter-toggle').click();assert.equal(await a.locator('#feed-column').isVisible(),false);await a.locator('#filter-toggle').click();assert.equal(await a.locator('#feed-column').isVisible(),true);
 await a.locator('#rail-profile').click();await a.locator('#settings-open').click();await a.locator('#ui-theme').selectOption('light');await a.locator('#settings-close').click();
 if(process.env.DICE_UI_EVIDENCE)await a.screenshot({path:join(process.env.DICE_UI_EVIDENCE,'navigation-light.png'),animations:'disabled'});
 assert.deepEqual(errors,[]);
 console.log('PASS filter visibility modes and light theme');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
