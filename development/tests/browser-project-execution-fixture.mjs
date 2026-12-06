import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createProjectRegistry} from '../services/projects/registry.mjs';
import {createExecutionRoutes} from '../services/project-execution/routes.mjs';
import {createExecutionPeople} from '../services/project-execution/people.mjs';
// Real K services and DB, disposable loopback-only server with server-fixed fixture actor.
// This tests the module UI, not production login, server shell, or Web Beta rollout.
async function withExecutionBrowser(pool,actor,locale,run,{width=1280,height=800}={}){
 const registry=createProjectRegistry(pool),route=createExecutionRoutes(pool),errors=[];
 const [js,css,hostCss]=await Promise.all([...['workspace.js','workspace.css'].map(f=>readFile(new URL('../apps/web/project-execution/'+f,import.meta.url),'utf8')),readFile(new URL('../apps/web/v018/shell.css',import.meta.url),'utf8')]);
 const boot="import {mountExecutionWorkspace} from '/workspace.js'; const api=async(method,path,data,options)=>{const r=await fetch(path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','Idempotency-Key':options?.idempotencyKey||crypto.randomUUID()},body:method==='GET'?undefined:JSON.stringify(data)});if(!r.ok)throw Error('Rejected');return r.json()};window.execution=mountExecutionWorkspace(document.querySelector('main'),{api,..."+JSON.stringify({actorId:actor,locale,localDate:'2026-12-06'})+"});";
 const server=createServer(async(req,res)=>{
  const send=(status,type,value)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'"});res.end(value)};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){send(403,'application/json','{}');return}
   const url=new URL(req.url,'http://'+host);
   if(req.method==='GET'&&url.pathname==='/'){send(200,'text/html; charset=utf-8','<!doctype html><html lang="'+locale+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/shell.css"><link rel="stylesheet" href="/workspace.css"><main></main><script type="module" src="/boot.js"></script></html>');return}
   if(req.method==='GET'&&url.pathname==='/workspace.js'){send(200,'text/javascript',js);return}
   if(req.method==='GET'&&url.pathname==='/shell.css'){send(200,'text/css',hostCss+'\nhtml,body{height:100%}');return}
   if(req.method==='GET'&&url.pathname==='/workspace.css'){send(200,'text/css',css);return}
   if(req.method==='GET'&&url.pathname==='/boot.js'){send(200,'text/javascript',boot);return}
   if(req.method==='GET'&&url.pathname==='/api/projects'){send(200,'application/json',JSON.stringify(await registry.list(actor)));return}
   const body=async()=>{if(req.headers['content-type']!=='application/json')throw Object.assign(Error('Invalid'),{status:400});let size=0,parts=[];for await(const chunk of req){size+=chunk.length;if(size>20000)throw Object.assign(Error('Too large'),{status:413});parts.push(chunk)}try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Object.assign(Error('Invalid JSON'),{status:400})}};
   const result=await route({actor,method:req.method,url,body,operationId:req.headers['idempotency-key']});
   send(200,'application/json',JSON.stringify(result))
  }catch(e){send(e.status??500,'application/json','{}')}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page=await browser.newPage({viewport:{width,height}});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);await run(page);
  assert.deepEqual(errors,[])
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
}
async function capture(page,name){const dir=process.env.DICE_EXECUTION_EVIDENCE_DIR;if(dir)await page.screenshot({path:join(dir,name+'.png')})}
export async function checkExecutionBrowser({pool,manager,member,outsider,P,Q,phase}){
 // The member may only select P. The existing six-day fixture is not overwritten.
 const note='Browser self-entered time';
 await withExecutionBrowser(pool,member,'ko',async page=>{
  await page.getByRole('combobox',{name:'프로젝트',exact:true}).locator('option').first().waitFor({state:'attached'});
  assert.deepEqual(await page.getByRole('combobox',{name:'프로젝트',exact:true}).locator('option').evaluateAll(o=>o.map(x=>x.value)),[P]);
  assert.equal(await page.getByRole('button',{name:'단계 등록',exact:true}).count(),0);
  await page.getByRole('button',{name:'인력·공수',exact:true}).click();
  await page.getByRole('button',{name:'공수 등록',exact:true}).click();
  const dlg=page.locator('dialog');
  await dlg.getByLabel('수행 단계',{exact:true}).selectOption(phase);
  await dlg.getByLabel('작업일',{exact:true}).fill('2026-12-09');
  await dlg.getByLabel('분',{exact:true}).fill('120');await dlg.getByLabel('내용',{exact:true}).fill(note);
  await dlg.getByRole('button',{name:'저장',exact:true}).click();
  const row=page.getByRole('row').filter({hasText:note});
  await row.getByRole('button',{name:'제출',exact:true}).waitFor();
  await row.getByRole('button',{name:'제출',exact:true}).click();
  await dlg.getByLabel('사유',{exact:true}).fill('Synthetic UI submit');await dlg.getByRole('button',{name:'저장',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  await row.getByRole('cell').nth(5).getByText('제출',{exact:true}).waitFor();
  assert.equal(await row.getByRole('button',{name:'제출',exact:true}).count(),0);
  assert.equal(await row.getByRole('button',{name:'승인',exact:true}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(await page.locator('main').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  assert.ok(await page.locator('tbody tr').evaluateAll(rows=>rows.every(r=>r.scrollWidth<=r.clientWidth+1)));
  assert.ok(await page.locator('tbody tr td').first().evaluate(n=>getComputedStyle(n,'::before').content.includes('작업일')));
  await capture(page,'ko-member-time-390x844');
  await page.getByRole('button',{name:'주간 인력 배치',exact:true}).click();
  await page.getByText('360 / 330 / —',{exact:true}).waitFor();
  await page.getByText('— / — / 120',{exact:true}).waitFor();
  assert.equal(await page.locator('tbody tr').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await capture(page,'ko-weekly-staffing-390x844');
  await page.getByRole('button',{name:'대시보드',exact:true}).click();
  await page.getByText('계약·재무: 미연계',{exact:true}).waitFor();
  await capture(page,'ko-dashboard-390x844');
 },{width:390,height:844});
 await withExecutionBrowser(pool,manager,'en',async page=>{
  const choice=page.getByRole('combobox',{name:'Project',exact:true});
  await choice.locator('option').first().waitFor({state:'attached'});await choice.selectOption(P);
  await page.getByRole('button',{name:'People and time',exact:true}).click();
  const row=page.getByRole('row').filter({hasText:note});
  await row.getByRole('button',{name:'Approve',exact:true}).click();
  const dlg=page.locator('dialog');
  await dlg.getByLabel('Reason',{exact:true}).fill('Synthetic manager approval');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await row.getByText('Approved',{exact:true}).waitFor();
  assert.equal(await row.getByRole('button',{name:'Approve',exact:true}).count(),0);
  await capture(page,'en-manager-time-light-1280x800');
  await page.getByRole('button',{name:'Weekly staffing',exact:true}).click();
  await page.getByText('360 / 330 / —',{exact:true}).waitFor();
  await page.getByText('— / 120 / —',{exact:true}).waitFor();
  await page.getByText('Availability not recorded; no utilization or spare capacity inferred.',{exact:true}).waitFor();
  await capture(page,'en-weekly-staffing-1280x800');
  await page.getByRole('button',{name:'Next 7 days',exact:true}).click();
  await page.getByRole('columnheader',{name:'2026-12-13',exact:true}).waitFor();
  await page.getByRole('button',{name:'Previous 7 days',exact:true}).click();
  await page.getByText('360 / 330 / —',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Manage work records',exact:true}).click();
  const allocation=page.getByRole('row').filter({has:page.getByRole('cell',{name:'Allocation',exact:true})}).filter({has:page.getByRole('cell',{name:'360',exact:true})});
  await allocation.getByRole('button',{name:'Edit',exact:true}).click();
  await dlg.getByLabel('Minutes',{exact:true}).fill('390');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture allocation adjustment');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'Weekly staffing',exact:true}).click();await page.getByText('390 / 330 / —',{exact:true}).waitFor();
  await choice.selectOption(Q);
  await page.getByRole('button',{name:'Plan',exact:true}).click();
  await page.getByRole('button',{name:'Add phase',exact:true}).click();
  await dlg.getByLabel('Name',{exact:true}).fill('Browser plan phase');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('Browser plan phase',{exact:true}).waitFor();
  await capture(page,'en-plan-light-1280x800');
  await page.getByRole('row').filter({hasText:'Browser plan phase'}).getByRole('button',{name:'Edit',exact:true}).click();
  await dlg.getByLabel('Forecast finish',{exact:true}).fill('2027-01-12');await dlg.getByLabel('Reason',{exact:true}).fill('Browser date revision');await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('row').filter({hasText:'Browser plan phase'}).getByText('2027-01-12',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Add plan item',exact:true}).click();await dlg.getByLabel('Phase',{exact:true}).selectOption({label:'Browser plan phase'});await dlg.getByLabel('Type',{exact:true}).selectOption('milestone');await dlg.getByLabel('Name',{exact:true}).fill('Browser milestone');await dlg.getByLabel('Forecast finish',{exact:true}).fill('2027-01-12');await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('row').filter({hasText:'Browser milestone'}).getByText('2027-01-12',{exact:true}).waitFor();
  await page.getByRole('row').filter({hasText:'Browser milestone'}).getByRole('button',{name:'Edit',exact:true}).click();await dlg.getByLabel('Forecast finish',{exact:true}).fill('2027-01-13');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture forecast change');await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('row').filter({hasText:'Browser milestone'}).getByText('2027-01-13',{exact:true}).waitFor();
  await capture(page,'en-plan-edit-light-1280x800');
  const addPackage=async(name)=>{await page.getByRole('button',{name:'Add plan item',exact:true}).click();await dlg.getByLabel('Phase',{exact:true}).selectOption({label:'Browser plan phase'});await dlg.getByLabel('Type',{exact:true}).selectOption('work_package');await dlg.getByLabel('Name',{exact:true}).fill(name);await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.locator('tbody td:first-child').getByText(name,{exact:true}).waitFor()};
  await addPackage('Browser work package');await addPackage('Browser prerequisite');
  const milestone=()=>page.locator('tbody tr').filter({has:page.locator('td:first-child').getByText('Browser milestone',{exact:false})});
  await milestone().getByRole('button',{name:'Edit',exact:true}).click();
  await dlg.getByLabel('Parent item',{exact:true}).selectOption({label:'Browser work package / Browser plan phase'});
  await dlg.getByLabel('Predecessors',{exact:true}).selectOption([{label:'Browser prerequisite / Browser plan phase'}]);await dlg.getByLabel('Reason',{exact:true}).fill('Fixture relationships');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await milestone().getByRole('cell',{name:'Browser work package',exact:true}).waitFor();
  await milestone().getByRole('cell',{name:'Browser prerequisite',exact:true}).waitFor();
  await capture(page,'en-wbs-relations-1280x800');
  const prerequisite=page.locator('tbody tr').filter({has:page.locator('td:first-child').getByText('Browser prerequisite',{exact:true})});
  await prerequisite.getByRole('button',{name:'Edit',exact:true}).click();
  await dlg.getByLabel('Predecessors',{exact:true}).selectOption([{label:'Browser milestone / Browser plan phase'}]);await dlg.getByLabel('Reason',{exact:true}).fill('Fixture invalid cycle');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await dlg.getByRole('alert').getByText('Unavailable or changed. Refresh and review.',{exact:true}).waitFor();await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await prerequisite.getByRole('cell',{name:'Browser milestone',exact:true}).count(),0);
  await page.getByRole('button',{name:'Reference plan',exact:true}).click();await page.getByRole('button',{name:'Confirm reference',exact:true}).click();
  await dlg.getByLabel('Reason',{exact:true}).fill('Fixture operational reference');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByLabel('Reference version',{exact:true}).locator('option').first().waitFor({state:'attached'});
  await page.getByRole('button',{name:'Plan',exact:true}).click();
  await milestone().getByRole('button',{name:'Edit',exact:true}).click();await dlg.getByLabel('Forecast finish',{exact:true}).fill('2027-01-14');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture one day difference');await dlg.getByRole('button',{name:'Save',exact:true}).click();await milestone().getByText('2027-01-14',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Reference plan',exact:true}).click();
  const variance=page.getByRole('row').filter({has:page.getByRole('cell',{name:'Browser milestone',exact:true})});
  await variance.getByRole('cell',{name:'+1',exact:true}).waitFor();
  await variance.getByRole('cell',{name:'2027-01-13',exact:true}).waitFor();
  await capture(page,'en-baseline-variance-1280x800');
  await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  await page.getByText('Contract and finance: unavailable',{exact:true}).waitFor();
  await page.getByText('External release: unavailable',{exact:true}).waitFor();
  await capture(page,'en-project-dashboard-1280x800');
  await page.getByRole('button',{name:'Profile',exact:true}).click();await page.getByRole('button',{name:'Edit profile',exact:true}).click();await dlg.getByLabel('Project type',{exact:true}).fill('Browser factory profile');await dlg.getByLabel('Location',{exact:true}).fill('Synthetic project location');await dlg.getByLabel('Service scope',{exact:true}).fill('Design coordination');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture profile');await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('Browser factory profile',{exact:true}).waitFor();
  await capture(page,'en-profile-light-1280x800');
  await page.getByRole('button',{name:'Deliverables',exact:true}).click();
  await page.getByRole('button',{name:'Register deliverable',exact:true}).click();
  await dlg.getByLabel('Code',{exact:true}).fill('BROWSER-001');await dlg.getByLabel('Name',{exact:true}).fill('Browser drawing register');await dlg.getByLabel('Discipline',{exact:true}).fill('Architecture');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();
  const doc=page.getByRole('row').filter({hasText:'BROWSER-001'});
  await doc.getByRole('button',{name:'Register revision',exact:true}).click();
  await dlg.getByLabel('Revision',{exact:true}).fill('P01');await dlg.getByLabel('Note',{exact:true}).fill('Fixture metadata only');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();await doc.getByText('P01',{exact:true}).waitFor();
  await capture(page,'en-deliverables-light-1280x800');
  await page.getByRole('button',{name:'Create checklist',exact:true}).click();await dlg.getByLabel('Name',{exact:true}).fill('Browser QA checklist');await dlg.getByLabel('Discipline',{exact:true}).fill('Architecture');await dlg.getByLabel('Code',{exact:true}).fill('UI-01');await dlg.getByLabel('Check item',{exact:true}).fill('Drawing index');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture checklist');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('row').filter({hasText:'Browser QA checklist'}).getByRole('button',{name:'Edit checklist',exact:true}).click();await dlg.getByRole('button',{name:'Add check item',exact:true}).click();await dlg.getByLabel('Code',{exact:true}).nth(1).fill('UI-02');await dlg.getByLabel('Check item',{exact:true}).nth(1).fill('Coordination');await dlg.getByLabel('Required',{exact:true}).nth(1).uncheck();await dlg.getByLabel('Reason',{exact:true}).fill('Fixture checklist revision');await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('row').filter({hasText:'Browser QA checklist'}).getByText('2',{exact:true}).waitFor();
  await doc.getByRole('button',{name:'Record internal review',exact:true}).click();await dlg.getByLabel('Checklist template',{exact:true}).selectOption({label:'Browser QA checklist · Version 2'});await dlg.getByLabel('Result',{exact:true}).nth(0).selectOption('pass');await dlg.getByLabel('Result',{exact:true}).nth(1).selectOption('not_applicable');await dlg.getByLabel('Note',{exact:true}).nth(1).fill('Fixture exception');await dlg.getByLabel('Note',{exact:true}).nth(2).fill('Internal record only');await capture(page,'en-qa-review-light-1280x800');await dlg.getByRole('button',{name:'Save',exact:true}).click();await doc.getByText('Passed',{exact:true}).waitFor();
  await capture(page,'en-qa-template-light-1280x800');
  await doc.getByRole('button',{name:'Source evidence',exact:true}).click();
  await dlg.getByText('No records',{exact:true}).waitFor();
  assert.ok(await dlg.getByText('Internal records only; external release unavailable.',{exact:true}).isVisible());
  await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'Issues',exact:true}).click();
  await page.getByRole('button',{name:'Raise issue',exact:true}).click();
  await dlg.getByLabel('Name',{exact:true}).fill('Browser quality issue');await dlg.getByLabel('Type',{exact:true}).selectOption('nonconformity');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('Browser quality issue',{exact:true}).waitFor();
  const light=await page.locator('main').evaluate(n=>({bg:getComputedStyle(n).backgroundColor,fg:getComputedStyle(n).color}));
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  const dark=await page.locator('main').evaluate(n=>({bg:getComputedStyle(n).backgroundColor,fg:getComputedStyle(n).color,scheme:getComputedStyle(n).colorScheme}));
  assert.notEqual(light.bg,dark.bg);assert.notEqual(light.fg,dark.fg);assert.equal(dark.scheme,'dark');assert.equal(dark.bg,'rgb(44, 48, 54)');assert.equal(dark.fg,'rgb(230, 233, 239)');
  await capture(page,'en-issues-dark-1280x800');
 });
 await withExecutionBrowser(pool,outsider,'vi',async page=>{
  await page.getByText('Không có dự án được phép',{exact:true}).waitFor();
  assert.ok(await page.getByRole('combobox',{name:'Dự án',exact:true}).isDisabled());
  assert.equal(await page.getByRole('button',{name:'Thêm hồ sơ',exact:true}).count(),0);
  await capture(page,'vi-no-project-1280x800')
 });
 const people=createExecutionPeople(pool),records=await people.list(member,P,{startDate:'2026-12-09',endDateExclusive:'2026-12-10'});
 assert.equal(records.items.length,1);assert.equal(records.items[0].state,'approved');assert.equal(records.items[0].minutes,120);
 console.log('PASS K26 real Chrome fixture, KR/EN/VI project workspace, light/dark common tokens and mobile overflow, self-entry/submit/approve, phase/deliverable/revision/issue registration and native ACL');
 console.log('PASS K29 Chrome actual profile, phase and milestone edit, reusable checklist creation/version and internal review');
 console.log('PASS K32 Chrome WBS relationships, cycle rejection, baseline variance, dashboard and weekly staffing edit')
}
