import assert from 'node:assert/strict';import {mkdtemp,rm,mkdir,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRequire} from 'node:module';import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-file-hover-'));const svc=createDice({database:join(dir,'test.sqlite'),uiVersion:process.env.DICE_TEST_UI||'v018'});let browser;
const fileNames=['2026-12_QA_Business_Invoice_A0123-0012.pdf','2026-12_QA_Receipt.pdf'];
try{
 const base=await svc.start();browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:{width:1540,height:900},locale:'en-US',colorScheme:'light',acceptDownloads:true}),b=await browser.newPage({viewport:{width:1540,height:900},locale:'en-US',colorScheme:'dark'});
 const errors=[];for(const p of [a,b]){p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message))}
 await Promise.all([a.goto(base),b.goto(base)]);await a.locator('[data-user=minh]').click();await b.locator('[data-user=jiwon]').click();
 await a.waitForFunction(()=>!entryPending&&readers.length===2);await b.waitForFunction(()=>!entryPending&&readers.length===2);
 const evidence=process.env.DICE_UI_EVIDENCE;if(evidence)await mkdir(evidence,{recursive:true});
 const bytes=Buffer.from('%PDF-1.4\nSynthetic test attachment; no private invoice content.\n');
 await a.locator('#file-input').setInputFiles(fileNames.map(name=>({name,mimeType:'application/pdf',buffer:bytes})));await a.locator('#attachment-name').getByText(fileNames[1],{exact:true}).waitFor();
 await a.locator('#send').click();
 const group=p=>p.locator('.message').filter({has:p.locator('.file-name').getByText(fileNames[0],{exact:true})});
 const am=group(a),bm=group(b);await am.locator('.file-card').nth(1).waitFor();await bm.locator('.file-card').nth(1).waitFor();
 for(const m of [am,bm]){
  assert.equal(await m.locator('.bubble').isVisible(),false);
  assert.deepEqual(await m.locator('.file-name').allTextContents(),fileNames);
  assert.deepEqual(await m.locator('.file-type-mark').allTextContents(),['PDF','PDF']);
  const visible=await m.innerText();for(const name of fileNames)assert.equal(visible.split(name).length-1,1);
 }
 async function geometry(p,m,part,expected,label){
  const card=m.locator('.file-card').nth(part);await card.hover();
  await p.waitForFunction(()=>[...document.querySelectorAll('.msg-actions')].some(e=>getComputedStyle(e).visibility==='visible'&&Number(getComputedStyle(e).opacity)>.95));
  const result=await card.evaluate(c=>{
   const t=c.closest('.message-surface').querySelector('.msg-actions'),r=t.getBoundingClientRect(),b=c.getBoundingClientRect(),v=document.getElementById('timeline'),bounds=v.getBoundingClientRect();
   return {side:t.dataset.side,buttonWidth:t.querySelector('button').getBoundingClientRect().width,buttonHeight:t.querySelector('button').getBoundingClientRect().height,width:r.width,height:r.height,rightGap:r.left-b.right,leftGap:b.left-r.right,topDelta:r.top-b.top,within:r.left>=bounds.left-1&&r.right<=bounds.left+v.clientWidth+1&&r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1,cardWidth:b.width,overflow:v.scrollWidth>v.clientWidth+1}
  });
  assert.equal(result.side,expected,label+JSON.stringify(result));assert.equal(result.buttonWidth,21);assert.equal(result.buttonHeight,21);assert.ok(result.width<=109&&result.height<=23);assert.ok(result.within&&!result.overflow,label+JSON.stringify(result));
  if(expected!=='corner'){assert.ok(Math.abs(result.topDelta)<=1,label+JSON.stringify(result));assert.ok(Math.abs((expected==='right'?result.rightGap:result.leftGap)-3)<=1,label+JSON.stringify(result))}
  if(evidence)await p.screenshot({path:join(evidence,label+'.png')});
  console.log(label,JSON.stringify(result));return result
 }
 await geometry(a,am,0,'right','file-own-left');
 await geometry(a,am,1,'right','file-second-left');
 await a.evaluate(()=>setWorkflowPreference('alignment','split'));await geometry(a,am,0,'left','file-own-right');
 await b.evaluate(()=>setWorkflowPreference('alignment','split'));await geometry(b,bm,1,'right','file-incoming-dark');
 const before=await am.locator('.file-card').first().boundingBox();
 await a.locator('.meta').first().hover();await am.locator('.msg-actions').waitFor({state:'hidden',timeout:1500});assert.equal(await am.locator('.msg-actions').isVisible(),false);
 const after=await am.locator('.file-card').first().boundingBox();assert.deepEqual(before,after,'hover must not shift the card');
 // A genuine caption must remain visible; do not remove arbitrary text just because it contains a filename.
 await a.locator('#file-input').setInputFiles({name:'QA-caption.pdf',mimeType:'application/pdf',buffer:bytes});await a.locator('#attachment-name').getByText('QA-caption.pdf',{exact:true}).waitFor();await a.locator('#text').fill('Please review this invoice.');await a.locator('#send').click();
 const caption=a.locator('.message').filter({has:a.locator('.bubble').getByText('Please review this invoice.',{exact:true})});await caption.locator('.file-card').waitFor();assert.equal(await caption.locator('.bubble').isVisible(),true);
 // Test a short normal text bubble as well, in split alignment.
 await a.locator('#text').fill('Short text QA');await a.locator('#send').click();const normal=a.locator('.message').filter({has:a.locator('.bubble').getByText('Short text QA',{exact:true})});await normal.locator('.bubble').hover();
 const right=await normal.locator('.message-surface').evaluate(s=>{const b=s.getBoundingClientRect(),t=s.querySelector('.msg-actions').getBoundingClientRect();return{side:s.querySelector('.msg-actions').dataset.side,gap:b.left-t.right,y:t.top-b.top}});
 assert.equal(right.side,'left');assert.ok(Math.abs(right.gap-3)<=1&&Math.abs(right.y)<=1,JSON.stringify(right));
 await a.setViewportSize({width:850,height:850});await a.waitForTimeout(250);await am.locator('.file-card').first().hover();
 const narrow=await am.locator('.file-card').first().evaluate(c=>{const r=c.closest('.message-surface').querySelector('.msg-actions').getBoundingClientRect(),v=document.getElementById('timeline'),b=v.getBoundingClientRect();return{side:c.closest('.message-surface').querySelector('.msg-actions').dataset.side,inside:r.left>=b.left-1&&r.right<=b.left+v.clientWidth+1,overflow:v.scrollWidth>v.clientWidth+1}});
 if(narrow.overflow){console.log('overflow diagnostic',await a.evaluate(()=>{const v=$('timeline'),b=v.getBoundingClientRect();return {bounds:{left:b.left,right:b.right,client:v.clientWidth,scroll:v.scrollWidth},items:[...v.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.right>b.left+v.clientWidth+1||r.left<b.left-1}).map(e=>({cls:e.className?.baseVal??e.className,rect:e.getBoundingClientRect().toJSON(),display:getComputedStyle(e).display,position:getComputedStyle(e).position,visibility:getComputedStyle(e).visibility})).slice(0,25)}}))}assert.ok(narrow.inside&&!narrow.overflow,JSON.stringify(narrow));if(evidence)await a.screenshot({path:join(evidence,'file-narrow.png')});console.log('narrow',JSON.stringify(narrow));
 // Exact file bytes remain downloadable after the visual redesign.
 const event=a.waitForEvent('download');await am.locator('.file-card').first().locator('.file-download').click();assert.deepEqual(await readFile(await(await event).path()),bytes);
 assert.deepEqual(errors,[]);console.log('PASS file-only names once, caption preserved, both alignments, per-card hover, compact controls, no reflow, dark and narrow layouts, exact download');
}finally{if(browser)await browser.close();await svc.close();await rm(dir,{recursive:true,force:true})}
