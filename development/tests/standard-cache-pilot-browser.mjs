// Called only by the existing disposable PG17 CI fixture.
// Real DICE authentication and API/module rendering, normal browser caching.
// Native refresh code runs in Chromium with accelerated idle threshold only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
export async function checkStandardCachePilotBrowser({base,actor,credential,phase2Fixture}){
 assert.equal(new URL(base).hostname,'127.0.0.1');
 const refresh=fs.readFileSync(new URL('../apps/desktop/windows/WebRefresh.js',import.meta.url),'utf8');
 const guard=fs.readFileSync(new URL('../apps/desktop/windows/WorkGuard.js',import.meta.url),'utf8');
 const script=refresh.replace('__DICE_ORIGIN__',JSON.stringify(base)).replace('__DICE_WORK_GUARD__',guard).replace('const idleTime = 2 * 60 * 1000;','const idleTime = 0;');
 assert.notEqual(script,refresh);
 const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 try{
  const context=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900},serviceWorkers:'block'});
  await context.addInitScript({content:script});
  const page=await context.newPage(),errors=[],consoleErrors=[],staticRequests=[],authPolls=[];
  let loginCount=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|import map/i.test(m.text()))consoleErrors.push(m.text())});
  page.on('request',r=>{
   const u=new URL(r.url());
   if(u.pathname==='/api/auth/login'&&r.method()==='POST')loginCount++;
   if(u.pathname==='/api/info'&&r.headers().authorization)authPolls.push(1);
   if(u.pathname.startsWith('/ui/phase2/'))staticRequests.push(u.pathname+u.search);
  });
  const response=await page.goto(base+'/',{waitUntil:'load'});assert.equal(response.status(),200);
  assert.match(response.headers()['content-security-policy'],/script-src 'self' 'sha256-[^']+'/);
  await page.locator('#pilot-login').waitFor({state:'visible'});
  await page.locator('#login-user').fill(actor);
  await page.locator('#login-password').fill(credential);
  await page.locator('#pilot-login button[type=submit]').click();
  await page.locator('#app:not(.hidden)').waitFor({state:'visible'});
  await page.waitForFunction(()=>!!person&&!entryPending&&outboxReady);
  assert.equal(await page.evaluate(()=>person.id),actor);
  const initial=await page.evaluate(async()=>{
   const info=await appInfo;
   return {build:info.ui_build,generation:info.ui_generation,phase2:!!info.phase2,projects:info.project_execution,
    documentBuild:document.querySelector('meta[name="dice-ui-build"]').content,
    documentGeneration:Number(document.querySelector('meta[name="dice-ui-generation"]').content),
    documentVersion:document.querySelector('meta[name="dice-ui-version"]').content,
    release:info.version,transfer:performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/ui/v018/')).reduce((n,r)=>n+r.transferSize,0)};
  });
  assert.equal(initial.generation,7);assert.equal(initial.generation,initial.documentGeneration);
  assert.equal(initial.build,initial.documentBuild);assert.equal(initial.release,initial.documentVersion);
  assert.equal(initial.phase2,true);assert.equal(initial.projects,true);assert.ok(initial.transfer>0);
  assert.equal(loginCount,1);
  // Normal navigation rather than hard reload; restore actual pilot session.
  await page.goto('about:blank');await page.goto(base+'/',{waitUntil:'load'});
  await page.locator('#app:not(.hidden)').waitFor({state:'visible'});
  await page.waitForFunction(()=>!!person&&!entryPending&&outboxReady);
  assert.equal(await page.evaluate(()=>person.id),actor);assert.equal(loginCount,1);
  const warm=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/ui/v018/')).reduce((n,r)=>n+r.transferSize,0));
  assert.equal(warm,0);
  // Actual authenticated poll with the current server generation: no reload.
  const before=authPolls.length;
  const refreshResult=await page.evaluate(()=>window.__diceWebRefresh.check());
  assert.equal(refreshResult,false);assert.equal(authPolls.length,before+1);
  assert.equal(await page.evaluate(()=>person.id),actor);
  await page.locator('#nav-calendar').click();
  await page.locator('#phase2-workspace').getByText('Fixture integrated Calendar',{exact:true}).waitFor();
  await page.locator('#nav-mail').click();
  await page.locator('#phase2-workspace').getByText(phase2Fixture.botSubject,{exact:true}).waitFor();
  await page.locator('#nav-projects').click();
  await page.locator('#phase2-workspace .execution-project-row[data-project-id='+JSON.stringify(phase2Fixture.projectId)+']').waitFor();
  const unique=[...new Set(staticRequests)];
  assert.ok(unique.length>=10,JSON.stringify(unique));
  assert.ok(unique.every(u=>/\?sha256=[0-9a-f]{64}$/.test(u)),JSON.stringify(unique));
  assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);
  console.log(JSON.stringify({passed:true,scope:'disposable real PostgreSQL pilot, actual browser module mounts and native refresh same-generation poll (accelerated idle threshold); not Windows or deployment switch',build:initial.build,generation:7,initialStaticTransfer:initial.transfer,warmStaticTransfer:warm,loginCount,authenticatedRefreshPolls:authPolls.length-before,calendar:'PASS',mail:'PASS',projects:'PASS',versionedModuleRequests:unique.length,pageErrors:errors}));
 }finally{await browser.close()}
}
