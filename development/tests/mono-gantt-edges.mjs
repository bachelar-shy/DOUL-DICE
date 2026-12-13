import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage();await p.route('**/*',r=>r.abort());
 const source=await readFile(new URL('../apps/web/project-execution/monograph-shell.js',import.meta.url),'utf8');
 await p.setContent('<div id="track" style="position:relative;width:700px;height:40px"><span id="bar" tabindex="0" style="position:absolute;left:20%;width:30%;height:20px;background:blue"></span></div><p id="status">Original</p>');
 await p.evaluate(async url=>{
  const {phaseEdges}=await import(url);
  window.reviews=[];window.allowed=true;
  const cfg={bar:document.querySelector('#bar'),track:document.querySelector('#track'),phase:{id:'p',revision:7,name:'Phase',forecast_start:'2026-02-25',forecast_finish:'2026-03-02'},min:Date.parse('2026-02-21'),max:Date.parse('2026-03-13'),locale:'ko',status:document.querySelector('#status'),canEdit:()=>window.allowed,review:x=>reviews.push([x.forecast_start,x.forecast_finish,x.revision])};
  const other=cfg.bar.cloneNode();
  phaseEdges({...cfg,bar:other,canEdit:()=>false});if(other.dataset.resize)throw Error('unauthorized');
  phaseEdges({...cfg,bar:other,min:Date.parse('2026-02-26')});if(other.dataset.resize!=='finish')throw Error('clipped');
  phaseEdges(cfg)
 },'data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const bar=p.locator('#bar'),box=await bar.boundingBox(),y=box.y+10;
 async function drag(dx,shift,cancel=false){
  await p.mouse.move(box.x+dx,y);await p.mouse.down();await p.mouse.move(box.x+dx+shift,y,{steps:3});
  if(cancel)await p.keyboard.press('Escape');await p.mouse.up();
  assert.equal(await p.locator('#status').textContent(),'Original');assert.equal((await bar.boundingBox()).width,210)
 }
 await drag(3,-35);await drag(207,70);await drag(105,70);await drag(207,-280);await drag(3,70,true);
 await bar.press('ArrowRight');await bar.press('Shift+ArrowLeft');await bar.press('Enter');
 await p.evaluate(()=>window.allowed=false);await drag(3,-35);await bar.press('ArrowRight');
 assert.deepEqual(await p.evaluate(()=>reviews),[['2026-02-24','2026-03-02',7],['2026-02-25','2026-03-04',7],['2026-02-25','2026-02-25',7],['2026-02-26','2026-03-02',7],['2026-02-25','2026-03-01',7],['2026-02-25','2026-03-02',7]]);
 console.log('PASS G04 date drafts, edges only, month boundary, minimum day, Escape, keyboard, clipped, access revoked, revision retained');
}finally{await browser.close()}
