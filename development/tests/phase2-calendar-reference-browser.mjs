import assert from 'node:assert/strict';
export async function checkCalendarReferenceUx(page){
 await page.setViewportSize({width:1788,height:653});const root=page.locator('#phase2-workspace');await root.locator('.dc-time-axis').waitFor();await root.locator('.dc-header .dc-primary:not(:disabled)').waitFor();
 const dims=await root.evaluate(el=>{const b=s=>el.querySelector(s).getBoundingClientRect(),toolbar=b('.dc-toolbar'),today=b('.dc-today'),arrow=b('.dc-date-arrow'),axis=b('.dc-time-axis'),sidebar=b('.dc-sidebar'),header=b('.dc-header'),day=b('.dc-day-head'),g=el.querySelector('.dc-grid');return {sidebar:sidebar.width,header:header.height,toolbar:toolbar.height,today:[today.width,today.height],arrow:[arrow.width,arrow.height],axis:axis.width,dayHeader:day.height,scroll:g.scrollTop,clockLabels:el.querySelectorAll('.dc-hour').length,tracks:el.querySelectorAll('.dc-day>.dc-time-track').length,overflow:document.documentElement.scrollWidth>innerWidth}});
 const close=(a,b)=>Math.abs(a-b)<=1;assert.ok(close(dims.sidebar,276)&&close(dims.header,56)&&close(dims.toolbar,65)&&close(dims.axis,57)&&close(dims.dayHeader,61)&&close(dims.today[0],52)&&close(dims.today[1],33)&&close(dims.arrow[0],24)&&close(dims.arrow[1],25),JSON.stringify(dims));assert.equal(dims.clockLabels,24);assert.equal(dims.tracks,7);assert.ok(dims.scroll>=300&&!dims.overflow,JSON.stringify(dims));console.log('CALENDAR REA measured '+JSON.stringify(dims));
 if(process.env.DICE_REFERENCE_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REFERENCE_CAPTURE_DIR+'/beta3-calendar.jpg',type:'jpeg',quality:78});
 const {captureCalendarParity}=await import('./rea-parity-capture.mjs');await captureCalendarParity(page);
 if(process.env.DICE_REA_MATCH_PROJECT_VIEWPORT==='1'){
  const {captureCalendarGeometry}=await import('./rea-parity-capture.mjs');
  const selectors={
   editor:'#calendar-dedicated-editor .dc-event-editor',titlebar:'.dc-editor-titlebar',
   fields:'.dc-event-editor input,.dc-event-editor textarea,.dc-event-editor select',
   actions:'.dc-event-editor button',footer:'.dc-event-editor .dc-dialog-actions',
   footerActions:'.dc-event-editor .dc-dialog-actions button',availability:'.dc-editor-availability'
  };
  const inventory=()=>root.locator('[data-event-id]').evaluateAll(xs=>[...new Set(xs.map(x=>x.dataset.eventId).filter(Boolean))].sort());
  const before=await inventory();
  const opener=root.getByRole('button',{name:'Create in new window',exact:true}),pending=page.waitForEvent('popup');await opener.click();const win=await pending;win.setDefaultTimeout(15000);
  try{
   const form=win.locator('#calendar-dedicated-editor .dc-event-editor[open]');await form.waitFor();assert.equal(await form.getByLabel('Title',{exact:true}).inputValue(),'');
   assert.deepEqual(win.viewportSize(),{width:960,height:680});
   const cancel=form.getByRole('button',{name:'Cancel',exact:true}),save=form.getByRole('button',{name:'Save',exact:true});
   assert.equal(await form.getByLabel('All day',{exact:true}).isChecked(),false);
   const footer=await form.locator('.dc-dialog-actions').evaluate(el=>{
    const [cancel,save]=[...el.children].map(b=>b.getBoundingClientRect());
    return {gap:save.left-cancel.right,y:save.top-cancel.top,right:el.getBoundingClientRect().right-save.right};
   });
   assert.ok(close(footer.gap,12)&&close(footer.y,0)&&close(footer.right,0),JSON.stringify(footer));
   await captureCalendarGeometry(win,'calendar-blank-matched',selectors,'#calendar-dedicated-editor');
   await cancel.focus();await win.keyboard.press('Tab');assert.equal(await save.evaluate(el=>el===document.activeElement),true);
   const closed=win.waitForEvent('close',{timeout:15000});await cancel.click();await closed;
   assert.deepEqual(await inventory(),before);
   await captureCalendarGeometry(page,'calendar-after-blank-cancel',{sidebar:'.dc-sidebar',modes:'.dc-modes button',grid:'.dc-grid'});
   console.log('PASS CAL_BLANK_CANCEL_MATCH empty draft, exact 960x680 viewport, grouped keyboard actions and unchanged visible event identities after Cancel');
  }finally{if(!win.isClosed())await win.close()}
 }
 const popupPromise=page.waitForEvent('popup');await root.getByRole('button',{name:'Create in new window',exact:true}).click();const pop=await popupPromise;pop.setDefaultTimeout(15000);
 try{const form=pop.locator('#calendar-dedicated-editor .dc-event-editor[open]');await form.waitFor();
  assert.equal(await pop.evaluate(()=>window.opener===null&&savedWebSession()===''),true);
  const day=await root.locator('.dc-day>.dc-time-track').first().getAttribute('data-date');
  await form.getByLabel('All day',{exact:true}).check();await form.locator('input[type=date]').first().fill(day);await form.locator('input[type=date]').nth(1).fill(day);
  await form.getByLabel('Title',{exact:true}).fill('Synthetic independent calendar editor');
  if(process.env.DICE_REA_CAPTURE_DIR)await pop.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-independent-editor.png'});
  const closed=pop.waitForEvent('close',{timeout:15000});await form.getByRole('button',{name:'Save',exact:true}).click();await closed;
 }finally{if(!pop.isClosed())await pop.close()}
 await root.getByRole('button',{name:/Synthetic independent calendar editor/}).waitFor();console.log('PASS CAL_INDEPENDENT_EDITOR authenticated popup, no stored session token, persisted event visible in parent');
 const track=root.locator('.dc-day>.dc-time-track').first();const day=await track.getAttribute('data-date');
 const clickTime=async(a,b=a)=>{
  const {x,y,z}=await track.evaluate((el,{a,b})=>{
   el.closest('.dc-grid').scrollTop=8*48-8;
   const box=el.getBoundingClientRect();
   return {x:box.x+box.width*.72,y:box.y+box.height*a/1440+2,z:box.y+box.height*b/1440+2}
  },{a,b});
  await page.mouse.move(x,y);
  const hit=await track.evaluate((el,{x,y})=>{
   const target=document.elementFromPoint(x,y);
   return {onSlot:el.contains(target)&&!target.closest('button'),date:el.dataset.date,tag:target?.tagName,classes:target?.className,scroll:el.closest('.dc-grid').scrollTop}
  },{x,y});
  assert.ok(hit.onSlot,`Expected empty slot at ${a}: ${JSON.stringify(hit)}`);
  await page.mouse.down();
  if(a!==b){
   await page.mouse.move(x,z,{steps:5});
   const preview=track.locator('.dc-drag-preview:not([hidden])');
   await preview.waitFor();assert.match(await preview.innerText(),/12:00 - 13:00/);
   if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-drag-preview.png'})
  }
  await page.mouse.up();
  assert.equal(await track.locator('.dc-drag-preview:not([hidden])').count(),0)
 };
 const editor=root.locator('.dc-event-editor[open]');await clickTime(615);await editor.waitFor();
 const normal=(await editor.boundingBox()).width;await editor.getByRole('button',{name:'Expand editor',exact:true}).click();assert.ok((await editor.boundingBox()).width>normal);assert.equal(await editor.locator('input[type=time]').first().inputValue(),'10:15');
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-expanded-editor.png'});
 await editor.getByRole('button',{name:'Restore editor',exact:true}).click();assert.equal((await editor.boundingBox()).width,normal);
 const avail=editor.locator('.dc-availability-toggle');await avail.click();assert.equal(await avail.getAttribute('aria-expanded'),'false');assert.equal(await editor.locator('.dc-editor-availability').isVisible(),false);await avail.click();assert.equal(await avail.getAttribute('aria-expanded'),'true');assert.equal(await editor.locator('.dc-editor-availability').isVisible(),true);if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-editor-availability.png'});console.log('PASS CAL_EDITOR_AVAILABILITY pane toggle retains event form');assert.equal(await editor.locator('input[type=date]').first().inputValue(),day);assert.equal(await editor.locator('input[type=time]').first().inputValue(),'10:15');assert.equal(await editor.locator('input[type=time]').nth(1).inputValue(),'10:45');await editor.getByLabel('Title',{exact:true}).fill('Reference UX fixture direct slot');await editor.getByRole('button',{name:'Save',exact:true}).click();await editor.waitFor({state:'hidden'});await root.locator('.dc-timed').filter({hasText:'Reference UX fixture direct slot'}).waitFor();
 const event=root.locator('.dc-timed').filter({hasText:'Reference UX fixture direct slot'}),id=await event.getAttribute('data-event-id'),handle=root.locator('.dc-resize-handle[data-event-id='+JSON.stringify(id)+']');
 await handle.waitFor();await root.locator('.dc-grid').evaluate(x=>{x.scrollTop=8*48-8});
 const hbox=await handle.boundingBox(),trackBox=await track.boundingBox(),x=hbox.x+hbox.width/2,y=hbox.y+hbox.height/2,target=trackBox.y+trackBox.height*690/1440;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,target,{steps:6});
 await track.locator('.dc-resize-preview:not([hidden])').getByText('10:15 - 11:30',{exact:true}).waitFor();
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-resize-preview.png'});
 await page.mouse.up();const duration=root.locator('dialog[open]').filter({has:page.getByRole('heading',{name:'Change duration',exact:true})});
 await duration.waitFor();assert.equal(await duration.getByLabel('End time',{exact:true}).inputValue(),'11:30');
 await duration.getByRole('button',{name:'Cancel',exact:true}).click();await duration.waitFor({state:'hidden'});
 await handle.focus();await page.keyboard.press('Enter');await duration.waitFor();
 assert.equal(await duration.getByLabel('End time',{exact:true}).inputValue(),'10:45');await duration.getByLabel('End time',{exact:true}).fill('11:15');
 await duration.getByRole('button',{name:'Save',exact:true}).click();await duration.waitFor({state:'hidden'});
 await page.waitForFunction(id=>{const b=document.querySelector('.dc-timed[data-event-id='+JSON.stringify(id)+']');return b&&Math.abs(parseFloat(b.style.height)-60/1440*100)<.001},id);
 console.log('PASS CAL_RESIZE_HANDLE visual edge preview, cancel, keyboard edit and persisted duration');
 await clickTime(720,765);await editor.waitFor();assert.equal(await editor.locator('input[type=time]').first().inputValue(),'12:00');assert.equal(await editor.locator('input[type=time]').nth(1).inputValue(),'13:00');await editor.getByRole('button',{name:'Cancel',exact:true}).click();
 await root.locator('.dc-day .dc-all-day-add').first().click();await editor.waitFor();assert.equal(await editor.getByLabel('All day',{exact:true}).isChecked(),true);assert.equal(await editor.locator('input[type=date]').first().inputValue(),day);assert.equal(await editor.locator('input[type=date]').nth(1).inputValue(),day);await editor.getByLabel('Title',{exact:true}).fill('Reference UX fixture all day');await editor.getByRole('button',{name:'Save',exact:true}).click();await editor.waitFor({state:'hidden'});await root.getByRole('button',{name:/Reference UX fixture all day/}).waitFor();
 // Initial repetition is part of the same editor and requires a finite end.
 await clickTime(795);await editor.waitFor();
 await editor.getByLabel('Title',{exact:true}).fill('Reference initial recurring fixture');
 await editor.getByLabel('Repeat',{exact:true}).selectOption('daily');
 assert.ok(await editor.getByLabel('Repeat count',{exact:true}).isVisible());
 assert.equal(await editor.getByLabel('Repeat count',{exact:true}).inputValue(),'');
 await editor.getByLabel('Repeat count',{exact:true}).fill('2');
 assert.equal(await editor.getByLabel('Personal reminder',{exact:true}).isVisible(),false);
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-initial-repeat.png'});
 await editor.getByRole('button',{name:'Save',exact:true}).click();await editor.waitFor({state:'hidden'});
 const repeats=root.locator('.dc-timed').filter({hasText:'Reference initial recurring fixture'});
 await repeats.first().waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('#phase2-workspace .dc-timed')].filter(el=>el.textContent.includes('Reference initial recurring fixture')).length===2);
 await root.locator('.dc-header .dc-primary').click();await editor.waitFor();
 await editor.getByLabel('Title',{exact:true}).fill('Reference monthly ordinal fixture');
 await editor.locator('input[type=time]').first().fill('16:30');
 await editor.locator('input[type=time]').nth(1).fill('17:00');
 await editor.getByLabel('Repeat',{exact:true}).selectOption('monthly_ordinal');
 await editor.getByLabel('Repeat count',{exact:true}).fill('3');
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-monthly-ordinal.png'});
 await editor.getByRole('button',{name:'Save',exact:true}).click();await editor.waitFor({state:'hidden'});
 console.log('PASS CAL_MONTHLY_ORDINAL initial editor selected and saved');
 await clickTime(900);await editor.waitFor();await editor.getByLabel('Title',{exact:true}).fill('Reference no end fixture');
 await editor.getByLabel('Repeat',{exact:true}).selectOption('daily');
 await editor.getByLabel('End condition',{exact:true}).selectOption('forever');
 assert.equal(await editor.getByLabel('Repeat count',{exact:true}).isVisible(),false);
 assert.equal(await editor.getByLabel('Until date',{exact:true}).isVisible(),false);
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-no-end.png'});
 await editor.getByRole('button',{name:'Save',exact:true}).click();await editor.waitFor({state:'hidden'});
 await page.waitForFunction(()=>[...document.querySelectorAll('#phase2-workspace .dc-timed')].filter(el=>el.textContent.includes('Reference no end fixture')).length===7);
 console.log('PASS CAL_NO_END actual initial create and visible week projection');

 console.log('PASS CAL_INITIAL_REPEAT create editor finite daily rule, two canonical occurrences and reminder exclusion');
 await root.getByRole('button',{name:'Rooms',exact:true}).click();await root.getByRole('heading',{name:'Room availability',exact:true}).waitFor();await root.getByText('No authorized meeting rooms',{exact:true}).waitFor();await root.getByRole('button',{name:'Scheduler',exact:true}).click();await root.locator('.dc-availability-table').waitFor();await root.getByRole('button',{name:'Calendar',exact:true}).click();await root.locator('.dc-time-axis').waitFor();
 const grid=root.locator('.dc-grid');
 for(const width of [1000,1400,1788]){
  await page.setViewportSize({width,height:653});
  const b=await root.locator('.dc-toolbar').boundingBox(),sidebar=await root.locator('.dc-sidebar').boundingBox();
  assert.ok(b.x+b.width<=width+1&&Math.abs(sidebar.width-276)<=1,JSON.stringify({width,b,sidebar}));
  assert.equal(await root.locator('.dc-toolbar').evaluate(el=>el.scrollHeight<=el.clientHeight+1),true);
  const density=await grid.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,day:el.querySelector('.dc-day').getBoundingClientRect().width,overflow:document.documentElement.scrollWidth>innerWidth}));
  assert.ok(density.day>=(width===1000?66:111)&&!density.overflow,JSON.stringify(density));
  if(width===1000){
   assert.ok(density.scroll<=density.client+1,JSON.stringify(density));
   if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/calendar-readable-1000.png'});
  }
 }
 await page.setViewportSize({width:900,height:653});
 const smaller=await grid.evaluate(el=>{el.scrollLeft=100;return {left:el.scrollLeft,client:el.clientWidth,scroll:el.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth}});
 assert.ok(smaller.scroll>smaller.client&&smaller.left>0&&!smaller.overflow,JSON.stringify(smaller));
 await page.setViewportSize({width:1500,height:900});console.log('PASS H12 source geometry, shared time axis, work-hours scroll, slot click/drag/all-day save, room/scheduler views and desktop widths');
}
