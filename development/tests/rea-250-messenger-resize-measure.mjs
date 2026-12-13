import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';

const viewport={width:1788,height:Number(process.env.DICE_MATCHED_HEIGHT||755)};
const startingListWidth=448;
const draft='Synthetic draft for the divider capture';
const measurements={
 test:'MSG-G01/resize',status:'pending',stage:'start-loopback-fixture',
 fixture:{viewport,deviceScaleFactor:1,locale:'en-US',colorScheme:'light',room:'empty synthetic self-chat',
  filterRail:'hidden',initialListWidthTarget:startingListWidth,measuredPointerDelta:-100,restorePointerDelta:100},
 snapshots:{},gestures:[]
};
const dir=await mkdtemp(join(tmpdir(),'dice-messenger-resize-'));
let app,browser;

try{
 app=createDice({database:join(dir,'fixture.sqlite')});
 const base=await app.start();
 measurements.stage='launch-browser';
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({viewport,locale:'en-US',colorScheme:'light',deviceScaleFactor:1});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(12000);
 measurements.stage='prepare-synthetic-self-chat';
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as Minh',exact:true}).click();
 await page.waitForFunction(()=>room==='general'&&!entryPending&&!workflowSyncBusy);
 await page.locator('#nav-create').click();
 await page.locator('#create-self').click();
 await page.waitForFunction(()=>rooms.find(row=>row.id===room)?.kind==='self'&&!entryPending);
 if(await page.locator('#app').getAttribute('data-feed')!=='hidden')await page.locator('#filter-toggle').press('Enter');
 await page.locator('#app[data-feed=hidden]').waitFor();
 await page.locator('#feed-column').waitFor({state:'hidden'});
 await page.locator('#filter-panel').waitFor({state:'hidden'});
 await page.locator('#text').fill(draft);

 const divider=page.getByRole('separator',{name:'Resize chat list',exact:true});
 const navDivider=page.locator('#nav-divider');
 await divider.evaluate(el=>{
  const events=[];
  window.__messengerResizeCaptureEvents=events;
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])el.addEventListener(type,event=>{
   if(type==='pointermove'&&!event.buttons)return;
   events.push({type,clientX:event.clientX,clientY:event.clientY,pointerType:event.pointerType,isTrusted:event.isTrusted});
  });
 });

 async function snapshot(name){
  const value=await divider.evaluate(async el=>{
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const frame=selector=>{
    const {x,y,width,height}=document.querySelector(selector).getBoundingClientRect();
    return {x,y,width,height};
   };
   const focus=document.activeElement;
   return {
    viewport:[innerWidth,innerHeight],deviceScaleFactor:devicePixelRatio,
    rail:frame('.rail'),list:frame('.sidebar'),body:frame('.chat'),separator:frame('#list-divider'),
    focus:{id:focus?.id||null,role:focus?.getAttribute('role')||null,focusVisible:focus?.matches(':focus-visible')||false},
    separatorAria:{orientation:el.getAttribute('aria-orientation'),min:el.getAttribute('aria-valuemin'),
     max:el.getAttribute('aria-valuemax'),now:el.getAttribute('aria-valuenow')},
    filterRailVisible:document.querySelector('#feed-column').getClientRects().length>0,
    filterPopupVisible:document.querySelector('#filter-panel').getClientRects().length>0,
    roomKind:rooms.find(row=>row.id===room)?.kind,selectedRoomId:room,
    messageCount:document.querySelectorAll('#timeline .message').length,draft:document.querySelector('#text').value
   };
  });
  measurements.snapshots[name]=value;
  return value;
 }

 async function drag(name,dx){
  const box=await divider.boundingBox();
  assert.ok(box&&box.width>0&&box.height>0,'the list divider has a pointer target');
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
  await page.mouse.move(x,y);
  await page.evaluate(()=>{window.__messengerResizeCaptureEvents.length=0});
  const gesture={name,requestedDeltaX:dx,start:[x,y],end:[x+dx,y]};
  measurements.gestures.push(gesture);
  await page.mouse.down();
  try{await page.mouse.move(x+dx,y,{steps:10})}finally{await page.mouse.up()}
  gesture.events=await page.evaluate(()=>window.__messengerResizeCaptureEvents.slice());
  const first=gesture.events[0],last=gesture.events.at(-1);
  assert.equal(first?.type,'pointerdown');
  assert.equal(last?.type,'pointerup');
  assert.ok(gesture.events.every(event=>event.isTrusted&&event.pointerType==='mouse'));
  assert.ok(gesture.events.some(event=>event.type==='pointermove'));
  assert.equal(last.clientX-first.clientX,dx);
  assert.equal(last.clientY,first.clientY);
 }

 measurements.stage='align-candidate-list-width';
 const initial=await snapshot('fixtureDefaults');
 const setupDelta=startingListWidth-Math.round(initial.list.width);
 if(setupDelta)await drag('setup-list-width',setupDelta);
 await divider.focus();
 const before=await snapshot('before');
 assert.equal(before.list.width,startingListWidth);
 measurements.stage='measure-minus-100';
 await drag('shrink-list',-100);
 const after=await snapshot('after');
 measurements.stage='measure-pointer-restore';
 await drag('restore-list',100);
 const restored=await snapshot('restored');

 measurements.stage='check-measurements';
 const delta=(from,to)=>[to.list.width-from.list.width,to.body.width-from.body.width];
 measurements.deltas={shrink:delta(before,after),restore:delta(after,restored),net:delta(before,restored)};
 assert.deepEqual(measurements.deltas,{shrink:[-100,100],restore:[100,-100],net:[0,0]});
 // Original archive list-drag-action.json + before/after/restored AX
 // (1788x755; 180px rail; same 100px pointer gesture; no filter rail).
 const geometry=point=>[point.rail.width,point.list.x,point.list.width,point.list.height,point.body.x,point.body.width,point.body.height];
 measurements.originalReference={listDrag:'9c23f2e4f886b582287c6888f65920604601f7f3602a22a5acb81107c3536f80',restoredAX:'7361b4f70b3d88804434347316155001841f10126f9b1d2bb9c15bd9f13262d6',expected:[[180,180,448,743,634,1148,743],[180,180,348,743,534,1248,743],[180,180,448,743,634,1148,743]]};
 if(viewport.height===755){
  measurements.absoluteGeometry=[before,after,restored].map(geometry);
  assert.deepEqual(measurements.absoluteGeometry,measurements.originalReference.expected);
 }
 // Preserve the second, independently adjustable divider. Compare E16's
 // original 180 -> 240 -> 180 nav, unchanged 448 list, body 1148 -> 1088 -> 1148.
 async function navDrag(dx){
  const box=await navDivider.boundingBox();assert.ok(box&&box.width>=4);
  const x=box.x+box.width/2,y=box.y+Math.min(400,box.height/2);
  await page.mouse.move(x,y);await page.mouse.down();
  try{await page.mouse.move(x+dx,y,{steps:8})}finally{await page.mouse.up()}
 }
 await navDrag(60);const navExpanded=await snapshot('navExpanded');
 await navDrag(-60);const navRestored=await snapshot('navRestored');
 measurements.navReplay={actual:[restored,navExpanded,navRestored].map(x=>[x.rail.width,x.list.width,x.body.width]),expected:[[180,448,1148],[240,448,1088],[180,448,1148]],source:'aefca63b2c945f8da87a14da44ecf1d6a69ebc9035f3d554743d34b035cf7bbe'};
 assert.deepEqual(measurements.navReplay.actual,measurements.navReplay.expected);
 assert.equal(navRestored.draft,draft);

 for(const point of [before,after,restored]){
  assert.deepEqual(point.viewport,[viewport.width,viewport.height]);
  assert.equal(point.deviceScaleFactor,1);
  assert.equal(point.rail.width,before.rail.width);
  assert.equal(point.roomKind,'self');
  assert.equal(point.selectedRoomId,before.selectedRoomId);
  assert.equal(point.messageCount,0);
  assert.equal(point.draft,draft);
  assert.equal(point.filterRailVisible,false);
  assert.equal(point.filterPopupVisible,false);
  assert.equal(point.focus.id,'list-divider');
  assert.equal(point.focus.role,'separator');
  assert.equal(point.separatorAria.orientation,'vertical');
  assert.equal(Number(point.separatorAria.now),point.list.width);
 }
 assert.deepEqual(errors,[]);
 measurements.stage='complete';
 measurements.status='pass';
}catch(error){
 measurements.status=error.code==='EPERM'&&error.syscall==='listen'?'blocked':'failed';
 measurements.error={message:error.message,code:error.code,syscall:error.syscall,address:error.address};
 process.exitCode=1;
}finally{
 await browser?.close();
 await app?.close();
 await rm(dir,{recursive:true,force:true});
 const json=JSON.stringify(measurements,null,2)+'\n';
 if(process.argv[2])await writeFile(process.argv[2],json);
 process.stdout.write(json);
}
