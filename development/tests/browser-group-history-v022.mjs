import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-membership-'));
const app=createDice({database:join(dir,'fixture.sqlite')});
let browser;
try {
 const base=await app.start();
 const password='synthetic-'+randomUUID();
 await app.provisionBatch([
  {id:'qa-member',name:'Synthetic member',password},
  {id:'qa-manager',name:'Synthetic manager',password}
 ]);
 async function request(path,token,{method='GET',body,status=200}={}){
  const response=await fetch(base+path,{
   method,
   headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},
   body:body&&JSON.stringify(body)
  });
  assert.equal(response.status,status,method+' '+path);
  return response.json();
 }
 async function login(user){
  const path=user.startsWith('qa-')?'/api/auth/login':'/api/dev/login';
  return (await request(path,null,{method:'POST',body:{user,password}})).token;
 }
 const [owner,member,guest,manager]=await Promise.all(['minh','jiwon','qa-member','qa-manager'].map(login));
 const {room}=await request('/api/rooms',owner,{method:'POST',status:201,body:{kind:'group',name:'History synthetic group',members:['jiwon','qa-manager']}});
 const path='/api/rooms/'+room.id+'/management';
 const pagePath=path+'?history';
 const modify=(actor,body)=>request(path,actor,{method:'POST',body});
 assert.deepEqual(await request(pagePath,owner),{events:[],next_before:null});
 assert.equal(Object.hasOwn(await request(path,owner),'events'),false);
 await request(pagePath,member,{status:403});
 await request(pagePath,guest,{status:403});
 await request(pagePath+'&before=9007199254740992',owner,{status:400});
 await request(pagePath+'&before=bad',owner,{status:400});
 await modify(owner,{action:'role',user_id:'qa-manager',role:'admin'});
 await modify(manager,{action:'announcement',text:'Unrelated synthetic group audit'});
 await modify(manager,{action:'add',members:['qa-member'],user_id:'jiwon'});
 await modify(guest,{action:'leave',user_id:'jiwon'});
 await modify(owner,{action:'add',members:['qa-member']});
 await modify(owner,{action:'remove',user_id:'qa-member'});
 const initial=(await request(pagePath,manager)).events;
 assert.deepEqual(initial.map(({actor,action,affected})=>[actor,action,affected]),[
  ['Minh','remove',['Synthetic member']],
  ['Minh','add',['Synthetic member']],
  ['Synthetic member','leave',['Synthetic member']],
  ['Synthetic manager','add',['Synthetic member']]
 ]);
 await request(pagePath,guest,{status:403});
 for(let i=0;i<24;i++){
  await modify(owner,{action:'add',members:['qa-member']});
  await modify(guest,{action:'leave'});
 }
 const first=await request(pagePath,owner);
 assert.equal(first.events.length,50);
 const second=await request(pagePath+'&before='+first.next_before,owner);
 assert.equal(second.events.length,2);
 assert.equal(second.next_before,null);
 assert.equal(new Set([...first.events,...second.events].map(event=>event.seq)).size,52);
 assert.ok(first.events.at(-1).seq>second.events[0].seq);
 await modify(owner,{action:'role',user_id:'qa-manager',role:'member'});
 await request(pagePath,manager,{status:403});
 console.log('PASS membership-only audit, current group roles, leave/remove denial, normalized participants and stable pagination');

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({locale:'en-US',viewport:{width:1180,height:780}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as Minh'}).click();
 await page.locator('#rooms [data-room="'+room.id+'"]').click();
 await page.locator('#details-toggle').click();
 const entry=page.getByRole('button',{name:'View join and leave history'});
 await entry.click();
 const dialog=page.getByRole('dialog',{name:'Join and leave history'});
 await dialog.getByText('Synthetic member left the group',{exact:true}).first().waitFor();
 assert.equal(await dialog.locator('li').count(),50);
 await dialog.getByRole('button',{name:'Load more'}).click();
 await dialog.getByText('By Synthetic manager',{exact:true}).waitFor();
 assert.equal(await dialog.locator('li').count(),52);
 assert.equal(await dialog.getByRole('button',{name:'Load more'}).isVisible(),false);
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.equal(await entry.evaluate(el=>el===document.activeElement),true);
 assert.deepEqual(errors,[]);
 console.log('PASS group details modal, membership history rows, load more, Escape and restored focus');
} finally {
 if(browser)await browser.close();
 await app.close();
 await rm(dir,{recursive:true,force:true});
}
