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
  await p.evaluate(()=>setUiPreference('language','ko'));await p.getByLabel('설명',{exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','vi'));await p.getByLabel('Mô tả',{exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','en'));await p.getByLabel('Description',{exact:true}).waitFor();
  await p.locator('#task-ai-text').fill('Synthetic manual note');await p.locator('#task-ai-analyze').click();
  await p.getByRole('button',{name:'Synthetic AI proposal',exact:true}).click();
  assert.equal(await p.locator('#tasks-title').inputValue(),'Synthetic AI proposal');
  assert.equal(await p.locator('#tasks-custom').inputValue(),'2026-12-07T15:00');
  await p.locator('#tasks-title').fill('Native browser task');await p.getByLabel('Description',{exact:true}).fill('Initial synthetic browser detail <b>literal</b>\nSecond line');await p.locator('#tasks-submit').click();
  await p.getByRole('heading',{name:'Native browser task',exact:true}).waitFor();await p.waitForFunction(()=>document.querySelector('.task-description p')?.textContent==='Initial synthetic browser detail <b>literal</b>\nSecond line');assert.equal(await p.locator('.task-description b').count(),0);
  await p.getByRole('button',{name:'Edit task',exact:true}).click();assert.equal(await p.locator('#task-manage-form [name=description]').inputValue(),'Initial synthetic browser detail <b>literal</b>\nSecond line');await p.locator('#task-manage-form [name=title]').fill('Native browser edit');await p.locator('#task-manage-form [name=description]').fill('Updated synthetic browser detail');
  await p.locator('#task-manage-submit').click();await p.getByRole('heading',{name:'Native browser edit',exact:true}).waitFor();await p.locator('.task-description p').getByText('Updated synthetic browser detail',{exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','ko'));await p.getByRole('heading',{name:'설명',exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','vi'));await p.getByRole('heading',{name:'Mô tả',exact:true}).waitFor();
  await p.evaluate(()=>setUiPreference('language','en'));await p.getByRole('heading',{name:'Description',exact:true}).waitFor();
  await p.getByLabel('Add subtask',{exact:true}).fill('UI fixture subtask');await p.getByRole('button',{name:'Add subtask',exact:true}).click();
  const progress=p.locator('.task-row').filter({hasText:'Native browser edit'}).locator('progress');await progress.waitFor();assert.equal(await progress.evaluate(e=>e.value),0);assert.equal(await progress.evaluate(e=>e.max),1);
  await p.locator('.task-subtask').filter({hasText:'UI fixture subtask'}).getByRole('checkbox').check();await p.waitForFunction(()=>document.querySelector('.task-row progress')?.value===1);if(process.env.DICE_REA_CAPTURE_DIR)await p.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/task-subtask-progress.png'});console.log('PASS TASK_PROGRESS actual subtask progress');
  await p.locator('.task-view-switch').getByRole('button',{name:'Board',exact:true}).click();const board=p.locator('#tasks-list[data-presentation=board]');await board.waitFor();
  assert.equal(await board.locator('.task-board-column').count(),4);
  const cards=board.locator('.task-row');assert.ok(await cards.count()>0);assert.equal(new Set(await cards.evaluateAll(xs=>xs.map(x=>x.dataset.taskId))).size,await cards.count());
  await cards.filter({hasText:'Native browser edit'}).click();await p.getByRole('heading',{name:'Native browser edit',exact:true}).waitFor();
  await p.locator('#tasks-search').fill('Native browser edit');await p.waitForFunction(()=>taskRows().length===1&&taskRows()[0].title==='Native browser edit');
  const card=cards.filter({hasText:'Native browser edit'}),hold=board.locator('.task-board-column[data-status=hold]'),active=board.locator('.task-board-column[data-status=active]');
  assert.equal(await card.getAttribute('draggable'),'true');
  await card.dragTo(hold.locator('.task-board-heading'));await p.locator('#task-manage-dialog[open]').waitFor();
  assert.equal(await p.locator('#task-manage-title').innerText(),'Hold task');await p.locator('#task-manage-fields').getByText('Native browser edit',{exact:true}).waitFor();
  const expectedId=await card.getAttribute('data-task-id');
  await p.locator('#task-manage-form [name=note]').fill('Synthetic drag hold');
  const heldResponse=p.waitForResponse(r=>r.url().endsWith('/api/tasks/action')&&r.request().method()==='POST',{timeout:15000});
  await p.locator('#task-manage-submit').click();const response=await heldResponse;
  const request=response.request().postDataJSON(),result=await response.json();
  console.log('TASK_DRAG_MUTATION '+JSON.stringify({action:request.action,matched:request.data.id===expectedId,status:response.status(),revision:result.revision}));
  assert.equal(request.action,'hold');assert.equal(request.data.id,expectedId);assert.equal(response.status(),200);
  await p.locator('#task-manage-dialog').waitFor({state:'hidden'});
  const persisted=await p.evaluate(async id=>{const d=await api('/api/tasks/detail?id='+encodeURIComponent(id));return {status:d.item?.status??d.task?.status??d.status,keys:Object.keys(d)}},expectedId);console.log('TASK_DRAG_PERSISTED '+JSON.stringify(persisted));
  await p.waitForFunction(()=>!taskBusy);const stateAfterHold=await p.evaluate(()=>({row:taskRows().find(x=>x.title==='Native browser edit')?.status,board:document.querySelector('#tasks-list')?.dataset.presentation,error:document.getElementById('tasks-error').textContent,columns:[...document.querySelectorAll('.task-board-column')].map(x=>[x.dataset.status,[...x.querySelectorAll('.task-row strong')].map(y=>y.textContent)])}));assert.equal(stateAfterHold.row,'hold',JSON.stringify(stateAfterHold));
  await hold.locator('.task-row').filter({hasText:'Native browser edit'}).waitFor();
  await hold.locator('.task-row').filter({hasText:'Native browser edit'}).dragTo(active.locator('.task-board-heading'));await p.locator('#task-manage-dialog[open]').waitFor();await p.locator('#task-manage-submit').click();await p.locator('#task-manage-dialog').waitFor({state:'hidden'});await p.waitForFunction(()=>!taskBusy&&taskRows().find(x=>x.title==='Native browser edit')?.status==='active');await board.locator('.task-board-column:is([data-status=active],[data-status=overdue]) .task-row').filter({hasText:'Native browser edit'}).waitFor();
  await p.locator('#tasks-search').fill('');await p.waitForFunction(()=>taskRows().length>1);
  console.log('PASS TASK_BOARD_DRAG lifecycle hold and resume through persisted task commands');
  if(process.env.DICE_REA_CAPTURE_DIR)await p.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/tasks-board.png'});
  await p.locator('.task-view-switch').getByRole('button',{name:'List',exact:true}).click();await p.locator('#tasks-list[data-presentation=list]').waitFor();assert.equal(await p.locator('.task-row').filter({hasText:'Native browser edit'}).getAttribute('aria-pressed'),'true');console.log('PASS TASK_BOARD same authorized tasks, grouping, selection and list return');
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
  const {checkWorker1TaskPreferences}=await import('./worker1-common-ui-browser.mjs');await checkWorker1TaskPreferences(p);
  if(phase2Fixture){const {checkPhase2Workspace}=await import('./phase2-existing-host-fixture.mjs');await checkPhase2Workspace(p,phase2Fixture);const {checkRegistrationBrowser}=await import('./lead-project-registration-check.mjs');const registrationAdmin=await newPage();try{await checkRegistrationBrowser({memberPage:p,adminPage:registrationAdmin,base,adminActor,adminCredential});const {checkProjectSetupBrowser}=await import('./lead-project-setup-check.mjs');await checkProjectSetupBrowser({memberPage:p,adminPage:registrationAdmin,base,adminActor,adminCredential});const {checkReaWorkflowsBrowser}=await import('./lead-project-rea-browser.mjs');await checkReaWorkflowsBrowser({memberPage:p,adminPage:registrationAdmin,base,adminActor,adminCredential,createTeamCopyDestination:phase2Fixture.createTeamCopyDestination})}finally{await registrationAdmin.close()}}
  else{const {checkStandaloneSettings}=await import('./worker1-common-ui-browser.mjs');await checkStandaloneSettings(p)}
  // Revoke the actual fixture token without using the browser sign-out handler.
  // A revoked session must never be restored even if tab storage still has it.
  await p.evaluate(async()=>{updateController?.abort();const r=await fetch('/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});if(!r.ok)throw Error('Fixture logout failed')});
  // Revocation can trigger the client's own reload concurrently. Verify
  // the resulting authentication state even when that navigation supersedes
  // the test's reload; other navigation errors remain failures.
  try{await p.reload({waitUntil:'commit'})}catch(e){if(!String(e).includes('net::ERR_ABORTED'))throw e}
  await p.locator('#login:not(.hidden)').waitFor();await p.waitForFunction(()=>!savedWebSession()&&!loginBusy);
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
  const {checkWorker1Admin}=await import('./worker1-common-ui-browser.mjs');await checkWorker1Admin(ad);
  await ad.locator('#product-mode').click();await ad.locator('[data-product-page=taskprojects]').click();
  await ad.locator('tr').filter({has:ad.getByRole('cell',{name:'HTTP-1',exact:true})}).getByRole('cell',{name:'HTTP project',exact:true}).waitFor();
  await ad.getByRole('button',{name:'Create project',exact:true}).click();
  if(phase2Fixture){await ad.getByRole('button',{name:'Next',exact:true}).click()}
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
  // Explicitly delegate a project category role in the common admin UI.
  const memberRow=projectRow.locator('.row-actions').filter({hasText:actor});
  await memberRow.getByRole('button',{name:'Change project role',exact:true}).click();
  await ad.locator('#edit-fields [name=role]').selectOption('manager');
  await ad.locator('#edit-fields [name=reason]').fill('Fixture scoped manager');
  await ad.locator('#edit-form button[type=submit]').click();
  await memberRow.getByText(/Project manager/).waitFor();
  const scoped=await newPage();
  await scoped.goto(base+'/admin');
  await scoped.locator('#username').fill(actor);await scoped.locator('#password').fill(credential);await scoped.locator('#pilot button[type=submit]').click();
  await scoped.locator('#console:not([hidden])').waitFor();
  await scoped.getByRole('heading',{name:'Projects',exact:true}).waitFor();
  await scoped.getByRole('cell',{name:'UI-PROJ',exact:true}).waitFor();
  assert.equal(await scoped.getByRole('cell',{name:'HTTP-1',exact:true}).count(),0);
  assert.equal(await scoped.getByRole('button',{name:'Create project',exact:true}).count(),0);
  assert.equal(await scoped.getByRole('button',{name:'Change project role',exact:true}).count(),0);
  await scoped.getByRole('button',{name:'Create category',exact:true}).click();
  await scoped.locator('#edit-fields [name=name]').fill('Fixture delegated category');
  await scoped.locator('#edit-form button[type=submit]').click();
  await scoped.getByRole('cell',{name:'Fixture delegated category',exact:true}).waitFor();
  await checkWorker1Admin(scoped,{scoped:true});await scoped.close();
  console.log('PASS common Projects admin scoped manager actual browser authority');

  await projectRow.getByRole('button',{name:'Edit task project',exact:true}).click();
  await ad.locator('#edit-fields [name=state]').selectOption('archived');
  await ad.locator('#edit-fields [name=reason]').fill('Fixture archive');
  await ad.locator('#edit-form button[type=submit]').click();
  await projectRow.getByText('Archived project',{exact:true}).waitFor();
  await ad.locator('#admin-language').selectOption('ko');await ad.getByRole('heading',{name:'\uc218\ud589 \ud504\ub85c\uc81d\ud2b8',exact:true}).waitFor();
  await ad.locator('#admin-language').selectOption('vi');await ad.getByRole('heading',{name:'D\u1ef1 \u00e1n',exact:true}).waitFor();
  await ad.locator('#signout').click();await ad.locator('#login:not([hidden])').waitFor();await ad.waitForLoadState('load');await ad.waitForFunction(()=>!savedAdminSession()&&!identity&&!busy);
  await ad.locator('#login:not([hidden])').waitFor();assert.equal(await ad.evaluate(()=>!!savedAdminSession()),false);
  assert.deepEqual(errors,[]);console.log('PASS native project administration browser KR/VI/EN and sign-out');
  // Two independent user workspaces, using the current common project UUID.
  // Exercise the actual message-linked request UI and durable stream updates.
  const openWorker=async(user,password)=>{
   const page=await newPage();await page.goto(base);
   await page.locator('#login-user').fill(user);await page.locator('#login-password').fill(password);
   await page.locator('#pilot-login button[type=submit]').click();
   await page.locator('#app:not(.hidden)').waitFor();
   await page.locator('#rooms [data-room="fixture-room"]').click();
   await page.waitForFunction(()=>room==='fixture-room'&&!entryPending);
   return page
  };
  const sender=await openWorker(adminActor,adminCredential),receiver=await openWorker(actor,credential);
  const title='Common project browser linked work',detail=page=>page.locator('#tasks-detail'),heading=(page,name)=>detail(page).getByRole('heading',{name,exact:true});
  const sourceText='Common project fixture source note';
  await sender.locator('#text').fill(sourceText);await sender.locator('#send').click();
  await receiver.locator('#timeline').getByText(sourceText,{exact:true}).first().waitFor();
  await sender.locator('#timeline').getByText(sourceText,{exact:true}).first().click({button:'right'});
  await sender.getByRole('menuitem',{name:'Multiselect'}).click();
  await sender.locator('#selection-task').click();
  await sender.locator('#tasks-title').fill(title);
  await sender.locator('#tasks-category').selectOption({label:'HTTP project'});
  await sender.locator('#tasks-kind').selectOption('followup');
  await sender.locator('#tasks-assignee').selectOption(actor);
  await sender.locator('#tasks-requested').fill('2026-12-06T15:00');
  await sender.locator('#tasks-preset').selectOption('2');
  await sender.locator('#tasks-submit').click();
  await heading(sender,title).waitFor();await heading(sender,'Task request · Pending acceptance').waitFor();
  await receiver.locator('#timeline .task-source-card').filter({hasText:title}).click();
  await heading(receiver,title).waitFor();
  await detail(receiver).getByRole('button',{name:'Accept task',exact:true}).click();
  await heading(receiver,'Task request · Accepted').waitFor();
  await detail(receiver).getByRole('button',{name:'Propose deadline',exact:true}).click();
  await receiver.locator('#task-proposal-due').fill('2026-12-06T18:00');
  await receiver.locator('#task-proposal-note').fill('Fixture shared project schedule');
  await receiver.locator('#task-proposal-form').getByRole('button',{name:'Send',exact:true}).click();
  await heading(receiver,'Task request · Deadline proposed').waitFor();
  await detail(sender).getByRole('button',{name:'Approve deadline',exact:true}).click();
  await heading(receiver,'Task request · Accepted').waitFor();
  await detail(receiver).getByRole('button',{name:'Complete task',exact:true}).click();
  await sender.waitForFunction(()=>{const r=taskView?.tasks.find(r=>r.title==='Common project browser linked work'&&r.requester_check);return r?.status==='active'&&taskView.assignments[r.id]?.action_status==='done'});
  const ids=await sender.evaluate(async()=>{const check=taskView.tasks.find(r=>r.title==='Common project browser linked work'&&r.requester_check),result=await api('/api/projects/'+check.project_id+'/overview');return {project:result.project.id,task:check.project_id,visible:result.sections.tasks.items.some(r=>r.object_id===check.id)}});
  assert.equal(ids.project,ids.task);assert.equal(ids.visible,true);
  assert.deepEqual(errors,[]);
  console.log('PASS two-user message-linked project request, source card, negotiation, completion and common overview UUID');

 }finally{await browser.close()}
}
