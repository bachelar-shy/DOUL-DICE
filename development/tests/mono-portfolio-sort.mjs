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
  if(!['/rea-workflows.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {createReaWorkflows}=await import('/rea-workflows.js');
  const main=document.querySelector('main');
  const projects=[{id:'a',name:'Alpha',code:'P10',created_at:'2026-02-01'},{id:'b',name:'Beta',code:'P2',created_at:'2026-01-02'},{id:'c',name:'Charlie',code:'P3'}];
  const api=async(_,url)=>url.endsWith('/preview')?{snapshot:{phases:[],nodes:[]}}:{milestones:{},deliverables:{}};
  window.show=async actorId=>{main.replaceChildren();await createReaWorkflows({api,actorId,state:{},locale:'en',shellNavigation:true,localDate:'2026-12-12',getProjects:()=>projects,isValid:()=>true}).portfolio(main)};
  await window.show('one')
 });
 const order=()=>p.locator('.mono-project-label').evaluateAll(rows=>rows.map(x=>x.dataset.projectId).join(''));
 const sort=p.locator('select:has(option[value=az])');
 for(const [key,expected] of Object.entries({za:'cba',az:'abc',newest:'abc',oldest:'bac',code:'bca',codeDesc:'acb'})){
  await sort.selectOption(key);assert.equal(await order(),expected)
 }
 await p.locator('input[type=search]').fill('Beta');assert.equal(await order(),'b');
 await p.locator('input[type=search]').fill('');assert.equal(await order(),'acb');
 await p.evaluate(()=>window.show('two'));assert.equal(await order(),'abc');
 await p.evaluate(()=>window.show('one'));assert.equal(await order(),'acb');
 console.log('PASS G01/G02 six sorts, numeric code, unknown dates last, search clear, per-user reload');
}finally{await browser.close()}
