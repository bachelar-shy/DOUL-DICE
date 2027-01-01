import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function checkRegistration({request,pool,runtimePool,member,tokenA,tokenB,tokenD,pass}){
 const path='/api/projects/registration',admin='/api/admin/projects/registration-requests';
 await request(path,null,401);
 assert.equal((await request(path,tokenA)).can_create,true);
 assert.equal((await request(path,tokenB)).can_create,false);
 await request(admin,tokenB,403);await request(admin,tokenD,403);
 const requestData={id:randomUUID(),code:'REG-API-1',name:'Registration API fixture',reason:'Synthetic project need'};
 const r=await request(path,tokenB,200,requestData);assert.equal(r.status,'pending');
 assert.deepEqual(await request(path,tokenB,200,requestData),r);
 await request(path,tokenD,409,requestData);await request(path,tokenB,409,{...requestData,id:randomUUID()});
 assert.ok(!(await request('/api/projects',tokenB)).projects.some(p=>p.code===requestData.code));assert.equal((await request(path,tokenD)).requests.some(x=>x.id===r.id),false);
 assert.ok((await request(admin,tokenA)).requests.some(x=>x.id===r.id&&x.requester_id===member));
 await request(admin,tokenB,403,{id:r.id,decision:'approved',note:'Denied'});
 const approved=await request(admin,tokenA,200,{id:r.id,decision:'approved',note:'Approved for fixture'});
 assert.equal(approved.status,'approved');assert.ok(approved.project_id);
 const memberProject=(await request('/api/projects',tokenB)).projects.find(x=>x.id===approved.project_id);assert.equal(memberProject.role,'member');
 assert.ok(!(await request('/api/projects',tokenD)).projects.some(p=>p.id===approved.project_id));
 await request(admin,tokenA,409,{id:r.id,decision:'approved',note:'Duplicate approval'});
 const bad=await request(path,tokenB,200,{...requestData,id:randomUUID(),code:'REG-API-2'});const rejected=await request(admin,tokenA,200,{id:bad.id,decision:'rejected',note:'Not needed'});assert.equal(rejected.status,'rejected');assert.equal(rejected.project_id,null);
 const collision=await request(path,tokenB,200,{...requestData,id:randomUUID()});await request(admin,tokenA,409,{id:collision.id,decision:'approved',note:'Duplicate code'});assert.equal((await request(path,tokenB)).requests.find(x=>x.id===collision.id).status,'pending');
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM dice_tasks.projects WHERE code=$1',[requestData.code])).rows[0].n,1);
 await assert.rejects(runtimePool.query('DELETE FROM dice_projects.registration_requests WHERE id=$1',[r.id]),{code:'42501'});
 await assert.rejects(runtimePool.query("UPDATE dice_projects.registration_requests SET status='rejected',project_id=NULL WHERE id=$1",[r.id]),{code:'23514'});
 await assert.rejects(runtimePool.query("UPDATE dice_projects.registration_requests SET code='Changed' WHERE id=$1",[r.id]),{code:'42501'});
 pass('V022 registration request auth, own history, idempotency, atomic canonical approval, rejection, collision and immutable audit');
}
export async function checkRegistrationBrowser({memberPage,adminPage,base,adminActor,adminCredential}){
 const p=memberPage;await p.locator('#nav-projects').click();await p.locator('.mono-area-rail [data-mono-area=projects]').waitFor();console.log('REGISTRATION_ENTRY_STATE '+JSON.stringify(await p.locator('#phase2-workspace').evaluate(root=>({selectedArea:root.querySelector('[data-mono-area][aria-pressed=true]')?.dataset.monoArea,selectedView:root.querySelector('[data-rea-view][aria-pressed=true]')?.dataset.reaView,add:[...root.querySelectorAll('.execution-add-project')].map(b=>({disabled:b.disabled,visible:!!b.getClientRects().length})),status:root.querySelector('[role=status]')?.textContent}))));await p.locator('.mono-area-rail [data-mono-area=projects]').click();await p.getByRole('button',{name:'Add project',exact:true}).click();
 const d=p.locator('.dice-registration-dialog');await d.waitFor();await d.getByLabel('Project code',{exact:true}).fill('REG-UI-1');await d.getByLabel('Project name',{exact:true}).fill('Registration browser fixture');await d.getByLabel('Request reason',{exact:true}).fill('Browser registration request');
 await d.getByRole('button',{name:'Submit registration request',exact:true}).click();await d.getByText('Request submitted',{exact:true}).waitFor();await d.locator('.dice-registration-record').filter({hasText:'REG-UI-1'}).getByText('Pending review',{exact:true}).waitFor();await d.getByRole('button',{name:'Close',exact:true}).click();
 await p.locator('#nav-tasks').click();await p.locator('#tasks-projects').getByRole('button',{name:'Add project',exact:true}).click();await d.locator('.dice-registration-record').filter({hasText:'REG-UI-1'}).waitFor();await d.getByRole('button',{name:'Close',exact:true}).click();
 const ad=adminPage;await ad.goto(base);await ad.locator('#login-user').fill(adminActor);await ad.locator('#login-password').fill(adminCredential);await ad.locator('#pilot-login button[type=submit]').click();await ad.locator('#app:not(.hidden)').waitFor();await ad.locator('#nav-projects').click();await ad.getByRole('button',{name:'Add project',exact:true}).click();const direct=ad.locator('.mono-intake-dialog[open]');await direct.waitFor();await direct.getByRole('button',{name:'Cancel',exact:true}).click();await direct.waitFor({state:'detached'});await ad.goto(base+'/admin?page=taskprojects');await ad.locator('#username').fill(adminActor);await ad.locator('#password').fill(adminCredential);await ad.locator('#pilot button[type=submit]').click();await ad.locator('#console:not([hidden])').waitFor();await ad.getByRole('button',{name:'Create project',exact:true}).waitFor();
 const row=ad.locator('tr').filter({hasText:'REG-UI-1'}).filter({has:ad.getByRole('button',{name:'Approve project request',exact:true})});await row.getByRole('button',{name:'Approve project request',exact:true}).click();await ad.locator('#edit-fields [name=note]').fill('Approved by fixture organization administrator');await ad.locator('#edit-form button[type=submit]').click();await ad.locator('tr').filter({hasText:'REG-UI-1'}).getByText('Approved',{exact:true}).waitFor();
 await p.locator('#nav-projects').click();await p.getByRole('button',{name:'Add project',exact:true}).click();await d.locator('.dice-registration-record').filter({hasText:'REG-UI-1'}).getByText('Approved',{exact:true}).waitFor();await d.getByRole('button',{name:'Close',exact:true}).click();await p.locator('.execution-project-row').filter({hasText:'REG-UI-1'}).waitFor({state:'visible'});
 console.log('PASS V022 both personal menus, request history, admin deep link and actual approval');
}
