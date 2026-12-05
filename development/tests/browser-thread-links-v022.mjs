import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-thread-links-'));
const app=createDice({database:join(dir,'fixture.sqlite')});
let browser;

try {
 const base=await app.start();
 async function api(path,{token,method='GET',body,status=200}={}){
  const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});
  assert.equal(response.status,status,method+' '+path);
  return response.json();
 }
 async function login(user){
  return (await api('/api/dev/login',{method:'POST',body:{user}})).token;
 }
 const [minh,jiwon]=await Promise.all([login('minh'),login('jiwon')]);
 const {room}=await api('/api/rooms',{token:minh,method:'POST',status:201,body:{kind:'group',name:'Synthetic thread link QA',members:['jiwon']}});
 const path='/api/rooms/'+room.id+'/messages';
 async function send(endpoint,text){
  return api(endpoint,{token:minh,method:'POST',status:201,body:{text,client_id:randomUUID()}});
 }
 const {message:root}=await send(path,'Synthetic thread root');
 const {message:otherRoot}=await send(path,'Different synthetic root');
 const thread=path+'/'+root.id+'/thread';
 const {reply}=await send(thread,'Exact initial reply');
 for(let idx=0;idx<15;idx++)await send(thread,'Later synthetic reply '+idx);
 const check=(parent,child)=>path+'/'+parent+'/link-check?'+new URLSearchParams({thread:child});
 const verify=(token,parent,child,status)=>api(check(parent,child),{token,status});
 await verify(jiwon,root.id,reply.id,200);
 await verify(jiwon,otherRoot.id,reply.id,404);
 await verify(jiwon,root.id,'malformed',400);
 await verify(undefined,root.id,reply.id,401);

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const writer=await browser.newContext({locale:'en-US',permissions:['clipboard-read','clipboard-write']});
 const sender=await writer.newPage();
 const receiver=await browser.newPage({locale:'en-US'});
 const errors=[];
 for(const page of [sender,receiver])page.on('pageerror',error=>errors.push(error.message));
 await sender.goto(base);
 await sender.getByRole('button',{name:'Continue as Minh'}).click();
 await sender.locator('#rooms [data-room="'+room.id+'"]').click();
 const initial=sender.locator('.message').filter({has:sender.getByText('Synthetic thread root',{exact:true})});
 await initial.locator('.thread-link').click();
 const selected=sender.locator('.thread-message').filter({hasText:'Exact initial reply'});
 await selected.getByRole('button',{name:'Copy thread reply link'}).click();
 await sender.locator('#toast').getByText('Copied',{exact:true}).waitFor();
 const copied=new URL(await sender.evaluate(()=>navigator.clipboard.readText()));
 assert.equal(copied.origin,base);
 assert.deepEqual(Object.fromEntries(copied.searchParams),{room:room.id,message:root.id,thread:reply.id});

 await receiver.goto(copied.href);
 await receiver.getByRole('button',{name:'Continue as Jiwon'}).click();
 const target=receiver.locator('.thread-message.thread-link-target').filter({hasText:'Exact initial reply'});
 await target.waitFor();
 assert.equal(await receiver.locator('#thread-root').getByText('Synthetic thread root',{exact:true}).count(),1);
 assert.ok(await target.evaluate(el=>el===document.activeElement&&el.offsetTop<el.parentElement.scrollTop+el.parentElement.clientHeight));
 assert.equal((await api(thread,{token:jiwon})).last_read,0);
 console.log('PASS copy actual URL, fresh member opens and centers exact early reply, thread unread cursor preserved');

 await api('/api/rooms/'+room.id+'/management',{token:minh,method:'POST',body:{action:'policy',manager_invites_only:true,restrict_sharing:true}});
 await selected.getByRole('button',{name:'Copy thread reply link'}).waitFor({state:'detached'});
 await api('/api/rooms/'+room.id+'/management',{token:minh,method:'POST',body:{action:'remove',user_id:'jiwon'}});
 await verify(jiwon,root.id,reply.id,403);
 await api(path+'/'+root.id+'/recall',{token:minh,method:'POST',body:{}});
 await verify(minh,root.id,reply.id,409);
 assert.deepEqual(errors,[]);
 console.log('PASS room policy hides copy, mismatched root rejected, removed member and recalled root denied');
} finally {
 if(browser)await browser.close();
 await app.close();
 await rm(dir,{recursive:true,force:true});
}
