// Local SQLite + Chromium regression fixture for gallery history continuity.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH||'playwright');
const dir=await mkdtemp(join(tmpdir(),'dice-gallery-window-'));
const app=createDice({database:join(dir,'gallery.sqlite'),uiVersion:'v018',standardWebCache:true});
let browser;
try{
 const base=await app.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||undefined});
 const imagePage=await browser.newPage();const png=Buffer.from(await imagePage.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const x=c.getContext('2d');x.fillStyle='#164e63';x.fillRect(0,0,800,500);x.fillStyle='#f59e0b';x.fillRect(200,125,400,250);return c.toDataURL('image/png').split(',')[1]}),'base64');await imagePage.close();
 const login=await fetch(base+'/api/dev/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:'minh'})}).then(r=>r.json());
 const send=async(text,attachments,room='general')=>{
  const files=(Array.isArray(attachments)?attachments:attachments?[attachments]:[]).map(filename=>({filename,data:png.toString('base64')}));
  const response=await fetch(base+'/api/rooms/'+encodeURIComponent(room)+'/messages',{method:'POST',headers:{authorization:'Bearer '+login.token,'content-type':'application/json'},body:JSON.stringify({client_id:randomUUID(),text,attachments:files})});
  assert.equal(response.status,201);return (await response.json()).message;
 };
 const early=await send('Gallery early image','early.png');
 const middle=await send('Gallery middle image','middle.png');
 for(let n=1;n<=31;n++)await send('Gallery page fixture '+n,'gallery-'+String(n).padStart(2,'0')+'.png');
 for(let i=0;i<90;i++)await send('History filler '+i);
 const recent=await send('Gallery recent image',['recent.png','recent-part2.png']);
 const roomResponse=await fetch(base+'/api/rooms',{method:'POST',headers:{authorization:'Bearer '+login.token,'content-type':'application/json'},body:JSON.stringify({kind:'group',name:'Gallery stale attachment race',members:['jiwon']})});
 assert.equal(roomResponse.status,201);const switchedRoom=(await roomResponse.json()).room.id;
 await send('Image in switched room','room-switch.png',switchedRoom);

 async function run(bounded){
  const page=await browser.newPage({viewport:{width:1200,height:800},locale:'en-US'});page.setDefaultTimeout(12000);
  let galleryRequests=0;page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/messages/gallery'))galleryRequests++});
  if(bounded)await page.addInitScript(()=>{
   window.__diceTestBoundedEntry=true;window.__holdGalleryNext=false;window.__galleryOldDone=false;window.__holdAttachment=false;window.__attachmentOldDone=false;window.__attachmentBodyRead=false;
   const original=window.fetch.bind(window);
   window.fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(window.__holdGalleryNext&&url.pathname.endsWith('/messages/gallery')){
     window.__holdGalleryNext=false;window.__galleryOldDone=false;const response=await original(input,init);window.__galleryHeld=true;
     await new Promise(resolve=>window.__releaseGallery=resolve);window.__galleryOldDone=true;return response;
    }
    if(window.__holdAttachment&&url.pathname.endsWith('/attachment')){
     window.__holdAttachment=false;window.__attachmentOldDone=false;const response=await original(input,init),readBlob=response.blob.bind(response);response.blob=async()=>{const value=await readBlob();window.__attachmentBodyRead=true;return value};window.__attachmentHeld=true;
     await new Promise(resolve=>window.__releaseAttachment=resolve);window.__attachmentOldDone=true;return response;
    }
    return original(input,init);
   };
  });
  await page.goto(base);await page.getByRole('button',{name:'Continue as Minh'}).click();
  await page.waitForFunction(()=>person&&!!room&&!entryPending&&!syncing);
  const initialRoom=await page.evaluate(()=>room);
  if(initialRoom!=='general')await page.locator('#rooms [data-room="general"]').click();
  await page.waitForFunction(()=>room==='general'&&!entryPending&&!syncing);
  if(bounded)await page.waitForFunction(()=>rendered.size===80&&rendered.has([...rendered.keys()].at(-1)));
  else await page.waitForFunction(()=>rendered.size>90);
  const counts=await page.evaluate(ids=>({resident:rendered.size,early:rendered.has(ids.early),middle:rendered.has(ids.middle),recent:rendered.has(ids.recent)}),{early:early.id,middle:middle.id,recent:recent.id});
  const thumb=page.getByRole('button',{name:'View image recent.png'});await thumb.click();
  const settle=counter=>page.waitForFunction(value=>document.querySelector('#viewer-counter').textContent===value&&!document.querySelector('#viewer-image').hidden&&document.querySelector('#viewer-image').naturalWidth>0,counter);
  await settle('34 / 35');
  const initial=await page.locator('#viewer-counter').textContent();
  const prevDisabled=await page.locator('#viewer-prev').isDisabled();
  console.log(JSON.stringify({fixture:'gallery-entry',bounded,counts,initial,prevDisabled}));
  assert.equal(prevDisabled,false,'Previous image must remain available across the bounded resident window');
  const fitWidth=await page.locator('#viewer-image').evaluate(img=>img.getBoundingClientRect().width);
  await page.locator('#viewer-in').click();await page.waitForFunction(width=>document.querySelector('#viewer-image').getBoundingClientRect().width>width+10,fitWidth);
  await page.locator('#viewer-fit').click();await page.waitForFunction(width=>Math.abs(document.querySelector('#viewer-image').getBoundingClientRect().width-width)<1,fitWidth);
  let previous,previousName,next,recentCounter,name,multipart,multipartName,earlyCounter,earlyName,pageTransition=null,staleOpen=null,attachmentSwitch=null;
  if(bounded){
   await page.locator('#viewer-prev').click();await settle('33 / 35');previous=await page.locator('#viewer-counter').textContent();previousName=await page.locator('#viewer-name').textContent();
   for(let n=0;n<13;n++){await page.locator('#viewer-prev').click();await settle(String(32-n)+' / 35')}
   const callsBefore=galleryRequests;await page.locator('#viewer-prev').click();await settle('19 / 35');
   pageTransition={before:20,after:19,counter:await page.locator('#viewer-counter').textContent(),metadataRequests:galleryRequests-callsBefore,filename:await page.locator('#viewer-name').textContent()};
   assert.equal(pageTransition.metadataRequests,1,'crossing the 30-row metadata page edge makes one next cursor request');
   for(let n=0;n<18;n++){await page.locator('#viewer-prev').click();await settle(String(18-n)+' / 35')}
   earlyCounter=await page.locator('#viewer-counter').textContent();earlyName=await page.locator('#viewer-name').textContent();
   await page.locator('#viewer-close').click();await page.waitForFunction(()=>$('image-dialog').open===false);
   await thumb.click();await settle('34 / 35');
   await page.locator('#viewer-next').click();await settle('35 / 35');multipart=await page.locator('#viewer-counter').textContent();multipartName=await page.locator('#viewer-name').textContent();
   await page.locator('#viewer-prev').click();await settle('34 / 35');recentCounter=await page.locator('#viewer-counter').textContent();name=await page.locator('#viewer-name').textContent();next=recentCounter;
  }else{
   await page.locator('#viewer-prev').click();await settle('33 / 35');previous=await page.locator('#viewer-counter').textContent();previousName=await page.locator('#viewer-name').textContent();
   await page.locator('#viewer-next').click();await settle('34 / 35');next=await page.locator('#viewer-counter').textContent();
   await page.locator('#viewer-next').click();await settle('35 / 35');multipart=await page.locator('#viewer-counter').textContent();multipartName=await page.locator('#viewer-name').textContent();
   await page.locator('#viewer-prev').click();await settle('34 / 35');recentCounter=await page.locator('#viewer-counter').textContent();name=await page.locator('#viewer-name').textContent();
  }
  let urlBound=null;
  if(bounded){
   urlBound=await page.evaluate(async id=>{
    const identity=mediaIdentity();let data=await galleryPage('around',{id,a:{part:0}},identity),items=galleryItems(data);
    while(data.has_before){data=await galleryPage('before',items[0],identity);items=[...galleryItems(data),...items]}
    for(const item of items)await imageURL(item.id,item.a,true,identity);
    return {galleryItems:items.length,objectURLs:mediaURLs.size};
   },recent.id);
   assert.equal(urlBound.galleryItems,35);assert.equal(urlBound.objectURLs,30);
  }
  if(bounded){
   staleOpen=await page.evaluate(async id=>{
    window.__holdGalleryNext=true;
    const old=openImageViewer(id,0);
    await new Promise(resolve=>{const poll=()=>window.__galleryHeld?resolve():setTimeout(poll,10);poll()});
    await openImageViewer(id,1);
    await new Promise(resolve=>{const poll=()=>$('image-dialog').open&&$('viewer-counter').textContent==='35 / 35'&&$('viewer-name').textContent==='recent-part2.png'&&!$('viewer-image').hidden&&$('viewer-image').naturalWidth>0?resolve():setTimeout(poll,10);poll()});
    window.__releaseGallery();await old;
    await new Promise(resolve=>{const poll=()=>window.__galleryOldDone?resolve():setTimeout(poll,10);poll()});
    return {open:$('image-dialog').open,counter:$('viewer-counter').textContent,name:$('viewer-name').textContent,loaded:!$('viewer-image').hidden};
   },recent.id);
   assert.deepEqual(staleOpen,{open:true,counter:'35 / 35',name:'recent-part2.png',loaded:true},'a stale prior gallery response must not close or replace the newly opened gallery');
  }
  let eviction=null;
  if(bounded){
   const before=await page.evaluate(()=>({src:$('viewer-image').getAttribute('src'),scrollTop:$('timeline').scrollTop,lastRead,rendered:rendered.size}));
   await page.evaluate(id=>evictMessageMedia(id),recent.id);
   eviction=await page.evaluate(()=>({open:$('image-dialog').open,src:$('viewer-image').getAttribute('src'),scrollTop:$('timeline').scrollTop,lastRead,rendered:rendered.size}));
   assert.deepEqual(eviction,{open:true,src:before.src,scrollTop:before.scrollTop,lastRead:before.lastRead,rendered:before.rendered});
  }
  let privacy=null;
  if(bounded){
   await page.evaluate(async id=>{await api(messagePath(id,'hide','general'),'POST',{});await refreshSocial(generation,'general')},early.id);
   await page.waitForFunction(()=>!$('image-dialog').open);
   const epoch=await page.evaluate(()=>windowVisit.identity.epoch);
   privacy=await page.evaluate(async ({anchor,epoch,hidden,middle})=>{
    const get=async id=>{const q=new URLSearchParams({mode:'around',anchor_id:anchor,anchor_part:'0',limit:'30',membership_epoch:epoch});const response=await fetch('/api/rooms/general/messages/gallery?'+q,{headers:{Authorization:'Bearer '+token}});return {status:response.status,data:await response.json()}};
    const before=await get(anchor);
    await api(messagePath(middle,'recall','general'),'POST',{});
    const after=await get(anchor);
    window.__holdGalleryNext=true;document.querySelector('.image-thumb[aria-label="View image recent.png"]').click();
    await new Promise(resolve=>{const poll=()=>window.__galleryHeld?resolve():setTimeout(poll,10);poll()});
    rooms.find(x=>x.id==='general').membership_epoch='f'.repeat(32);window.__releaseGallery();
    await new Promise(resolve=>{const poll=()=>!$('image-dialog').open?resolve():setTimeout(poll,10);poll()});
    return {beforeStatus:before.status,afterStatus:after.status,beforeHasHidden:before.data.items.some(x=>x.id===hidden),afterHasRecalled:after.data.items.some(x=>x.id===middle),total:after.data.total,lateEpochClosed:!$('image-dialog').open};
   },{anchor:recent.id,epoch,hidden:early.id,middle:middle.id});
   assert.equal(privacy.beforeHasHidden,false);assert.equal(privacy.afterHasRecalled,false);assert.equal(privacy.total,33);
  }
  if(bounded){
   // Re-enter through the real room list and refresh room epochs after the stale epoch simulation.
   await page.locator('#rooms [data-room="'+switchedRoom+'"]').click();
   await page.waitForFunction(id=>room===id&&!entryPending&&!syncing,switchedRoom);
   await page.evaluate(()=>refreshRooms());
   await page.locator('#rooms [data-room="general"]').click();
   await page.waitForFunction(()=>room==='general'&&!entryPending&&!syncing);
   const restoredEpoch=await page.evaluate(()=>({visit:windowVisit.identity.epoch,room:rooms.find(x=>x.id==='general').membership_epoch}));
   assert.equal(restoredEpoch.visit,restoredEpoch.room);assert.notEqual(restoredEpoch.visit,'f'.repeat(32));
   await page.evaluate(id=>{
    const key=mediaKey(id,0),cached=mediaURLs.get(key);if(cached)URL.revokeObjectURL(cached);mediaURLs.delete(key);
    window.__holdAttachment=true;window.__attachmentHeld=false;window.__attachmentBodyRead=false;openImageViewer(id,0);
   },recent.id);
   await page.waitForFunction(()=>window.__attachmentHeld);
   // The modal blocks clicks outside it; close it through the real user control while the old bytes remain held.
   await page.locator('#viewer-close').click();await page.locator('#image-dialog').waitFor({state:'hidden'});
   await page.locator('#rooms [data-room="'+switchedRoom+'"]').click();
   await page.waitForFunction(id=>room===id&&!entryPending&&!syncing,switchedRoom);
   await page.getByRole('button',{name:'View image room-switch.png'}).click();await settle('1 / 1');
   await page.evaluate(()=>window.__releaseAttachment());
   await page.waitForFunction(()=>window.__attachmentBodyRead&&$('image-dialog').open&&$('viewer-name').textContent==='room-switch.png'&&!$('viewer-image').hidden&&$('viewer-image').naturalWidth>0);
   attachmentSwitch=await page.evaluate(id=>({room,open:$('image-dialog').open,name:$('viewer-name').textContent,loaded:!$('viewer-image').hidden,oldCached:mediaURLs.has(mediaKey(id,0)),oldPending:mediaPending.has(mediaKey(id,0)),newRoomUrl:$('viewer-image').getAttribute('src')}),recent.id);
   assert.equal(attachmentSwitch.room,switchedRoom);assert.equal(attachmentSwitch.open,true);assert.equal(attachmentSwitch.name,'room-switch.png');assert.equal(attachmentSwitch.loaded,true);assert.equal(attachmentSwitch.oldCached,false);assert.equal(attachmentSwitch.oldPending,false);
  }
  const result={bounded,initialRoom,counts,initial,prevDisabled,previous,previousName,earlyCounter,earlyName,next,recentCounter,name,multipart,multipartName,pageTransition,urlBound,staleOpen,attachmentSwitch,eviction,privacy,galleryRequests};await page.close();return result;
 }
 const legacy=await run(false),candidate=await run(true);
 assert.equal(legacy.counts.early,true,'legacy default loads the earlier image into its full-history resident map');
 assert.equal(legacy.galleryRequests,0,'legacy default keeps its existing full-history gallery path');
 assert.equal(legacy.initial,'34 / 35');
 assert.equal(legacy.prevDisabled,false);
 assert.equal(legacy.previous,'33 / 35');assert.equal(legacy.previousName,'gallery-31.png');
 assert.equal(legacy.recentCounter,'34 / 35');
 assert.equal(legacy.name,'recent.png');
 assert.equal(legacy.multipart,'35 / 35');assert.equal(legacy.multipartName,'recent-part2.png');
 assert.equal(candidate.counts.early,false,'bounded candidate has evicted the earlier image message');
 assert.ok(candidate.galleryRequests>=3,'bounded gallery uses metadata cursor for opening, refreshed privacy state, and late-event check');
 assert.equal(candidate.counts.middle,false,'second early image message is also outside the resident map');
 assert.equal(candidate.initial,'34 / 35','bounded gallery should include image metadata across the resident-window gap and multipart');
 assert.equal(candidate.prevDisabled,false,'bounded gallery should enable previous across the resident-window gap');
 assert.equal(candidate.previous,'33 / 35');assert.equal(candidate.previousName,'gallery-31.png');
 assert.equal(candidate.earlyCounter,'1 / 35');assert.equal(candidate.earlyName,'early.png');
 assert.equal(candidate.recentCounter,'34 / 35');assert.equal(candidate.name,'recent.png');
 assert.equal(candidate.multipart,'35 / 35');assert.equal(candidate.multipartName,'recent-part2.png');
 assert.equal(candidate.pageTransition.after,19);assert.equal(candidate.pageTransition.counter,'19 / 35');assert.equal(candidate.pageTransition.filename,'gallery-17.png');
 assert.equal(candidate.urlBound.galleryItems,35);assert.equal(candidate.urlBound.objectURLs,30);
 assert.deepEqual(candidate.staleOpen,{open:true,counter:'35 / 35',name:'recent-part2.png',loaded:true});
 assert.equal(candidate.attachmentSwitch.open,true);assert.equal(candidate.attachmentSwitch.loaded,true);assert.equal(candidate.attachmentSwitch.name,'room-switch.png');assert.equal(candidate.attachmentSwitch.oldCached,false);assert.equal(candidate.attachmentSwitch.oldPending,false);
 assert.deepEqual(candidate.privacy,{beforeStatus:200,afterStatus:200,beforeHasHidden:false,afterHasRecalled:false,total:33,lateEpochClosed:true});
 console.log(JSON.stringify({status:'PASS',legacy,candidate,verified:'bounded gallery retains nonresident images across cursor pages without changing timeline/read state'},null,2));
}finally{await browser?.close();await app.close();await rm(dir,{recursive:true,force:true})}
