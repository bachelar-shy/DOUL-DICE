// Fully intercepted synthetic origin. No listener, real accounts, or external sends.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const base='http://127.0.0.1/';
const account={id:'fixture-inbox',address:'recipient@example.test'};
const summary={id:'message',mailboxId:account.id,threadId:'thread',folder:'inbox',subject:'Fixture unread',
 sender:'sender@example.test',recipients:[],isRead:false,isStarred:false,sourceVersion:1,revision:1,
 receivedAt:'2026-12-12T10:00:00Z',bodyText:'Fixture body only',preview:'Fixture preview'};
const next={...summary,id:'next',subject:'Fixture next',isRead:true};
const card={kind:'mail_share',chatMessageId:'chat-message',targetId:'target',subject:'Fixture shared',
 sender:summary.sender,receivedAt:summary.receivedAt,preview:'Fixture shared preview',attachments:[]};
const host=readFileSync(new URL('../apps/web/v018/phase2-host.js',import.meta.url),'utf8');
const moduleCode=readFileSync(new URL('../apps/web/mail/mail-ui.js',import.meta.url),'utf8');
const html=`<!doctype html><meta charset="utf-8"><div id="app" data-nav="messages"><div id="phase2-workspace"></div><div id="timeline" style="height:480px"><div id="message" style="width:600px"><p id="bubble">Shared email</p></div></div></div><button id="nav-calendar"></button><button id="nav-mail"></button><button id="nav-projects"></button>
<script>
const $=id=>document.getElementById(id),uiLanguage=()=>'en',t=s=>s,icon=()=>document.createElement('i'),person={id:'fixture-reader'};
const appInfo=Promise.resolve({phase2:{mail:true}});
const api=async(path,method='GET',data)=>{
 const result=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:data&&JSON.stringify(data)});
 if(!result.ok)throw Object.assign(Error('Synthetic request denied'),{status:result.status});
 return result.json();
};
window.diceSettingsUi={};window.diceRegisterSettingsSection=()=>{};
const item={m:{id:'chat-message',typed_card_kind:'mail_share'},contents:$('message'),bubble:$('bubble')};
const rendered=new Map([['chat-message',item]]);
</script><script src="/host.js"></script>`;
const calls=[],errors=[];
let revoked=false,patches=0,readRevision=1,staleStarted,unblock;
const staleRequest=new Promise(resolve=>{staleStarted=resolve});
const release=new Promise(resolve=>{unblock=resolve});
let pauseNext=false,finishStar;
const starRelease=new Promise(resolve=>{finishStar=resolve});
let starred=false;
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const page=await browser.newPage({viewport:{width:1400,height:850},serviceWorkers:'block'});
 page.setDefaultTimeout(5000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const {pathname:path}=new URL(route.request().url()),method=route.request().method();
  if(new URL(route.request().url()).origin!==new URL(base).origin){errors.push('Unexpected origin');return route.abort()}
  const json=value=>route.fulfill({json:value});
  const deny=status=>route.fulfill({status,json:{error:'Denied'}});
  if(path==='/')return route.fulfill({contentType:'text/html',body:html});
  if(path==='/favicon.ico')return route.fulfill({status:204,body:''});
  if(path==='/host.js')return route.fulfill({contentType:'text/javascript',body:host});
  if(path==='/ui/phase2/mail/mail-ui.js')return route.fulfill({contentType:'text/javascript',body:moduleCode});
  if(path==='/ui/phase2/mail/mail.css')return route.fulfill({contentType:'text/css',body:''});
  calls.push([method,path]);
  if(path==='/api/phase2/v1/mail/chat-cards/chat-message'){
   if(pauseNext){pauseNext=false;staleStarted();await release;return json(card)}
   return revoked?deny(404):json(card);
  }
  if(path==='/api/phase2/v1/mail/shares/target')return revoked?deny(404):json({...card,bodyText:'Private shared fixture body'});
  if(path==='/api/phase2/v1/mail/accounts')return json({mailboxes:[account]});
  if(path==='/api/phase2/v1/mail/accounts/fixture-inbox/messages')return json({messages:[{...summary,revision:readRevision,isStarred:starred},next]});
  if(path==='/api/phase2/v1/mail/accounts/fixture-inbox/personal/label')return json({entries:[]});
  if(path==='/api/phase2/v1/mail/accounts/fixture-inbox/folders')return json({folders:[]});
  if(path==='/api/phase2/v1/mail/accounts/fixture-inbox/smart-inbox')return json({enabled:false});
  if(path==='/api/phase2/v1/mail/messages/message')return json({...summary,revision:readRevision,isStarred:starred});
  if(path==='/api/phase2/v1/mail/messages/next')return json(next);
  if(path==='/api/phase2/v1/mail/messages/message/state'&&method==='PATCH'){
   const state=route.request().postDataJSON();
   if(state.starred===true){
    assert.equal(state.expectedRevision,2);
    await starRelease;
    starred=true;readRevision=3;
    return json({id:summary.id,revision:3,isStarred:true});
   }
   patches++;
   assert.deepEqual(route.request().postDataJSON(),{expectedRevision:1,read:true});
   readRevision=2;
   return deny(409);
  }
  errors.push(method+' '+path);
  return deny(404);
 });
 await page.goto(base);
 await page.evaluate(()=>window.diceRenderMailCard(item));
 await page.getByRole('button',{name:'Fixture shared'}).click();
 await page.getByText('Private shared fixture body').waitFor();
 pauseNext=true;
 await page.evaluate(()=>{void window.diceRefreshMailCards()});
 const timeout=new AbortController();
 try{await Promise.race([staleRequest,delay(5000,null,{signal:timeout.signal}).then(()=>assert.fail('Revalidation did not start'))])}
 finally{timeout.abort()}
 revoked=true;
 await page.evaluate(()=>{void window.diceRefreshMailCards()});
 unblock();
 await page.locator('.dm-card-unavailable').waitFor();
 assert.equal(await page.locator('dialog[open]').count(),0);
 assert.equal(await page.evaluate(()=>document.activeElement?.matches('.dm-card[tabindex="-1"]')),true);
 assert.equal(await page.getByText('Private shared fixture body').count(),0);
 assert.equal(await page.getByRole('button',{name:'Fixture shared'}).count(),0);
 assert.equal(calls.filter(([,p])=>p.endsWith('/chat-cards/chat-message')).length,3);
 assert.equal(patches,0);

 await page.evaluate(async()=>{
  const {mountMail}=await import('/ui/phase2/mail/mail-ui.js');
  window.fixtureMail=mountMail($('phase2-workspace'),{api:(m,p,d)=>api('/api/phase2/v1'+p,m,d)});
 });
 await page.locator('.dm-row[data-message-id=message]').click();
 await page.locator('.dm-reader').getByRole('heading',{name:'Fixture unread'}).waitFor();
 await page.locator('.dm-row.dm-unread').waitFor();
 assert.equal(await page.getByRole('button',{name:'Mark read',exact:true}).count(),1);
 assert.equal(patches,1);
 assert.ok(calls.filter(([m,p])=>m==='GET'&&p.endsWith('/messages/message')).length>=2);
 const starRequest=page.waitForRequest(req=>req.method()==='PATCH'&&req.url().endsWith('/messages/message/state'));
 await page.getByRole('button',{name:'Star',exact:true}).click();
 await starRequest;
 await page.locator('.dm-row[data-message-id=next]').click();
 await page.locator('.dm-reader').getByRole('heading',{name:'Fixture next'}).waitFor();
 await page.evaluate(()=>window.fixtureMail.refresh());
 const oldReads=calls.filter(([m,p])=>m==='GET'&&p.endsWith('/messages/message')).length;
 const listUpdate=page.waitForResponse(resp=>resp.url().includes('/fixture-inbox/messages?'));
 finishStar();
 await listUpdate;
 assert.equal(calls.filter(([m,p])=>m==='GET'&&p.endsWith('/messages/message')).length,oldReads);
 assert.equal(await page.locator('.dm-reader').getByRole('heading',{name:'Fixture next'}).count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS mail revocation queue and authoritative unread recovery',JSON.stringify({browser:browser.version(),calls}));
}finally{unblock();finishStar();await browser.close()}
