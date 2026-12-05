import assert from 'node:assert/strict';
import {chromium} from 'playwright';
// Called inside postgres-tasks-v1, which owns a disposable database and server.
export async function checkNativeTaskBrowser({base,actor,credential,adminActor,adminCredential}){
 const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const errors=[];
 const newPage=async()=>{const p=await browser.newPage({viewport:{width:1500,height:900},locale:'en-US'});p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));return p};
 try{
  const p=await newPage();
  await p.goto(base);await p.locator('#login-user').fill(actor);await p.locator('#login-password').fill(credential);await p.locator('#pilot-login button[type=submit]').click();
  await p.locator('#app:not(.hidden)').waitFor();await p.locator('#nav-tasks').click();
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
  assert.deepEqual(errors,[]);
  console.log('PASS native Tasks browser create/edit/complete, Quick Add, draft review, KR/VI/EN');
  const ad=await newPage();await ad.goto(base+'/admin');
  await ad.locator('#username').fill(adminActor);await ad.locator('#password').fill(adminCredential);await ad.locator('#pilot button[type=submit]').click();
  await ad.locator('#product-mode').click();await ad.locator('[data-product-page=taskprojects]').click();
  await ad.getByText('HTTP project',{exact:true}).waitFor();
  await ad.getByRole('button',{name:'Create project',exact:true}).click();
  await ad.locator('#edit-fields [name=code]').fill('UI-PROJ');
  await ad.locator('#edit-fields [name=name]').fill('Native admin project');
  await ad.locator('#edit-fields [name=members]').selectOption([actor]);
  await ad.locator('#edit-form button[type=submit]').click();await ad.getByText('Native admin project',{exact:true}).waitFor();
  await ad.locator('#admin-language').selectOption('ko');await ad.getByRole('heading',{name:'\uc5c5\ubb34 \ud504\ub85c\uc81d\ud2b8',exact:true}).waitFor();
  await ad.locator('#admin-language').selectOption('vi');await ad.getByRole('heading',{name:'D\u1ef1 \u00e1n c\u00f4ng vi\u1ec7c',exact:true}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS native project administration browser KR/VI/EN');
 }finally{await browser.close()}
}
