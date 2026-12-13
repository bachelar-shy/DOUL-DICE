import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-rea-self-note-'));
const app=createDice({database:join(dir,'fixture.sqlite')});
let browser;
try{
 const base=await app.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1788,height:653},locale:'en-US'});
 await page.goto(base);await page.getByRole('button',{name:'Continue as Minh',exact:true}).click();
 await page.locator('#text').waitFor();await page.locator('#nav-create').click();await page.locator('#create-self').click();
 await page.waitForFunction(()=>rooms.find(x=>x.id===room)?.kind==='self'&&!entryPending);
 const marker='[DICE REA draft check 2026-12-02]';
 const cdp=await page.context().newCDPSession(page);
 const trace=[];
 async function capture(label){
  const root=await cdp.send('DOM.getDocument',{depth:1});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.root.nodeId,selector:'#text'});assert.ok(nodeId);
  const {nodes}=await cdp.send('Accessibility.getPartialAXTree',{nodeId,fetchRelatives:false});
  const ax=nodes.find(n=>!n.ignored&&['textbox','text field','text area'].includes(n.role?.value));assert.ok(ax,JSON.stringify(nodes.map(n=>({role:n.role?.value,ignored:n.ignored}))));
  const raw=String(ax.value?.value??'');const dom=await page.locator('#text').inputValue();assert.equal(raw,dom);
  const row={label,role:ax.role.value,raw_utf8_bytes:Buffer.byteLength(raw,'utf8'),marker_present:raw.includes(marker),value:raw};trace.push(row);return row;
 }
 await page.locator('#text').fill(marker);const first=await capture('input');assert.equal(first.value,marker);
 await page.locator('#nav-contacts').click();await page.locator('#directory-title').waitFor();
 await page.locator('#contacts-back').click();await page.locator('#text').waitFor();
 await page.waitForFunction(()=>rooms.find(x=>x.id===room)?.kind==='self'&&!entryPending);
 const returned=await capture('return');assert.equal(returned.value,first.value);
 await page.locator('#text').fill('');const cleared=await capture('clear');assert.equal(cleared.value,'');
 console.log('EVIDENCE_252_SELF_NOTE_AX '+JSON.stringify({viewport:[1788,653],room_kind:'self',transition:'self note / Contacts / self note / clear',trace}));
 console.log('PASS actual Chromium accessibility value, exact source marker, self-note roundtrip, no send');
}finally{if(browser)await browser.close();await app.close();await rm(dir,{recursive:true,force:true})}
