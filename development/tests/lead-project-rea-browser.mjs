import assert from 'node:assert/strict';
export async function checkReaWorkflowsBrowser({memberPage:p,adminPage:a,base,adminActor,adminCredential,createTeamCopyDestination}){
 const root=page=>page.locator('#phase2-workspace.dice-execution');
 const nav=(page,k)=>root(page).locator('[data-rea-view='+k+']');
 const area=(page,k)=>root(page).locator('[data-mono-area='+k+']');
 const go=async(page,k)=>{const a={portfolio:'projects',timesheet:'time',review:'time',reservations:'staff',firmHome:'home',firmDeliverables:'projects',staffPeople:'staff',firmMoney:'money',firmAnalytics:'analytics',firmUtilization:'analytics',firmClients:'contacts',firmConsultants:'contacts',firmRoles:'staff'}[k];if(!await nav(page,k).isVisible())await area(page,a).click();await nav(page,k).click()};
 const dialog=page=>root(page).locator('.rea-record-dialog');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const week=new Date(date+'T00:00:00Z');week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+6)%7));const nextWeek=new Date(week);nextWeek.setUTCDate(week.getUTCDate()+7);const target=nextWeek.toISOString().slice(0,10);
 const capture=async(page,name)=>{
  const dir=process.env.DICE_REA_CAPTURE_DIR;if(!dir)return;
  await page.screenshot({path:dir+'/'+name+'.png'});
  if(process.env.DICE_REA_MATCH_PROJECT_VIEWPORT!=='1')return;
  const sizes={width:1920,height:847},previous=page.viewportSize();
  if(!previous)return;
  try{
   await page.setViewportSize(sizes);
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const {captureParity}=await import('./rea-parity-capture.mjs');
   await captureParity(page,'project-exact-'+name,{global:'#app>.rail',rail:'.mono-area-rail',sidebar:'.execution-sidebar',content:'.execution-main',header:'.execution-main>header',dialog:'dialog[open]',controls:'.execution-main button,.execution-main select,.execution-main input',phaseCards:'.mono-budget-phase',card:'.mono-staff-project-card',charts:'svg.mono-performance-svg,.mono-util-month-chart svg,.mono-detail-timeline,.mono-staff-timeline,.mono-gantt-wrap',table:'.execution-main table'});
  }finally{await page.setViewportSize(previous)}
 };
 await go(p,'portfolio');const portfolio=root(p).locator('.mono-gantt-wrap');await portfolio.waitFor();
 assert.equal(await root(p).locator('.mono-area-rail svg').count(),7);
 const geometry=await p.evaluate(()=>{const r=document.querySelector('#app > .rail').getBoundingClientRect(),a=document.querySelector('.mono-area-rail').getBoundingClientRect(),s=document.querySelector('.execution-sidebar').getBoundingClientRect(),m=document.querySelector('.execution-main').getBoundingClientRect();return {railH:r.height,railW:r.width,innerRail:a.width,side:s.width,main:m.width,viewport:innerWidth,height:innerHeight}});
 assert.ok(geometry.railH>=geometry.height-2&&Math.abs(geometry.railW-180)<=1&&geometry.innerRail>0&&geometry.innerRail<=65&&geometry.side===161&&geometry.main>=geometry.viewport-420,JSON.stringify(geometry));assert.ok(await portfolio.locator('.mono-month-band').count()>0);assert.ok(await portfolio.locator('.mono-fee-ring').count()>0);

 const projectRow=portfolio.locator('.execution-project-row').filter({hasText:'SETUP-UI'});await projectRow.waitFor();
 const search=root(p).getByLabel('Search projects',{exact:true});await search.fill('SETUP-UI');await projectRow.waitFor();assert.equal(await portfolio.locator('.execution-project-row').count(),1);await search.fill('');
 await root(p).getByLabel('Time scale',{exact:true}).selectOption('month');await root(p).getByRole('button',{name:'Fit schedule',exact:true}).click();await portfolio.getByRole('button',{name:'SETUP-UI Permit requirements Open phase plan',exact:true}).waitFor();await capture(p,'mono-portfolio');
 await area(p,'time').click();assert.equal(await nav(p,'review').isVisible(),false);
 await area(p,'staff').click();assert.equal(await nav(p,'reservations').isVisible(),false);
 await root(p).getByText('Not a complete organization-wide directory or workforce report.',{exact:true}).waitFor();
 await go(p,'firmHome');await root(p).locator('.mono-management-cards').waitFor();await root(p).getByText('Only accessible project records; not a complete firm-wide report.',{exact:true}).waitFor();
 await go(p,'firmDeliverables');await root(p).getByRole('columnheader',{name:'Deliverable',exact:true}).waitFor();
 await root(p).getByLabel('Search records',{exact:true}).fill('no-match-8903');await root(p).getByText('No accessible records',{exact:true}).waitFor();
 await go(p,'firmMoney');await root(p).getByText('Reported internal records, not invoice issuance or accounting postings. No cross-currency total.',{exact:true}).waitFor();assert.equal(await root(p).getByText('LEAD-020-IN',{exact:true}).count(),0);
 await go(p,'firmClients');await root(p).getByText('Linked organization contacts and existing records in your projects. Legacy records are not merged automatically.',{exact:true}).waitFor();
 await go(p,'firmConsultants');assert.equal(await nav(p,'firmConsultants').getAttribute('aria-pressed'),'true');
 await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap').waitFor();
 console.log('PASS MONO_SHELL scoped independent management areas and search, no unauthorized finance or manager controls');
 // Project staffing, phase expansion and dated assignment.
 await go(a,'portfolio');await root(a).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();
 const overview=root(a).locator('.mono-detail-timeline');await overview.waitFor();await root(a).locator('.mono-overview-summary').waitFor();await root(a).locator('[data-overview-card=budget]').waitFor();assert.equal(await root(a).locator('.mono-overview-aside [data-overview-card]').count(),3);assert.ok(await overview.locator('.execution-timeline-bar').count()>0);
 const originalStart=await overview.getAttribute('data-start');await overview.getByLabel('Timeline range',{exact:true}).selectOption('4');const start4=await overview.getAttribute('data-start');await overview.getByRole('button',{name:'Next period',exact:true}).click();assert.notEqual(await overview.getAttribute('data-start'),start4);
 await overview.getByRole('button',{name:'Today',exact:true}).click();assert.ok(await overview.locator('.mono-detail-today').count()>0);
 await overview.getByRole('button',{name:'Fit schedule',exact:true}).click();assert.equal(await overview.getAttribute('data-start'),originalStart);await capture(a,'project-overview-timeline');console.log('PASS PROJECT_OVERVIEW_TIMELINE actual dated phases and recorded counts, range navigation and today');
 // Exercise the actual authorized phase editor, then restore the fixture date.
 const edgeRow=overview.locator('.execution-timeline-row:has(.execution-timeline-bar[data-resize~="finish"])').first();
 const phaseKey=await edgeRow.getAttribute('data-phase-id',{timeout:5000});
 const edge=overview.locator('[data-phase-id="'+phaseKey+'"] .execution-timeline-bar');
 const reviewDialog=root(a).locator('dialog[open]');
 const finishDate=reviewDialog.locator('input[type=date]').last();
 await edge.press('Enter');
 const oldFinish=await finishDate.inputValue();
 await reviewDialog.getByRole('button',{name:'Cancel',exact:true}).click();
 const nextFinish=new Date(Date.parse(oldFinish)+86400000).toISOString().slice(0,10);
 for(const [key,expected] of [['Shift+ArrowRight',nextFinish],['Shift+ArrowLeft',oldFinish]]){
  await edge.press(key);
  assert.equal(await finishDate.inputValue(),expected);
  const reason=reviewDialog.locator('input[type=text]').last();
  assert.equal(await reason.getAttribute('required')!==null,true);
  await reason.fill('Synthetic edge review');
  await reviewDialog.locator('button[type=submit]').click();
  await reviewDialog.waitFor({state:'detached',timeout:6000});
  await overview.locator('[data-phase-id="'+phaseKey+'"] .execution-timeline-bar[aria-label*="'+expected+'"]').waitFor({timeout:6000});
 }
 console.log('PASS G04_EDGE_DB manager preview, cancel, resize, save, readback and restore');

 await go(a,'reservations');
 await root(a).locator('.mono-staff-project-card').filter({hasText:'SETUP-UI'}).click();

 await root(a).getByRole('button',{name:'All staffing projects',exact:true}).click();
 const staffCards=root(a).locator('.mono-staff-project-grid');await staffCards.locator('.mono-staff-project-card').filter({hasText:'SETUP-UI'}).waitFor();
 assert.equal(await staffCards.locator('.mono-staff-project-card').filter({hasText:'SETUP-UI'}).evaluate(e=>e===document.activeElement),true);
 assert.equal(await root(a).locator('.execution-main>header h2').innerText(),'Staffing projects');
 const originalStaffViewport=a.viewportSize();
 for(const [width,columns] of [[1920,3],[1000,2],[720,1]]){
  await a.setViewportSize({width,height:900});
  const geometry=await staffCards.evaluate(e=>({columns:getComputedStyle(e).gridTemplateColumns.split(' ').length,overflow:e.scrollWidth>e.clientWidth+1}));
  assert.equal(geometry.columns,columns);assert.equal(geometry.overflow,false);
  if(width===720){const nav=await a.locator('#app>.rail>.rail-menu').evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth,buttons:[...e.querySelectorAll('button:not(.hidden)')].filter(b=>b.getClientRects().length).map(b=>({name:b.getAttribute('aria-label')||b.title||b.textContent,box:b.getBoundingClientRect().width}))}));assert.ok(nav.buttons.length>=6&&nav.buttons.every(b=>b.name&&b.box>0));assert.ok(nav.scroll<=nav.client+2,JSON.stringify(nav))}
  await capture(a,'staffing-project-cards-'+width)
 }
 await a.setViewportSize(originalStaffViewport);await capture(a,'staffing-project-cards');
 const staffSearch=root(a).getByRole('searchbox',{name:'Search staffing projects',exact:true});
 await staffSearch.fill('not-a-project-821');await staffCards.getByText('No matching staffing projects',{exact:true}).waitFor();
 await staffSearch.fill('SETUP-UI');assert.equal(await staffCards.locator('.mono-staff-project-card').count(),1);
 const staffFilter=root(a).getByRole('combobox',{name:'All managed projects',exact:true});
 await staffFilter.selectOption('empty');await staffCards.locator('.mono-staff-project-card').filter({hasText:'SETUP-UI'}).waitFor();await staffFilter.selectOption('active');await staffCards.getByText('No matching staffing projects',{exact:true}).waitFor();await staffFilter.selectOption('all');await staffSearch.fill('');
 await staffCards.locator('.mono-staff-project-card').filter({hasText:'SETUP-UI'}).click();
 console.log('PASS STAFF_PROJECT_CARDS scoped grid, search, phase status filter, detail and return');
 await root(a).getByRole('button',{name:'Expand phase Permit requirements',exact:true}).click();
 const reservation=root(a).getByRole('button',{name:'Fixture worker Permit requirements '+target+' Reserve hours',exact:true});await reservation.waitFor();assert.match(await reservation.innerText(),/Unknown/);
 await reservation.click();await dialog(a).getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('3');await capture(a,'mono-staffing-entry');await dialog(a).getByRole('button',{name:'Reserve hours',exact:true}).click();await dialog(a).waitFor({state:'detached'});await reservation.waitFor();assert.match(await reservation.innerText(),/3:00/);await capture(a,'mono-staffing');
 const staffTimeline=root(a).locator('.mono-staff-timeline');
 await staffTimeline.locator('.mono-staff-day-block[data-date="'+target+'"][data-minutes="180"]').first().waitFor();assert.ok(await staffTimeline.locator('.mono-staff-reservation-run').count()>0);
 assert.ok(await staffTimeline.locator('.mono-staff-forecast').count()>0);
 const personBlock=staffTimeline.locator('.mono-staff-timeline-row[data-person-id] .mono-staff-day-block[data-date="'+target+'"][data-minutes="180"]').first();
 await personBlock.click();await dialog(a).getByText(target+' / 3:00',{exact:true}).waitFor();await dialog(a).getByRole('button',{name:'Close',exact:true}).click();
 const moveTarget=new Date(target+'T00:00:00Z');moveTarget.setUTCDate(moveTarget.getUTCDate()+1);const movedDate=moveTarget.toISOString().slice(0,10);
 const track=personBlock.locator('xpath=parent::*'),box=await track.boundingBox(),left=parseFloat(await personBlock.evaluate(e=>e.style.left));
 await personBlock.dragTo(track,{targetPosition:{x:Math.round(box.width*(left/100+1.5/28)),y:Math.round(box.height/2)}});
 await dialog(a).getByRole('heading',{name:'Move allocation date',exact:true}).waitFor();
 await dialog(a).locator('textarea').fill('Synthetic drag allocation');await dialog(a).getByRole('button',{name:'Confirm',exact:true}).click();await dialog(a).waitFor({state:'detached'});
 const movedBlock=staffTimeline.locator('.mono-staff-timeline-row[data-person-id] .mono-staff-day-block[data-date="'+movedDate+'"][data-minutes="180"]').first();await movedBlock.waitFor();assert.equal(await personBlock.count(),0);
 await movedBlock.click();await dialog(a).getByRole('button',{name:'Move allocation date',exact:true}).click();await dialog(a).locator('input[type=date]').fill(target);await dialog(a).locator('textarea').fill('Restore synthetic date');await dialog(a).getByRole('button',{name:'Confirm',exact:true}).click();await dialog(a).waitFor({state:'detached'});await personBlock.waitFor();
 console.log('PASS STAFF_MOVE_BROWSER drag date and keyboard date form both persist without changing hours');
 await capture(a,'staffing-timeline-verified');console.log('PASS STAFF_TIMELINE dated forecast and exact persisted 180 minute blocks; authorized detail')

 // Allocation prepopulates the correct project and phase without creating actual work.
 await go(p,'timesheet');await root(p).locator('.mono-timesheet-bar').getByRole('button',{name:'Next',exact:true}).click();
 const cell=root(p).getByRole('button',{name:'SETUP-UI Permit requirements '+target+' Add hours',exact:true});await cell.waitFor();assert.equal(await cell.innerText(),'+');
 const row=cell.locator('xpath=ancestor::tr');assert.match(await row.innerText(),/3:00/);await capture(p,'mono-timesheet-prefilled');
 // Genuine empty week capture (+2 weeks has no fixture allocations or actuals), then return to current week.
 await root(p).locator('.mono-timesheet-bar').getByRole('button',{name:'Next',exact:true}).click();
 await root(p).getByText('No allocated phases or logged hours. Select a project and phase above.',{exact:true}).waitFor();
 assert.equal(await root(p).getByRole('button',{name:'Submit week',exact:true}).isDisabled(),true);
 await capture(p,'mono-timesheet-empty');
 await root(p).locator('.mono-timesheet-bar').getByRole('button',{name:'Previous',exact:true}).click();
 // Manual search can add another eligible project/phase on the current week.
 await root(p).locator('.mono-timesheet-bar').getByRole('button',{name:'Previous',exact:true}).click();
 const picker=root(p).getByLabel('Search for project and add phase',{exact:true});await picker.waitFor();await picker.locator('option').filter({hasText:'SETUP-UI / Setup browser fixture / Permit requirements'}).waitFor({state:'attached'});
 const option=await picker.locator('option').filter({hasText:'SETUP-UI / Setup browser fixture / Permit requirements'}).getAttribute('value');await picker.selectOption(option);
 const todayCell=root(p).getByRole('button',{name:'SETUP-UI Permit requirements '+date+' Add hours',exact:true});await todayCell.click();
 await dialog(p).getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('2.5');await dialog(p).getByLabel('Description (optional)',{exact:true}).fill('Monograph workflow browser fixture');await dialog(p).getByLabel('Activity',{exact:true}).fill('Fixture design coordination');await dialog(p).getByLabel('Work category',{exact:true}).selectOption('project');await capture(p,'mono-time-entry');await dialog(p).getByRole('button',{name:'Save draft',exact:true}).click();await dialog(p).waitFor({state:'detached'});await todayCell.waitFor();assert.equal(await todayCell.innerText(),'2:30');assert.equal(await todayCell.getAttribute('data-state'),'draft');await capture(p,'mono-timesheet');
 // DICE private draft authority retained. The Monograph weekly submit action is implemented as explicit per-record submission.
 await go(a,'review');await root(a).getByText('No reviewable records',{exact:true}).or(root(a).locator('.rea-review')).first().waitFor();assert.equal(await root(a).getByText('Monograph workflow browser fixture',{exact:true}).count(),0);
 await root(p).getByRole('button',{name:'Submit week',exact:true}).click();await dialog(p).getByRole('button',{name:'Submit week',exact:true}).click();await dialog(p).waitFor({state:'detached'});await todayCell.waitFor();assert.equal(await todayCell.getAttribute('data-state'),'submitted');await root(p).getByText('Week submission / Succeeded 1 / Failed 0',{exact:true}).waitFor();
 await root(a).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();const reviewRow=root(a).locator('.rea-review tr').filter({hasText:'Monograph workflow browser fixture'});await reviewRow.waitFor();await reviewRow.getByRole('checkbox').check();await capture(a,'mono-review');
 await root(a).getByRole('button',{name:'Approve selected hours',exact:true}).click();await dialog(a).getByLabel('Review reason',{exact:true}).fill('Reviewed fixture hours');await dialog(a).getByRole('button',{name:'Confirm',exact:true}).click();await dialog(a).waitFor({state:'detached'});await root(a).getByText(/Review results.*Succeeded 1.*Failed 0/).waitFor();
 await root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();await todayCell.waitFor();assert.equal(await todayCell.getAttribute('data-state'),'approved');await todayCell.locator('xpath=ancestor::tr').getByText('Fixture design coordination',{exact:true}).waitFor();await capture(p,'activity-approved-timesheet');console.log('PASS WORK_ACTIVITY_BROWSER saved, submitted and approved activity on the existing work record');
 await todayCell.click();await dialog(p).getByRole('button',{name:'Add activity',exact:true}).click();await dialog(p).getByLabel('Activity',{exact:true}).fill('Synthetic second activity');await dialog(p).getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('0:30');await dialog(p).getByLabel('Work category',{exact:true}).selectOption('project');await dialog(p).getByRole('button',{name:'Save draft',exact:true}).click();await dialog(p).waitFor({state:'detached'});
 await todayCell.waitFor();assert.equal(await todayCell.innerText(),'3:00');
 const expand= todayCell.locator('xpath=ancestor::tr').getByRole('button',{name:/Activity rows/});await expand.click();
 const subrows=root(p).locator('.mono-activity-detail-row');await subrows.filter({hasText:'Synthetic second activity'}).waitFor();assert.equal(await subrows.count(),2);
 const activityButton=subrows.filter({hasText:'Synthetic second activity'}).getByRole('button',{name:'SETUP-UI Permit requirements Synthetic second activity '+date,exact:true});assert.equal(await activityButton.innerText(),'0:30');
 await activityButton.click();await dialog(p).getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('0:45');await dialog(p).getByRole('button',{name:'Save draft',exact:true}).click();await dialog(p).waitFor({state:'detached'});
 await todayCell.waitFor();assert.equal(await todayCell.innerText(),'3:15');assert.equal(await activityButton.innerText(),'0:45');await capture(p,'timesheet-activity-rows');
 await expand.click();await subrows.first().waitFor({state:'detached'});console.log('PASS ACTIVITY_ROWS_BROWSER group-level direct edit, exact rollup and collapse');
 await todayCell.click();const second=dialog(p).locator('.rea-entry').filter({hasText:'Synthetic second activity'});await second.waitFor();await capture(p,'timesheet-multiple-activities');
 await second.getByRole('button',{name:'Void entry',exact:true}).click();await dialog(p).locator('textarea').fill('Void synthetic additional entry');await dialog(p).getByRole('button',{name:'Confirm',exact:true}).click();await dialog(p).waitFor({state:'detached'});await todayCell.waitFor();assert.equal(await todayCell.innerText(),'2:30');console.log('PASS MULTIPLE_ACTIVITY_BROWSER additional same-day activity and audited void preserve original approved work');
 await p.setViewportSize({width:1000,height:760});assert.equal(await root(p).evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await p.setViewportSize({width:1500,height:900});
 // Two-step administrator creation and scoped handoff into the normal project workspace.
 await a.goto(base);
 if(await a.locator('#login-user').isVisible()){await a.locator('#login-user').fill(adminActor);await a.locator('#login-password').fill(adminCredential);await a.locator('#pilot-login button[type=submit]').click()}
 await a.locator('#app:not(.hidden)').waitFor();await a.locator('#nav-projects').click();await a.getByRole('button',{name:'Add project',exact:true}).click();
 const intake=a.locator('.mono-intake-dialog[open]');await intake.getByText('Step 1 of 2',{exact:true}).waitFor();
 assert.ok(await intake.locator('input[value=manual]').isChecked());
 await intake.getByRole('button',{name:'Close',exact:true}).click();
 await intake.waitFor({state:'detached'});
 await a.getByRole('button',{name:'Add project',exact:true}).click();
 await intake.getByRole('button',{name:'Next',exact:true}).click();
 await intake.getByRole('button',{name:'Create',exact:true}).click();
 assert.ok(await intake.getByLabel('Project name',{exact:true}).evaluate(x=>x.validity.valueMissing));
 await intake.getByLabel('Project name',{exact:true}).fill('Keep manual draft');
 await capture(a,'intake-manual');
 await intake.getByRole('button',{name:'Back',exact:true}).click();
 await intake.getByRole('button',{name:'Next',exact:true}).click();
 assert.equal(await intake.getByLabel('Project name',{exact:true}).inputValue(),'Keep manual draft');
 await intake.getByLabel('Project name',{exact:true}).fill('');
 await intake.getByRole('button',{name:'Back',exact:true}).click();
 console.log('PASS G14_MANUAL_CLOSE_BACK G15_REQUIRED_FIELDS');
 await intake.locator('input[value=contract_review]').check();await intake.getByRole('button',{name:'Next',exact:true}).click();
 await intake.getByLabel('Source name',{exact:true}).fill('Synthetic contract registration');
 await intake.getByLabel('Or paste labelled contract text',{exact:true}).fill('Project Name: Preview fixture\nProject Code: PREVIEW-UI\nCommencement Date: 2026-12-07');
 await intake.getByRole('button',{name:'Extract fields',exact:true}).click();
 await intake.getByText(/SHA-256 [a-f0-9]{64}/).waitFor();
 assert.equal(await intake.getByLabel('Project name',{exact:true}).inputValue(),'');
 for(const box of await intake.locator('.mono-intake-contract-preview input[type=checkbox]').all())await box.check();
 await intake.getByRole('button',{name:'Apply reviewed fields',exact:true}).click();
 assert.equal(await intake.getByLabel('Project name',{exact:true}).inputValue(),'Preview fixture');assert.equal(await intake.getByLabel('Project code',{exact:true}).inputValue(),'PREVIEW-UI');assert.equal(await intake.getByLabel('Start date',{exact:true}).inputValue(),'2026-12-07');
 await capture(a,'contract-registration-reviewed');await intake.getByRole('button',{name:'Back',exact:true}).click();
 await intake.getByRole('button',{name:'Next',exact:true}).click();
 assert.equal(await intake.getByLabel('Source name',{exact:true}).inputValue(),'Synthetic contract registration');
 assert.ok((await intake.getByLabel('Or paste labelled contract text',{exact:true}).inputValue()).includes('PREVIEW-UI'));
 await intake.getByText(/SHA-256 [a-f0-9]{64}/).waitFor();
 await intake.getByRole('button',{name:'Back',exact:true}).click();
 console.log('PASS G14_CONTRACT_DRAFT retained reviewed text on Back');
 console.log('PASS CONTRACT_REGISTRATION_BROWSER extract and explicit review into existing fields, no automatic create');
 await intake.locator('input[value=template]').check();assert.equal(Math.round((await intake.boundingBox()).width),500);await capture(a,'mono-intake-step1');
 await intake.getByRole('button',{name:'Next',exact:true}).click();await intake.getByText('Step 2 of 2',{exact:true}).waitFor();assert.equal(Math.round((await intake.boundingBox()).width),620);await intake.getByLabel('Project name',{exact:true}).fill('Monograph intake fixture');await intake.getByLabel('Project code',{exact:true}).fill('MONO-INTAKE-UI');await intake.getByLabel('Project template',{exact:true}).selectOption('permitting');assert.ok((await intake.locator('.mono-phase-preview').textContent()).trim());await intake.getByLabel('Project category',{exact:true}).fill('Industrial fixture');await intake.getByLabel('Project color',{exact:true}).selectOption('#2563EB');await intake.getByLabel('Start date',{exact:true}).fill(date);await intake.getByLabel('Billable',{exact:true}).selectOption('true');await capture(a,'mono-intake-step2');await intake.getByRole('button',{name:'Create',exact:true}).click();
 await intake.waitFor({state:'detached'});assert.equal(new URL(a.url()).pathname,'/');
 await a.locator('#app:not(.hidden)').waitFor();const setup=a.locator('.execution-setup-dialog');await setup.waitFor();assert.equal(await setup.getByLabel('Project template',{exact:true}).inputValue(),'permitting');await capture(a,'mono-intake-template-handoff');await setup.getByRole('button',{name:'Cancel',exact:true}).click();await setup.waitFor({state:'detached'});
 await root(a).locator('nav').getByRole('button',{name:'Details',exact:true}).click();await root(a).getByText('Industrial fixture',{exact:true}).waitFor();await root(a).getByText('#2563EB',{exact:true}).waitFor();await root(a).getByRole('button',{name:'Edit registration details',exact:true}).click();const meta=root(a).locator('dialog[open]');await meta.getByLabel('Project color',{exact:true}).fill('#16A34A');await meta.getByLabel('Reason',{exact:true}).fill('Fixture change');await meta.getByRole('button',{name:'Save',exact:true}).click();await meta.waitFor({state:'detached'});await root(a).getByText('#16A34A',{exact:true}).waitFor();await capture(a,'intake-details');console.log('PASS INTAKE_BROWSER actual extended registration, template handoff, profile and metadata edit');
 await area(a,'projects').click();await root(a).locator('[data-portfolio-view=templates]').click();
 await root(a).locator('.mono-template-catalog').waitFor();const choices=root(a).getByLabel('Empty managed project',{exact:true});
 const choice=await choices.locator('option').filter({hasText:'MONO-INTAKE-UI'}).getAttribute('value');await choices.selectOption(choice);
 const permitting=root(a).locator('.mono-template-card').filter({has:a.getByRole('heading',{name:'Permitting',exact:true})});await permitting.getByRole('button',{name:'Use template',exact:true}).click();
 await setup.waitFor();assert.equal(await setup.getByLabel('Project template',{exact:true}).inputValue(),'permitting');await setup.getByRole('button',{name:'Cancel',exact:true}).click();await setup.waitFor({state:'detached'});
 console.log('PASS MONO_TEMPLATE actual catalog, authorized empty project selection and preselected template handoff/cancel');
 // Admin explicitly grants the fixture worker finance-drafter rights to a single project.
 const workerId=await p.evaluate(()=>person.id);await a.goto(base+'/admin?page=taskprojects');
 if(await a.locator('#username').isVisible()){await a.locator('#username').fill(adminActor);await a.locator('#password').fill(adminCredential);await a.locator('#pilot button[type=submit]').click()}
 const access=a.locator('.admin-section').filter({has:a.getByRole('heading',{name:'Management access',exact:true})});await access.waitFor();
 const grantRow=access.locator('.row-actions').filter({hasText:'SETUP-UI / Setup browser fixture'});
 await grantRow.getByRole('button',{name:'Grant finance access',exact:true}).click();await a.locator('#edit-fields [name=user]').selectOption(workerId);await a.locator('#edit-fields [name=cap]').selectOption('drafter');await a.locator('#edit-fields [name=reason]').fill('Synthetic scoped management test');await a.locator('#edit-form button[type=submit]').click();await access.getByText('Finance drafter',{exact:true}).waitFor();
 // Member has an explicit drafter grant, but cannot grant anyone or edit project contacts.
 await p.locator('#nav-projects').click();await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Budget',exact:true}).click();
 const budgetRow=root(p).locator('tr').filter({hasText:'Permit requirements'}).filter({has:p.getByRole('button',{name:'Edit',exact:true})});await budgetRow.getByRole('button',{name:'Edit',exact:true}).click();
 const f=root(p).locator('dialog[open]');await f.getByLabel('Currency (ISO)',{exact:true}).fill('VND');await f.getByLabel('Amount (minor units, net)',{exact:true}).fill('10000000');await f.getByLabel('Billing rate / hour (minor units)',{exact:true}).fill('1000000');await f.getByLabel('Blended cost / hour (minor units)',{exact:true}).fill('400000');await f.getByLabel('Source reference',{exact:true}).fill('Synthetic budget source');await f.getByLabel('Reason',{exact:true}).fill('Fixture budget');await f.getByRole('button',{name:'Save',exact:true}).click();await f.waitFor({state:'detached'});
 await root(p).locator('.mono-management-cards').getByText('10,000,000 VND',{exact:true}).waitFor();await root(p).locator('.mono-management-cards').getByText('2,500,000 VND',{exact:true}).waitFor();
 await capture(p,'mono-budget-profit');
 assert.equal(await root(p).getByRole('heading',{name:'Expenses',exact:true}).count(),0);await root(p).locator('nav').getByRole('button',{name:'Profit estimates',exact:true}).click();await root(p).getByText('2,500,000 VND',{exact:true}).first().waitFor();
 const perf=root(p).locator('.mono-performance');await perf.locator('.mono-performance-svg').waitFor();
 assert.equal(await perf.getAttribute('data-mode'),'fee');await perf.locator('circle[data-series=logged]').first().waitFor();await perf.locator('.mono-performance-numbers').getByText('2,500,000 VND',{exact:true}).first().waitFor();
 await capture(p,'performance-fee');
 const scenarioLegend=perf.locator('button[data-series=scenario]');await scenarioLegend.waitFor();
 assert.match(await scenarioLegend.innerText(),/Illustrative fee plan/);
 assert.equal(await scenarioLegend.isDisabled(),false);
 await perf.locator('circle[data-series=scenario]').last().focus();
 await perf.locator('.mono-performance-detail').getByText(/Illustrative fee plan: 10,000,000 VND/).waitFor();
 await scenarioLegend.click();assert.equal(await perf.locator('path[data-series=scenario]').count(),0);
 await scenarioLegend.click();await perf.locator('circle[data-series=scenario]').last().waitFor();
 await capture(p,'performance-illustrative-fee');
 console.log('PASS PERFORMANCE_SCENARIO_BROWSER distinct illustrative curve, end total, toggle and keyboard detail');

 await perf.getByRole('button',{name:'Hours',exact:true}).click();assert.equal(await perf.getAttribute('data-mode'),'hours');assert.equal(await perf.locator('[data-series=invoiced]').count(),0);
 await perf.locator('.mono-performance-numbers').getByText('2.50 h',{exact:true}).first().waitFor();await perf.locator('circle[data-series=logged]').last().focus();await perf.locator('.mono-performance-detail').getByText(/2.50 h/).waitFor();await capture(p,'performance-hours');
 await perf.getByRole('button',{name:'Approved time',exact:true}).click();assert.equal(await perf.locator('path[data-series=logged]').count(),0);assert.equal(await perf.locator('circle[data-series=logged]').count(),0);
 await perf.getByRole('button',{name:'Approved time',exact:true}).click();await perf.locator('circle[data-series=logged]').first().waitFor();await perf.getByRole('button',{name:'Fee',exact:true}).click();
 assert.equal(await perf.getAttribute('data-mode'),'fee');await perf.locator('.mono-performance-numbers').getByText('2,500,000 VND',{exact:true}).first().waitFor();
 console.log('PASS PERFORMANCE_BROWSER real cumulative fee/hour mode, ledger reconciliation, legend toggle and keyboard detail');
 await capture(p,'mono-project-profit');
 await go(p,'firmAnalytics');await root(p).getByText('10,000,000 VND',{exact:true}).waitFor();await capture(p,'mono-firm-estimates');
 await go(p,'firmUtilization');
 const utilStart=root(p).getByLabel('Start month',{exact:true}),utilMonths=root(p).getByLabel('Months',{exact:true});
 await utilStart.waitFor();
 const currentMonth=date.slice(0,7);
 await utilStart.fill(currentMonth==='2026-12'?'2026-11':currentMonth);
 await utilMonths.selectOption(currentMonth==='2026-12'?'2':'1');
 await root(p).getByRole('button',{name:'Apply period',exact:true}).click();
 await root(p).locator('.mono-util-month-chart svg rect[data-series]').first().waitFor();
 await root(p).locator('.mono-util-kpis [data-metric=util] strong').waitFor();
 await capture(p,'mono-utilization-populated');
 await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Budget',exact:true}).click();
 await root(p).locator('nav').getByRole('button',{name:'Financials',exact:true}).click();
 const expenseSection=root(p).locator('section').filter({has:p.getByRole('heading',{name:'Expenses',exact:true})}).last();
 await expenseSection.getByRole('button',{name:'Add',exact:true}).click();await f.getByLabel('Date',{exact:true}).fill(date);await f.getByLabel('Category',{exact:true}).fill('Printing');await f.getByLabel('Description',{exact:true}).fill('Synthetic browser expense');await f.getByLabel('Amount (minor units, net)',{exact:true}).fill('200000');await f.getByLabel('Currency (ISO)',{exact:true}).fill('VND');await f.getByLabel('Evidence SHA-256',{exact:true}).fill('a'.repeat(64));await f.getByLabel('Evidence locator',{exact:true}).fill('Fixture receipt');await f.getByLabel('Reason',{exact:true}).fill('Fixture expense');await f.getByRole('button',{name:'Save',exact:true}).click();await f.waitFor({state:'detached'});await root(p).getByText('Synthetic browser expense',{exact:true}).waitFor();
 const [download]=await Promise.all([p.waitForEvent('download'),root(p).getByRole('button',{name:'Download review CSV',exact:true}).click()]);assert.match(download.suggestedFilename(),/SETUP-UI.*csv$/);
 await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap').waitFor();await root(p).getByRole('button',{name:'Fit schedule',exact:true}).click();await root(p).locator('.mono-gantt-money').first().waitFor();await capture(p,'mono-money-gantt');
 await p.locator('#nav-projects').click();await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Clients & consultants',exact:true}).click();await root(p).getByText('Project-scoped contact directory; no external invitations.',{exact:true}).waitFor();assert.equal(await root(p).getByRole('button',{name:'Add',exact:true}).count(),0);
 // The new fee-plan screen preserves the already recorded phase budget.
 await root(p).locator('nav').getByRole('button',{name:'Budget',exact:true}).click();
 await root(p).getByRole('button',{name:'Edit project fee plan',exact:true}).click();
 const md=page=>root(page).locator('.mono-master-dialog[open]');
 await md(p).getByLabel('Fee type',{exact:true}).selectOption('hybrid');
 await md(p).getByLabel('Currency (ISO)',{exact:true}).fill('VND');
 await md(p).getByLabel('Firm services (minor units, net)',{exact:true}).fill('20000000');
 await md(p).getByLabel('Consultant fees (minor units, net)',{exact:true}).fill('3000000');
 await md(p).getByLabel('Direct expenses (minor units, net)',{exact:true}).fill('1000000');
 await md(p).getByLabel('Source reference',{exact:true}).fill('Synthetic fee schedule');
 await md(p).getByLabel('Reason',{exact:true}).fill('Reviewed fixture plan');
 await md(p).getByRole('button',{name:'Save',exact:true}).click();await md(p).waitFor({state:'detached'});
 await root(p).locator('.mono-fee-plan-cards').getByText('24,000,000 VND',{exact:true}).waitFor();
 // Source-observed inline phase editing, with cancellation and authoritative
 // server-side rejection of an excessive allocation.
 const editPhase=root(p).getByRole('button',{name:'Edit phase fee',exact:true}),inline=root(p).locator('.mono-phase-inline-form');
 await editPhase.click();await inline.waitFor();assert.equal(await md(p).count(),0);
 await inline.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('123');
 await inline.getByRole('button',{name:'Cancel',exact:true}).click();await inline.waitFor({state:'detached'});
 await editPhase.click();await inline.waitFor();assert.notEqual(await inline.getByLabel('Phase budget (minor units, net)',{exact:true}).inputValue(),'123');
 await inline.getByLabel('Phase type',{exact:true}).fill('Permitting');
 await inline.getByRole('radio',{name:'Hourly fee',exact:true}).check();
 await inline.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('20000001');
 await inline.getByLabel('Reason',{exact:true}).fill('Fixture allocation');
 await inline.getByRole('button',{name:'Save',exact:true}).click();await inline.getByRole('alert').getByText(/Unable to save/).waitFor();
 await inline.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('12000000');
 await inline.locator('.mono-phase-percent').getByText('60.0%',{exact:true}).waitFor();
 assert.ok(await root(p).locator('.mono-fee-tabs').getByRole('button',{name:'Consultant fees',exact:true}).isDisabled());
 await capture(p,'budget-phase-inline-hourly');
 await inline.getByRole('button',{name:'Save',exact:true}).click();await inline.waitFor({state:'detached'});
 console.log('PASS INLINE_PHASE cancel, hourly selection, live allocation percent, over-allocation rejection and saved canonical budget');
 await root(p).locator('.mono-fee-plan-cards').getByText('8,000,000 VND',{exact:true}).waitFor();
 await root(p).locator('.mono-budget-phase').getByText('60.0%',{exact:true}).waitFor();await root(p).locator('.mono-fee-tabs').getByRole('button',{name:'Consultant fees',exact:true}).click();await root(p).locator('.mono-fee-plan-cards').getByText('3,000,000 VND',{exact:true}).waitFor();await root(p).locator('.mono-fee-tabs').getByRole('button',{name:'Direct expense allowance',exact:true}).click();await root(p).locator('.mono-fee-plan-cards').getByText('1,000,000 VND',{exact:true}).waitFor();await root(p).locator('.mono-fee-tabs').getByRole('button',{name:'Firm services',exact:true}).click();await capture(p,'master-fee-plan');
 {
  const budgetTab=name=>root(p).locator('.mono-fee-tabs').getByRole('button',{name,exact:true}).click();
  await budgetTab('Direct expense allowance');
  await root(p).getByRole('button',{name:'Edit allocations',exact:true}).click();
  const line=i=>md(p).locator('.mono-allocation-row').nth(i);
  await line(0).getByLabel('Phase',{exact:true}).selectOption({label:'Permit requirements'});
  await line(0).getByLabel('Item',{exact:true}).fill('Permit prints');
  await line(0).getByLabel('Base (minor units)',{exact:true}).fill('500000');
  await line(0).getByLabel('Markup (%)',{exact:true}).fill('12.5');
  await md(p).getByRole('button',{name:'Add line',exact:true}).click();
  await line(1).getByLabel('Item',{exact:true}).fill('Project courier');
  await line(1).getByLabel('Base (minor units)',{exact:true}).fill('250000');
  await md(p).getByLabel('Reason',{exact:true}).fill('Synthetic direct budget');
  await md(p).getByText('Allocated 812,500 VND · Unallocated 187,500 VND',{exact:true}).waitFor();
  await capture(p,'budget-direct-edit');
  await md(p).getByRole('button',{name:'Save',exact:true}).click();await md(p).waitFor({state:'detached'});
  await budgetTab('Direct expense allowance');
  await root(p).getByText('Unallocated 187,500 VND',{exact:true}).waitFor();
  await root(p).getByText('Permit prints',{exact:true}).waitFor();
  await root(p).getByText('Project courier',{exact:true}).waitFor();
  await capture(p,'budget-direct-saved');await budgetTab('Firm services');
  console.log('PASS G05_G07_BROWSER authenticated phase and project direct expense rows, markup, canonical DB readback, unallocated amount');
 }

 // Expand the source-observed assigned team area, then save a real fee
 // breakdown against the same canonical budget and declared rate.
 const phaseCard=root(p).getByRole('article',{name:'Permit requirements',exact:true});
 const phaseIndex=root(p).locator('.mono-budget-phase-index').getByRole('button',{name:'Permit requirements',exact:true});await phaseIndex.click();assert.equal(await phaseIndex.getAttribute('aria-current'),'true');assert.equal(await phaseCard.evaluate(e=>document.activeElement===e),true);
 const sched=phaseCard.getByRole('button',{name:'Edit phase schedule',exact:true});
 if(await sched.count()){
  await sched.click();const schedule=root(p).locator('dialog[open]');await schedule.getByLabel('Name',{exact:true}).waitFor();const original=await schedule.getByLabel('Name',{exact:true}).inputValue();
  await schedule.getByLabel('Name',{exact:true}).fill(original+' revised');await schedule.getByLabel('Reason',{exact:true}).fill('Synthetic schedule revision');await schedule.getByRole('button',{name:'Save',exact:true}).click();await schedule.waitFor({state:'detached'});
  const revised=root(p).getByRole('article',{name:original+' revised',exact:true});await revised.getByRole('button',{name:'Edit phase schedule',exact:true}).click();await schedule.getByLabel('Name',{exact:true}).fill(original);await schedule.getByLabel('Reason',{exact:true}).fill('Restore synthetic fixture label');await schedule.getByRole('button',{name:'Save',exact:true}).click();await schedule.waitFor({state:'detached'});await phaseCard.getByRole('button',{name:'Edit phase schedule',exact:true}).waitFor();console.log('PASS BUDGET_SCHEDULE_BROWSER canonical manager schedule revision and restoration')
 }else console.log('PASS BUDGET_SCHEDULE_MEMBER no direct schedule control for finance-only member');
 await phaseCard.getByRole('button',{name:'Show assigned team',exact:true}).click();
 const team=phaseCard.locator('.mono-assigned-team');await team.getByRole('button',{name:'Edit team allocation',exact:true}).click();
 await team.getByLabel('Assign team member',{exact:true}).selectOption({label:'Fixture worker'});
 await team.getByLabel('Input basis / Fixture worker',{exact:true}).selectOption('basis_points');
 const amount=team.getByLabel('Hours / Percent / Fixture worker',{exact:true});await amount.fill('101');
 assert.ok(await team.getByRole('button',{name:'Save team allocation',exact:true}).isDisabled());
 await amount.fill('20');await team.getByLabel('Reason',{exact:true}).fill('Synthetic phase team allocation');
 await team.getByText('2,400,000 VND',{exact:true}).waitFor();await team.getByText('4.00 h',{exact:true}).waitFor();await capture(p,'budget-team-plan-edit');
 await team.getByRole('button',{name:'Save team allocation',exact:true}).click();await team.getByRole('row').filter({hasText:'Fixture worker'}).getByText('2,400,000 VND',{exact:true}).waitFor();
 await team.getByRole('row').filter({hasText:'Fixture worker'}).getByText('4.00',{exact:true}).waitFor();
 await team.getByRole('button',{name:'Edit team allocation',exact:true}).click();await amount.fill('30');await team.getByRole('button',{name:'Cancel',exact:true}).click();
 await team.getByRole('row').filter({hasText:'Fixture worker'}).getByText('2,400,000 VND',{exact:true}).waitFor();
 await capture(p,'budget-team-plan-saved');
 console.log('PASS MASTER_TEAM_BROWSER expanded team, actual declared rate, percent-hours conversion, excessive input, persistence and cancel');
 assert.equal(typeof createTeamCopyDestination,'function');await createTeamCopyDestination();
 await root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();
 const destination=root(p).getByRole('article',{name:'Team copy destination',exact:true});
 await destination.getByRole('button',{name:'Edit phase fee',exact:true}).click();
 const destEditor=destination.locator('.mono-phase-inline-form');
 await destEditor.getByLabel('Phase type',{exact:true}).fill('Copy fixture');
 await destEditor.getByLabel('Linked phase',{exact:true}).selectOption({label:'Permit requirements'});
 await destEditor.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('6000000');
 await destEditor.getByLabel('Reason',{exact:true}).fill('Destination phase fee');
 await destEditor.getByRole('button',{name:'Save',exact:true}).click();await destEditor.waitFor({state:'detached'});
 await destination.getByText('6,000,000 VND',{exact:true}).waitFor();
 await destination.getByText(/Linked phase: Permit requirements/).waitFor();
 const sourceToggle=phaseCard.locator('.mono-team-toggle');
 assert.match(await sourceToggle.textContent(),/\(1\)$/);
 assert.match(await destination.locator('.mono-team-toggle').textContent(),/\(0\)$/);
 console.log('PASS G08_COLLAPSED actual saved team counts before opening');
 const reopenCopy=async()=>{
  await phaseCard.getByRole('button',{name:'Show assigned team',exact:true}).click();
  await phaseCard.getByRole('button',{name:'Copy team allocation to phase',exact:true}).click();
  const copy=root(p).locator('.mono-team-copy-dialog[open]');
  await copy.getByLabel('Destination phase',{exact:true}).selectOption({label:'Team copy destination'});
  await copy.getByLabel('Copy basis',{exact:true}).selectOption('basis_points');
  await copy.getByRole('button',{name:'Preview copy',exact:true}).click();
  await copy.getByRole('row').filter({hasText:'Fixture worker'}).getByText('1,200,000 VND',{exact:true}).waitFor();
  await copy.getByRole('row').filter({hasText:'Fixture worker'}).getByText('2.00',{exact:true}).waitFor();return copy
 };
 let copy=await reopenCopy();await capture(p,'budget-team-copy-preview');await copy.getByRole('button',{name:'Cancel',exact:true}).click();await copy.waitFor({state:'detached'});
 await destination.getByRole('button',{name:'Show assigned team',exact:true}).click();await destination.getByText('No team allocation',{exact:true}).waitFor();
 await destination.getByRole('button',{name:'Hide assigned team',exact:true}).click();
 await phaseCard.getByRole('button',{name:'Hide assigned team',exact:true}).click();
 copy=await reopenCopy();await copy.getByLabel('Reason',{exact:true}).fill('Reviewed team copy fixture');await copy.getByRole('button',{name:'Save copied allocation',exact:true}).click();await copy.waitFor({state:'detached'});
 await destination.getByRole('button',{name:'Show assigned team',exact:true}).click();
 await destination.getByRole('row').filter({hasText:'Fixture worker'}).getByText('1,200,000 VND',{exact:true}).waitFor();
 await capture(p,'budget-team-copy-saved');
 console.log('PASS MASTER_TEAM_COPY_BROWSER actual copy preview, cancel without mutation, percentage recalculation and saved destination');
 await root(p).locator('nav').getByRole('button',{name:'Profit estimates',exact:true}).click();
 const plannedPerf=root(p).locator('.mono-performance');await plannedPerf.getByRole('button',{name:'Hours',exact:true}).click();
 const planLegend=plannedPerf.locator('button[data-series=plan]');await planLegend.waitFor();assert.equal(await planLegend.isDisabled(),false);
 await plannedPerf.locator('circle[data-series=plan]').last().focus();await plannedPerf.locator('.mono-performance-detail').getByText(/Illustrative planned hours: 6.00 h/).waitFor();
 await planLegend.click();assert.equal(await plannedPerf.locator('path[data-series=plan]').count(),0);await planLegend.click();
 const nonbill=plannedPerf.getByRole('checkbox',{name:'Exclude non-billable projects',exact:true});await nonbill.check();assert.equal(await plannedPerf.getAttribute('data-exclude-nonbillable'),'true');await plannedPerf.getByText(/Project billing classification unknown; records remain visible/).waitFor();assert.ok(await plannedPerf.locator('circle[data-series=plan]').count()>0);await nonbill.uncheck();
 await capture(p,'performance-planned-team-hours');console.log('PASS PERFORMANCE_TEAM_PLAN_BROWSER saved six hour plan, legend, keyboard detail, and unknown classification retained');


 // Revoke the same grant; subsequent financial read must fail closed.
 const grant=access.locator('tr').filter({hasText:'SETUP-UI'}).filter({has:a.getByRole('button',{name:'Revoke access',exact:true})});await grant.getByRole('button',{name:'Revoke access',exact:true}).click();await a.locator('#edit-fields [name=reason]').fill('Synthetic revoke');await a.locator('#edit-form button[type=submit]').click();await grant.waitFor({state:'detached'});
 await root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();await root(p).getByText('Project-specific financial grant required.',{exact:true}).waitFor();assert.equal(await root(p).locator('.mono-management-cards').count(),0);
 await go(p,'firmAnalytics');await root(p).getByText('No accessible records',{exact:true}).waitFor();assert.equal(await root(p).getByText('10,000,000 VND',{exact:true}).count(),0);
 // Organization master: register one company in both roles, add contact, link and revoke membership visibility.
 await a.goto(base);if(await a.locator('#login-user').isVisible()){await a.locator('#login-user').fill(adminActor);await a.locator('#login-password').fill(adminCredential);await a.locator('#pilot-login button[type=submit]').click()}await a.locator('#app:not(.hidden)').waitFor();
 await a.locator('#nav-projects').click();await go(a,'portfolio');await root(a).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await go(a,'reservations');
 await root(a).locator('.mono-staff-project-card').filter({hasText:'SETUP-UI'}).click();

 const planSummary=root(a).locator('.mono-staff-plan-label').filter({has:a.getByRole('button',{name:/phase Permit requirements/})});
 await planSummary.getByText('Team plan 4:00',{exact:true}).waitFor();
 await planSummary.getByText('Scheduled (all dates) 3:00',{exact:true}).waitFor();
 await planSummary.getByText('Remaining 1:00',{exact:true}).waitFor();
 assert.equal(await root(a).getByText('600,000 VND',{exact:true}).count(),0);
 await capture(a,'staffing-team-plan-comparison');
 console.log('PASS STAFFING_TEAM_BROWSER manager sees planned and scheduled minutes without financial rates');
 await go(a,'firmClients');
 await root(a).getByRole('button',{name:'Add organization party',exact:true}).click();
 await md(a).getByLabel('Code',{exact:true}).fill('MASTER-UI-001');await md(a).getByLabel('Display name',{exact:true}).fill('Synthetic organization');await md(a).getByLabel('Consultant',{exact:true}).check();await md(a).getByLabel('Reason',{exact:true}).fill('Fixture company');
 await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});
 const company=root(a).locator('.mono-master-party').filter({hasText:'MASTER-UI-001'});await company.waitFor();await company.getByRole('button',{name:'Add contact',exact:true}).click();await md(a).getByLabel('Display name',{exact:true}).fill('Synthetic contact');await md(a).getByLabel('Email',{exact:true}).fill('fixture@example.invalid');await md(a).getByLabel('Reason',{exact:true}).fill('Fixture contact');await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});await company.getByText('Synthetic contact',{exact:true}).waitFor();await capture(a,'master-contacts');
 await go(a,'firmConsultants');await company.waitFor();await go(a,'portfolio');await root(a).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(a).locator('nav').getByRole('button',{name:'Clients & consultants',exact:true}).click();
 await root(a).getByRole('button',{name:'Link organization party',exact:true}).click();
 await md(a).getByLabel('Organization party',{exact:true}).selectOption({label:'MASTER-UI-001 / Synthetic organization'});
 await md(a).getByLabel('Contact',{exact:true}).selectOption({label:'Synthetic contact'});await md(a).getByLabel('Reason',{exact:true}).fill('Fixture link');await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});
 await root(a).getByText('fixture@example.invalid',{exact:true}).waitFor();
 await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Clients & consultants',exact:true}).click();await root(p).getByText('fixture@example.invalid',{exact:true}).waitFor();assert.equal(await root(p).getByRole('button',{name:'Link organization party',exact:true}).count(),0);
 await root(a).getByRole('button',{name:'Edit linked party',exact:true}).click();await md(a).getByLabel('Status',{exact:true}).selectOption('false');await md(a).getByLabel('Reason',{exact:true}).fill('Fixture unlink');await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});
 await root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();await root(p).getByText('Only actively linked organization contacts are visible to project members.',{exact:true}).waitFor();assert.equal(await root(p).getByText('fixture@example.invalid',{exact:true}).count(),0);
 // Rates and employee role assignment use the same enabled employee IDs.
 await go(a,'firmRoles');await root(a).getByRole('button',{name:'Add role',exact:true}).click();await md(a).getByLabel('Code',{exact:true}).fill('MASTER-ARCH');await md(a).getByLabel('Display name',{exact:true}).fill('Fixture Architect');await md(a).getByLabel('Reason',{exact:true}).fill('Fixture role');await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});
 const roleRow=root(a).getByRole('row').filter({hasText:'MASTER-ARCH'});await roleRow.getByRole('button',{name:'Add effective rate',exact:true}).click();await md(a).getByLabel('Currency (ISO)',{exact:true}).fill('VND');await md(a).getByLabel('Billing rate / hour (minor units)',{exact:true}).fill('600000');await md(a).getByLabel('Reason',{exact:true}).fill('Fixture rate');await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});await roleRow.getByText('600,000 VND',{exact:true}).waitFor();
 const personRow=root(a).getByRole('row').filter({hasText:'Fixture worker'}).filter({has:a.getByRole('button',{name:'Assign role',exact:true})});await personRow.getByRole('button',{name:'Assign role',exact:true}).click();await md(a).getByLabel('Role',{exact:true}).selectOption({label:'Fixture Architect'});await md(a).getByLabel('Reason',{exact:true}).fill('Fixture assignment');await md(a).getByRole('button',{name:'Save',exact:true}).click();await md(a).waitFor({state:'detached'});await personRow.getByText('Fixture Architect',{exact:true}).waitFor();await capture(a,'master-rates');
 await area(p,'staff').click();assert.equal(await nav(p,'firmRoles').count(),0);
 console.log('PASS MASTER_BROWSER authenticated fee split, rejected over-allocation, phase allocation, canonical contact create/link/revoke, rate and staff role assignment');
 console.log('PASS MG_BROWSER authenticated admin grant and revoke, actual budget and approved-hour valuation, expense, CSV, Money Gantt and denied unauthorized finance');
 await (await import('./registration-handoff-browser.mjs')).checkRegistrationHandoff(a,capture);
 console.log('PASS MONOGRAPH_MG_B01 two-step project intake, canonical registration and authorized template handoff');
 console.log('PASS MONOGRAPH_MG_A01_D01_D02 project gantt/search/scale, phase-first allocation, prefilled weekly timesheet, manual phase selection, decimal entry, weekly submit and DOUL review');
}
