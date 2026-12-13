import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {directory} from './admin-lookup-fixture.mjs';

const files={'/admin':'index.html','/admin-assets/v016/admin.css':'admin.css','/admin-assets/v016/admin.js':'admin.js'};
const candidate=fileURLToPath(new URL('../apps/admin/v016/',import.meta.url));
const [axeFile,baseline]=process.argv.slice(2);
assert.ok(axeFile,'Pass the existing axe.min.js path');
const axe=await readFile(axeFile,'utf8');
const origin='http://127.0.0.1:32119';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const before=baseline?await audit(resolve(baseline),false,true):null;
 const after=await audit(candidate,false);
 if(before)assert.deepEqual(after,before,'Desktop geometry changed');
 await audit(candidate,true)
}finally{await browser.close()}

async function audit(assets,restricted,expectDefects=false){
 const fixture=directory(restricted),errors=[],layouts=[];
 if(!restricted)fixture.capabilities.push('system','audit');
 const page=await browser.newPage({locale:'en-US',viewport:{width:1536,height:864},colorScheme:'light',serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
 try{
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
   const file=files[url.pathname];
   if(file)return route.fulfill({path:resolve(assets,file)});
   if(url.pathname==='/api/admin/system'&&!restricted)return route.fulfill({json:{accounts:20}});
   if(!url.pathname.startsWith('/api/'))return route.fulfill({status:204});
   try{await route.fulfill({json:fixture.read(url.pathname+url.search,'GET')})}catch{await route.abort()}
  });
  await page.addInitScript(()=>sessionStorage.setItem('dice.admin.session.v1','a'.repeat(64)));
  await page.goto(origin+'/admin');
  if(!restricted){
   await page.locator('.metrics:visible .metric').first().waitFor();
   await scan('overview')
  }
  await page.locator('#nav [data-page=employees]').click();
  await page.locator('.employee-table tbody tr').first().waitFor();
  await scan('employees');
  if(!expectDefects){
   const search=page.getByRole('searchbox',{name:'Find a setting'});
   const pop=page.locator('#feature-results');
   assert.equal(await search.getAttribute('aria-expanded'),null);
   await search.fill('Administrator Permissions');
   await pop.waitFor();
   assert.equal(await search.getAttribute('aria-expanded'),null);
   assert.equal(await pop.locator('button').count(),Number(!restricted));
   if(!restricted){
    await search.press('ArrowDown');
    assert.ok(await pop.locator('button').evaluate(b=>document.activeElement===b))
   }
   await page.keyboard.press('Escape');
   await pop.waitFor({state:'hidden'});
   assert.equal(await search.inputValue(),'');
   assert.ok(await search.evaluate(b=>document.activeElement===b));
   await search.fill('Member');await search.press('Enter');
   await pop.waitFor({state:'hidden'});
   assert.equal(await page.locator('#page-title').innerText(),'Employees & roles');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(fixture.denied,[]);
  return layouts
 }finally{await page.close()}

 async function scan(label){
  await page.evaluate(axe);
  const {violations,aria,contrast}=await page.evaluate(async()=>{
   const scan=await axe.run(document,{runOnly:['aria-allowed-attr','color-contrast']});
   const observed=[
    'h2[data-i18n="Administration"]','h2[data-i18n="Organization"]','h2[data-i18n="Security and operations"]',
    '#nav > .note','#admin-breadcrumb','button[data-status="all"] > span'
   ];
   const nodes=rule=>scan.violations.find(r=>r.id===rule)?.nodes??[];
   const targets=rule=>new Set(nodes(rule).map(n=>typeof n.target[0]==='string'?document.querySelector(n.target[0]):null));
   const contrastNodes=targets('color-contrast');
   return {
    violations:scan.violations.map(r=>({id:r.id,targets:r.nodes.map(n=>n.target)})),
    aria:targets('aria-allowed-attr').has(document.querySelector('#feature-search')),
    contrast:observed.filter(selector=>contrastNodes.has(document.querySelector(selector)))
   }
  });
  assert.equal(aria,expectDefects,JSON.stringify(violations));
  assert.equal(contrast.length,expectDefects?(label==='employees'?6:5):0,JSON.stringify(violations));
  layouts.push(await page.evaluate(()=>{
   const bounds=s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height]:null};
   return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,nav:bounds('#nav'),search:bounds('#feature-search'),main:bounds('.main'),roster:bounds('.employee-table')}
  }));
  console.log(JSON.stringify({label,restricted,expectDefects,violations,layout:layouts.at(-1)}))
 }
}
