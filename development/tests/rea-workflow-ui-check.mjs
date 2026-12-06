// Real application DOM and browser gestures with explicit synthetic API adapter.
// The independent PostgreSQL integration separately exercises the same server
// endpoints, revision/authorization and immutable history. No live data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
const base=process.cwd(),dir=process.argv[2],server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 try{
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset=utf-8><link rel=stylesheet href="/workspace.css"><main class="dice-execution"><div id="mount"></div></main>');return}
  if(!/^\/[a-z-]+\.(js|css)$/.test(path))throw Error();
  res.setHeader('Content-Type',path.endsWith('.js')?'application/javascript':'text/css');res.end(await readFile(join(base,'apps/web/project-execution',path.slice(1))));
 }catch{res.statusCode=404;res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js'),{createReaWorkflows}=await import('/rea-workflows.js');
  const p={id:'00000000-0000-4000-8000-000000000001',role:'manager',code:'OH-UI',name:'Internal operations',archived_at:null},q={...p,id:'00000000-0000-4000-8000-000000000002',code:'BILL-UI',name:'Client work'},phaseA={id:'00000000-0000-4000-8000-000000000003',name:'Coordination',state:'planned',phase_revision:1,fee_revision:null,budget:null},phaseB={...phaseA,id:'00000000-0000-4000-8000-000000000004',name:'Training'},phaseC={...phaseA,id:'00000000-0000-4000-8000-000000000005',name:'Unused'};
  let phases=[phaseA,phaseB,phaseC],order=phases.map(x=>x.id),revision=0,work=[],mode='budget';
  const records=window.calls=[],root=document.querySelector('#mount');
  const clone=x=>structuredClone(x),element=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
  const api=async(method,path,data,opts)=>{
   const u=new URL(path,location.origin),s=u.pathname,internal=s.includes(p.id);
   if(method==='GET'){
    if(s.endsWith('/phases/order'))return {revision,phase_ids:clone(order),can_write:internal};
    if(s.endsWith('/fee-plan'))return {plan:{currency:'VND',scale:0,services_minor:'1000',consultants_minor:'0',direct_minor:'0'},totals:{total_planned_minor:'1000',allocated_minor:'0',unallocated_minor:'1000'},phases:clone(phases),can_write:true};
    if(s.endsWith('/phases'))return {items:clone(internal?phases:[phaseA]),next_cursor:null};
    if(s.endsWith('/intake'))return {intake:{billable:!internal}};
    if(s.endsWith('/work-records'))return {items:clone(internal?work:[]),next_cursor:null};
    throw Error('Unexpected GET '+s)
   }
   records.push({method,path:s,data:clone(data),key:opts?.idempotencyKey});
   if(method==='POST'&&s.endsWith('/phases/order')){if(data.expected_revision!==revision)throw Error('Stale');order=data.phase_ids;revision++;return {revision,phase_ids:order,can_write:true}}
   if(method==='POST'&&s.endsWith('/retire')){const id=s.split('/').at(-2);phases=phases.filter(x=>x.id!==id);order=order.filter(x=>x!==id);return {}}
   if(method==='POST'&&s.endsWith('/work-records')){if(!internal||data.work_category!=='overhead'||!data.additional_activity||!data.activity)throw Error('Invalid overhead');const row={...data,id:crypto.randomUUID(),revision:1,state:'draft'};work.push(row);return row}
   throw Error('Unexpected mutation')
  };
  const closeDialog=()=>{const d=root.querySelector('dialog[open]');if(d){d.close();d.remove()}},openDialog=d=>{root.append(d);d.showModal()};
  const section=(parent,title)=>{const node=element('section'),header=element('header'),box=element('div');header.append(element('h3',title));node.append(header,box);parent.append(node);return {header,box}};
  let master,rea;const refresh=()=>{root.replaceChildren();return mode==='budget'?master.feePlan(root,p):rea.timesheet(root)};
  master=createMasterUI({locale:'en',api,localDate:'2026-12-06',isValid:()=>true,refresh,openDialog,closeDialog,section,table:()=>{},openProject:()=>{},addPhase:()=>{},editPhase:()=>{}});
  rea=createReaWorkflows({api,actorId:'employee',locale:'en',localDate:'2026-12-06',enableIntake:true,getProjects:()=>[p,q],getProject:()=>p,openProject:()=>{},refresh,openDialog,closeDialog,isValid:()=>true,state:{}});
  window.fixture={timesheet:()=>{mode='time';return refresh()},order:()=>order,work:()=>work,phases:()=>phases};await refresh();
 });
 const index=page.locator('.mono-budget-phase-index');
 await index.getByRole('button',{name:'Move phase down Coordination',exact:true}).click();let dialog=page.locator('dialog[open]');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.evaluate(()=>calls.length),0);
 await index.getByRole('button',{name:'Move phase down Coordination',exact:true}).click();await dialog.getByLabel('Reason',{exact:true}).fill('Reviewed keyboard reorder');await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.waitFor({state:'hidden'});
 assert.equal(await index.locator('.mono-phase-index-row>button:first-child').first().innerText(),'Training');
 await index.getByRole('button',{name:'Coordination',exact:true}).dragTo(index.getByRole('button',{name:'Training',exact:true}));await dialog.getByRole('heading',{name:'Reorder phases',exact:true}).waitFor();await dialog.getByLabel('Reason',{exact:true}).fill('Reviewed pointer reorder');await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.waitFor({state:'hidden'});
 assert.equal(await index.locator('.mono-phase-index-row>button:first-child').first().innerText(),'Coordination');
 if(dir)await page.screenshot({path:join(dir,'budget-reorder-ui.png')});
 const unused=page.locator('.mono-budget-phase[aria-label=Unused]');await unused.getByRole('button',{name:'Retire unused phase',exact:true}).click();await dialog.getByLabel('Reason',{exact:true}).fill('Reviewed retirement');await dialog.getByRole('button',{name:'Save',exact:true}).click();await unused.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>fixture.phases().length),2);
 assert.equal(await page.evaluate(()=>calls[0].data.expected_revision),0);assert.equal(await page.evaluate(()=>calls[1].data.expected_revision),1);assert.ok(await page.evaluate(()=>calls.every(x=>x.key)));
 console.log('PASS BUDGET_WORKFLOW_UI cancel, keyboard and drag reorder, exact revision and retirement request (synthetic adapter)');
 await page.evaluate(()=>fixture.timesheet());await page.getByRole('button',{name:'Add overhead',exact:true}).click();
 const selector=dialog.getByLabel('Internal non-billable phase',{exact:true});assert.equal(await selector.locator('option').count(),2);assert.equal(await selector.locator('option').filter({hasText:'BILL-UI'}).count(),0);
 await selector.selectOption({label:'OH-UI / Training'});await dialog.getByRole('button',{name:'Add hours',exact:true}).click();
 await dialog.getByLabel('Activity',{exact:true}).fill('Internal training');await dialog.getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('1:15');assert.equal(await dialog.getByLabel('Work category',{exact:true}).inputValue(),'overhead');assert.ok(await dialog.getByLabel('Work category',{exact:true}).isDisabled());
 await dialog.getByRole('button',{name:'Save draft',exact:true}).click();await dialog.waitFor({state:'hidden'});await page.getByText('Internal training',{exact:false}).first().waitFor();
 const work=await page.evaluate(()=>fixture.work());assert.equal(work.length,1);assert.equal(work[0].minutes,75);assert.equal(work[0].work_category,'overhead');assert.equal(work[0].additional_activity,true);assert.equal(work[0].phase_id,'00000000-0000-4000-8000-000000000004');
 if(dir)await page.screenshot({path:join(dir,'overhead-entry-ui.png')});
 console.log('PASS OVERHEAD_WORKFLOW_UI separate nonbillable-only selector, mandatory activity, exact request and displayed record (synthetic adapter)');
 assert.deepEqual(errors,[])
}finally{await browser.close();await new Promise(r=>server.close(r))}
