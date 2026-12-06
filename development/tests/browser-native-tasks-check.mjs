import assert from 'node:assert/strict';
import {chromium} from 'playwright';
// Called inside postgres-tasks-v1, which owns a disposable database and server.
export async function checkNativeTaskBrowser({base,actor,credential,adminActor,adminCredential,phase2Fixture=null}){
 const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const errors=[];
 const newPage=async()=>{const p=await browser.newPage({viewport:{width:1500,height:900},locale:'en-US'});p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));return p};
 // Observe rendered frames, including before deferred scripts run, under
 // deliberately delayed authentication. No token or personal data captured.
 const checkNoLoginFlash=async(p,target)=>{
  await p.addInitScript(()=>{
   window.__startupPaint={frames:0,loginVisible:false};
   function frame(){
    const login=document.getElementById('login'),startup=document.getElementById('session-startup');
    if(login){window.__startupPaint.frames++;if(login.getClientRects().length&&getComputedStyle(login).visibility!=='hidden')window.__startupPaint.loginVisible=true}
    if(!startup||startup.getClientRects().length)requestAnimationFrame(frame);
   }
   requestAnimationFrame(frame)
  });
  let release,requested=false;
  const gate=new Promise(resolve=>{release=resolve});
  await p.route('**/api/me',async route=>{requested=true;await gate;await route.continue()});
  try{
   await p.reload({waitUntil:'domcontentloaded'});
   await p.locator('#session-startup').waitFor({state:'visible'});
   await p.waitForFunction(()=>window.__startupPaint?.frames>=5);
   assert.equal(await p.locator('#login').isVisible(),false);
   assert.equal(await p.locator(target).isVisible(),false);
   assert.equal(await p.evaluate(()=>window.__startupPaint.loginVisible),false);
  }finally{release()}
  await p.locator(target).waitFor({state:'visible'});
  await p.locator('#session-startup').waitFor({state:'hidden'});
  assert.equal(requested,true);
  assert.equal(await p.evaluate(()=>window.__startupPaint.loginVisible),false);
  await p.unroute('**/api/me');
 };
 try{
  const p=await newPage();let webLogins=0;
  p.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/api/auth/login')webLogins++});
  await p.goto(base);await p.locator('#login').waitFor({state:'visible'});await p.locator('#session-startup').waitFor({state:'hidden'});await p.locator('#login-user').fill(actor);await p.locator('#login-password').fill(credential);await p.locator('#pilot-login button[type=submit]').click();
  await p.locator('#app:not(.hidden)').waitFor();
  assert.equal(webLogins,1);
  assert.equal(await p.evaluate(()=>savedWebSession()===token&&!!token),true);
  await checkNoLoginFlash(p,'#app:not(.hidden)');assert.equal(webLogins,1);
  console.log('PASS messenger login never painted during delayed session restoration');
  for(let i=0;i<3;i++){
   await p.reload();await p.locator('#app:not(.hidden)').waitFor();
   assert.equal(await p.evaluate(()=>savedWebSession()===token&&!!token),true);
   assert.equal(webLogins,1);
  }
  // Temporary service failures must not discard a still-valid session.
  await p.route('**/api/me',r=>r.fulfill({status:503,json:{error:'Fixture service unavailable'}}));
  await p.reload();await p.locator('#loginerr').getByText('Fixture service unavailable',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>!!savedWebSession()),true);
  await p.unroute('**/api/me');await p.reload();await p.locator('#app:not(.hidden)').waitFor();
  assert.equal(webLogins,1);
  console.log('PASS web session reload x3 and transient restore retry without issuing new login');
  await p.locator('#nav-tasks').click();
  await p.locator('.task-row').first().waitFor();assert.equal(await p.evaluate(()=>taskView.native),true);
  await p.keyboard.press('Control+Space');await p.locator('#tasks-title').waitFor();
  await p.locator('#task-ai-text').fill('Synthetic manual note');await p.locator('#task-ai-analyze').click();
  await p.getByRole('button',{name:'Synthetic AI proposal',exact:true}).click();
  assert.equal(await p.locator('#tasks-title').inputValue(),'Synthetic AI proposal');
  assert.equal(await p.locator('#tasks-custom').inputValue(),'2026-12-07T15:00');
  await p.locator('#tasks-title').fill('Native browser task');await p.locator('#tasks-submit').click();
  await p.getByRole('heading',{name:'Native browser task',exact:true}).waitFor();
  await p.getByRole('button',{name:'Edit task',exact:true}).click();await p.locator('#task-manage-form [name=title]').fill('Native browser edit');
  await p.locator('#task-manage-submit').click();await p.getByRole('heading',{name:'Native browser edit',exact:true}).waitFor();
  await p.getByRole('button',{name:'Complete task',exact:true}).click();await p.waitForFunction(()=>!taskBusy);
  await p.getByRole('button',{name:'Completed tasks',exact:true}).click();await p.locator('.task-row').filter({hasText:'Native browser edit'}).click();
  await p.getByRole('button',{name:'Reopen task',exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','ko'));await p.getByRole('button',{name:'\uc5c5\ubb34',exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','vi'));await p.getByRole('button',{name:'C\u00f4ng vi\u1ec7c',exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','en'));
  await p.getByRole('button',{name:'My tasks',exact:true}).click();
  await p.locator('#tasks-search').fill('unique late-page');
  await p.locator('.task-row').filter({hasText:'Fixture unique late-page target'}).waitFor();
  assert.equal(await p.locator('.task-row').count(),1);
  await p.locator('#tasks-search').fill('Fixture browser attachment');
  await p.locator('.task-row').filter({hasText:'Fixture browser attachment'}).click();
  await p.getByRole('heading',{name:'Source file versions',exact:true}).waitFor();
  await p.getByRole('button',{name:'fixture-drawing.txt',exact:true}).waitFor();
  if(phase2Fixture){const {checkPhase2Workspace}=await import('./phase2-existing-host-fixture.mjs');await checkPhase2Workspace(p,phase2Fixture)}
  // Revoke the actual fixture token without using the browser sign-out handler.
  // A revoked session must never be restored even if tab storage still has it.
  await p.evaluate(async()=>{updateController?.abort();const r=await fetch('/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Fixture logout failed')});
  // An in-flight authorized request may independently observe the revocation
  // and start the host's normal reload. Accept only the navigation abort from
  // that race, then require the actual signed-out state below.
  try{await p.reload()}catch(e){if(!String(e.message).includes('net::ERR_ABORTED'))throw e}
  await p.waitForFunction(()=>!savedWebSession()&&!loginBusy);
  await p.locator('#login:not(.hidden)').waitFor();assert.equal(webLogins,1);
  await p.locator('#login-user').fill(actor);await p.locator('#login-password').fill(credential);await p.locator('#pilot-login button[type=submit]').click();
  await p.locator('#app:not(.hidden)').waitFor();assert.equal(webLogins,2);
  // Use the actual sign-out handler even when the button is in a collapsed menu.
  await p.evaluate(()=>document.getElementById('logout').click());
  await p.locator('#login:not(.hidden)').waitFor();await p.waitForLoadState('load');await p.waitForFunction(()=>!savedWebSession()&&!person&&!loginBusy);
  assert.equal(await p.evaluate(()=>!!savedWebSession()),false);
  assert.deepEqual(errors,[]);
  console.log('PASS revoked session rejected and explicit logout clears tab session');
  console.log('PASS native Tasks browser create/edit/complete, Quick Add, draft review, KR/VI/EN');
  const ad=await newPage();let adminLogins=0;
  ad.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/api/auth/login')adminLogins++});
  await ad.goto(base+'/admin');
  await ad.locator('#username').fill(adminActor);await ad.locator('#password').fill(adminCredential);await ad.locator('#pilot button[type=submit]').click();
  await ad.locator('#console:not([hidden])').waitFor();assert.equal(adminLogins,1);
  await checkNoLoginFlash(ad,'#console:not([hidden])');assert.equal(adminLogins,1);
  console.log('PASS admin login never painted during delayed session restoration');
  for(let i=0;i<2;i++){
   await ad.reload();await ad.locator('#console:not([hidden])').waitFor();
   assert.equal(await ad.evaluate(()=>savedAdminSession()===token&&!!token),true);
   assert.equal(adminLogins,1);
  }
  console.log('PASS admin session reload x2 without issuing new login');
  await ad.locator('#product-mode').click();await ad.locator('[data-product-page=taskprojects]').click();
  await ad.locator('tr').filter({has:ad.getByRole('cell',{name:'HTTP-1',exact:true})}).getByRole('cell',{name:'HTTP project',exact:true}).waitFor();
  await ad.getByRole('button',{name:'Create project',exact:true}).click();
  await ad.locator('#edit-fields [name=code]').fill('UI-PROJ');
  await ad.locator('#edit-fields [name=name]').fill('Native admin project');
  await ad.locator('#edit-fields [name=members]').selectOption([actor]);
  await ad.locator('#edit-form button[type=submit]').click();await ad.locator('tr').filter({has:ad.getByRole('cell',{name:'UI-PROJ',exact:true})}).getByRole('cell',{name:'Native admin project',exact:true}).waitFor();
  await ad.getByRole('button',{name:'Create category',exact:true}).click();
  await ad.locator('#edit-fields [name=name]').fill('Native browser category');
  await ad.locator('#edit-form button[type=submit]').click();
  const categoryRow=ad.locator('tr').filter({hasText:'Native browser category'});
  await categoryRow.waitFor();
  await categoryRow.getByRole('button',{name:'Edit category',exact:true}).click();
  await ad.locator('#edit-fields [name=enabled]').selectOption('no');
  await ad.locator('#edit-form button[type=submit]').click();
  await categoryRow.getByText('Disabled for new tasks',{exact:true}).waitFor();
  const projectRow=ad.locator('tr').filter({has:ad.getByRole('cell',{name:'UI-PROJ',exact:true})});
  await projectRow.getByRole('button',{name:'Edit task project',exact:true}).click();
  await ad.locator('#edit-fields [name=state]').selectOption('archived');
  await ad.locator('#edit-fields [name=reason]').fill('Fixture archive');
  await ad.locator('#edit-form button[type=submit]').click();
  await projectRow.getByText('Archived project',{exact:true}).waitFor();
  await ad.locator('#admin-language').selectOption('ko');await ad.getByRole('heading',{name:'\uc5c5\ubb34 \ud504\ub85c\uc81d\ud2b8',exact:true}).waitFor();
  await ad.locator('#admin-language').selectOption('vi');await ad.getByRole('heading',{name:'D\u1ef1 \u00e1n c\u00f4ng vi\u1ec7c',exact:true}).waitFor();
  await ad.locator('#signout').click();await ad.locator('#login:not([hidden])').waitFor();await ad.waitForLoadState('load');await ad.waitForFunction(()=>!savedAdminSession()&&!identity&&!busy);
  await ad.locator('#login:not([hidden])').waitFor();assert.equal(await ad.evaluate(()=>!!savedAdminSession()),false);
  assert.deepEqual(errors,[]);console.log('PASS native project administration browser KR/VI/EN and sign-out');
 }finally{await browser.close()}
}
