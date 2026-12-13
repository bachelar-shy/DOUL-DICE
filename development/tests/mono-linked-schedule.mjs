import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1000,height:800}});
 p.setDefaultTimeout(5000);
 p.on('pageerror',e=>console.error(e.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')})
 });
 await p.goto('http://127.0.0.1/');
 await p.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 await p.evaluate(async()=>{
  const {mountExecutionWorkspace}=await import('/workspace.js');
  const phase={id:'p1',name:'Design A',state:'active',revision:1,forecast_start:'2026-12-01',forecast_finish:'2026-12-05'};
  window.patches=[];window.pause=false;
  const api=async(method,url,data)=>{
   if(url==='/api/projects')return {projects:[{id:'p',name:'Test',code:'S',role:'manager'}]};
   if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[phase],nodes:[]}};
   if(url.endsWith('/preview-shift')&&method==='POST'){
    if(window.pause)await new Promise(done=>window.finish=done);
    return {hash:'f'.repeat(64),items:[{kind:'milestone',id:'m',name:'Gate',from_finish:phase.forecast_finish,finish:data.forecast_finish}]}
   }
   if(method==='PATCH'){patches.push(data);return phase}
   throw Error(url)
  };
  window.mount=lang=>{window.app?.dispose();window.app=mountExecutionWorkspace(document.querySelector('main'),{api,actorId:'manager',localDate:'2026-12-01',locale:lang})};
  mount('en')
 });
 const edit=p.locator('tr').filter({hasText:'Design A'}).locator('button').first();
 const dialog=p.locator('dialog[open]'),dates=dialog.locator('input[type=date]'),area=dialog.locator('[data-linked-schedule]'),review=area.locator('button'),agree=area.locator('input[type=checkbox]');
 for(const lang of ['en','ko','vi']){
  await p.evaluate(l=>mount(l),lang);await edit.click();assert.equal(await area.isVisible(),false);
  await dates.last().fill('2026-12-07');await review.click();await agree.check();
  assert.match(await area.innerText(),/Gate/);await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>patches.length),0)
 }
 await p.evaluate(()=>{mount('en');window.pause=true});
 await edit.click();await dates.last().fill('2026-12-07');await review.click();await dates.last().fill('2026-12-08');
 await p.evaluate(()=>{window.finish();window.pause=false});
 assert.equal(await agree.isVisible(),false);
 await review.click();await agree.check();await dates.last().fill('2026-12-09');
 assert.equal(await agree.isVisible(),false);assert.equal(await agree.isChecked(),false);
 await review.click();await agree.check();await dialog.locator('input[type=text]').last().fill('Synthetic change');
 await dialog.locator('[type=submit]').click();await dialog.waitFor({state:'detached'});
 assert.deepEqual(await p.evaluate(()=>patches.map(x=>[x.schedule_hash,x.forecast_finish,x.expected_revision])),[['f'.repeat(64),'2026-12-09',1]]);
 console.log('PASS G04 linked dates in mounted workspace, three locales, explicit consent, stale preview suppression, cancellation, single PATCH with reviewed hash');
}finally{await browser.close()}
