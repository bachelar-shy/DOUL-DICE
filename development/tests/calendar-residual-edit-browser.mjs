import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {calendar,actor,events,clock} from '../../residual-output/fixtures.mjs';
const event={...events[1],description:'Agenda\n\nSecond item',canEdit:true,time:{allDay:false,zone:'UTC',startsAt:'2026-12-08T02:00:34.123Z',endsAt:'2026-12-08T04:00:23.456Z'}};
const fixture=calendar([event]),writes=[];
await withModuleBrowser({actor,route:async req=>{
 if(req.method==='PATCH'&&req.url.pathname==='/api/phase2/v1/calendar/events/E2'){
  const data=await req.body();writes.push(data);return {revision:2};
 }
 return fixture.read(req);
}},async(p,base)=>{
 await p.goto(base+'?reference&actor='+actor+'&locale=en&fixture-now='+clock);
 const editor=p.locator('.dc-event-editor[open]');
 const btn=(root,name)=>root.getByRole('button',{name,exact:true});
 await p.locator('.dc-timed[data-event-id=E2]').click();
 await btn(p.locator('.dc-event-detail'),'Edit').click();
 const description=editor.getByLabel('Description',{exact:true});
 assert.equal(await description.inputValue(),event.description);
 await editor.getByLabel('Title',{exact:true}).fill('QA edit');
 const end=editor.getByLabel('End time',{exact:true});
 await end.fill('08:45');await btn(editor,'Save').click();
 await editor.getByRole('alert').filter({hasText:'Check the dates'}).waitFor();assert.deepEqual(writes,[]);
 await end.fill('11:00');await btn(editor,'Save').click();await editor.waitFor({state:'detached'});
 assert.equal(writes.length,1);assert.deepEqual(writes[0].patch.time,event.time);
 assert.equal(writes[0].patch.description,event.description);
 await p.locator('.dc-timed[data-event-id=E2]').click();
 await btn(p.locator('.dc-event-detail'),'Edit').click();
 await description.fill('Changed\nSecond item');
 await btn(editor,'Save').click();await editor.waitFor({state:'detached'});
 assert.equal(writes.length,2);assert.equal(writes[1].patch.description,'Changed\nSecond item');
 assert.deepEqual(fixture.denied,[]);console.log(JSON.stringify({browser:p.context().browser().version(),writes}));
});
