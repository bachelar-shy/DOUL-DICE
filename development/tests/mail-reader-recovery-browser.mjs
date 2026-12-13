import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-mail-fixture.mjs';

const mailbox={id:'fixture-mailbox',address:'reader@example.test'};
const accountPath='/mail/accounts/'+mailbox.id;
const messages=[
 {id:'alpha-new',subject:'Alpha newer',sender:'one@example.test'},
 {id:'alpha-old',subject:'Alpha older',sender:'two@example.test'},
 {id:'beta',subject:'Beta',sender:'one@example.test'}
].map((message,index)=>({...message,mailboxId:mailbox.id,folder:'inbox',
 recipients:[],isRead:true,revision:1,sourceVersion:1,bodyText:'Synthetic message body',
 receivedAt:new Date(Date.UTC(2026,11,13-index)).toISOString()}));
let accountFailed=true;
let detailFailed=false;
const calls=[];
const unexpected=[];
const fail=()=>{throw Object.assign(new Error('Synthetic transient failure'),{status:503})};
await withModuleBrowser({actor:'mail-recovery-fixture',route({method,url}){
 const path=url.pathname.replace('/api/phase2/v1','');
 calls.push([method,path]);
 if(method==='GET'){
  if(path==='/mail/accounts')return accountFailed?fail():{mailboxes:[mailbox]};
  if(path===accountPath+'/personal/label')return {entries:[]};
  if(path===accountPath+'/folders')return {folders:[]};
  if(path===accountPath+'/smart-inbox')return {enabled:false};
  if(path===accountPath+'/messages'){
   const query=url.searchParams.get('query').toLowerCase();
   const from=url.searchParams.get('from');
   return {messages:messages.filter(message=>message.subject.toLowerCase().includes(query)&&(!from||from===message.sender))};
  }
  if(path==='/mail/messages/alpha-new')return detailFailed?fail():messages[0];
 }
 unexpected.push([method,path]);
 throw new Error('Unexpected synthetic request');
}},async (page,base)=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'?reference');
 await page.locator('#app').evaluate(element=>Object.assign(element.style,{position:'absolute',inset:'6px 6px 6px 180px',height:'auto'}));
 const rows=page.locator('.dm-row');
 const row=page.locator('[data-message-id=alpha-new]');
 const search=page.getByRole('searchbox',{name:'Search mail'});
 const accountRetry=page.locator('.dm-status .dm-read-retry');
 const filter=page.getByRole('button',{name:'Filter',exact:true});
 await accountRetry.waitFor();
 assert.equal(await rows.count(),0);
 assert.ok(await filter.isDisabled());
 const layout=await search.evaluate(input=>{
  const style=getComputedStyle(input);
  const canvas=document.createElement('canvas').getContext('2d');
  canvas.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const available=input.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  const gear=document.querySelector('.dm-settings-button').getBoundingClientRect();
  return {available,placeholder:canvas.measureText(input.placeholder).width,gear:[gear.width,gear.height]};
 });
 assert.ok(layout.available>=layout.placeholder,JSON.stringify(layout));
 assert.ok(layout.gear.every(size=>size>=24),JSON.stringify(layout));

 accountFailed=false;
 await accountRetry.press('Enter');
 await row.waitFor();
 const visibleIds=()=>rows.evaluateAll(elements=>elements.map(element=>element.dataset.messageId));
 async function expectIds(ids){
  await page.waitForFunction(expected=>JSON.stringify([...document.querySelectorAll('.dm-row')]
   .map(element=>element.dataset.messageId))===JSON.stringify(expected),ids);
  assert.deepEqual(await visibleIds(),ids);
 }
 await search.fill('Alpha');
 await expectIds(['alpha-new','alpha-old']);
 assert.ok(await search.evaluate(element=>element===document.activeElement));
 await filter.click();
 await page.getByLabel('Exact sender address').fill('two@example.test');
 await page.getByRole('button',{name:'Apply filters'}).click();
 await expectIds(['alpha-old']);
 await page.getByRole('button',{name:'Filter (1)',exact:true}).click();
 await page.getByRole('button',{name:'Clear filters'}).click();
 await expectIds(['alpha-new','alpha-old']);
 await search.fill('missing');
 await page.getByText('No messages',{exact:true}).waitFor();
 await expectIds([]);
 assert.ok(await search.evaluate(element=>element===document.activeElement));
 await search.fill('');
 await expectIds(['alpha-new','alpha-old','beta']);

 const reader=page.locator('.dm-reader');
 const detailRetry=reader.getByRole('button',{name:'Retry'});
 const back=reader.getByRole('button',{name:'Back to list'});
 for(const [width,layout] of [[720,'preview'],[1366,'list']]){
  await page.setViewportSize({width,height:768});
  await page.evaluate(layout=>window.__mailModule.applyPreferences({layout}),layout);
  await page.waitForFunction(()=>document.querySelector('.dm-status').textContent==='');
  await row.waitFor();
  detailFailed=true;
  await row.press('Enter');
  await detailRetry.waitFor();
  assert.ok(await reader.isVisible());
  assert.equal(await reader.getByText('Synthetic message body',{exact:true}).count(),0);
  await back.press('Enter');
  await row.waitFor();
  assert.ok(await row.evaluate(element=>element===document.activeElement));
  await row.press('Enter');
  await detailRetry.waitFor();
  detailFailed=false;
  await detailRetry.press('Enter');
  await reader.getByRole('heading',{name:'Alpha newer',exact:true}).waitFor();
  assert.ok(await reader.evaluate(element=>element===document.activeElement));
  await back.press('Enter');
  await row.waitFor();
  assert.ok(await row.evaluate(element=>element===document.activeElement));
 }
 assert.deepEqual(unexpected,[]);
 assert.ok(calls.every(([method])=>method==='GET'));
 console.log(JSON.stringify({layout,search:'ordered query, sender filter, clear and no-hit',
  recovery:'account and detail recovery; keyboard focus returned; GET only'}));
});
