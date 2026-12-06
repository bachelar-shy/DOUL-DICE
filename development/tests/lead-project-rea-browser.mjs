import assert from 'node:assert/strict';
export async function checkReaWorkflowsBrowser({memberPage:p,adminPage:a,base,adminActor,adminCredential}){
 const root=page=>page.locator('#phase2-workspace.dice-execution');
 const nav=(page,k)=>root(page).locator('[data-rea-view='+k+']');
 const area=(page,k)=>root(page).locator('[data-mono-area='+k+']');
 const go=async(page,k)=>{const a={portfolio:'projects',timesheet:'time',review:'time',reservations:'staff',firmHome:'home',firmDeliverables:'projects',staffPeople:'staff',firmMoney:'money',firmAnalytics:'analytics',firmClients:'contacts',firmConsultants:'contacts',firmRoles:'staff'}[k];if(!await nav(page,k).isVisible())await area(page,a).click();await nav(page,k).click()};
 const dialog=page=>root(page).locator('.rea-record-dialog');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const week=new Date(date+'T00:00:00Z');week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+6)%7));const nextWeek=new Date(week);nextWeek.setUTCDate(week.getUTCDate()+7);const target=nextWeek.toISOString().slice(0,10);
 const capture=async(page,name)=>{if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/'+name+'.png'})};
 await go(p,'portfolio');const portfolio=root(p).locator('.mono-gantt-wrap');await portfolio.waitFor();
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
 await go(a,'portfolio');await root(a).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await go(a,'reservations');
 await root(a).getByRole('button',{name:'Expand phase Permit requirements',exact:true}).click();
 const reservation=root(a).getByRole('button',{name:'Fixture worker Permit requirements '+target+' Reserve hours',exact:true});await reservation.waitFor();assert.match(await reservation.innerText(),/Unknown/);
 await reservation.click();await dialog(a).getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('3');await capture(a,'mono-staffing-entry');await dialog(a).getByRole('button',{name:'Reserve hours',exact:true}).click();await dialog(a).waitFor({state:'detached'});await reservation.waitFor();assert.match(await reservation.innerText(),/3:00/);await capture(a,'mono-staffing');
 // Allocation prepopulates the correct project and phase without creating actual work.
 await go(p,'timesheet');await root(p).locator('.mono-timesheet-bar').getByRole('button',{name:'Next',exact:true}).click();
 const cell=root(p).getByRole('button',{name:'SETUP-UI Permit requirements '+target+' Add hours',exact:true});await cell.waitFor();assert.equal(await cell.innerText(),'+');
 const row=cell.locator('xpath=ancestor::tr');assert.match(await row.innerText(),/3:00/);await capture(p,'mono-timesheet-prefilled');
 // Manual search can add another eligible project/phase on the current week.
 await root(p).locator('.mono-timesheet-bar').getByRole('button',{name:'Previous',exact:true}).click();
 const picker=root(p).getByLabel('Search for project and add phase',{exact:true});await picker.waitFor();await picker.locator('option').filter({hasText:'SETUP-UI / Setup browser fixture / Permit requirements'}).waitFor({state:'attached'});
 const option=await picker.locator('option').filter({hasText:'SETUP-UI / Setup browser fixture / Permit requirements'}).getAttribute('value');await picker.selectOption(option);
 const todayCell=root(p).getByRole('button',{name:'SETUP-UI Permit requirements '+date+' Add hours',exact:true});await todayCell.click();
 await dialog(p).getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('2.5');await dialog(p).getByLabel('Description (optional)',{exact:true}).fill('Monograph workflow browser fixture');await capture(p,'mono-time-entry');await dialog(p).getByRole('button',{name:'Save draft',exact:true}).click();await dialog(p).waitFor({state:'detached'});await todayCell.waitFor();assert.equal(await todayCell.innerText(),'2:30');assert.equal(await todayCell.getAttribute('data-state'),'draft');await capture(p,'mono-timesheet');
 // DICE private draft authority retained. The Monograph weekly submit action is implemented as explicit per-record submission.
 await go(a,'review');await root(a).getByText('No reviewable records',{exact:true}).or(root(a).locator('.rea-review')).first().waitFor();assert.equal(await root(a).getByText('Monograph workflow browser fixture',{exact:true}).count(),0);
 await root(p).getByRole('button',{name:'Submit week',exact:true}).click();await dialog(p).getByRole('button',{name:'Submit week',exact:true}).click();await dialog(p).waitFor({state:'detached'});await todayCell.waitFor();assert.equal(await todayCell.getAttribute('data-state'),'submitted');await root(p).getByText('Week submission / Succeeded 1 / Failed 0',{exact:true}).waitFor();
 await root(a).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();const reviewRow=root(a).locator('.rea-review tr').filter({hasText:'Monograph workflow browser fixture'});await reviewRow.waitFor();await reviewRow.getByRole('checkbox').check();await capture(a,'mono-review');
 await root(a).getByRole('button',{name:'Approve selected hours',exact:true}).click();await dialog(a).getByLabel('Review reason',{exact:true}).fill('Reviewed fixture hours');await dialog(a).getByRole('button',{name:'Confirm',exact:true}).click();await dialog(a).waitFor({state:'detached'});await root(a).getByText(/Review results.*Succeeded 1.*Failed 0/).waitFor();
 await root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();await todayCell.waitFor();assert.equal(await todayCell.getAttribute('data-state'),'approved');
 await p.setViewportSize({width:1000,height:760});assert.equal(await root(p).evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await p.setViewportSize({width:1500,height:900});
 // Two-step administrator creation and scoped handoff into the normal project workspace.
 await a.goto(base+'/admin?page=taskprojects');
 if(await a.locator('#username').isVisible()){await a.locator('#username').fill(adminActor);await a.locator('#password').fill(adminCredential);await a.locator('#pilot button[type=submit]').click()}
 await a.getByRole('button',{name:'Create project',exact:true}).click();
 const intake=a.locator('#edit');await intake.getByText('Step 1 of 2',{exact:true}).waitFor();await intake.locator('input[value=template]').check();await capture(a,'mono-intake-step1');
 await intake.getByRole('button',{name:'Next',exact:true}).click();await intake.getByText('Step 2 of 2',{exact:true}).waitFor();await intake.getByLabel('Project name',{exact:true}).fill('Monograph intake fixture');await intake.getByLabel('Project code',{exact:true}).fill('MONO-INTAKE-UI');await capture(a,'mono-intake-step2');await intake.getByRole('button',{name:'Create',exact:true}).click();
 const handoff=a.getByRole('link',{name:'Open created project',exact:true});await handoff.waitFor();assert.match(await handoff.getAttribute('href'),/dice_project=[a-f0-9-]+&project_start=template$/);await handoff.click();
 await a.locator('#app:not(.hidden)').waitFor();const setup=a.locator('.execution-setup-dialog');await setup.waitFor();await capture(a,'mono-intake-template-handoff');await setup.getByRole('button',{name:'Cancel',exact:true}).click();await setup.waitFor({state:'detached'});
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
 await p.locator('#nav-projects').click();await root(p).locator('.execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Budget',exact:true}).click();
 const budgetRow=root(p).locator('tr').filter({hasText:'Permit requirements'}).filter({has:p.getByRole('button',{name:'Edit',exact:true})});await budgetRow.getByRole('button',{name:'Edit',exact:true}).click();
 const f=root(p).locator('dialog[open]');await f.getByLabel('Currency (ISO)',{exact:true}).fill('VND');await f.getByLabel('Amount (minor units, net)',{exact:true}).fill('10000000');await f.getByLabel('Billing rate / hour (minor units)',{exact:true}).fill('1000000');await f.getByLabel('Blended cost / hour (minor units)',{exact:true}).fill('400000');await f.getByLabel('Source reference',{exact:true}).fill('Synthetic budget source');await f.getByLabel('Reason',{exact:true}).fill('Fixture budget');await f.getByRole('button',{name:'Save',exact:true}).click();await f.waitFor({state:'detached'});
 await root(p).locator('.mono-management-cards').getByText('10,000,000 VND',{exact:true}).waitFor();await root(p).locator('.mono-management-cards').getByText('2,500,000 VND',{exact:true}).waitFor();
 await capture(p,'mono-budget-profit');
 assert.equal(await root(p).getByRole('heading',{name:'Expenses',exact:true}).count(),0);await root(p).locator('nav').getByRole('button',{name:'Profit estimates',exact:true}).click();await root(p).getByText('2,500,000 VND',{exact:true}).first().waitFor();await capture(p,'mono-project-profit');
 await go(p,'firmAnalytics');await root(p).getByText('10,000,000 VND',{exact:true}).waitFor();await capture(p,'mono-firm-estimates');
 await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap .execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Budget',exact:true}).click();
 await root(p).locator('nav').getByRole('button',{name:'Financials',exact:true}).click();
 const expenseSection=root(p).locator('section').filter({has:p.getByRole('heading',{name:'Expenses',exact:true})}).last();
 await expenseSection.getByRole('button',{name:'Add',exact:true}).click();await f.getByLabel('Date',{exact:true}).fill(date);await f.getByLabel('Category',{exact:true}).fill('Printing');await f.getByLabel('Description',{exact:true}).fill('Synthetic browser expense');await f.getByLabel('Amount (minor units, net)',{exact:true}).fill('200000');await f.getByLabel('Currency (ISO)',{exact:true}).fill('VND');await f.getByLabel('Evidence SHA-256',{exact:true}).fill('a'.repeat(64));await f.getByLabel('Evidence locator',{exact:true}).fill('Fixture receipt');await f.getByLabel('Reason',{exact:true}).fill('Fixture expense');await f.getByRole('button',{name:'Save',exact:true}).click();await f.waitFor({state:'detached'});await root(p).getByText('Synthetic browser expense',{exact:true}).waitFor();
 const [download]=await Promise.all([p.waitForEvent('download'),root(p).getByRole('button',{name:'Download review CSV',exact:true}).click()]);assert.match(download.suggestedFilename(),/SETUP-UI.*csv$/);
 await go(p,'portfolio');await root(p).locator('.mono-gantt-wrap').waitFor();await root(p).getByRole('button',{name:'Fit schedule',exact:true}).click();await root(p).locator('.mono-gantt-money').first().waitFor();await capture(p,'mono-money-gantt');
 await p.locator('#nav-projects').click();await root(p).locator('.execution-project-row').filter({hasText:'SETUP-UI'}).click();await root(p).locator('nav').getByRole('button',{name:'Clients & consultants',exact:true}).click();await root(p).getByText('Project-scoped contact directory; no external invitations.',{exact:true}).waitFor();assert.equal(await root(p).getByRole('button',{name:'Add',exact:true}).count(),0);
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
 await root(p).getByRole('button',{name:'Edit phase fee',exact:true}).click();
 await md(p).getByLabel('Phase type',{exact:true}).fill('Permitting');
 await md(p).getByLabel('Fee type',{exact:true}).selectOption('hourly');
 await md(p).getByLabel('Phase budget (minor units, net)',{exact:true}).fill('20000001');
 await md(p).getByLabel('Reason',{exact:true}).fill('Fixture allocation');
 await md(p).getByRole('button',{name:'Save',exact:true}).click();await md(p).getByRole('alert').getByText(/Unable to save/).waitFor();
 await md(p).getByLabel('Phase budget (minor units, net)',{exact:true}).fill('12000000');
 await md(p).getByRole('button',{name:'Save',exact:true}).click();await md(p).waitFor({state:'detached'});
 await root(p).locator('.mono-fee-plan-cards').getByText('8,000,000 VND',{exact:true}).waitFor();
 await root(p).getByText('60.0%',{exact:true}).waitFor();await capture(p,'master-fee-plan');
 // Revoke the same grant; subsequent financial read must fail closed.
 const grant=access.locator('tr').filter({hasText:'SETUP-UI'}).filter({has:a.getByRole('button',{name:'Revoke access',exact:true})});await grant.getByRole('button',{name:'Revoke access',exact:true}).click();await a.locator('#edit-fields [name=reason]').fill('Synthetic revoke');await a.locator('#edit-form button[type=submit]').click();await grant.waitFor({state:'detached'});
 await root(p).locator('header').getByRole('button',{name:'Refresh',exact:true}).click();await root(p).getByText('Project-specific financial grant required.',{exact:true}).waitFor();assert.equal(await root(p).locator('.mono-management-cards').count(),0);
 await go(p,'firmAnalytics');await root(p).getByText('No accessible records',{exact:true}).waitFor();assert.equal(await root(p).getByText('10,000,000 VND',{exact:true}).count(),0);
 // Organization master: register one company in both roles, add contact, link and revoke membership visibility.
 await a.goto(base);if(await a.locator('#login-user').isVisible()){await a.locator('#login-user').fill(adminActor);await a.locator('#login-password').fill(adminCredential);await a.locator('#pilot-login button[type=submit]').click()}await a.locator('#app:not(.hidden)').waitFor();
 await a.locator('#nav-projects').click();await go(a,'firmClients');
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
 console.log('PASS MONOGRAPH_MG_B01 two-step project intake, canonical registration and authorized template handoff');
 console.log('PASS MONOGRAPH_MG_A01_D01_D02 project gantt/search/scale, phase-first allocation, prefilled weekly timesheet, manual phase selection, decimal entry, weekly submit and DOUL review');
}
