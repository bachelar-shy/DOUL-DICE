import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {actor,clock,calendar} from '../../residual-output/fixtures.mjs';
import assert from 'node:assert/strict';
const fixture=calendar();
await withModuleBrowser({actor,route:fixture.read},async(page,base)=>{
 const resize=width=>page.setViewportSize({width,height:653});
 await resize(1788);
 await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{
  Object.assign(document.querySelector('#app').style,{margin:'6px 6px 6px 180px',height:'calc(100dvh - 12px)'});
 },{once:true}));
 await page.goto(base+'?reference&actor='+actor+'&locale=ko&fixture-now='+clock);
 const grid=page.locator('.dc-grid'),event=grid.locator('[data-event-id=E2]');
 await event.waitFor();
 const capture=async stage=>{
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const obs=await grid.evaluate(g=>{
   const box=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]};
   const q=s=>document.querySelector(s),all=s=>Array.from(g.querySelectorAll(s));
   const [x,y]=box(g),head=q('.dc-time-axis .dc-day-head'),top=head.getBoundingClientRect().bottom,left=q('.dc-time-axis').getBoundingClientRect().right;
   const project=e=>{
    const [a,b,w,h]=box(e),l=Math.max(a,e.matches('.dc-hour')?x:left),t=Math.max(b,top),r=Math.min(a+w,x+g.clientWidth,innerWidth),u=Math.min(b+h,y+g.clientHeight,innerHeight);
    if(r<=l||u<=t)return null;
    return {text:e.textContent,box:[a,b,w,h],visible:[l,t,r-l,u-t],overflow:[e.scrollWidth>e.clientWidth,e.scrollHeight>e.clientHeight],hit:e.contains(document.elementFromPoint((l+r)/2,(t+u)/2))};
   };
   return {mode:g.dataset.mode,viewport:[innerWidth,innerHeight,devicePixelRatio],grid:box(g),scroll:[g.scrollLeft,g.scrollTop],maxX:g.scrollWidth-g.clientWidth,sidebar:box(q('.dc-sidebar')),bar:box(q('.dc-toolbar')),headers:all('.dc-day-head').map(box),allDay:all('.dc-all-day').map(box),axis:all('.dc-hour').map(project).filter(Boolean),events:all('.dc-timed').map(project).filter(Boolean),focus:[document.activeElement.tagName,document.activeElement.className,document.activeElement.dataset.eventId],dates:all('.dc-day').map(e=>e.dataset.date)};
  });
  console.log(JSON.stringify({stage,version:page.context().browser().version(),obs}));return obs
 };
 const first=await capture('before');
 assert.deepEqual([first.dates[0],first.dates.at(-1)],['2026-12-07','2026-12-13']);
 await grid.hover();await page.mouse.wheel(0,288);await page.waitForFunction(()=>document.querySelector('.dc-grid').scrollTop>0);
 const after=await capture('wheel CSS +288');
 for(const k of ['headers','allDay','sidebar','bar'])assert.deepEqual(after[k],first[k]);
 assert.equal(after.events.length,2);
 await resize(1000);await capture('narrow');await grid.hover();await page.mouse.wheel(240,0);
 await page.waitForTimeout(180);await capture('wheel CSS +240');
 await event.click();const detail=page.locator('.dc-event-detail[open]');
 const time=await detail.locator('.dc-detail-time').innerText();
 console.log(JSON.stringify({stage:'detail',title:await detail.innerText(),time,rect:await detail.boundingBox()}));
 assert.match(time,/2026-12-08 09:00.*11:00/);assert.match(await detail.innerText(),/E2 일정 검증용 긴 제목/);
 await page.keyboard.press('Escape');await detail.waitFor({state:'detached'});
 for(const w of [1788,1400,1788]){await resize(w);await capture('restore/medium '+w)}
 for(const [label,mode] of [['일','day'],['월','month'],['주','week']]){
  await page.locator('.dc-modes').getByRole('button',{name:label,exact:true}).click();
  await page.locator('.dc-grid[data-mode='+mode+'] .dc-day').first().waitFor();
  console.log(mode,await grid.locator('.dc-day').evaluateAll(es=>es.map(e=>e.dataset.date)),await page.locator('.dc-modes button').evaluateAll(es=>es.map(e=>[e.textContent,e.getAttribute('aria-pressed'),e===document.activeElement])));
 }
 assert.deepEqual(fixture.denied,[]);console.log(JSON.stringify(fixture.calls));
});
