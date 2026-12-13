// Synthetic, authenticated host only. Simulate lost receipts after the DB commit.
import assert from 'node:assert/strict';
export async function checkRegistrationHandoff(a,capture){
 const root=a.locator('#phase2-workspace.dice-execution'),d=root.locator('.mono-intake-dialog[open]'),setup=root.locator('.execution-setup-dialog[open]');
 const click=(node,name)=>node.getByRole('button',{name,exact:true}).click(),field=name=>d.getByLabel(name,{exact:true});
 async function start(method){
  await root.locator('[data-mono-area=projects]').click();
  await click(root,'Add project');await d.locator('input[value='+method+']').check();await click(d,'Next')
 }
 const path='**/api/admin/projects/intake',requests=[],ids=[];
 let loseReceipt=true;
 const post=async route=>{
  const request=route.request();if(request.method()!=='POST')return route.continue();
  requests.push(request.postDataJSON());const response=await route.fetch();
  if(response.ok())ids.push((await response.json()).project_id);
  if(loseReceipt){loseReceipt=false;return route.fulfill({json:{}})}
  return route.fulfill({response});
 };
 await a.route(path,post);
 try{
  await start('manual');await field('Project name').fill('Manual setup fixture');
  await click(d,'Create');assert.ok(await field('Project code').evaluate(x=>x.validity.valueMissing));
  await field('Project code').fill('MONO-INTAKE-UI');await click(d,'Create');
  await d.getByText('This project code is already in use.',{exact:true}).waitFor();assert.equal(requests.length,0);
  await field('Project code').fill('QA-G14-MANUAL');
  await d.locator('dl').getByText('QA-G14-MANUAL',{exact:true}).waitFor();
  await click(d,'Create');await d.getByText(/Save status unknown/).waitFor();
  assert.equal(ids.length,1);assert.equal(await field('Project code').inputValue(),'QA-G14-MANUAL');
  await click(d,'Create');await setup.waitFor();assert.equal(requests.length,2);
  assert.deepEqual(requests[0],requests[1]);assert.equal(ids[1],ids[0]);
  await click(setup,'Cancel');await setup.waitFor({state:'detached'});
  assert.equal(await root.locator('select[aria-label=Project]').first().inputValue(),ids[0]);
  console.log('PASS G14_MANUAL_REPLAY required number, duplicate alert, preview, lost response retried against the same project and setup');
  await start('contract_review');
  const source=field('Source name'),text=field('Or paste labelled contract text'),pdf=field('Contract PDF (up to 2 MB)');
  await pdf.setInputFiles({name:'oversize.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(2*1024*1024+1)});
  await click(d,'Extract fields');await d.getByText(/Extraction failed/).waitFor();
  await pdf.setInputFiles([]);await source.fill('Reviewed test source');
  await text.fill('Project Name: Contract fixture\nProject Code: QA-G14-STale\nCommencement Date: 2026-12-11');
  async function apply(){
   await click(d,'Extract fields');await d.getByText(/SHA-256 [a-f0-9]{64}/).waitFor();
   const check=d.locator('.mono-intake-contract-preview input[type=checkbox]');
   assert.equal(await check.count(),3);for(const box of await check.all())await box.check();
   await click(d,'Apply reviewed fields');
  }
  await apply();
  await text.fill('Project Name: Contract fixture\nProject Code: QA-G14-CONTRACT\nCommencement Date: 2026-12-12');
  assert.equal(await field('Project code').inputValue(),'');
  await field('Project name').fill('Manual edit');await field('Project code').fill('QA-STILL-STALE');
  await click(d,'Create');await d.getByText(/Extract the contract, select/).waitFor();
  assert.equal(requests.length,2);await apply();assert.equal(await field('Project code').inputValue(),'QA-G14-CONTRACT');
  await capture(a,'g14-contract-applied');
  const reloadPath='**/api/projects';
  await a.route(reloadPath,route=>route.fulfill({status:503,json:{error:'Synthetic reload unavailable'}}),{times:1});
  await click(d,'Create');await click(root,'Open settings');await setup.waitFor();
  assert.equal(requests.length,3);assert.equal(requests[2].creation_method,'contract_review');
  assert.ok(!JSON.stringify(requests[2]).includes('Reviewed test source'));
  await click(setup,'Next');await click(setup,'Next');await setup.locator('button[type=submit]').click();
  await setup.waitFor({state:'detached'});
  assert.equal(await root.locator('select[aria-label=Project]').first().inputValue(),ids[2]);
  const projects=await a.evaluate(async()=> (await api('/api/projects')).projects);
  for(const [code,id] of [['QA-G14-MANUAL',ids[0]],['QA-G14-CONTRACT',ids[2]]]){
   assert.deepEqual(projects.filter(x=>x.code===code).map(x=>x.id),[id]);
  }
  const saved=await a.evaluate(async id=>api('/api/projects/'+id+'/execution/setup?locale=en'),ids[2]);
  assert.ok(saved.receipt);assert.equal(saved.can_apply,false);
  console.log('PASS G15_CONTRACT_HANDOFF oversize, stale source, explicit application, interrupted reload recovered without new create, same-project setup receipt')
 }finally{await a.unroute(path,post)}
}
