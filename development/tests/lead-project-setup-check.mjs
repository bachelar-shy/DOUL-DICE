import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function checkProjectSetup({service,base,request,pool,runtimePool,actor,member,tokenA,tokenB,tokenD,pass}){
 const apiProject=await service.createProject(actor,{code:'SETUP-API',name:'Setup atomic fixture',members:[member]});
 const path='/api/projects/'+apiProject.project_id+'/execution/setup';
 const get=(token,status=200,locale='en')=>request(path+'?locale='+locale,token,status);
 const post=async(token,data,op,status=200)=>{
  const r=await fetch(base+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':op},body:JSON.stringify(data)});
  const j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j
 };
 const read=await get(tokenA),template=read.templates.find(x=>x.key==='design');
 assert.equal(read.can_apply,true);assert.equal((await get(tokenB)).can_apply,false);await get(tokenD,403);
 assert.equal((await get(tokenA,200,'ko')).templates.find(x=>x.key==='design').name,'설계');assert.equal((await get(tokenA,200,'vi')).templates.length,4);
 const p=template.phases.find(x=>x.key==='basic'),input={template:'design',locale:'en',expected_profile_revision:0,location:'Fixture site',scope:'Basic design only',note:null,phases:[{key:p.key,name:'Selected basic phase',start:'2026-12-07',finish:'2026-12-20',plan_items:true,deliverables:[{key:p.deliverables[0].key,title:'Selected architecture package'}]}],qa:true};
 await post(tokenB,input,randomUUID(),403);
 await post(tokenA,{...input,phases:[{...input.phases[0],finish:'2026-11-01'}]},randomUUID(),400);
 // Force a failure after earlier domain writes: a deliberately colliding QA op is not needed; an overlength generated work package causes validation rollback.
 await post(tokenA,{...input,phases:[{...input.phases[0],name:'x'.repeat(200)}]},randomUUID(),400);
 assert.deepEqual((await get(tokenA)).counts,{phases:0,nodes:0,deliverables:0});assert.equal((await get(tokenA)).profile,null);
 const id=randomUUID(),first=await post(tokenA,input,id);assert.equal(first.phases,1);assert.equal(first.plan_items,2);assert.equal(first.deliverables,1);assert.equal(first.qa_templates,1);
 assert.deepEqual(await post(tokenA,input,id),first);await post(tokenA,{...input,location:'Modified'},id,409);await post(tokenA,input,randomUUID(),409);
 const after=await get(tokenA);assert.equal(after.can_apply,false);assert.deepEqual(after.counts,{phases:1,nodes:2,deliverables:1});assert.equal(after.profile.service_scope,'Basic design only');assert.deepEqual(after.receipt.result.phase_order,first.phase_order);
 const docs=await request('/api/projects/'+apiProject.project_id+'/execution/deliverables',tokenB);assert.equal(docs.items[0].title,'Selected architecture package');assert.equal(docs.items[0].phase_id,first.phase_order[0]);assert.equal(docs.items[0].current_revision,null);assert.equal(docs.items[0].release_authorized,false);
 await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.setup_receipts WHERE project_id=$1',[apiProject.project_id]),{code:'42501'});
 pass('V023 atomic project template, localized catalog, rollback, replay, manager authorization, selected phase, plan, deliverable and draft QA');
 const ui=await service.createProject(actor,{code:'SETUP-UI',name:'Setup browser fixture',members:[member]});
 return {projectId:ui.project_id};
}
export async function checkProjectSetupBrowser({memberPage:p,adminPage:a,base,adminActor,adminCredential}){
 // P02 preserves the prior view on global navigation; explicitly enter the project portfolio before selecting a project.
 const openProject=async page=>{await page.locator('#nav-projects').click();await page.locator('.mono-area-rail [data-mono-area=projects]').click();await page.locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click()};
 const open=async page=>{await openProject(page);await page.locator('.execution-start-card').waitFor()};
 await open(p);assert.equal(await p.getByRole('button',{name:'Set up project',exact:true}).count(),0);
 // The admin-console session is separate from the normal account session.
 await a.goto(base);if(await a.locator('#login-user').isVisible()){await a.locator('#login-user').fill(adminActor);await a.locator('#login-password').fill(adminCredential);await a.locator('#pilot-login button[type=submit]').click()}await a.locator('#app:not(.hidden)').waitFor();
 await open(a);await a.getByRole('button',{name:'Set up project',exact:true}).click();const dlg=a.locator('.execution-setup-dialog');await dlg.waitFor();
 await dlg.getByLabel('Project template',{exact:true}).selectOption('permitting');await dlg.getByLabel('Location',{exact:true}).fill('Fixture location');await dlg.getByLabel('Service scope',{exact:true}).fill('Permit coordination');await dlg.getByRole('button',{name:'Next',exact:true}).click();const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),start=new Date(today+'T00:00:00Z');start.setUTCDate(start.getUTCDate()+7-((start.getUTCDay()+6)%7));const finish=new Date(start);finish.setUTCDate(finish.getUTCDate()+2);await dlg.getByLabel('Forecast start 1',{exact:true}).fill(start.toISOString().slice(0,10));await dlg.getByLabel('Forecast finish 1',{exact:true}).fill(finish.toISOString().slice(0,10));
 await dlg.getByLabel('Include · Application and coordination',{exact:true}).uncheck();await dlg.getByLabel('Include · Result and conditions',{exact:true}).uncheck();
 await dlg.getByLabel('PER1 Name',{exact:true}).fill('Selected permit register');
 assert.equal(await dlg.locator('.execution-setup-summary').innerText(),'Selected stages: 1 · Selected deliverables: 1');
 if(process.env.DICE_PROJECT_CAPTURE_DIR)await a.screenshot({path:process.env.DICE_PROJECT_CAPTURE_DIR+'/setup.png'});await dlg.getByRole('button',{name:'Next',exact:true}).click();await dlg.getByLabel('Create editable initial QA checklists',{exact:true}).check();if(process.env.DICE_PROJECT_CAPTURE_DIR)await a.screenshot({path:process.env.DICE_PROJECT_CAPTURE_DIR+'/review.png'});
 await dlg.getByRole('button',{name:'Create selected items',exact:true}).click();await dlg.waitFor({state:'detached'});await a.locator('.execution-timeline-row').filter({hasText:'Permit requirements'}).waitFor();assert.equal(await a.locator('.execution-timeline-bar').count(),1);
 if(process.env.DICE_PROJECT_CAPTURE_DIR)await a.screenshot({path:process.env.DICE_PROJECT_CAPTURE_DIR+'/overview.png'});
 await a.locator('.execution-guided nav').getByRole('button',{name:'Deliverables',exact:true}).click();await a.getByText('Selected permit register',{exact:true}).waitFor();await a.getByText('Initial internal review checklist / PER',{exact:true}).waitFor();
 await openProject(p);await p.locator('.execution-timeline-row').filter({hasText:'Permit requirements'}).waitFor();
 await p.locator('.execution-guided nav').getByRole('button',{name:'Milestones & tasks',exact:true}).click();await p.getByRole('button',{name:'New project task',exact:true}).click();const task=p.locator('#tasks-create-dialog');await task.waitFor();
 const cats=await task.locator('#tasks-category option').evaluateAll(xs=>xs.map(x=>x.textContent));assert.deepEqual(cats,['Setup browser fixture']);
 await task.locator('#tasks-title').fill('Guided project task fixture');await task.locator('#tasks-submit').click();await task.waitFor({state:'hidden'});
 await openProject(p);await p.locator('.execution-guided nav').getByRole('button',{name:'Milestones & tasks',exact:true}).click();await p.locator('#phase2-workspace').getByText('Guided project task fixture',{exact:true}).waitFor();
 await p.setViewportSize({width:1000,height:760});assert.equal(await p.locator('.execution-guided').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);await p.setViewportSize({width:1500,height:900});
 console.log('PASS V023 actual project list, setup template, editable selection, schedule, deliverables, QA and native project task creation/readback');
}
