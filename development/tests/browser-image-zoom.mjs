import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH || 'playwright');
const dir=await mkdtemp(join(tmpdir(),'dice-image-zoom-'));
const svc=createDice({database:join(dir,'test.sqlite')});
let browser;

async function png(page,width,height){
 const data=await page.evaluate(([width,height])=>{
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const context=canvas.getContext('2d');
  context.fillStyle='#164e63';
  context.fillRect(0,0,width,height);
  context.fillStyle='#f59e0b';
  context.fillRect(width/4,height/4,width/2,height/2);
  return canvas.toDataURL().split(',')[1];
 },[width,height]);
 return Buffer.from(data,'base64');
}

function geometry(page){
 return page.locator('#viewer-stage').evaluate(stage=>{
  const img=stage.querySelector('img');
  const {left,top,width,height}=img.getBoundingClientRect();
  const viewport=stage.getBoundingClientRect();
  const padding=getComputedStyle(img.parentElement);
  return {
   width,height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,
   availableWidth:stage.offsetWidth-parseFloat(padding.paddingLeft)-parseFloat(padding.paddingRight),
   availableHeight:stage.offsetHeight-parseFloat(padding.paddingTop)-parseFloat(padding.paddingBottom),
   x:stage.scrollLeft,y:stage.scrollTop,
   maxX:stage.scrollWidth-stage.clientWidth,maxY:stage.scrollHeight-stage.clientHeight,
   left:left-viewport.left,top:top-viewport.top,
   right:viewport.left+stage.clientWidth-left-width,bottom:viewport.top+stage.clientHeight-top-height
  };
 });
}

async function assertFit(page){
 const g=await geometry(page);
 const fit=Math.min(1,g.availableWidth/g.naturalWidth,g.availableHeight/g.naturalHeight);
 assert.ok(Math.abs(g.width-fit*g.naturalWidth)<1,JSON.stringify(g));
 assert.ok(Math.abs(g.height-fit*g.naturalHeight)<1,JSON.stringify(g));
 assert.deepEqual([g.x,g.y,g.maxX,g.maxY],[0,0,0,0]);
 assert.ok(Math.abs(g.left-g.right)<1&&Math.abs(g.top-g.bottom)<1,JSON.stringify(g));
 assert.equal(await page.locator('#viewer-out').isDisabled(),true);
 assert.equal(await page.locator('#viewer-fit').isDisabled(),true);
 return g.width;
}

try{
 const base=await svc.start();
 assert.equal(new URL(base).hostname,'127.0.0.1');
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1100,height:800},locale:'en-US'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  const decode=HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode=async function(){
   await decode.call(this);
   if(this.id==='viewer-image'&&window.pauseViewerDecode){
    window.pauseViewerDecode=false;
    await new Promise(resolve=>{window.resumeViewerDecode=resolve});
   }
  };
 });
 await page.goto(base);
 await page.getByRole('button',{name:'Continue as Minh'}).click();
 await page.waitForFunction(()=>!entryPending&&readers.length===2);
 const wide=await png(page,1800,1000),tall=await png(page,720,1600);
 await page.locator('#file-input').setInputFiles([
  {name:'wide.png',mimeType:'image/png',buffer:wide},
  {name:'tall.png',mimeType:'image/png',buffer:tall},
  {name:'invalid.png',mimeType:'image/png',buffer:wide.subarray(0,33)}
 ]);
 await page.locator('#attachment-name').getByText('wide.png',{exact:true}).waitFor();
 await page.locator('#text').fill('Synthetic zoom fixture');
 await page.locator('#send').click();

 const wideThumb=page.getByRole('button',{name:'View image wide.png'});
 const zoomIn=page.locator('#viewer-in'),zoomOut=page.locator('#viewer-out');
 const actual=page.locator('#viewer-native'),fit=page.locator('#viewer-fit');
 const zoomLabel=page.locator('#viewer-zoom'),image=page.locator('#viewer-image');
 async function assertUnavailable(){
  for(const control of [zoomIn,zoomOut,actual,fit])assert.equal(await control.isDisabled(),true);
  assert.equal(await zoomLabel.textContent(),'—');
  assert.equal(await image.isHidden(),true);
 }
 await page.evaluate(()=>{window.pauseViewerDecode=true});
 await wideThumb.click();
 await page.waitForFunction(()=>typeof window.resumeViewerDecode==='function');
 await assertUnavailable();
 await page.evaluate(()=>window.resumeViewerDecode());
 await image.waitFor();
 const initialWidth=await assertFit(page);
 assert.ok(initialWidth<1800);
 const widths=[initialWidth];
 for(let step=0;step<20&&await zoomIn.isEnabled();step++){
  await zoomIn.click();
  const {width}=await geometry(page);
  assert.ok(width>widths.at(-1)*1.1,`Zoom width ${width} after ${widths.at(-1)}`);
  assert.ok(Math.abs(parseFloat(await zoomLabel.textContent())-100*width/1800)<.11);
  widths.push(width);
 }
 assert.ok(widths.length>=5,JSON.stringify(widths));
 assert.equal(widths.at(-1),7200);
 assert.equal(await zoomLabel.textContent(),'400%');
 assert.equal(await zoomIn.isDisabled(),true);

 const stage=page.locator('#viewer-stage');
 await stage.evaluate(el=>el.scrollTo(0,0));
 const start=await geometry(page);
 assert.ok(start.maxX>0&&start.maxY>0);
 assert.ok(start.left>=0&&start.top>=0);
 await stage.hover();
 await page.mouse.wheel(150,150);
 await page.waitForFunction(()=>document.getElementById('viewer-stage').scrollLeft>0&&document.getElementById('viewer-stage').scrollTop>0);
 await stage.evaluate(el=>el.scrollTo(el.scrollWidth,el.scrollHeight));
 const end=await geometry(page);
 assert.deepEqual([end.x,end.y],[end.maxX,end.maxY]);
 assert.ok(end.right>=0&&end.bottom>=0);
 console.log('PASS wide image widths in CSS px',widths.join(' → '));
 console.log('PASS both scroll ranges in CSS px',end.maxX,end.maxY);

 for(const width of widths.slice(0,-1).reverse()){
  await zoomOut.click();
  assert.equal((await geometry(page)).width,width);
 }
 assert.equal(await zoomOut.isDisabled(),true);
 assert.equal(await actual.getAttribute('aria-label'),'Actual size (100%)');
 await actual.click();
 assert.equal(await zoomLabel.textContent(),'100%');
 assert.equal((await geometry(page)).width,1800);
 assert.equal(await actual.isDisabled(),true);
 await fit.click();
 assert.equal(await assertFit(page),initialWidth);

 await zoomIn.click();
 await page.keyboard.press('ArrowRight');
 await image.waitFor();
 assert.equal(await page.locator('#viewer-counter').textContent(),'2 / 3');
 assert.equal(await page.locator('#viewer-name').textContent(),'tall.png');
 const tallDesktopWidth=await assertFit(page);
 await page.setViewportSize({width:320,height:560});
 await page.waitForFunction(width=>document.getElementById('viewer-image').getBoundingClientRect().width<width,tallDesktopWidth);
 const tallCompactWidth=await assertFit(page);
 assert.ok(tallCompactWidth<tallDesktopWidth);
 await page.evaluate(()=>setUiPreference('language','ko'));
 assert.equal(await fit.textContent(),'창에 맞춤');
 assert.equal(await actual.getAttribute('aria-label'),'원본 크기 (100%)');
 await page.evaluate(()=>setUiPreference('language','vi'));
 assert.equal(await fit.textContent(),'Vừa cửa sổ');
 assert.equal(await actual.getAttribute('aria-label'),'Kích thước gốc (100%)');
 await page.evaluate(()=>setUiPreference('language','en'));
 await actual.click();
 assert.equal((await geometry(page)).width,720);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.getElementById('viewer-image').hasAttribute('src'));
 await assertUnavailable();
 await page.getByRole('button',{name:'View image tall.png'}).click();
 await image.waitFor();
 assert.equal(await assertFit(page),tallCompactWidth);
 await page.locator('#viewer-next').click();
 await page.locator('#viewer-status').getByText('Image preview unavailable',{exact:true}).waitFor();
 await assertUnavailable();
 assert.deepEqual(errors,[]);
 console.log('PASS fit, 100%, resize, locale changes, navigation, close/reopen and decode failure');
}finally{
 if(browser)await browser.close();
 await svc.close();
 await rm(dir,{recursive:true,force:true});
}
