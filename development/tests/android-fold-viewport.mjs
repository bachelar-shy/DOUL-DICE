// Isolated resize fixture: no server, login, device or outbound traffic.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE) : 'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-background-networking']});
try {
 const p=await browser.newPage({viewport:{width:384,height:832},isMobile:true,hasTouch:true,offline:true});
 const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>requests.push(r.method()));
 await p.setContent('<html data-dice-mobile="true"><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="app" data-nav="messages" data-mobile-subpage="true"><div class="rail"></div><div class="sidebar"></div><div id="nav-divider"></div><div id="list-divider"></div><main class="chat" data-room="fixture"><textarea id="text"></textarea><input type="file" id="file"></main></div></body></html>');
 for (const css of ['shell','messenger']) await p.addStyleTag({content:readFileSync(new URL('../apps/web/mobile/'+css+'.css',import.meta.url),'utf8')});
 const core=readFileSync(new URL('../apps/web/v018/core.js', import.meta.url),'utf8');
 const handler="window.addEventListener('resize',applyPanels);";
 assert.ok(core.includes(handler));
 await p.addScriptTag({content:core.slice(0,core.indexOf(handler)+handler.length)});
 await p.fill('#text','안녕 · chưa gửi');
 await p.setInputFiles('#file',{name:'mock.png',mimeType:'image/png',buffer:Buffer.from([137,80,78,71])});
 for (const width of [840,384,840,384]) {
  await p.setViewportSize({width,height:832});
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  assert.equal(await p.locator('main.chat[data-room=fixture]').isVisible(),true);
  assert.equal(await p.inputValue('#text'),'안녕 · chưa gửi');
  assert.deepEqual(await p.locator('#file').evaluate(async el=>[el.files[0].name,...new Uint8Array(await el.files[0].arrayBuffer())]),['mock.png',137,80,78,71]);
  console.log('PASS synthetic chat, text and file at '+width);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('PASS no requests or script errors');
} finally { await browser.close(); }
