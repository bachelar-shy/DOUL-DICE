// Authenticated, actual legacy-to-hashed document migration rehearsal.
// The caller provisions two disposable PG-backed services from separate
// source snapshots and a private, fixed loopback proxy. No live accounts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function checkLegacyCacheMigrationBrowser({base,actor,credential,phase2Fixture,advanceGeneration,legacyArtifact,activeBuild}){
 assert.equal(new URL(base).hostname,'127.0.0.1');
 const refresh=fs.readFileSync(new URL('../apps/desktop/windows/WebRefresh.js',import.meta.url),'utf8');
 const guard=fs.readFileSync(new URL('../apps/desktop/windows/WorkGuard.js',import.meta.url),'utf8');
 const script=refresh.replace('__DICE_ORIGIN__',JSON.stringify(base)).replace('__DICE_WORK_GUARD__',guard).replace('const idleTime = 2 * 60 * 1000;','const idleTime = 0;').replace('const checkInterval = 5 * 60 * 1000;','const checkInterval = 0;');
 const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 try{
  const context=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900},serviceWorkers:'block'});
  await context.addInitScript({content:script});
  const page=await context.newPage(),errors=[],moduleRequests=[];
  let loginCount=0,afterSwitch=false,hashedDocument=false;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
   const url=new URL(r.url());
   if(url.pathname==='/api/auth/login'&&r.method()==='POST')loginCount++;
   if(afterSwitch&&url.pathname.startsWith('/ui/phase2/'))moduleRequests.push({route:url.pathname+url.search,hashedDocument});
  });
  const first=await page.goto(base+'/',{waitUntil:'load'});
  assert.match(first.headers()['content-security-policy'],/unsafe-inline/);
  assert.equal(await page.locator('meta[name="dice-ui-build"]').count(),0);
  await page.locator('#login-user').fill(actor);
  await page.locator('#login-password').fill(credential);
  await page.locator('#pilot-login button[type=submit]').click();
  const ready=async()=>{await page.locator('#app:not(.hidden)').waitFor({state:'visible'});await page.waitForFunction(()=>!!person&&!entryPending&&outboxReady);assert.equal(await page.evaluate(()=>person.id),actor)};
  await ready();
  assert.equal(loginCount,1);
  const original=await page.evaluate(()=>appInfo);
  assert.equal(original.ui_build,undefined);assert.equal(original.ui_generation,undefined);
  await page.evaluate(()=>drafts.set('__qa_unsent__',{text:'Legacy draft'}));
  await advanceGeneration();afterSwitch=true;
  const current=await page.evaluate(async()=>await fetch('/api/info',{cache:'no-store'}).then(r=>r.json()));
  assert.equal(current.ui_build,activeBuild);assert.equal(current.ui_generation,8);
  assert.equal(current.version,original.version);
  assert.equal(await page.evaluate(()=>window.__diceWebRefresh.check()),false);
  assert.equal(await page.evaluate(()=>drafts.get('__qa_unsent__').text),'Legacy draft');
  // Every registered old route returns its old exact bytes after migration,
  // including the changed base scripts. Capability-enabled fixture only.
  for(const old of legacyArtifact.assets){
   const r=await fetch(base+old.route,{cache:'no-store'});
   assert.equal(r.status,200,old.route);assert.equal(r.headers.get('cache-control'),'no-store',old.route);
   assert.equal(sha(Buffer.from(await r.arrayBuffer())),old.sha256,old.route);
  }
  // The old page has never loaded the lazy workspace. It must still mount
  // against the new node while continuing to use unversioned legacy URLs.
  await page.locator('#nav-calendar').click();
  await page.locator('#phase2-workspace').getByText('Fixture integrated Calendar',{exact:true}).waitFor();
  await page.locator('#nav-mail').click();
  await page.locator('#phase2-workspace').getByText(phase2Fixture.botSubject,{exact:true}).waitFor();
  await page.locator('#nav-projects').click();
  await page.locator('#phase2-workspace .execution-project-row[data-project-id='+JSON.stringify(phase2Fixture.projectId)+']').waitFor();
  assert.equal(await page.evaluate(()=>window.__diceWebRefresh.check()),false);
  await page.locator('#nav-messages').click();
  await page.evaluate(()=>drafts.delete('__qa_unsent__'));
  await page.waitForFunction(async()=>await window.__diceWebRefresh.check(),{},{timeout:15000,polling:250});
  const reloaded=page.waitForNavigation({waitUntil:'load'});
  hashedDocument=true;
  await page.evaluate(()=>{setTimeout(()=>window.__diceWebRefresh.reload(),0)});
  await reloaded;await ready();
  assert.equal(await page.locator('meta[name="dice-ui-build"]').getAttribute('content'),activeBuild);
  assert.equal(await page.locator('meta[name="dice-ui-generation"]').getAttribute('content'),'8');
  assert.equal(loginCount,1);
  await page.locator('#nav-calendar').click();
  await page.locator('#phase2-workspace').getByText('Fixture integrated Calendar',{exact:true}).waitFor();
  await page.locator('#nav-mail').click();
  await page.locator('#phase2-workspace').getByText(phase2Fixture.botSubject,{exact:true}).waitFor();
  await page.locator('#nav-projects').click();
  await page.locator('#phase2-workspace .execution-project-row[data-project-id='+JSON.stringify(phase2Fixture.projectId)+']').waitFor();
  const oldUrls=[...new Set(moduleRequests.filter(x=>!x.hashedDocument).map(x=>x.route))],newUrls=[...new Set(moduleRequests.filter(x=>x.hashedDocument).map(x=>x.route))];
  assert.ok(oldUrls.length>=10,JSON.stringify(oldUrls));assert.ok(newUrls.length>=10,JSON.stringify(newUrls));
  assert.ok(oldUrls.every(x=>!x.includes('?sha256=')),JSON.stringify(oldUrls));
  assert.ok(newUrls.every(x=>/\?sha256=[0-9a-f]{64}$/.test(x)),JSON.stringify(newUrls));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,scope:'actual deployed legacy source snapshot and configured hashed candidate, isolated PostgreSQL, same-origin proxy cutover; real password session and workspace rendering, no live services',oldBuild:legacyArtifact.build,activeBuild,legacyAssetsExact:legacyArtifact.assets.length,oldModules:oldUrls.length,newModules:newUrls.length,sameVersionRefresh:'PASS',draftDeferral:'PASS',loginCount,calendar:'PASS',mail:'PASS',projects:'PASS',pageErrors:errors}));
 }finally{await browser.close()}
}
