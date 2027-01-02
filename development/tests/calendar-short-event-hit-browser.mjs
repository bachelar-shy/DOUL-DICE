import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {actor,calendar,clock,events,zone} from '../../residual-output/fixtures.mjs';

const event=(id,start,end)=>({...events[0],id,title:'Synthetic '+id,canEdit:true,
  time:{allDay:false,zone,startsAt:'2026-12-08T'+start+':00+07:00',endsAt:'2026-12-08T'+end+':00+07:00'}});
const items=[event('SHORT-A','10:00','10:15'),event('SHORT-B','10:15','10:30'),
  event('LONG-A','11:00','12:00'),event('LONG-B','11:30','12:30')];
const detailAndEdit=async(page,id)=>{
  const grid=page.locator('.dc-grid'),item=grid.locator('.dc-timed[data-event-id="'+id+'"]');
  await item.waitFor();await item.click();
  const detail=page.locator('.dc-event-detail[open]');await detail.waitFor();
  assert.match(await detail.innerText(),new RegExp('Synthetic '+id));
  await detail.getByRole('button',{name:'Edit',exact:true}).click();
  const editor=page.locator('.dc-event-editor[open]');await editor.waitFor();
  assert.equal(await editor.getByLabel('Title',{exact:true}).inputValue(),'Synthetic '+id);
  await page.keyboard.press('Escape');await editor.waitFor({state:'detached'});
};

const fixture=calendar(items);
await withModuleBrowser({actor,route:fixture.read},async(page,base)=>{
  await page.goto(base+'/?reference&actor='+actor+'&locale=en&fixture-now='+clock);
  const grid=page.locator('.dc-grid');
  for(const id of ['SHORT-A','SHORT-B']){
    const item=grid.locator('.dc-timed[data-event-id="'+id+'"]');await item.waitFor();
    assert.equal(await grid.locator('.dc-resize-handle[data-event-id="'+id+'"]').count(),0);
    const hit=await item.evaluate(el=>{const r=el.getBoundingClientRect(),target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return target===el});
    assert.equal(hit,true,id+' center should remain an event detail target');
  }
  await detailAndEdit(page,'SHORT-A');
  await detailAndEdit(page,'SHORT-B');

  const long=grid.locator('.dc-timed[data-event-id="LONG-A"]'),handle=grid.locator('.dc-resize-handle[data-event-id="LONG-A"]');
  await long.waitFor();await handle.waitFor();
  const geometry=await handle.evaluate(el=>{const h=el.getBoundingClientRect(),event=document.querySelector('.dc-timed[data-event-id="LONG-A"]').getBoundingClientRect();return {bottomGap:event.bottom-h.bottom,centerHit:document.elementFromPoint(event.left+event.width/2,event.top+event.height/2)===document.querySelector('.dc-timed[data-event-id="LONG-A"]')}});
  assert.ok(geometry.bottomGap>=-0.5&&geometry.bottomGap<1,JSON.stringify(geometry));
  assert.equal(geometry.centerHit,true,JSON.stringify(geometry));
  await detailAndEdit(page,'LONG-A');
  await handle.focus();await page.keyboard.press('Enter');
  const resizeDialog=page.locator('dialog[open]');await resizeDialog.waitFor();
  await resizeDialog.getByRole('heading',{name:'Change duration',exact:true}).waitFor();
  assert.match(await resizeDialog.innerText(),/Synthetic LONG-A/);
  await page.keyboard.press('Escape');await resizeDialog.waitFor({state:'detached'});
  assert.deepEqual(fixture.denied,[]);assert.ok(fixture.calls.every(([method])=>method==='GET'));
  console.log(JSON.stringify({pass:true,shortBackToBack:true,longOverlap:true,keyboardResize:true,fixtureWrites:0}));
});

const touchFixture=calendar(items);
await withModuleBrowser({actor,route:touchFixture.read,hasTouch:true},async(page,base)=>{
  await page.goto(base+'/?reference&actor='+actor+'&locale=en&fixture-now='+clock);
  const grid=page.locator('.dc-grid');
  await grid.locator('.dc-timed[data-event-id="LONG-A"]').waitFor();
  assert.equal(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches),true);
  assert.equal(await grid.locator('.dc-resize-handle').evaluateAll(handles=>handles.every(el=>getComputedStyle(el).display==='none')),true);
  await detailAndEdit(page,'SHORT-A');
  assert.deepEqual(touchFixture.denied,[]);assert.ok(touchFixture.calls.every(([method])=>method==='GET'));
  console.log(JSON.stringify({pass:true,touchResizeHandles:0,detailEditAvailable:true,fixtureWrites:0}));
});
