import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-mail-fixture.mjs';
// Read-only component fixture with distinct messages and threads. The prior reader test has one row.
const account={id:'fixture-inbox',address:'recipient@example.test'};
const inbox=Array.from({length:7},(_,i)=>({
 id:'mail-'+(i+1),mailboxId:account.id,threadId:'thread-'+(i+1),folder:'inbox',subject:'Alpha '+(i+1),
 sender:'source@example.test',recipients:[{kind:'to',address:account.address}],isRead:true,isStarred:false,
 sourceVersion:1,revision:1,receivedAt:new Date(Date.UTC(2026,11,12,10,-i)).toISOString(),
 preview:'Synthetic message '+(i+1),bodyText:('Synthetic paragraph '+(i+1)+'\n').repeat(60)
}));
const unexpected=[];
async function route({method,url}){
 const path=url.pathname.replace(/^\/api\/phase2\/v1/,'');
 if(method==='GET'){
  const a='/mail/accounts/'+account.id;
  if(path==='/mail/accounts')return {mailboxes:[account]};
  if(path===a+'/messages')return {messages:inbox};
  if(path===a+'/personal/label')return {entries:[]};
  if(path===a+'/folders')return {folders:[]};
  if(path===a+'/smart-inbox')return {enabled:false};
  if(path===a+'/senders')return {senders:[{id:'fixture',address:account.address}]};
  const item=inbox.find(m=>path==='/mail/messages/'+m.id);if(item)return item;
  const thread=inbox.filter(m=>path==='/mail/threads/'+m.threadId);if(thread.length)return {messages:thread};
 }
 unexpected.push([method,path]);throw Error('Unexpected request');
}
await withModuleBrowser({actor:'demo-owner',route},async(page,base)=>{
 const trace={browser:page.context().browser().version(),inbox:inbox.map(({id,threadId,receivedAt})=>({id,threadId,receivedAt})),steps:[]};
 async function snapshot(label){
  const state=await page.evaluate(()=>{
   const list=document.querySelector('.dm-list'),reader=document.querySelector('.dm-reader');
   const bounds=list.getBoundingClientRect();
   return {viewport:[innerWidth,innerHeight],rows:[...list.querySelectorAll('.dm-row')].map(row=>{
    const box=row.getBoundingClientRect();
    return {id:row.dataset.messageId,selected:row.getAttribute('aria-current'),height:box.height,visible:Math.max(0,Math.min(bounds.bottom,box.bottom)-Math.max(bounds.top,box.top))};
   }),subject:reader.querySelector('h2')?.textContent,focus:document.activeElement.dataset.messageId||document.activeElement.ariaLabel,
   listScroll:list.scrollTop,readerScroll:reader.scrollTop,controls:[...reader.querySelectorAll('.dm-reader-icon')].map(b=>b.ariaLabel),
   panes:['.dm-folders','.dm-list','.dm-reader'].map(s=>document.querySelector(s).getBoundingClientRect().toJSON()),
   separators:document.querySelectorAll('.dm-layout [role=separator]').length};
  });
  trace.steps.push({label,...state});assert.deepEqual(state.rows.map(r=>r.id),trace.inbox.map(m=>m.id));return state;
 }
 try{
  await page.setViewportSize({width:1788,height:653});await page.goto(base+'?reference&projects');
  await page.locator('#app').evaluate(el=>Object.assign(el.style,{position:'absolute',inset:'6px 6px 6px 180px',height:'auto'}));
  const third=page.locator('.dm-row[data-message-id="mail-3"]');await third.waitFor();await snapshot('initial');
  await third.press('Enter');await page.locator('.dm-reader').getByRole('heading',{name:'Alpha 3',exact:true}).waitFor();
  for(const width of [1788,1400,1000,1788]){
   await page.setViewportSize({width,height:653});await page.evaluate(()=>window.__mailModule.refresh());
   const s=await snapshot('selected');assert.deepEqual(s.rows.filter(r=>r.selected==='true').map(r=>r.id),['mail-3']);
   assert.equal(s.subject,'Alpha 3');assert.equal(s.controls.length,11);
  }
  assert.deepEqual(unexpected,[]);trace.status='pass';
 }finally{console.log(JSON.stringify(trace))}
});
