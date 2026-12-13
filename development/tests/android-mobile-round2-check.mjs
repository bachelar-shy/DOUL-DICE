import assert from 'node:assert/strict';
export async function checkMobileRound2({page,nav,fixture:f,capture,pass}){
 const cdp=await page.context().newCDPSession(page);
 const wait=async fn=>page.waitForFunction(fn,undefined,{timeout:12000});
 const visible=async loc=>loc.waitFor({state:'visible'});
 const dialog=page.locator('#task-manage-dialog');
 async function gesture(locator,dx,hold=0){
  let b=null;for(let i=0;i<5&&!b;i++){try{await locator.scrollIntoViewIfNeeded({timeout:2500});b=await locator.boundingBox({timeout:2500})}catch(e){if(i===4)throw e;await page.waitForTimeout(150)}}assert.ok(b);
  const x=Math.round(b.x+b.width*(dx<0?.82:.18)),y=Math.round(b.y+b.height*.5);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  if(hold)await page.waitForTimeout(hold);else for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+Math.round(dx*i/5),y}]});await page.waitForTimeout(30)}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(120)
 }
 await nav('messages');await page.locator('#app.rooms-open').waitFor();
 // Replay help; independent first-use and dismissal is checked in host check.
 await page.locator('#mobile-global-nav [data-module=more]').click();
 await page.getByRole('dialog',{name:'More',exact:true}).getByRole('button',{name:'Edit navigation',exact:true}).click();
 const edit=page.getByRole('dialog',{name:'Edit navigation',exact:true});
 await edit.getByRole('button',{name:'Move up Calendar',exact:true}).click();await edit.getByRole('button',{name:'Save',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#mobile-global-nav .mob-tab')?.dataset.module==='calendar');
 await page.reload();await page.locator('#app:not(.hidden)').waitFor();
 await page.waitForFunction(()=>document.querySelector('#mobile-global-nav .mob-tab')?.dataset.module==='calendar');
 await page.locator('#mobile-global-nav [data-module=more]').click();await page.getByRole('dialog',{name:'More',exact:true}).getByRole('button',{name:'Edit navigation',exact:true}).click();await edit.getByRole('button',{name:'Move up Messenger',exact:true}).click();await edit.getByRole('button',{name:'Save',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#mobile-global-nav .mob-tab')?.dataset.module==='messages');pass('round2 navigation reorder, save, reload and restore');
 let messengerError=null;
 if(f){try{
  const row=page.locator('#rooms .room').filter({hasText:'Fixture integrated share'});await visible(row);const id=await row.getAttribute('data-room');
  const original=await page.evaluate(async id=>(await api('/api/rooms')).rooms.find(r=>r.id===id).flagged_at,id);
  await gesture(row,-30);assert.equal(await page.locator('#room-context-menu').isVisible(),false);assert.ok(await page.locator('#app.rooms-open').isVisible());
  await gesture(row,-145);const quick=page.locator('#room-context-menu[data-mobile-swipe=true]:not(.hidden)');await visible(quick);assert.equal(await quick.locator('button:visible').count(),3);
  await capture('r2-01-chat-swipe');await quick.locator('[data-room-action=flag]').click();
  await page.waitForFunction(async({id,original})=>!!(await api('/api/rooms')).rooms.find(r=>r.id===id)?.flagged_at!==!!original,{id,original});
  await gesture(row,-145);await visible(quick);await quick.locator('[data-room-action=flag]').click();await page.waitForFunction(async({id,original})=>!!(await api('/api/rooms')).rooms.find(r=>r.id===id)?.flagged_at===!!original,{id,original});
  pass('round2 chat short swipe inert; actual left swipe quick actions and persisted flag toggle/restore');
 }catch(e){messengerError=e;console.error('ROUND2 MESSENGER FAILED '+e.message);await capture('r2-messenger-failure');await page.evaluate(()=>{hideRoomMenu();if(!document.getElementById('app').classList.contains('rooms-open'))document.getElementById('back').click()});}}
 await nav('tasks');await visible(page.locator('#mobile-task-fab'));
 const prefix='Mobile gesture fixture '+Date.now();
 const titles=[prefix+' A',prefix+' B'];
 const create=async(title,phrase,keep=false)=>{
  await page.locator('#mobile-task-fab').click();const d=page.locator('#tasks-create-dialog[open]');await visible(d);
  await d.locator('#tasks-title').fill(title+' '+phrase);
  const p=d.locator('#mobile-title-date-proposal:not([hidden])');await visible(p);
  if(keep){
   const old=await d.locator('#tasks-preset').inputValue();await p.getByRole('button',{name:'Keep as text',exact:true}).click();assert.equal(await d.locator('#tasks-title').inputValue(),title+' '+phrase);assert.equal(await d.locator('#tasks-preset').inputValue(),old);
   await d.locator('#tasks-title').fill(title);
   await d.locator('#mobile-date-expression').fill(phrase);await d.locator('#mobile-date-review').getByRole('button',{name:'Interpret date',exact:true}).click();await d.locator('#mobile-date-review').getByRole('button',{name:'Use for deadline / check date',exact:true}).click();
  }else{await p.getByRole('button',{name:'Use date and remove date phrase',exact:true}).click();assert.equal(await d.locator('#tasks-title').inputValue(),title)}
  assert.equal(await d.locator('#tasks-custom').inputValue(),'2026-12-21T15:00');
  await d.locator('#tasks-submit').click();await d.waitFor({state:'hidden'});
  if(await page.locator('#mobile-task-detail-back').isVisible())await page.locator('#mobile-task-detail-back').click();await visible(page.locator('#mobile-task-fab'));
 };
 await create(titles[0],'2026-12-21 15:00',true);await create(titles[1],'2026-12-21 15:00');
 const getRows=async()=>page.evaluate(async prefix=>(await api('/api/tasks/view?scope=all&q='+encodeURIComponent(prefix))).tasks,prefix);
 let rows=await getRows();assert.equal(rows.length,2);for(const r of rows)assert.equal(new Date(r.due).toISOString(),'2026-12-21T08:00:00.000Z');
 pass('round2 title date proposal apply or preserve literal; two server-confirmed Vietnam deadlines');
 await page.locator('#tasks-search').fill(prefix);const rowA=page.locator('#tasks-list .task-row').filter({hasText:titles[0]}),rowB=page.locator('#tasks-list .task-row').filter({hasText:titles[1]});await visible(rowA);await visible(rowB);
 await gesture(rowA,-150);await visible(dialog);assert.equal(await page.locator('#task-manage-title').textContent(),'Change deadline');await page.locator('#task-manage-cancel').click();await dialog.waitFor({state:'hidden'});
 const afterCancel=await getRows();assert.deepEqual(afterCancel.map(x=>[x.id,x.revision,x.due]).sort(),rows.map(x=>[x.id,x.revision,x.due]).sort());
 pass('round2 left swipe opens PC deadline form; cancellation preserves DB revision and deadline');
 await gesture(rowA,150);await visible(page.locator('#mobile-task-selection'));assert.equal(await rowA.getAttribute('data-mobile-selected'),'true');
 await rowB.tap();assert.equal(await rowB.getAttribute('data-mobile-selected'),'true');assert.equal(await page.locator('#mobile-task-selection strong').textContent(),'2 selected');
 await capture('r2-02-task-selection');await page.locator('#mobile-task-selection').getByRole('button',{name:'Change priority',exact:true}).click();const priority=page.getByRole('dialog',{name:'Change priority',exact:true});await priority.getByLabel('Choose priority',{exact:true}).selectOption('high');await priority.getByRole('button',{name:'Apply',exact:true}).click();
 await page.waitForFunction(()=>document.getElementById('mobile-task-selection-status').textContent.includes('2 / 2'));
 rows=await getRows();assert.ok(rows.every(r=>r.task_priority==='high'));pass('round2 right swipe, two-row selection, explicit bulk priority and server persistence');
 await gesture(rowA,0,650);await visible(page.locator('#mobile-task-selection'));assert.equal(await rowA.getAttribute('data-mobile-selected'),'true');
 await page.locator('#mobile-task-selection').getByRole('button',{name:'Cancel selection',exact:true}).click();await page.locator('#mobile-task-selection').waitFor({state:'hidden'});pass('round2 long press select and cancel');
 await page.locator('#mobile-task-controls').getByRole('button',{name:'Browse',exact:true}).click();await page.locator('#mobile-task-swipe-settings').click();
 const settings=page.getByRole('dialog',{name:'Swipe settings',exact:true});await settings.getByLabel('Swipe right',{exact:true}).selectOption('none');await settings.getByRole('button',{name:'Save',exact:true}).click();
 await gesture(rowA,150);assert.equal(await page.locator('#mobile-task-selection').isVisible(),false);assert.equal(await page.locator('#app').getAttribute('data-mobile-task-page'),'list');
 await page.locator('#mobile-task-controls').getByRole('button',{name:'Browse',exact:true}).click();await page.locator('#mobile-task-swipe-settings').click();assert.equal(await settings.getByLabel('Swipe right',{exact:true}).inputValue(),'none');await settings.getByLabel('Swipe right',{exact:true}).selectOption('select');await settings.getByRole('button',{name:'Save',exact:true}).click();pass('round2 configurable swipe action, disabled gesture, reopen and restore');
 await cdp.detach();if(messengerError)throw messengerError;
}
