// Explicitly run against two disposable SQLite fixtures. DICE_BASELINE_DEV and
// DICE_AXE_PATH point to the read-only reviewed checkout and existing axe module.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';

const baseline=process.env.DICE_BASELINE_DEV,axePath=process.env.DICE_AXE_PATH;
assert.ok(baseline&&axePath,'Supply the reviewed baseline and existing axe-core package');
const axe=createRequire(import.meta.url)(resolve(axePath));
const {createDice:createBaseline}=await import(pathToFileURL(join(resolve(baseline),'services/server.mjs')));
const rules=['aria-allowed-attr','aria-allowed-role','aria-required-children','aria-valid-attr-value','color-contrast','label-content-name-mismatch','target-size'];
const dir=await mkdtemp(join(tmpdir(),'dice-messenger-a11y-'));
let browser;
async function withFixture(create,label,check){
 const svc=create({database:join(dir,label+'.sqlite'),uiVersion:'v018'});
 let context;
 try{
  const base=await svc.start();
  const origin=new URL(base).origin;
  assert.equal(new URL(base).hostname,'127.0.0.1');
  async function post(path,data,token){
   const response=await fetch(base+path,{method:'POST',redirect:'error',headers:{
    'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})
   },body:JSON.stringify(data)});
   assert.ok(response.ok,path+' '+response.status);
   return response.json();
  }
  const {token}=await post('/api/dev/login',{user:'jiwon'});
  for(const [i,text] of ['QA synthetic design review','Drawing set A-101 / revision 03','Please verify ceiling clearance before issuing.',
   'Kiểm tra bản vẽ và thời hạn','도면 검토 및 회신 기한 확인','Synthetic coordination note: structure and MEP'].entries()){
   await post('/api/rooms/general/messages',{client_id:randomUUID(),text:text+' ['+(i+1)+']'},token);
  }
  browser??=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
  context=await browser.newContext({viewport:{width:1366,height:768},locale:'en-US',colorScheme:'light',serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage();
  const errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(base);
  await page.locator('[data-user=minh]').click();
  await page.waitForFunction(()=>!entryPending&&room==='general'&&readers.length>=2);
  await page.locator('#labels-open').waitFor();
  await page.evaluate(axe.source);
  const audit=()=>page.evaluate(async rules=>(await axe.run(document,{runOnly:{type:'rule',values:rules}})).violations
   .map(rule=>({id:rule.id,nodes:rule.nodes.map(node=>({selector:node.target.join(' '),summary:node.failureSummary}))})),rules);
  await check(page,audit);
  assert.deepEqual(errors,[]);
 }finally{await context?.close();await svc.close()}
}
const size=(page,selector)=>page.locator(selector).evaluate(el=>{
 const r=el.getBoundingClientRect();
 return [r.width,r.height];
});
const matching=(result,id,selector)=>result.find(rule=>rule.id===id)?.nodes.some(node=>node.selector===selector);
try{
 await withFixture(createBaseline,'baseline',async(page,audit)=>{
  const before=await audit();
  for(const [id,selector] of [['aria-allowed-attr','#text'],['color-contrast','kbd'],['color-contrast','#status'],
   ['label-content-name-mismatch','#rail-search'],['target-size','#labels-open'],['target-size','#send-options']]){
   assert.ok(matching(before,id,selector),id+' '+selector);
  }
  assert.deepEqual(await size(page,'#labels-open'),[23,23]);
  assert.deepEqual(await size(page,'#send-options'),[16,24]);
  console.log(JSON.stringify({candidate:'baseline',violations:before}));
 });
 await withFixture(createDice,'patched',async(page,audit)=>{
  for(const [width,height] of [[1366,768],[1536,864],[1920,1080]]){
   await page.setViewportSize({width,height});
   for(const locale of ['en','ko','vi']){
    await page.evaluate(locale=>setUiPreference('language',locale),locale);
    assert.deepEqual(await size(page,'#labels-open'),[24,24]);
    assert.deepEqual(await size(page,'#send-options'),[24,24]);
    const rail=page.locator('#rail-search');assert.equal(await rail.getAttribute('aria-label'),null);
    const searchName=await rail.locator('[data-i18n="Search"]').textContent();
    assert.ok((await rail.ariaSnapshot()).includes(searchName));
    for(const row of await page.locator('#rooms .room').all()){
     const name=await row.locator('.room-name').textContent();
     assert.equal(await row.getAttribute('aria-label'),null);
     assert.ok((await row.ariaSnapshot()).includes(name));
    }
    const result=await audit();
    assert.ok(!matching(result,'aria-allowed-attr','#text'));
    assert.ok(!matching(result,'target-size','#labels-open'));
    assert.ok(!matching(result,'target-size','#send-options'));
    assert.ok(!result.find(rule=>rule.id==='color-contrast'),JSON.stringify(result.find(rule=>rule.id==='color-contrast')));
    assert.ok(!result.find(rule=>rule.id==='label-content-name-mismatch'),JSON.stringify(result));
    console.log(JSON.stringify({candidate:'patched',locale,width,height,remaining:result}));
   }
  }
  await page.evaluate(()=>setUiPreference('language','en'));
  const input=page.locator('#text'),trigger=page.locator('#mention-toggle'),list=page.getByRole('listbox',{name:'Mention'});
  await input.fill('📎 @Ji');
  const option=list.getByRole('option',{name:'Jiwon',exact:true});
  await option.waitFor();
  assert.equal(await input.getAttribute('aria-expanded'),null);
  assert.equal(await trigger.getAttribute('aria-expanded'),'true');
  assert.equal(await input.getAttribute('aria-activedescendant'),await option.getAttribute('id'));
  const open=await audit();
  for(const id of ['aria-allowed-attr','aria-allowed-role','aria-required-children','aria-valid-attr-value']){
   assert.ok(!open.find(rule=>rule.id===id)?.nodes.some(({selector})=>/mention|#text/.test(selector)),JSON.stringify(open));
  }
  await input.press('ArrowDown');await input.press('Enter');
  assert.equal(await input.inputValue(),'📎 @Jiwon ');
  assert.equal(await input.getAttribute('aria-activedescendant'),null);
  await trigger.click();
  await list.waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'text');
  await input.press('Escape');
  await list.waitFor({state:'hidden'});
  assert.equal(await trigger.getAttribute('aria-expanded'),'false');
 });
 console.log('PASS Messenger technical accessibility comparison',JSON.stringify({browser:browser.version(),axe:axe.version}));
}finally{
 try{await browser?.close()}finally{await rm(dir,{recursive:true,force:true})}
}
