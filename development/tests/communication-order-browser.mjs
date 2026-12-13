// Headless component exercise. All requests are intercepted, including navigation.
// The view adapter and query are real. SQL rows and session actors are synthetic.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {view,id} from './communication-order-fixture.mjs';
const asset=name=>readFileSync(new URL('../apps/web/v018/'+name,import.meta.url),'utf8');
const html=`<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{--accent:#026;--line:#ccc}#tasks-main{height:650px}#tasks-sidebar{display:none}.hidden{display:none}${asset('tasks.css')}</style>
<div id="app" data-nav="tasks"><div id="tasks-sidebar"><div id="tasks-filters"></div><div id="tasks-projects"></div></div>
<div id="tasks-main"><div id="tasks-error"></div><div id="tasks-list-pane"><input id="tasks-search"><div id="tasks-list"></div></div><div id="tasks-detail"></div></div></div>
<script>
const $=id=>document.getElementById(id),uiLanguage=()=>'en',t=x=>x,icon=()=>document.createElement('i'),
 textNode=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el},
 person={id:location.search.slice(1)},api=(path,method='GET',data)=>fetch(path,{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}).then(r=>r.json());
</script><script>${asset('tasks-ui.js')}</script><script>${asset('tasks-management-ui.js')}</script>
<script>nativeTasksEnabled=true;restoreTaskSort();void loadTaskView()</script>`;
const root='http://127.0.0.1/',errors=[],trace=[],calls=[];
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const page=await browser.newPage({viewport:{width:1788,height:755},locale:'en-US',serviceWorkers:'block'});
 page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 let actor='A';
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(req.url()===root+'?'+actor)return route.fulfill({contentType:'text/html',body:html});
  if(u.origin==='http://127.0.0.1'&&u.pathname==='/api/tasks/view'){
   calls.push([actor,req.method(),u.searchParams.get('sort')]);
   const result=await view(actor,req.url(),req.method(),req.postData()?JSON.parse(req.postData()):undefined);
   return route.fulfill({json:result});
  }
  errors.push('unexpected request');await route.abort();
 });
 const sort=page.locator('[name=task-sort]'),row=n=>page.locator('[data-task-id="'+id(n)+'"]');
 async function check(label,expected,mode='list'){
  await page.waitForFunction(({ids,mode})=>{
   const list=document.querySelector('#tasks-list');
   return list.dataset.presentation===mode&&Array.from(list.querySelectorAll('.task-row'),e=>e.dataset.taskId).join()===ids.join()
  },{ids:expected.map(id),mode});
  const snapshot=await page.evaluate(()=>({order:Array.from(document.querySelectorAll('.task-row'),e=>e.dataset.taskId),
   focus:document.activeElement.dataset.taskId??null,error:document.querySelector('#tasks-error').textContent,
   revisions:taskRows().map(r=>[r.status,r.revision])}));
  assert.equal(snapshot.error,'');assert.ok(snapshot.revisions.every(([s,r])=>s==='active'&&r===1));
  trace.push({label,...snapshot});
 }
 async function drag(n,target){
  const to=row(target),box=await to.boundingBox();
  await row(n).hover();
  await row(n).locator('.task-order-grip').dragTo(to,{targetPosition:{x:20,y:Math.max(2,Math.floor(box.height/4))}});
 }
 await page.goto(root+'?A');await check('due',[1,2,3]);assert.equal(await row(3).getAttribute('draggable'),null);
 await sort.selectOption('custom');await page.locator('.task-row[draggable=true]').first().waitFor();
 await drag(3,1);await check('custom',[3,1,2]);assert.equal(trace.at(-1).focus,id(3));
 await page.reload();await check('reload',[3,1,2]);assert.equal(await sort.inputValue(),'custom');
 await row(1).press('Alt+ArrowUp');await check('keyboard',[1,3,2]);
 await sort.selectOption('due');await check('due again',[1,2,3]);
 await sort.selectOption('custom');await check('restore preference',[1,3,2]);
 await page.getByRole('button',{name:'Board',exact:true}).click();await check('independent board',[1,2,3],'board');
 await drag(3,1);await check('same column',[3,1,2],'board');
 await page.reload();await check('list unchanged',[1,3,2]);
 await page.getByRole('button',{name:'Board',exact:true}).click();await check('board reload',[3,1,2],'board');
 actor='B';await page.goto(root+'?B');await check('B default',[10001,10002,10003]);assert.equal(await sort.inputValue(),'due');
 await sort.selectOption('custom');await page.locator('.task-row[draggable=true]').first().waitFor();
 await drag(10002,10001);await check('B custom',[10002,10001,10003]);
 actor='A';await page.goto(root+'?A');await check('A unchanged',[1,3,2]);
 assert.deepEqual(errors,[]);
 console.log('PASS owned custom order',JSON.stringify({browser:browser.version(),calls,trace}));
}finally{await browser.close()}
