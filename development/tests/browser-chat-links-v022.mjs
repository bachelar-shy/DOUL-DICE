import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-chat-links-'));
const app=createDice({database:join(dir,'fixture.sqlite')});let browser;
try{
 const base=await app.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ctx=await browser.newContext({locale:'en-US',permissions:['clipboard-read','clipboard-write']});
 await ctx.route('https://example.test/**',route=>route.fulfill({contentType:'text/html',body:'<title>Synthetic link destination</title><p>Fixture destination</p>'}));
 const a=await ctx.newPage(),b=await browser.newPage({locale:'en-US'});
 const errors=[];for(const page of [a,b])page.on('pageerror',error=>errors.push(error.message));
 await Promise.all([a.goto(base),b.goto(base)]);
 await a.getByRole('button',{name:'Continue as Minh'}).click();
 await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await a.locator('#roomname').getByText('General',{exact:true}).waitFor();
 await b.locator('#roomname').getByText('General',{exact:true}).waitFor();
 const input=a.locator('#text');
 const message='URL QA: https://example.test/path?q=1&lang=ko, (https://example.test/a(b)). www.example.test/page';
 await a.evaluate(value=>navigator.clipboard.writeText(value),message);
 await input.focus();
 await input.press(await a.evaluate(()=>/Mac/.test(navigator.platform)?'Meta+V':'Control+V'));
 await a.waitForFunction(value=>document.querySelector('#text').value===value,message,{timeout:5000});
 if(process.env.DICE_LINK_BASELINE==='1'){
  await input.press('Enter');
  const bubble=b.locator('.message .bubble').filter({hasText:'URL QA:'});
  await bubble.waitFor();
  const count=await bubble.locator('a[href]').count();
  console.log(JSON.stringify({baseline_paste_exact:true,received_text:await bubble.textContent(),clickable_links:count}));
  assert.equal(count,0);
 }else{
  const draft=a.locator('#draft-links a.message-url');
  await draft.first().waitFor();
  assert.equal(await draft.count(),3);
  assert.equal(await input.inputValue(),message);
  const popupPromise=a.waitForEvent('popup');
  await draft.first().click();
  const popup=await popupPromise;
  await popup.waitForLoadState();
  assert.equal(popup.url(),'https://example.test/path?q=1&lang=ko');
  assert.equal(await popup.evaluate(()=>window.opener),null);
  assert.equal(await popup.evaluate(()=>document.referrer),'');
  await popup.close();
  assert.equal(await input.inputValue(),message);
  await input.focus();await input.press('Enter');
  const bubble=b.locator('.message .bubble').filter({hasText:'URL QA:'});
  await bubble.waitFor();
  assert.equal(await bubble.textContent(),message);
  assert.deepEqual(await bubble.locator('a.message-url').evaluateAll(els=>els.map(x=>[x.textContent,x.href])),[
   ['https://example.test/path?q=1&lang=ko','https://example.test/path?q=1&lang=ko'],
   ['https://example.test/a(b)','https://example.test/a(b)'],
   ['www.example.test/page','https://www.example.test/page']
  ]);
  assert.equal(await a.locator('#draft-links a').count(),0);
  assert.equal(await bubble.locator('a').first().getAttribute('rel'),'noopener noreferrer');
  console.log('PASS native clipboard paste, draft link click, receiver linkification, punctuation and balanced parentheses, opener/referrer protection, unchanged message text');
  const edge=await a.evaluate(()=>{
   const x=document.createElement('div'),y=document.createElement('div'),z=document.createElement('div');
   const plain='javascript:alert(1) data:text/html,abc file:///tmp/test mailto:a@example.test x@www.example.test https://user:pass@example.test/ https://example.test/safe';
   renderFormatted(x,plain);
   const text='Bold https://example.test/a tail';
   renderFormatted(y,text,[{style:'bold',start:0,end:14},{style:'italic',start:14,end:25}]);
   const code='https://example.test/code';
   renderFormatted(z,code,[{style:'code',start:0,end:code.length}]);
   return {plain:x.textContent,links:[...x.querySelectorAll('a')].map(a=>a.href),formatText:y.textContent,formatLinks:[...y.querySelectorAll('a')].map(a=>a.textContent),boldInside:y.querySelectorAll('a .fmt-bold').length,codeLinks:z.querySelectorAll('a').length,codeText:z.textContent};
  });
  assert.deepEqual(edge.links,['https://example.test/safe']);assert.equal(edge.formatText,'Bold https://example.test/a tail');assert.deepEqual(edge.formatLinks,['https://example.test/a']);assert.ok(edge.boldInside);assert.equal(edge.codeLinks,0);
  const sender=a.locator('.message').filter({has:a.locator('.bubble').filter({hasText:'URL QA:'})});
  await sender.locator('.bubble').click({button:'right'});
  await a.locator('#message-menu').getByRole('menuitem',{name:'Copy message link',exact:true}).click();
  await a.locator('#toast').getByText('Copied',{exact:true}).waitFor();
  const internal=await a.evaluate(()=>navigator.clipboard.readText());
  assert.ok(internal.startsWith(base+'/?room='));
  await input.fill('Internal QA '+internal);await input.press('Enter');
  const internalBubble=b.locator('.message .bubble').filter({hasText:'Internal QA '});
  await internalBubble.locator('a').waitFor();
  const pageCount=b.context().pages().length;
  await internalBubble.locator('a').click();
  await b.locator('.message.highlight').filter({hasText:'URL QA:'}).waitFor();
  assert.equal(b.context().pages().length,pageCount);
  assert.equal(new URL(b.url()).origin,base);
  assert.deepEqual(errors,[]);
  console.log('PASS unsafe schemes and credential URLs stay text, code/format ranges preserved, internal authenticated link jumps to original without new login');
 }
}finally{if(browser)await browser.close();await app.close();await rm(dir,{recursive:true,force:true})}
