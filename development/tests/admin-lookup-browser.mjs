import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {directory,email,miss} from './admin-lookup-fixture.mjs';
import {fileURLToPath} from 'node:url';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 for(const restricted of [false,true]){
 const f=directory(restricted),errors=[],p=await browser.newPage({locale:'en-US',viewport:{width:1920,height:847},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:32119';
 await p.route('**/*',async r=>{
  const {origin:o,pathname:path,search}=new URL(r.request().url());
  if(o!==origin)return r.abort();
  const file={'/':'index.html','/admin-assets/v016/admin.js':'admin.js','/admin-assets/v016/admin.css':'admin.css'}[path];
  if(file)return r.fulfill({path:fileURLToPath(new URL('../apps/admin/v016/'+file,import.meta.url))});
  if(!path.startsWith('/api/'))return r.fulfill({status:204});
  try{await r.fulfill({json:f.read(path+search,r.request().method())})}catch{await r.abort()}
 });
 await p.addInitScript(()=>sessionStorage.setItem('dice.admin.session.v1','a'.repeat(64)));
 const row=p.locator('.employee-detail-link'),ids=()=>row.evaluateAll(es=>es.map(e=>e.dataset.employeeId));
 await p.goto(origin);await row.first().waitFor();
 const initial=await ids();assert.equal(initial.length,20);
 const left=p.getByRole('searchbox',{name:restricted?'Search by name':'Search by name or email',exact:true});
 const right=p.getByRole('searchbox',{name:'Search employees',exact:true});
 const clear=p.getByRole('button',{name:'Clear lookup'}),tree=p.locator('.employee-department-list');
 const count=p.locator('.employee-count [role=status]'),status=p.locator('.employee-departments [role=status]');
 const hit=p.locator('.employee-lookup-hit'),dialog=p.locator('#employee-detail');
 const focused=el=>el.evaluate(e=>e===document.activeElement);
 const report=async stage=>console.log(JSON.stringify({stage,restricted,chrome:browser.version(),
  tree:await tree.isVisible(),lookup:await status.innerText(),right:await count.innerText(),ids:await ids(),
  focus:await p.evaluate(()=>document.activeElement.getAttribute('aria-label')||document.activeElement.className)}));
 const before=f.calls.length;
 if(!restricted)await p.locator('tbody .member-check').first().check();
 await left.fill(miss);assert.equal(await status.innerText(),'No matching content found');
 assert.equal(await tree.isVisible(),false);assert.deepEqual(await ids(),initial);
 assert.equal(await count.innerText(),'20 of 20 employees');
 if(!restricted)assert.ok(await p.locator('tbody .member-check').first().isChecked());
 await report('left miss');await clear.click();assert.ok(await focused(left));assert.ok(await tree.isVisible());
 await right.fill('qa-08');await left.fill('김하늘');assert.deepEqual(await ids(),['qa-08']);
 assert.equal(await hit.getAttribute('data-employee-id'),'qa-09');assert.equal(f.calls.length,before);
 await hit.click();await dialog.waitFor();
 assert.equal(await p.locator('#employee-detail-fields dd').first().innerText(),'qa-09');
 if(restricted)assert.equal(await p.locator('#employee-more').isVisible(),false);
 else await dialog.getByText(email,{exact:true}).waitFor();
 await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 await p.waitForFunction(()=>document.activeElement.matches('.employee-lookup-hit'));
 assert.deepEqual(await ids(),['qa-08']);await report('lookup return');
 await left.fill(email.toUpperCase());assert.equal(await hit.count(),Number(!restricted));
 assert.equal(f.calls.length,before+Number(!restricted));
 await p.getByRole('button',{name:'Clear filters',exact:true}).click();
 assert.equal(await left.inputValue(),email.toUpperCase());assert.deepEqual(await ids(),initial);
 await left.press('Escape');assert.ok(await tree.isVisible());assert.ok(await focused(left));
 await right.fill(miss);assert.equal(await p.locator('.employee-empty h3').innerText(),'No matching employees');
 await right.fill('');await p.locator('[data-department=design]').click();
 assert.equal(await p.locator('.employee-empty h3').innerText(),'No employees in this department');
 await left.fill(miss);assert.deepEqual(await ids(),[]);await report('empty department');
 await clear.click();await p.locator('[data-department=all]').click();assert.deepEqual(await ids(),initial);
 await p.reload();await row.first().waitFor();await left.fill(email);assert.equal(await hit.count(),0);
 await clear.click();
 if(!restricted){
  const r8=p.locator('.employee-detail-link[data-employee-id="qa-08"]');
  const position=async stage=>{
   const metrics=await r8.evaluate(link=>{
    const scroller=link.closest('.employee-table'),box=scroller.getBoundingClientRect();
    const header=scroller.querySelector('th').getBoundingClientRect(),row=link.closest('tr').getBoundingClientRect();
    const top=Math.max(0,box.top+scroller.clientTop,header.bottom),bottom=Math.min(innerHeight,box.top+scroller.clientTop+scroller.clientHeight);
    const visible=Math.max(0,Math.min(row.bottom,bottom)-Math.max(row.top,top));
    return {headerBottom:header.bottom,top,bottom,rowY:row.y,rowHeight:row.height,visible,
     scroll:scroller.scrollTop,windowY:scrollY,focus:document.activeElement===link}
   });
   console.log(JSON.stringify({stage,metrics}));return metrics
  };
  await r8.evaluate(b=>b.closest('tr').scrollIntoView({block:'start'}));
  const prior=await position('R8 reference');
  await left.fill(miss);const after=await position('R8 during lookup');
  assert.deepEqual(after,prior);
  await clear.click();await r8.click();await dialog.waitFor();
  await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await p.waitForFunction(()=>document.activeElement.dataset.employeeId==='qa-08');
  const returned=await position('R8 return');assert.ok(returned.focus);
  assert.equal(returned.scroll,prior.scroll);assert.equal(returned.rowY,prior.rowY);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(f.denied,[]);assert.ok(f.calls.every(([method])=>method==='GET'));
 assert.deepEqual(f.calls.filter(([,url])=>url.includes('staff-record')),restricted?[]:[['GET','/api/admin/staff-record?user_id=qa-09'],['GET','/api/admin/staff-record?user_id=qa-08']]);
 await p.close();console.log(JSON.stringify({pass:true,restricted,profileReads:f.calls.filter(([,url])=>url.includes('staff-record')).length}));
 }
}finally{await browser.close()}
