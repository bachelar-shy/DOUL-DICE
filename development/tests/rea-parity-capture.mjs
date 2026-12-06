// Optional read-only visual capture inside an authenticated synthetic fixture.
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
export async function captureParity(page,name,selectors={}){
 const dir=process.env.DICE_PARITY_CAPTURE_DIR;if(!dir)return;
 const geometry=await page.evaluate(selectors=>{const box=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(n=>Math.round(n*10)/10)};
 return {viewport:[innerWidth,innerHeight],rects:Object.fromEntries(Object.entries(selectors).map(([k,s])=>[k,[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length).slice(0,50).map(e=>({frame:box(e),selected:e.getAttribute('aria-selected')??e.getAttribute('aria-pressed'),disabled:e.disabled??null}))])),documentOverflow:document.documentElement.scrollWidth>innerWidth}},selectors);
 await writeFile(join(dir,name+'.json'),JSON.stringify(geometry,null,2));await page.screenshot({path:join(dir,name+'.png')})
}
export async function captureCalendarParity(page){
 if(!process.env.DICE_PARITY_CAPTURE_DIR)return;
 const root=page.locator('#phase2-workspace'),old=page.viewportSize();
 const selectors={rail:'#app>.rail',sidebar:'.dc-sidebar',header:'.dc-header',toolbar:'.dc-toolbar',modes:'.dc-modes button',axis:'.dc-time-axis',grid:'.dc-grid',days:'.dc-day',dayHeader:'.dc-day-head',events:'.dc-timed'};
 for(const mode of ['Day','Month','Week']){await page.setViewportSize({width:1788,height:653});const button=root.locator('.dc-modes').getByRole('button',{name:mode,exact:true});await button.click();await page.waitForFunction(({mode,count})=>{const root=document.querySelector('#phase2-workspace');return Array.from(root.querySelectorAll('.dc-modes button')).some(b=>b.textContent===mode&&b.getAttribute('aria-pressed')==='true')&&root.querySelectorAll('.dc-day').length===count},{mode,count:mode==='Day'?1:mode==='Month'?42:7});await captureParity(page,'calendar-'+mode.toLowerCase()+(mode==='Week'?'-1788':''),selectors)}
 for(const width of [1400,1000]){await page.setViewportSize({width,height:653});await captureParity(page,'calendar-week-'+width,selectors)}
 await page.setViewportSize({width:1788,height:653});
 for(const [label,selector,name] of [['Rooms','text=Room availability','rooms'],['Scheduler','.dc-availability-table','scheduler']]){await root.getByRole('button',{name:label,exact:true}).click();await root.locator(selector).first().waitFor();await captureParity(page,'calendar-'+name,{...selectors,table:'.dc-availability-table',rows:'.dc-availability-table tr'})}
 await root.getByRole('button',{name:'Calendar',exact:true}).click();await root.locator('.dc-time-axis').waitFor();await captureParity(page,'calendar-return',selectors);await page.setViewportSize(old)
}
export async function captureMailParity(page){
 if(!process.env.DICE_PARITY_CAPTURE_DIR)return;
 const old=page.viewportSize(),selectors={rail:'#app>.rail',folder:'.dm-folders',list:'.dm-list',reader:'.dm-reader',rows:'.dm-row',toolbar:'.dm-reader-actions',icons:'.dm-reader-icon'};
 for(const width of [1788,1400,1000]){await page.setViewportSize({width,height:653});await captureParity(page,'mail-'+width,selectors)}
 await page.setViewportSize(old)
}
