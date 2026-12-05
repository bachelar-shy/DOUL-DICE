import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-receipts-'));
const app=createDice({database:join(dir,'fixture.sqlite')});
let browser;
try{
  const base=await app.start();
  const password='synthetic-'+randomUUID();
  await app.provisionBatch([{id:'receipt-sample',name:'Receipt Sample',password}]);
  async function request(path,{token,method='GET',body,status=200}={}){
    const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});
    assert.equal(res.status,status,path);
    return res.json();
  }
  const demo=async user=>(await request('/api/dev/login',{method:'POST',body:{user}})).token;
  const [sender,reader,secondSession,other]=await Promise.all([
    demo('minh'),demo('jiwon'),demo('jiwon'),
    request('/api/auth/login',{method:'POST',body:{user:'receipt-sample',password}}).then(r=>r.token)
  ]);
  const {room}=await request('/api/rooms',{token:sender,method:'POST',status:201,body:{kind:'group',name:'Receipt test group',members:['jiwon','receipt-sample']}});
  const roomPath='/api/rooms/'+room.id;
  const mark=async(token,seq)=>request(roomPath+'/read',{token,method:'POST',body:{seq}});
  const messageText='Receipt test message';
  const {message}=await request(roomPath+'/messages',{token:sender,method:'POST',status:201,body:{client_id:randomUUID(),text:messageText}});
  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
  const page=await browser.newPage({viewport:{width:1100,height:650},locale:'en-US'});
  page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  await page.getByRole('button',{name:'Continue as Minh'}).click();
  await page.locator('#rooms [data-room="'+room.id+'"]').click();
  const msg=page.locator('.message').filter({hasText:messageText});
  const receipt=msg.locator('.receipt');
  const dialog=page.getByRole('dialog',{name:'Read details'});
  const ratio=()=>receipt.locator('.receipt-count').textContent();
  const wait=state=>msg.locator('.receipt[data-state="'+state+'"]').waitFor();
  const headings=()=>dialog.locator('.receipt-heading').allTextContents();
  const geometry=async()=>{
    await dialog.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const panel=await dialog.boundingBox(),anchor=await receipt.boundingBox(),viewport=page.viewportSize();
    assert.ok(panel.x>=7&&panel.y>=7&&panel.x+panel.width<=viewport.width-7&&panel.y+panel.height<=viewport.height-7,JSON.stringify({panel,anchor,viewport}));
    assert.ok(Math.min(Math.abs(panel.y-anchor.y-anchor.height),Math.abs(anchor.y-panel.y-panel.height))<=9,JSON.stringify({panel,anchor,viewport}));
  };
  await wait('none');
  assert.equal(await ratio(),'0/2');
  const noneIcon=await receipt.locator('svg').innerHTML();
  await receipt.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  assert.deepEqual(await headings(),['Read · 0','Not read · 2']);
  assert.equal(await dialog.locator('section[data-read=false] li').count(),2);
  await geometry();

  await mark(reader,message.seq);
  await wait('partial');
  await dialog.getByRole('heading',{name:'Read · 1',exact:true}).waitFor();
  assert.equal(await ratio(),'1/2');
  const partialIcon=await receipt.locator('svg').innerHTML();
  assert.notEqual(partialIcon,noneIcon);
  await mark(secondSession,message.seq);
  assert.equal(await ratio(),'1/2');
  assert.equal(await dialog.locator('section[data-read=true] li').count(),1);

  await mark(other,message.seq);
  await wait('all');
  await dialog.getByRole('heading',{name:'Read · 2',exact:true}).waitFor();
  assert.equal(await ratio(),'2/2');
  assert.notEqual(await receipt.locator('svg').innerHTML(),partialIcon);
  assert.equal(await dialog.locator('section[data-read=true] li').count(),2);
  assert.equal(await dialog.locator('section[data-read=false] li').count(),0);
  await page.setViewportSize({width:375,height:600});
  await geometry();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await page.locator('.message[data-message-id="'+message.id+'"] .receipt:focus[aria-expanded="false"]').waitFor();

  await request(roomPath+'/management',{token:sender,method:'POST',body:{action:'remove',user_id:'receipt-sample'}});
  await receipt.getByText('1/1',{exact:true}).waitFor();
  await request(roomPath+'/management',{token:sender,method:'POST',body:{action:'add',members:['receipt-sample']}});
  await wait('partial');
  assert.equal(await ratio(),'1/2');

  await receipt.click();
  await dialog.waitFor();
  await request(roomPath+'/messages/'+message.id+'/recall',{token:sender,method:'POST',body:{}});
  await dialog.waitFor({state:'hidden'});
  await receipt.waitFor({state:'hidden'});
  await page.setViewportSize({width:1100,height:650});
  const direct=(await request('/api/rooms',{token:sender,method:'POST',status:201,body:{kind:'direct',members:['jiwon']}})).room;
  const directPath='/api/rooms/'+direct.id;
  const dm=(await request(directPath+'/messages',{token:sender,method:'POST',status:201,body:{client_id:randomUUID(),text:'Direct receipt message'}})).message;
  await page.locator('#rooms [data-room="'+direct.id+'"]').click();
  const directReceipt=page.locator('.message').filter({hasText:'Direct receipt message'}).locator('.receipt');
  assert.equal(await directReceipt.locator('.receipt-count').count(),0);
  await request(directPath+'/read',{token:reader,method:'POST',body:{seq:dm.seq}});
  await directReceipt.and(page.locator('[data-state="all"][aria-label*="Read by Jiwon"]')).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS group read states, live deduplication, responsive anchored dialog, focus, membership and recall; direct receipts preserved');
}finally{
  if(browser)await browser.close();
  await app.close();
  await rm(dir,{recursive:true,force:true});
}
