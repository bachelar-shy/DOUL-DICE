import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-quote-browser-'));
const service=createDice({database:join(dir,'fixture.sqlite')});
let browser;
try{
  const base=await service.start();
  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
  const sender=await browser.newPage({locale:'en-US',viewport:{width:1280,height:800}});
  const reader=await browser.newPage({locale:'en-US',viewport:{width:1280,height:800}});
  const errors=[];
  for(const page of [sender,reader])page.on('pageerror',error=>errors.push(error.message));
  async function login(page,name){await page.getByRole('button',{name:'Continue as '+name}).click();await page.locator('#roomname').filter({hasText:'General'}).waitFor();}
  await Promise.all([sender.goto(base),reader.goto(base)]);
  await Promise.all([login(sender,'Minh'),login(reader,'Jiwon')]);
  const original='🧱 Alpha BETA Gamma';
  await sender.locator('#text').fill(original);
  await sender.locator('#send').click();
  const bubble=reader.locator('.bubble').getByText(original,{exact:true});
  const source=reader.locator('.message').filter({has:reader.getByText(original,{exact:true})});
  const indicator=source.locator('.quote-draft-dot');
  async function openPartial(){
    await bubble.waitFor();
    const rect=await bubble.evaluate(node=>{
      const text=node.firstChild;
      const start=text.data.indexOf('BETA');
      const range=document.createRange();
      range.setStart(text,start);
      range.setEnd(text,start+4);
      return range.getBoundingClientRect().toJSON();
    });
    await reader.mouse.move(rect.left,rect.y+rect.height/2);
    await reader.mouse.down();
    await reader.mouse.move(rect.right,rect.y+rect.height/2,{steps:5});
    await reader.mouse.up();
    assert.equal(await reader.evaluate(()=>getSelection().toString()),'BETA');
    await reader.mouse.click(rect.left+rect.width/2,rect.y+rect.height/2,{button:'right'});
    await reader.locator('#message-menu').getByRole('menuitem',{name:'Reply',exact:true}).click();
    await reader.getByText('Reply to Minh: BETA',{exact:true}).waitFor();
  }
  await openPartial();
  await reader.locator('#text').fill('Partial quote draft');
  await reader.locator('#cancel-reply').click();
  await indicator.waitFor({state:'visible'});
  assert.equal(await reader.locator('#text').inputValue(),'');
  await reader.reload();
  await login(reader,'Jiwon');
  await indicator.waitFor({state:'visible'});
  await openPartial();
  assert.equal(await reader.locator('#text').inputValue(),'Partial quote draft');
  await indicator.waitFor({state:'hidden'});
  await reader.reload();
  await login(reader,'Jiwon');
  await reader.getByText('Reply to Minh: BETA',{exact:true}).waitFor();
  assert.equal(await reader.locator('#text').inputValue(),'Partial quote draft');

  await reader.locator('#send').click();
  const recipientReply=sender.locator('.message').filter({hasText:'Partial quote draft'});
  await recipientReply.locator('.reply-quote').getByText('Minh: BETA',{exact:true}).waitFor();
  await sender.locator('.bubble').getByText(original,{exact:true}).click({button:'right'});
  await sender.locator('#message-menu').getByRole('menuitem',{name:'Edit',exact:true}).click();
  await sender.getByRole('textbox',{name:'Edit message'}).fill('Revised source');
  await sender.getByRole('button',{name:'Save edit'}).click();
  await recipientReply.locator('.reply-quote').getByText('Unavailable',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS text selection, partial sending, original edit privacy, close marker and quote-draft restoration through reload');
}finally{if(browser)await browser.close();await service.close();await rm(dir,{recursive:true,force:true})}
