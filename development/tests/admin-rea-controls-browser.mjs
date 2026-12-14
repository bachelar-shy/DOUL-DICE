import assert from 'node:assert/strict';

const draftEmployeeId = 'qa-controls-cancel';
const draftImportId = 'qa-controls-csv';
const fixturePassword = 'synthetic-fixture-only-03';
const namedButton = (scope,name) => scope.getByRole('button',{name,exact:true});
const rosterIds = page => page.locator('.employee-table tbody .employee-detail-link').evaluateAll(rows => rows.map(row => row.dataset.employeeId));

async function focused(control, description){
 assert.ok(await control.evaluate(el => el === document.activeElement),description);
}

async function checkRoster(page, people){
 const order = people.toSorted((a,b) => Buffer.compare(Buffer.from(a.name),Buffer.from(b.name)) || Buffer.compare(Buffer.from(a.id),Buffer.from(b.id)));
 const table = page.locator('.employee-table');
 const ids = order.map(p => p.id);
 assert.ok(ids.includes('qa-one') && ids.includes('qa-two'));
 assert.deepEqual(await rosterIds(page),ids,'roster follows fixture name and account ID order');
 const headers = table.getByRole('columnheader');
 const columns = ['Employee','Department','Job title','Role','Account status','Sign-in status','Actions'];
 assert.deepEqual(await headers.allTextContents(),columns);
 assert.equal(await headers.locator('[aria-sort],button,a,[tabindex="0"]').count(),0);
 assert.equal(await table.locator('th[aria-sort]').count(),0);
 await table.getByRole('columnheader',{name:'Job title',exact:true}).click();
 assert.deepEqual(await rosterIds(page),ids,'plain column header does not reorder employees');

 const status = page.getByRole('combobox',{name:'Account status',exact:true});
 const active = order.filter(p => p.status === 'active').map(p => p.id);
 assert.ok(active.length > 0 && active.length < ids.length,'fixture contains active and non-active employees');
 await status.selectOption('active');
 assert.deepEqual(await rosterIds(page),active);
 await status.evaluate(el => {
  el.dataset.controlEvents = '0';
  for(const type of ['input','change'])el.addEventListener(type,() => {el.dataset.controlEvents = String(Number(el.dataset.controlEvents) + 1)});
 });
 await status.focus();
 await page.keyboard.press('Space');
 await page.keyboard.press('Escape');
 await focused(status,'filter keeps focus after native select activation and Escape');
 assert.equal(await status.inputValue(),'active');
 assert.equal(await status.getAttribute('data-control-events'),'0');
 assert.deepEqual(await rosterIds(page),active,'Escape retains the selected status and row order');

 const headCheck = table.getByRole('checkbox',{name:'Select visible employees',exact:true});
 await headCheck.check();
 const selection = page.locator('.batch-selection');
 assert.equal(await selection.getByRole('status').textContent(),`Selected ${active.length} employees`);
 const count = page.locator('.employee-count').getByRole('status');
 const countNode = await count.elementHandle();
 const search = page.getByRole('searchbox',{name:'Search employees',exact:true});
 await search.fill('qa synthetic no results 03');
 const empty = page.locator('.employee-results');
 await empty.getByRole('heading',{name:'No matching employees',exact:true}).waitFor();
 await empty.getByText('Try a different search or clear the filters.',{exact:true}).waitFor();
 assert.equal(await count.textContent(),`0 of ${ids.length} employees`);
 assert.ok(await countNode.evaluate(el => el.isConnected),'the status node is present before and after filtering');
 await countNode.dispose();
 await focused(search,'unmatched input keeps search focus');
 assert.equal(await table.count(),0);
 assert.equal(await selection.getByRole('status').textContent(),'Selected 0 employees');
 assert.ok(await namedButton(selection,'Change department').isDisabled());
 assert.ok(await namedButton(selection,'Clear selection').isDisabled());
 const clear = namedButton(page,'Clear filters');
 await clear.press('Enter');
 assert.equal(await search.inputValue(),'');
 assert.equal(await status.inputValue(),'all');
 assert.deepEqual(await rosterIds(page),ids);
 assert.equal(await headCheck.isChecked(),false);
 assert.equal(await count.textContent(),`${ids.length} of ${ids.length} employees`);
 await focused(clear,'filter reset keeps focus on its invoking button');
 console.log('PASS ADM-G02/empty, ADM-G03/sort/cancel',JSON.stringify({columns,total:ids.length,active:active.length,empty:0,order:'fixture name and ID',filter:'Account status / Active / Space / Escape'}));
}

async function checkAddEmployee(page, department){
 const add = namedButton(page,'+ Add employee');
 await add.press('Enter');
 const dialog = page.getByRole('dialog',{name:'Add employee',exact:true});
 const id = dialog.getByRole('textbox',{name:'Account ID',exact:true});
 const name = dialog.getByRole('textbox',{name:'Display name',exact:true});
 const password = dialog.getByLabel('Initial password',{exact:true});
 const dep = dialog.getByRole('combobox',{name:'Department',exact:true});
 const save = namedButton(dialog,'Save');
 await dialog.waitFor();
 await save.press('Enter');
 assert.ok(await id.evaluate(el => el.validity.valueMissing));
 assert.ok(await name.evaluate(el => el.validity.valueMissing));
 assert.ok(await password.evaluate(el => el.validity.valueMissing));
 await focused(id,'first missing field receives focus');
 assert.equal(await dep.inputValue(),'','unassigned department is an allowed DICE value');
 await name.fill('QA cancelled account');
 await password.fill(fixturePassword);
 await id.fill('1Invalid');
 await save.press('Enter');
 assert.ok(await id.evaluate(el => el.validity.patternMismatch));
 await focused(id,'invalid account ID blocks native submission');
 await id.fill('qa-one');
 assert.ok(await dialog.locator('form').evaluate(form => form.checkValidity()));
 const duplicate = page.waitForResponse(r => new URL(r.url()).pathname === '/api/admin/employees' && r.request().method() === 'POST');
 await save.press('Enter');
 assert.equal((await duplicate).status(),409);
 await dialog.getByRole('alert').filter({hasText:/^Account already exists$/}).waitFor();

 await id.fill(draftEmployeeId);
 await dep.selectOption(department.id);
 assert.ok(await dialog.locator('form').evaluate(form => form.checkValidity()));
 await namedButton(dialog,'Cancel').press('Enter');
 await dialog.waitFor({state:'hidden'});
 await focused(add,'cancelling the Add employee form restores focus');
 await page.locator('#edit-fields input').first().waitFor({state:'detached'});
 await add.press('Enter');
 await dialog.waitFor();
 assert.equal(await id.inputValue(),'');
 assert.equal(await name.inputValue(),'');
 assert.equal(await password.inputValue(),'');
 assert.equal(await dep.inputValue(),'');
 assert.equal(await dialog.getByRole('alert').textContent(),'');
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 await focused(add,'Escape restores Add employee button focus');
 console.log('PASS ADM-G05/validation/cancel required/pattern checks, duplicate HTTP 409 and clean reopen');
}

async function checkImport(page, department){
 const open = namedButton(page,'Import employees');
 const dialog = page.getByRole('dialog',{name:'Import employees',exact:true});
 const file = page.locator('#csv-file');
 const save = namedButton(dialog,'Add employees');
 const upload = (departmentId) => file.setInputFiles({name:'qa-controls.csv',mimeType:'text/csv',
  buffer:Buffer.from(`id,name,department_id,job_title\n${draftImportId},QA cancelled import,${departmentId},Designer\n`)});
 await open.press('Enter');
 await dialog.waitFor();
 await upload('qa-unknown-department');
 await dialog.getByRole('alert').filter({hasText:/^Unknown department ID in CSV \(CSV row 2\)$/}).waitFor();
 assert.ok(await save.isDisabled());
 assert.equal(await dialog.locator('#csv-preview tbody tr').count(),0);
 await upload(department.id);
 await dialog.getByRole('status').filter({hasText:/^Selected 1 employees$/}).waitFor();
 const row = dialog.getByRole('row').filter({hasText:draftImportId});
 await row.getByRole('cell',{name:'QA cancelled import',exact:true}).waitFor();
 await row.getByLabel(`Initial password · ${draftImportId}`,{exact:true}).fill(fixturePassword);
 assert.ok(await dialog.locator('form').evaluate(form => form.checkValidity()));
 assert.ok(await save.isEnabled());
 await namedButton(dialog,'Cancel').press('Enter');
 await dialog.waitFor({state:'hidden'});
 await focused(open,'cancelling the CSV preview restores focus');
 await page.waitForFunction(() => document.querySelector('#csv-file').files.length === 0 &&
  !document.querySelector('#csv-preview').childElementCount && document.querySelector('#csv-submit').disabled);
 await open.press('Enter');
 await dialog.waitFor();
 assert.equal(await file.inputValue(),'');
 assert.equal(await dialog.getByRole('alert').textContent(),'');
 assert.equal(await dialog.locator('#csv-preview input').count(),0);
 assert.ok(await save.isDisabled());
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 await focused(open,'Escape restores Import employees button focus');
 console.log('PASS ADM-G06/cancel CSV row validation, valid preview, password discard, clean reopen');
}

async function checkOrganizationEditors(page, department, alternateDepartment, group){
 await page.locator('[data-page=departments]').click();
 const departmentRow = page.getByRole('row').filter({has:page.getByRole('cell',{name:department.name,exact:true})});
 await namedButton(departmentRow,'Details').press('Enter');
 const drawer = page.getByRole('dialog',{name:'Department details',exact:true});
 const rename = namedButton(drawer,'Rename');
 await rename.press('Enter');
 const renameDialog = page.getByRole('dialog',{name:'Rename department',exact:true});
 const name = renameDialog.getByRole('textbox',{name:'Name',exact:true});
 assert.equal(await name.inputValue(),department.name);
 await name.fill('');
 await namedButton(renameDialog,'Save').press('Enter');
 assert.ok(await name.evaluate(el => el.validity.valueMissing));
 await name.fill('QA unsaved department');
 await namedButton(renameDialog,'Cancel').press('Enter');
 await renameDialog.waitFor({state:'hidden'});
 await drawer.getByText(department.name,{exact:true}).waitFor();
 await focused(rename,'cancel returns focus to Rename in the department drawer');
 const move = namedButton(drawer,'Move');
 await move.press('Enter');
 const moveDialog = page.getByRole('dialog',{name:'Move department',exact:true});
 const parent = moveDialog.getByRole('combobox',{name:'New parent',exact:true});
 assert.equal(await parent.inputValue(),department.parent_id);
 assert.equal(await parent.locator(`option[value="${department.id}"]`).count(),0);
 await parent.selectOption(alternateDepartment.id);
 await page.keyboard.press('Escape');
 await moveDialog.waitFor({state:'hidden'});
 await focused(move,'Escape returns focus to Move in the department drawer');
 await page.locator('#edit-fields select').waitFor({state:'detached'});
 await move.press('Enter');
 assert.equal(await parent.inputValue(),department.parent_id,'reopened editor reads the original parent');
 await namedButton(moveDialog,'Cancel').press('Enter');
 await namedButton(drawer,'Close').press('Enter');

 await page.locator('[data-org-page=orggroups]').click();
 const groupRow = page.getByRole('row').filter({has:page.getByRole('cell',{name:group.name,exact:true})});
 const edit = namedButton(groupRow,'Edit');
 await edit.press('Enter');
 const editor = page.getByRole('dialog',{name:'Edit user group',exact:true});
 const groupName = editor.getByRole('textbox',{name:'Group name',exact:true});
 const capacity = editor.getByRole('spinbutton',{name:'Capacity rule',exact:true});
 assert.equal(await groupName.inputValue(),group.name);
 await capacity.fill('1');
 assert.ok(await capacity.evaluate(el => el.validity.rangeUnderflow));
 await groupName.fill('QA unsaved group');
 await capacity.fill('6');
 await editor.getByRole('listbox',{name:'Direct employees',exact:true}).selectOption(['qa-one']);
 assert.ok(await editor.locator('form').evaluate(form => form.checkValidity()));
 await namedButton(editor,'Cancel').press('Enter');
 await editor.waitFor({state:'hidden'});
 await focused(edit,'cancel returns focus to the original group edit button');
 await page.locator('#edit-fields input').first().waitFor({state:'detached'});
 await edit.press('Enter');
 assert.equal(await groupName.inputValue(),group.name);
 assert.equal(await capacity.inputValue(),String(group.group_limit));
 await page.keyboard.press('Escape');
 await editor.waitFor({state:'hidden'});
 console.log('PASS ADM-G09/cancel department rename/move and group edit retain focus and original values');
}

export async function checkAdminReaControls(page,{readRoster,readDepartments,readGroup,rowExists,department,alternateDepartment,group}){
 const before = await readRoster(), departments = await readDepartments(), originalGroup = await readGroup();
 const writes = [];
 const recordWrite = request => {
  const path = new URL(request.url()).pathname;
  if(path.startsWith('/api/admin/') && request.method() !== 'GET')writes.push(`${request.method()} ${path}`);
 };
 page.on('request',recordWrite);
 try{
  await checkRoster(page,before);
  const member=page.locator('.employee-detail-link[data-employee-id="qa-one"]');
  await member.click();
  const detail=page.locator('#employee-detail');
  await detail.waitFor();
  const more=page.locator('#employee-more');
  await more.click();
  await namedButton(page.locator('#employee-more-actions'),'Change department').click();
  const move=page.getByRole('dialog',{name:'Change department',exact:true});
  await move.waitFor();
  const destination=move.getByRole('combobox',{name:'Department',exact:true});
  assert.equal(await destination.inputValue(),'');
  await destination.selectOption(alternateDepartment.id);
  await namedButton(move,'Cancel').click();
  await move.waitFor({state:'hidden'});
  await focused(more,'cancel restores focus to the invoking More control');
  await more.click();
  await namedButton(page.locator('#employee-more-actions'),'Change department').click();
  await move.waitFor();
  assert.equal(await destination.inputValue(),'','cancelled destination does not persist');
  await page.keyboard.press('Escape');
  await move.waitFor({state:'hidden'});
  await page.locator('#employee-detail-close').click();
  await detail.waitFor({state:'hidden'});
  assert.deepEqual(writes,[],'roster and single-employee department cancellation issue no writes');
  await checkAddEmployee(page,department);
  assert.deepEqual(writes,['POST /api/admin/employees'],'the duplicate attempt is the only employee write request');
  await checkImport(page,department);
  await checkOrganizationEditors(page,department,alternateDepartment,group);
  assert.deepEqual(writes,['POST /api/admin/employees'],'cancelling CSV, department and group editors sends no writes');
  const stable = rows => rows.map(({id,name,department_id,job_title,role,enabled}) => ({id,name,department_id,job_title,role,enabled}));
  assert.deepEqual(stable(await readRoster()),stable(before),'roster identities, fields and count are unchanged');
  assert.deepEqual(await readDepartments(),departments,'department data are unchanged');
  assert.deepEqual(await readGroup(),originalGroup,'group fields and revision are unchanged');
  for(const id of [draftEmployeeId,draftImportId])assert.deepEqual(await rowExists(id),{pg:0,local:0});
  console.log('PASS ADM-REA-CONTROLS-03 cross-listener readback and SQLite/PG draft absence');
 }finally{page.off('request',recordWrite)}
}

export async function checkAdminReaPermissionView(page, role, {groupName,departmentName}={}){
 await page.locator('[data-page=employees]').click();
 await page.locator('.employee-table').waitFor();
 const org = role === 'org_admin';
 for(const label of ['+ Add employee','Add employees','Import employees'])assert.equal(await namedButton(page,label).count(),Number(org),`${role}: ${label}`);
 assert.equal(await page.locator('[data-page=departments]').isVisible(),org);
 assert.equal(await page.locator('[data-org-page=orggroups]').isVisible(),org);
 if(org){
  await page.locator('[data-page=departments]').click();
  const department = page.getByRole('row').filter({has:page.getByRole('cell',{name:departmentName,exact:true})});
  await namedButton(department,'Rename').waitFor();
  await page.locator('[data-org-page=orggroups]').click();
  const group = page.getByRole('row').filter({has:page.getByRole('cell',{name:groupName,exact:true})});
  await group.waitFor();
  assert.equal(await namedButton(group,'Edit').count(),0);
  assert.equal(await namedButton(page,'New user group').count(),0);
 }
}
