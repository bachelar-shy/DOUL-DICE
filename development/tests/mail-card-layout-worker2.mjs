import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {withModuleBrowser} from './browser-mail-fixture.mjs';
// Content-only synthetic fixture, not a provider message or an auth substitute.
const matrix=[];
for(const kind of ['mail_share','mail_assistant']){
 const widths=kind==='mail_share'?[607,500,300,259]:[605,476,276,235];
 const value={kind,chatMessageId:'synthetic-card',targetId:'synthetic-target',messageId:'synthetic-source',subject:'Review of a deliberately long synthetic project message for layout measurement without employee data',sender:'fixture-long-sender-address@example.test',preview:('Long synthetic preview paragraph for layout measurement only. ').repeat(20),receivedAt:'2026-12-06T02:00:00Z',attachments:[]};
 await withModuleBrowser({actor:'layout-fixture',route:async()=>value},async(page,base)=>{
  for(const locale of ['en','ko','vi'])for(const dark of [0,1]){
   const params=kind==='mail_share'?'chat-card=synthetic-card':'notification=synthetic-notice';
   await page.goto(base+'?'+params+'&locale='+locale+'&dark='+dark);
   await page.locator('.dm-card-title').waitFor();
   for(const width of widths){
    await page.locator('#cards').evaluate((el,w)=>el.style.width=w+'px',width);
    const m=await page.locator('.dm-card').evaluate(c=>({width:c.getBoundingClientRect().width,height:c.getBoundingClientRect().height,previewWidth:c.querySelector('.dm-card-preview').getBoundingClientRect().width,previewHeight:c.querySelector('.dm-card-preview').getBoundingClientRect().height,actions:c.querySelector('.dm-card-actions')?getComputedStyle(c.querySelector('.dm-card-actions')).flexDirection:null,scrollWidth:c.scrollWidth,clientWidth:c.clientWidth}));
    assert.ok(Math.abs(m.width-width)<=1);assert.ok(Math.abs(m.previewWidth-(width-26))<=1);assert.ok(m.previewHeight<=90&&m.previewHeight>0);assert.ok(m.scrollWidth<=m.clientWidth+1);
    if(kind==='mail_assistant')assert.equal(m.actions,width<=300?'column':'row');
    matrix.push({kind,locale,dark,availableColumn:width,...m});
   }
   if(process.env.DICE_WORKER2_CAPTURE_DIR&&locale==='vi'&&dark===1)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-card-'+kind+'-narrow-vi-dark.png'});
  }
 });
}
assert.equal(matrix.length,48);
if(process.env.DICE_WORKER2_CAPTURE_DIR)await writeFile(process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-card-reference-geometry-worker2.json',JSON.stringify(matrix,null,2));
console.log('PASS J-W2-14 48 reference-column geometry combinations, long synthetic content, width/inset/preview/stacking, KR/VI/EN and themes');
