import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createProjectService} from '../services/projects/overview.mjs';
import {createExecutionRoutes} from '../services/project-execution/routes.mjs';
import {createExecutionPeople} from '../services/project-execution/people.mjs';
// Real K services and DB, disposable loopback-only server with server-fixed fixture actor.
// This tests the module UI, not production login, server shell, or Web Beta rollout.
async function withExecutionBrowser(pool,actor,locale,run,{width=1280,height=800,enableFinanceDrafts=false,enableCorrespondence=false,enableFinanceReports=false,enableWorkforce=false,enableManagement=false,meetingLinks=null,adapters={},mailEvidence=null}={}){
 const registry=createProjectService(pool,{messengerLinks:true,adapters}),route=createExecutionRoutes(pool,{enableFinanceDrafts,mailEvidence,enableWorkforce,enableManagement,meetingLinks}),errors=[];
 const [js,css,reaJs,managementJs,shellJs,masterJs,utilJs,hostCss]=await Promise.all([...['workspace.js','workspace.css','rea-workflows.js','management-ui.js','monograph-shell.js','master-data-ui.js','utilization-ui.js'].map(f=>readFile(new URL('../apps/web/project-execution/'+f,import.meta.url),'utf8')),readFile(new URL('../apps/web/v018/shell.css',import.meta.url),'utf8')]);
 const boot="import {mountExecutionWorkspace} from '/workspace.js'; const api=async(method,path,data,options)=>{const r=await fetch(path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','Idempotency-Key':options?.idempotencyKey||crypto.randomUUID()},body:method==='GET'?undefined:JSON.stringify(data)});if(!r.ok)throw Error('Rejected');return r.json()};window.execution=mountExecutionWorkspace(document.querySelector('main'),{api,..."+JSON.stringify({actorId:actor,locale,localDate:'2026-12-06',enableFinanceDrafts,enableCorrespondence,enableFinanceReports,enableWorkforce,enableManagement,enableMeetingLinks:!!meetingLinks})+"});";
 const server=createServer(async(req,res)=>{
  const send=(status,type,value)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'"});res.end(value)};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){send(403,'application/json','{}');return}
   const url=new URL(req.url,'http://'+host);
   if(req.method==='GET'&&url.pathname==='/'){send(200,'text/html; charset=utf-8','<!doctype html><html lang="'+locale+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/shell.css"><link rel="stylesheet" href="/workspace.css"><main></main><script type="module" src="/boot.js"></script></html>');return}
   if(req.method==='GET'&&url.pathname==='/workspace.js'){send(200,'text/javascript',js);return}
   if(req.method==='GET'&&url.pathname==='/utilization-ui.js'){send(200,'text/javascript',utilJs);return}
   if(req.method==='GET'&&url.pathname==='/master-data-ui.js'){send(200,'text/javascript',masterJs);return}
   if(req.method==='GET'&&url.pathname==='/monograph-shell.js'){send(200,'text/javascript',shellJs);return}
   if(req.method==='GET'&&url.pathname==='/management-ui.js'){send(200,'text/javascript',managementJs);return}
   if(req.method==='GET'&&url.pathname==='/rea-workflows.js'){send(200,'text/javascript',reaJs);return}
   if(req.method==='GET'&&url.pathname==='/shell.css'){send(200,'text/css',hostCss+'\nhtml,body{height:100%}');return}
   if(req.method==='GET'&&url.pathname==='/workspace.css'){send(200,'text/css',css);return}
   if(req.method==='GET'&&url.pathname==='/boot.js'){send(200,'text/javascript',boot);return}
   if(req.method==='GET'&&url.pathname==='/api/projects'){send(200,'application/json',JSON.stringify(await registry.list(actor)));return}
   const projectOverview=url.pathname.match(/^\/api\/projects\/([^/]+)\/overview$/);
   if(req.method==='GET'&&projectOverview){send(200,'application/json',JSON.stringify(await registry.overview(actor,projectOverview[1],url.searchParams)));return}

   const body=async()=>{if(req.headers['content-type']!=='application/json')throw Object.assign(Error('Invalid'),{status:400});let size=0,parts=[];for await(const chunk of req){size+=chunk.length;if(size>3000000)throw Object.assign(Error('Too large'),{status:413});parts.push(chunk)}try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{throw Object.assign(Error('Invalid JSON'),{status:400})}};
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
  assert.equal(await page.locator('table').first().locator('tbody tr').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await capture(page,'ko-weekly-staffing-390x844');
  const own=page.locator('table').last().locator('tbody tr').filter({hasText:member});
  await own.getByRole('button',{name:'수정',exact:true}).nth(1).click();
  await dlg.getByLabel('가용시간(분)',{exact:true}).fill('410');await dlg.getByRole('button',{name:'저장',exact:true}).click();
  await own.getByText('410',{exact:true}).waitFor();
  await capture(page,'ko-availability-390x844');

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
  await page.getByText('Project-specific self-declared minutes; no company-wide capacity or leave is inferred.',{exact:true}).waitFor();
  await capture(page,'en-weekly-staffing-1280x800');
  await page.getByRole('button',{name:'Next 7 days',exact:true}).click();
  await page.getByRole('columnheader',{name:'2026-12-13',exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Previous 7 days',exact:true}).click();
  await page.getByText('360 / 330 / —',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Manage work records',exact:true}).click();
  const allocation=page.getByRole('row').filter({has:page.getByRole('cell',{name:'Allocation',exact:true})}).filter({has:page.getByRole('cell',{name:'360',exact:true})});
  await allocation.getByRole('button',{name:'Edit',exact:true}).click();
  await dlg.getByLabel('Minutes',{exact:true}).fill('390');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture allocation adjustment');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'Weekly staffing',exact:true}).click();await page.getByText('390 / 330 / —',{exact:true}).waitFor();

  await page.getByRole('button',{name:'Linked records',exact:true}).click();
  await page.getByText('Updated native task',{exact:true}).waitFor();
  await page.getByText('Live authorized source lists; not copied or shared by this screen.',{exact:true}).waitFor();
  await capture(page,'en-linked-records-1280x800');
  await page.getByRole('button',{name:'Deliverables',exact:true}).click();
  const qaDoc=page.getByRole('row').filter({has:page.getByRole('cell',{name:'AR-101',exact:true})});
  await qaDoc.getByRole('button',{name:'Independent review',exact:true}).click();
  await dlg.getByLabel('Reviewer',{exact:true}).selectOption(member);
  await dlg.getByLabel('Checklist template',{exact:true}).selectOption({label:'Drawing coordination revised / Version 2'});
  await dlg.getByLabel('Reason',{exact:true}).fill('Browser independent assignment');await dlg.getByRole('button',{name:'Save',exact:true}).click();await dlg.waitFor({state:'detached'});
  await page.getByRole('button',{name:'Contract drafts',exact:true}).click();
  await page.getByText('FIXTURE-IN',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Add contract draft',exact:true}).click();
  await dlg.getByLabel('Type',{exact:true}).selectOption('payable');
  await dlg.getByLabel('Counterparty',{exact:true}).fill('Browser synthetic supplier');await dlg.getByLabel('Contract code',{exact:true}).fill('BROWSER-FIN');
  await dlg.getByLabel('Reason',{exact:true}).fill('Unverified fixture only');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  const fin=page.getByRole('row').filter({has:page.getByRole('cell',{name:'BROWSER-FIN',exact:true})});await fin.waitFor();
  await fin.getByRole('button',{name:'Edit',exact:true}).click();
  await dlg.getByLabel('Amount (minor units)',{exact:true}).fill('12345678901234567890');await dlg.getByLabel('Currency',{exact:true}).fill('VND');await dlg.getByLabel('Decimal places',{exact:true}).fill('0');await dlg.getByLabel('Tax basis',{exact:true}).selectOption('net');
  await dlg.getByLabel('Reason',{exact:true}).fill('Declared amount only');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await fin.getByText('12345678901234567890',{exact:true}).waitFor();await capture(page,'en-contract-drafts-1280x800');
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
  await page.getByRole('button',{name:'Issue candidates',exact:true}).click();await page.getByRole('button',{name:'Prepare candidate',exact:true}).click();await dlg.getByLabel('Name',{exact:true}).fill('Browser internal issue candidate');await dlg.getByLabel('Select current internally reviewed deliverables',{exact:true}).selectOption({label:'BROWSER-001 / Browser drawing register / P01'});await dlg.getByRole('button',{name:'Save',exact:true}).click();
  const candidate=page.getByRole('row').filter({has:page.getByRole('cell',{name:'Browser internal issue candidate',exact:true})});await candidate.getByRole('button',{name:'Candidate details',exact:true}).click();await dlg.getByText('References current',{exact:true}).waitFor();await dlg.getByText('BROWSER-001',{exact:true}).waitFor();assert.equal(await dlg.getByRole('button',{name:'Record source-linked report',exact:true}).count(),0);await capture(page,'en-issue-candidate-1280x800');await dlg.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Deliverables',exact:true}).click();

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
 },{enableFinanceDrafts:true});

 await withExecutionBrowser(pool,member,'vi',async page=>{
  await page.getByRole('combobox',{name:'Dự án',exact:true}).locator('option').first().waitFor({state:'attached'});
  await page.getByRole('button',{name:'Hồ sơ',exact:true}).click();
  const doc=page.getByRole('row').filter({has:page.getByRole('cell',{name:'AR-101',exact:true})});
  await doc.getByRole('button',{name:'Xem xét độc lập',exact:true}).click();
  const dlg=page.locator('dialog');await dlg.getByRole('heading',{name:'Ghi nhận xem xét được giao',exact:true}).waitFor();
  for(const field of await dlg.getByLabel('Kết quả',{exact:true}).all())await field.selectOption('pass');
  await dlg.getByLabel('Nội dung',{exact:true}).last().fill('Synthetic independent review');
  await capture(page,'vi-independent-review-1280x800');
  await dlg.getByRole('button',{name:'Lưu',exact:true}).click();await dlg.waitFor({state:'detached'});
  await page.getByRole('button',{name:'Dự thảo hợp đồng',exact:true}).click();
  await page.getByText('Không thể truy cập hoặc đã thay đổi. Kiểm tra lại.',{exact:true}).waitFor();assert.equal(await page.getByText('FIXTURE-IN',{exact:true}).count(),0)
 },{enableFinanceDrafts:true});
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
 console.log('PASS K32 Chrome WBS relationships, cycle rejection, baseline variance, dashboard and weekly staffing edit');
 console.log('PASS K36 Chrome own availability, native source views, explicit finance draft, assigned independent review and revoked finance denial')
}

export async function checkExecutionCorrespondenceBrowser({pool,actor,project,packet,mailLinks,calendarLinks,mailTitle}){
 await withExecutionBrowser(pool,actor,'en',async page=>{
  const choice=page.getByRole('combobox',{name:'Project',exact:true});await choice.locator('option').first().waitFor({state:'attached'});await choice.selectOption(project);
  await page.getByRole('button',{name:'Linked records',exact:true}).click();await page.getByText(mailTitle,{exact:true}).waitFor();await capture(page,'en-native-calendar-mail-linked-1280x800');
  await page.getByRole('button',{name:'Issue candidates',exact:true}).click();const row=page.getByRole('row').filter({has:page.getByRole('cell',{name:packet.packet_name,exact:true})});await row.getByRole('button',{name:'Candidate details',exact:true}).click();const dlg=page.locator('dialog');
  await dlg.getByText('Reported sent',{exact:true}).waitFor();await dlg.getByRole('button',{name:'Record source-linked report',exact:true}).click();await dlg.getByLabel('Source mail',{exact:true}).selectOption({label:mailTitle});await dlg.getByLabel('Reported event',{exact:true}).selectOption('reported_rejected');await dlg.getByRole('button',{name:'Save',exact:true}).click();await dlg.waitFor({state:'detached'});
  await row.getByRole('button',{name:'Candidate details',exact:true}).click();await dlg.getByText('Reported rejected',{exact:true}).waitFor();assert.ok(await dlg.getByText('Report only. Mail evidence is linked; dispatch, receipt and contractual acceptance are not independently verified.',{exact:true}).isVisible());await capture(page,'en-correspondence-report-1280x800');
 },{enableCorrespondence:true,mailEvidence:mailLinks,adapters:{calendar:calendarLinks,mail:mailLinks}});
 console.log('PASS K38 actual browser native Calendar/Mail projection and source-linked correspondence report; no external action')
}

export async function checkExecutionV8Browser({pool,manager,member,P,v8}){
 await withExecutionBrowser(pool,manager,'en',async page=>{
  const choice=page.getByRole('combobox',{name:'Project',exact:true});await choice.locator('option').first().waitFor({state:'attached'});await choice.selectOption(P);
  assert.equal(await page.getByRole('button',{name:'Meeting links',exact:true}).count(),0);
  await page.getByRole('button',{name:'Linked records',exact:true}).click();
  assert.equal(await page.getByText('Unlinked synthetic meeting',{exact:true}).count(),0);
 },{});
 const options={enableFinanceDrafts:true,enableFinanceReports:true,enableWorkforce:true,meetingLinks:v8.meetings,adapters:{meetings:v8.meetings}};
 await withExecutionBrowser(pool,manager,'en',async page=>{
  const choice=page.getByRole('combobox',{name:'Project',exact:true});await choice.locator('option').first().waitFor({state:'attached'});await choice.selectOption(P);
  await page.getByRole('button',{name:'Contract drafts',exact:true}).click();
  const contract=page.getByRole('row').filter({has:page.getByRole('cell',{name:'V8-LEDGER',exact:true})});
  await contract.getByRole('button',{name:'Reported finance ledger',exact:true}).click();
  const balance=page.getByRole('row').filter({has:page.getByRole('cell',{name:'Outstanding invoice',exact:true})});
  await balance.getByRole('cell',{name:'230',exact:true}).waitFor();
  await page.getByRole('button',{name:'Add reported record',exact:true}).click();
  const dlg=page.locator('dialog');await dlg.getByLabel('Record type',{exact:true}).selectOption('cash');
  await dlg.getByLabel('Reference code',{exact:true}).fill('UI-CASH-V8');await dlg.getByLabel('Date',{exact:true}).fill('2026-12-13');
  await dlg.getByLabel('Amount (minor units)',{exact:true}).fill('50');await dlg.getByLabel('Declared source SHA-256',{exact:true}).fill('d'.repeat(64));await dlg.getByLabel('Evidence locator',{exact:true}).fill('Synthetic browser cash evidence');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();await dlg.waitFor({state:'detached'});await page.getByRole('cell',{name:'UI-CASH-V8',exact:true}).waitFor();
  await page.getByRole('row').filter({has:page.getByRole('cell',{name:'Unallocated cash',exact:true})}).getByRole('cell',{name:'120',exact:true}).waitFor();await capture(page,'en-v8-finance-ledger-1280x800');
  await page.getByRole('button',{name:'Cross-project workload',exact:true}).click();
  await page.getByLabel('Work date',{exact:true}).fill(v8.staff.start);const row=page.getByRole('row').filter({has:page.getByRole('cell',{name:v8.staff.day,exact:true})});
  await row.getByRole('cell',{name:'420',exact:true}).waitFor();await row.getByRole('cell',{name:'60',exact:true}).waitFor();
  await row.getByRole('button',{name:'Edit',exact:true}).click();await dlg.getByLabel('Leave (minutes)',{exact:true}).fill('90');await dlg.getByRole('button',{name:'Save',exact:true}).click();await dlg.waitFor({state:'detached'});await row.getByRole('cell',{name:'30',exact:true}).waitFor();
  await capture(page,'en-v8-cross-project-workforce-1280x800');
  await page.getByRole('button',{name:'Meeting links',exact:true}).click();
  const candidate=page.getByRole('row').filter({has:page.getByRole('cell',{name:'Unlinked synthetic meeting',exact:true})});
  await candidate.getByRole('button',{name:'Link meeting',exact:true}).click();await dlg.getByLabel('Reason',{exact:true}).fill('Synthetic explicit browser link');await dlg.getByRole('button',{name:'Save',exact:true}).click();await dlg.waitFor({state:'detached'});
  await candidate.getByRole('cell',{name:'Current',exact:true}).waitFor();
  await page.getByRole('button',{name:'Linked records',exact:true}).click();await page.getByRole('cell',{name:'Unlinked synthetic meeting',exact:true}).waitFor();await capture(page,'en-v8-native-meetings-1280x800');
  await page.getByRole('button',{name:'Meeting links',exact:true}).click();await candidate.getByRole('button',{name:'Unlink meeting',exact:true}).click();await dlg.getByLabel('Reason',{exact:true}).fill('Synthetic explicit browser unlink');await dlg.getByRole('button',{name:'Save',exact:true}).click();await dlg.waitFor({state:'detached'});await candidate.getByRole('cell',{name:'Not linked',exact:true}).waitFor()
 },options);
 await withExecutionBrowser(pool,member,'ko',async page=>{
  const choice=page.getByRole('combobox',{name:'프로젝트',exact:true});await choice.locator('option').first().waitFor({state:'attached'});await choice.selectOption(P);
  await page.getByRole('button',{name:'회의 연결 관리',exact:true}).click();await page.getByText('등록된 항목 없음',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'회의 연결',exact:true}).count(),0);
  await page.getByRole('button',{name:'연결 기록',exact:true}).click();await page.getByRole('cell',{name:v8.source.title,exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:'Unlinked synthetic meeting',exact:true}).count(),0);
  await page.getByRole('button',{name:'계약 초안',exact:true}).click();await page.getByText('접근할 수 없거나 변경되었습니다. 다시 확인하세요.',{exact:true}).waitFor();assert.equal(await page.getByText('V8-LEDGER',{exact:true}).count(),0);
 },options);
 console.log('PASS K43 actual Chrome finance report entry, cross-project leave edit, explicit native meeting link/unlink and access denial')
}

export async function checkExecutionAttachmentLinkBrowser({pool,manager,member,P,k4}){
 const writes=[];
 await withExecutionBrowser(pool,manager,'en',async page=>{
  page.on('request',request=>{if(request.method()!=='GET')writes.push({method:request.method(),url:new URL(request.url()).pathname})});
  const project=page.getByRole('combobox',{name:'Project',exact:true});await project.locator('option').first().waitFor({state:'attached'});await project.selectOption(P);
  await page.getByRole('button',{name:'Deliverables',exact:true}).click();
  const deliverable=page.getByRole('row').filter({has:page.getByRole('cell',{name:'K4-FILE-01',exact:true})});
  await deliverable.getByRole('button',{name:'Source evidence',exact:true}).click();
  const dlg=page.locator('dialog[open]');await dlg.getByText('No records',{exact:true}).waitFor();await dlg.getByRole('button',{name:'Link existing attachment',exact:true}).click();
  await dlg.getByRole('button',{name:'Link to revision · fixture-drawing.pdf',exact:true}).click();
  await dlg.getByRole('cell',{name:'fixture-drawing.pdf',exact:true}).waitFor();
  assert.ok(writes.some(x=>x.method==='POST'&&x.url==='/api/projects/'+P+'/execution/revisions/'+k4.nextRevision+'/file-refs'));
  assert.equal(writes.filter(x=>x.method!=='GET').length,1);
  await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
  console.log('PASS native manager links one existing attachment to the exact current revision');
 });
 const reviewerWrites=[];
 await withExecutionBrowser(pool,member,'en',async page=>{
  page.on('request',request=>{if(request.method()!=='GET')reviewerWrites.push(request.method())});
  const project=page.getByRole('combobox',{name:'Project',exact:true});await project.locator('option').first().waitFor({state:'attached'});await project.selectOption(P);
  await page.getByRole('button',{name:'Deliverables',exact:true}).click();
  const deliverable=page.getByRole('row').filter({has:page.getByRole('cell',{name:'K4-FILE-01',exact:true})});
  await deliverable.getByRole('button',{name:'Source evidence',exact:true}).click();
  await page.locator('dialog[open]').getByRole('cell',{name:'fixture-drawing.pdf',exact:true}).waitFor();
  assert.deepEqual(reviewerWrites,[]);
  console.log('PASS intended reviewer opens exact new revision source; reviewer session is read-only');
 });
}
