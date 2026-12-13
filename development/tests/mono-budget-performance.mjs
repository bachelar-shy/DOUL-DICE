import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1920,height:847}});
 p.setDefaultTimeout(4000);
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!['/management-ui.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {drawPerformance}=await import('/management-ui.js');
  const main=document.querySelector('main');
  window.show=(extra={})=>{
   main.replaceChildren();
   drawPerformance(main,{basis:{scale:0,currency:'VND'},project_charge_class:'nonbillable',budget_minor:'1',
    points:[{month:'2026-12',logged_minor:'1',invoiced_minor:'0',staffed_minor:null,logged_minutes:40}],...extra},
    'en',(box,heads,rows)=>{box.textContent=JSON.stringify([heads,...rows])});
  };
  window.show();
 });
 const text=s=>p.locator('.mono-performance-'+s).textContent();
 const series=id=>p.locator('button[data-series='+id+']');
 const axis=await p.locator('.mono-performance-axis').allTextContents();
 assert.equal(new Set(axis).size,axis.length,'Repeated numeric ticks on small amounts');
 assert.ok(await series('staffed').isDisabled());
 assert.ok(await series('invoiced').isEnabled());
 await p.getByRole('button',{name:'Hours',exact:true}).click();
 assert.equal(await series('invoiced').count(),0);
 await p.locator('circle[data-series=logged]').hover();
 assert.match(await text('detail'),/2026-12 .*0\.67 h/);
 assert.match(await text('numbers'),/0\.67 h/);
 await series('logged').focus();
 await p.keyboard.press('Space');
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.series),'logged');
 assert.equal(await p.locator('path[data-series=logged]').count(),0);
 await p.keyboard.press('Space');
 assert.equal(await p.locator('path[data-series=logged]').count(),1);
 await p.getByRole('button',{name:'Fee',exact:true}).click();
 assert.equal(await series('invoiced').count(),1);
 await p.getByRole('checkbox').check();
 assert.equal(await p.locator('svg').count(),0);
 assert.equal(await text('numbers'),'');
 await p.getByRole('checkbox').uncheck();
 await p.evaluate(()=>window.show({points:[]}));
 assert.match(await text('plot'),/No recorded period data/);
 await p.evaluate(()=>window.show({basis:null}));
 assert.match(await text('plot'),/Fee basis is unavailable/);
 await p.evaluate(()=>window.show({budget_minor:'100',points:[
  {month:'2026-10',logged_minor:'1',staffed_minor:'40',invoiced_minor:'0'},
  {month:'2026-11',logged_minor:'2',staffed_minor:null,invoiced_minor:'0'},
  {month:'2026-12',logged_minor:'3',staffed_minor:'80',invoiced_minor:'4'}
 ]}));
 const budgetMarkers=p.locator('circle[data-series=budget]');
 await budgetMarkers.first().focus();
 await p.keyboard.press('ArrowRight');
 assert.match(await text('detail'),/2026-11 .*Staffed: Unknown.*Approved time: 2 VND.*Net reported invoices: 0 VND.*Project fee reference: 100 VND/);
 await p.keyboard.press('End');
 assert.match(await text('detail'),/2026-12 .*Staffed: 80 VND/);
 await p.keyboard.press('Home');
 assert.match(await text('detail'),/2026-10 .*Staffed: 40 VND/);
 assert.equal(await p.locator('circle[data-series=budget][tabindex="0"]').count(),1);
 const location=await budgetMarkers.nth(1).boundingBox();
 await p.mouse.move(location.x+location.width/2+25,location.y+location.height/2);
 assert.match(await text('detail'),/2026-11 .*Project fee reference: 100 VND/);
 await series('invoiced').click();
 await budgetMarkers.last().focus();
 assert.doesNotMatch(await text('detail'),/invoices/);
 await p.locator('circle[data-series=staffed]').first().focus();
 await p.keyboard.press('ArrowRight');
 assert.match(await text('detail'),/2026-12 .*Staffed: 80 VND/);
 await p.getByRole('checkbox').check();
 assert.equal(await text('detail'),'');
 console.log('PASS G09 budget hover, cumulative monthly cross-series detail, null vs zero, hidden series, arrow/Home/End, no stale filtered detail');
 for (const length of Array.from({length:119},(_,i)=>i+2)) {
  const lastMonth=await p.evaluate(length=>{
   const points=Array.from({length},(_,i)=>({month:new Date(Date.UTC(2025,i,1)).toISOString().slice(0,7),logged_minor:String(i)}));
   window.show({points});
   return points.at(-1).month;
  },length);
  const boxes=await p.locator('.mono-performance-axis').evaluateAll(xs=>xs.filter(x=>/^\d{4}-/.test(x.textContent)).map(x=>{const b=x.getBoundingClientRect();return [b.left,b.right,x.textContent]}));
  assert.equal(boxes[0][2],'2025-01');
  assert.equal(boxes.at(-1)[2],lastMonth);
  assert.ok(boxes.length>1&&boxes.every(([left],i)=>i===0||left>=boxes[i-1][1]),'Month label overlap: '+length);
 }
 await p.evaluate(()=>window.show({basis:{scale:2,currency:'USD'}}));
 const labels=await p.locator('.mono-performance-axis').allTextContents();
 assert.ok(labels.includes('0.01 USD')&&labels.includes('0 USD'));
 console.log('PASS G09 synthetic Fee/Hours/Fee, legend keyboard, hovered month/table, zero vs unknown, nonbillable, empty, missing basis, axis labels');
}finally{await browser.close()}
