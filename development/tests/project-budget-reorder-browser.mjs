// Run with node tests/project-budget-reorder-browser.mjs from development/.
// Playwright fulfills every request locally. No listener, credentials or live DB.
import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {budgetFixture,names,steps} from './project-budget-replay-fixture.mjs';
const fixture=budgetFixture(),errors=[],viewport={width:1920,height:847};
const output=new URL('../../residual-output/budget-browser/',import.meta.url);
const origin='http://127.0.0.1';
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="/workspace.css">
<main class="dice-execution"></main><script type="module">
import {createMasterUI} from '/master-data-ui.js';
import {mountBudget} from '/fixture.mjs';
await mountBudget(createMasterUI,document.querySelector('main'),window.budgetAPI,${JSON.stringify(fixture.project)});
</script></html>`;
const browser=await chromium.launch({headless:true});
try{
 await mkdir(output,{recursive:true});
 const page=await browser.newPage({locale:'en-US',viewport,serviceWorkers:'block'});
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.exposeFunction('budgetAPI',fixture.api);
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url()), file=u.pathname.slice(1);
  if(u.origin!==origin)return route.abort();
  if(!file)return route.fulfill({contentType:'text/html',body:html});
  if(!['fixture.mjs','master-data-ui.js','monograph-shell.js','workspace.css'].includes(file))return route.abort();
  const body=await readFile(new URL(file==='fixture.mjs'?'./project-budget-replay-fixture.mjs':'../apps/web/project-execution/'+file,import.meta.url));
  return route.fulfill({contentType:file.endsWith('css')?'text/css':'text/javascript',body});
 });
 const events=[],rows=page.locator('.mono-phase-index-row'),cards=page.locator('.mono-budget-phase');
 const dialog=page.locator('dialog[open]');
 async function check(label,order){
  await cards.nth(3).waitFor();
  const titles=order.map(i=>names[i]);
  assert.deepEqual(await rows.locator('button:first-child').allTextContents(),titles);
  const values=await cards.evaluateAll(nodes=>nodes.map(n=>({
   id:n.id,name:n.getAttribute('aria-label'),dates:n.querySelector('small').textContent.split(' · ')[0],
   fee:n.querySelector('.mono-budget-amount strong').textContent,share:n.querySelector('.mono-budget-amount small').textContent
  })));
  assert.deepEqual(values,order.map(i=>{const p=fixture.phases[i];return {id:'mono-phase-'+p.id,name:p.name,dates:p.forecast_start+' / '+p.forecast_finish,fee:'25,000.00 USD',share:'25.0%'}}));
  assert.equal(await rows.first().locator('button').nth(1).isDisabled(),true);
  assert.equal(await rows.last().locator('button').nth(2).isDisabled(),true);
  events.push({label,values,reads:fixture.reads.length,revision:fixture.writes.length,focus:await page.evaluate(()=>document.activeElement.tagName)});
  await page.screenshot({path:new URL(label+'.png',output).pathname});
 }
 await page.goto(origin+'/');
 await check('initial',[0,1,2,3]);
 await rows.first().locator('button').last().click();
 await dialog.getByText('Cancel',{exact:true}).click();
 assert.equal(fixture.writes.length,0);
 await check('cancel',[0,1,2,3]);
 for(const [index,[action,from,to,order]] of steps.entries()){
  const src=rows.nth(from).locator('button');
  if(action==='drag')await src.first().dragTo(rows.nth(to));
  else await src.nth(action==='up'?1:2).press('Enter');
  await dialog.getByText(order.map(i=>names[i]).join(' → '),{exact:true}).waitFor();
  assert.equal(fixture.writes.length,index);
  await dialog.locator('input').fill('Synthetic '+action);
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({state:'detached'});
  await check(index+'-'+action,order);
  assert.equal(fixture.writes.length,index+1);
  const before=fixture.reads.length;
  await page.reload();
  await check(index+'-reload',order);
  assert.equal(fixture.reads.length,before+2);
 }
 assert.deepEqual(errors,[]);
 await writeFile(new URL('observations.json',output),JSON.stringify({version:browser.version(),viewport,events,writes:fixture.writes},null,2));
 console.log('PASS G06 Budget browser, synthetic API',events.length);
}finally{await browser.close()}
