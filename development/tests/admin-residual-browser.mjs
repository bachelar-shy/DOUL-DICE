import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {admin} from '../../residual-output/fixtures.mjs';
import {fileURLToPath} from 'node:url';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 for(const role of ['super','delegated','directory']){
 const restricted=role==='directory';
 const f=admin(restricted),errors=[],p=await browser.newPage({locale:'en-US',viewport:{width:1920,height:847},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:32119';
 await p.route('**/*',async r=>{
  const {origin:o,pathname:path}=new URL(r.request().url());
  if(o!==origin)return r.abort();
  const file={'/':'index.html','/admin-assets/v016/admin.js':'admin.js','/admin-assets/v016/admin.css':'admin.css'}[path];
  if(file)return r.fulfill({path:fileURLToPath(new URL('../apps/admin/v016/'+file,import.meta.url))});
  if(!path.startsWith('/api/'))return r.fulfill({status:204});
  try{
   const json=f.read(path,r.request().method());
   if(role==='delegated'){
    if(path==='/api/me')Object.assign(json,{role:'member',capabilities:['directory','role_admin']});
    if(path==='/api/admin/custom-roles'){json.super_admin=false;json.roles[0].manageable=false}
    if(path==='/api/me/profile')json.profile.id='qa-08';
   }
   await r.fulfill({json})
  }catch{await r.abort()}
 });
 await p.addInitScript(()=>sessionStorage.setItem('dice.admin.session.v1','a'.repeat(64)));
 const row=p.locator('.employee-detail-link'),ids=()=>row.evaluateAll(es=>es.map(e=>e.dataset.employeeId));
 const log=async(stage,extra={})=>console.log(JSON.stringify({stage,restricted,version:browser.version(),...extra,...await p.evaluate(()=>{
  const a=document.activeElement,rows=[...document.querySelectorAll('.employee-detail-link')];
  return {focus:[a.id,a.className,a.dataset.employeeId],path:document.querySelector('#admin-breadcrumb').textContent,viewport:[innerWidth,innerHeight,devicePixelRatio],count:document.querySelector('.employee-count [role=status]')?.textContent,positions:rows.map(b=>[b.dataset.employeeId,b.closest('tr').getBoundingClientRect().y]),scroll:[scrollY,...[...document.querySelectorAll('*')].filter(x=>x.scrollTop).map(x=>[x.id,x.className,x.scrollTop])]}
 })}));
 await p.goto(restricted?origin+'/?page=roles':origin);await row.first().waitFor();const initial=await ids();assert.equal(initial.length,20);
 await log('roster',{caps:f.capabilities});
 if(role==='delegated'){
  await p.locator('#org-mode').click();await p.locator('[data-org-page=roles]').click();
  const viewer=p.getByRole('row').filter({hasText:'Viewer'});
  await viewer.getByRole('button',{name:'View role details'}).waitFor();
  assert.equal(await viewer.getByRole('button').count(),1);
  await viewer.getByRole('button').click();
  const details=p.locator('.role-details');
  assert.match(await details.innerText(),/qa-08/);
  await details.getByRole('button',{name:'Close'}).click();
  assert.equal(await p.getByRole('searchbox',{name:'Search roles'}).evaluate(e=>e===document.activeElement),true);
 }
 if(role==='super'){
 const status=p.getByRole('combobox',{name:'Account status',exact:true});
 await status.evaluate(e=>{e.dataset.changes='0';for(const k of ['input','change'])e.addEventListener(k,()=>e.dataset.changes=String(Number(e.dataset.changes)+1))});
 await status.click();await log('activation',{options:await status.locator('option').allTextContents(),open:await status.evaluate(e=>CSS.supports('selector(:open)')?e.matches(':open'):null)});
 await p.keyboard.press('Escape');await log('Escape',{changes:await status.getAttribute('data-changes'),open:await status.evaluate(e=>CSS.supports('selector(:open)')?e.matches(':open'):null)});
 assert.equal(await status.inputValue(),'all');assert.deepEqual(await ids(),initial);assert.equal(await status.getAttribute('data-changes'),'0');
 const dept=async()=>{await p.locator('[data-page=departments]').click();await p.getByRole('row').filter({hasText:'Design Team'}).getByRole('button',{name:'Details',exact:true}).click();return p.locator('#department-detail-fields').innerText()};
 const before=await dept();await p.locator('#department-detail-actions').getByText('Rename',{exact:true}).click();
 const name=p.locator('#edit-fields input');assert.equal(await name.inputValue(),'Design Team');await name.fill('Design Team REA unsaved');
 await p.locator('#edit-cancel').click();await name.waitFor({state:'detached'});assert.equal(await p.locator('#department-detail-fields').innerText(),before);
 await log('cancel',{before});await p.reload();await row.first().waitFor();assert.equal(await dept(),before);await log('reload',{before});
 await p.locator('#department-detail-close').click();await p.locator('[data-page=employees]').click();await row.first().waitFor();
 const search=p.locator('.employee-tools input[type=search]');await search.fill('REA_NO_MATCH_20261213');await log('right-roster query');await search.fill('');
 for(let i=0;i<2;i++){await p.locator('.employee-table th').first().click();assert.deepEqual(await ids(),initial)}
 const r=row.nth(7);await r.evaluate(b=>b.closest('tr').scrollIntoView({block:'start'}));
 for(const how of ['Escape','X']){
  await log('before '+how);const y=(await r.boundingBox()).y;
  await r.click();await log('open',{box:await p.locator('#employee-detail').boundingBox()});
  if(how==='Escape'){
   for(const tab of await p.locator('#employee-detail-tabs button').all()){await tab.click();await log('tab',{label:await tab.innerText(),selected:await tab.getAttribute('aria-selected'),fields:await p.locator('#employee-detail-fields dt').allTextContents()})}
   await p.locator('#employee-more').click();await log('more',{actions:await p.locator('#employee-more-actions button').allTextContents()});await p.keyboard.press('Escape');await p.keyboard.press('Escape')
  }else await p.locator('#employee-detail-close').click();
  await p.locator('#employee-detail').waitFor({state:'hidden'});await log(how+' return',{dy:(await r.boundingBox()).y-y});
 }
 await p.locator('#product-mode').click();await p.locator('.policy-form').waitFor();await log('policy',{fields:await p.locator('.policy-form input').evaluateAll(es=>es.map(e=>[e.name,e.value,e.checked,e.min,e.max]))});
 await p.locator('#org-mode').click();await p.locator('[data-org-page=roles]').click();await p.getByText('New role',{exact:true}).click();await log('role',{fields:await p.locator('#edit-fields [name]').evaluateAll(es=>es.map(e=>[e.name,e.required,e.multiple]))});await p.locator('#edit-cancel').click();
 }
 await p.locator('#feature-search').fill('Administrator Permissions');await log('role search',{matches:await p.locator('#feature-results button').allTextContents()});
 assert.equal(await p.locator('#feature-results button').count(),Number(!restricted));if(restricted)assert.ok(!f.calls.some(([,path])=>path==='/api/admin/custom-roles'));assert.deepEqual(errors,[]);assert.deepEqual(f.denied,[]);console.log(JSON.stringify(f.calls));await p.close();
 }
}finally{await browser.close()}
