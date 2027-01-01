// UI-only test against a disposable real PostgreSQL control plane.
// Media is intentionally disabled; no camera, mic, real accounts or external calls.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {Pool} from 'pg';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {createPostgresMeetings} from '../services/postgres-meetings.mjs';
const run=promisify(execFile),name='dice-meeting-ui-qa-'+randomBytes(6).toString('hex'),password=randomBytes(24).toString('hex');
const tmp=await mkdtemp(join(tmpdir(),'dice-meeting-ui-qa-')),out=resolve(process.argv[2]);
await mkdir(out,{recursive:true});
let started=false,pool,svc,browser;
try{
 await run('docker',['run','--pull=never','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','384m','--cpus','1','--tmpfs','/var/lib/postgresql/data:rw,size=256m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=dice_meeting_ui_fixture','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});
 started=true;const address=(await run('docker',['port',name,'5432/tcp'])).stdout.trim();assert.match(address,/^127\.0\.0\.1:\d+$/);
 pool=new Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password,database:'dice_meeting_ui_fixture',max:6,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 for(let i=0;;i++){try{await pool.query('SELECT 1');break}catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,200))}}
 for(const f of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18','meetings-schema-v1','admin-policy-schema-v19','admin-organization-schema-v20','admin-invitation-schema-v21','admin-governance-schema-v22'])await pool.query(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 await pool.query("INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon'),('qa-other','Outside QA')");
 const core=createPostgresMessages(pool),media={browserOrigin:'ws://127.0.0.1:1',recordingAvailable:false,ready:async()=>{throw Error('Media intentionally disabled in UI fixture')},closeRoom:async()=>{},participants:async()=>[]};
 const meetings=createPostgresMeetings(pool,{media,createGroupInTransaction:core.createMeetingGroupInTransaction});
 svc=createDice({database:join(tmp,'auth.sqlite'),postgresCore:core,postgresWebFixture:true,meetingService:meetings,uiVersion:'v024'});
 await svc.provision({id:'qa-other',name:'Outside QA',password:randomBytes(24).toString('hex')});
 const base=await svc.start();
 async function req(path,token,body,status=200){const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});const r=await response.json();assert.equal(response.status,status,path+' '+(r.error||''));return r}
 const A=(await req('/api/dev/login',null,{user:'minh'})).token,B=(await req('/api/dev/login',null,{user:'jiwon'})).token;
 const room=(await req('/api/rooms',A,{kind:'direct',members:['jiwon']},201)).room,other=(await req('/api/rooms',B,{kind:'direct',members:['qa-other']},201)).room;
 const create=async(actor,r,title)=>(await req('/api/meetings',actor,{room_id:r.id,kind:'meeting',mode:'video',title,starts_at:new Date(Date.now()+86400000).toISOString(),operation_id:randomUUID()},201)).meeting;
 const first=await create(A,room,'Synthetic scheduled meeting A'),second=await create(A,room,'Synthetic scheduled meeting B'),past=await create(A,room,'Synthetic cancelled meeting');await req('/api/meetings/'+past.id,A,{action:'cancel'});
 const hidden=await create(B,other,'Synthetic outside meeting');await req('/api/meetings/'+hidden.id,A,undefined,403);
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US'});page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.locator('[data-user=minh]').click();await page.locator('#app:not(.hidden)').waitFor();
 await page.evaluate(()=>{document.querySelector('#feed-column').inert=true;document.querySelector('#phase2-main').inert=true});
 await page.locator('#mtg-open').click();
 const list=page.locator('#mtg-list'),item=id=>list.locator('.mtg-list-item[data-meeting-id="'+id+'"]');await item(first.id).waitFor();await item(second.id).waitFor();
 // Focus isolation regression: the meeting center owns keyboard focus while open,
 // the navigation rail remains available, and every other app child is inert.
 await page.waitForFunction(()=>document.activeElement?.id==='mtg-history-open');
 assert.deepEqual(await page.evaluate(()=>({rail:document.querySelector('#app>.rail').inert,center:document.querySelector('#mtg-center').inert,panel:document.querySelector('#mtg-panel').inert,dialog:document.querySelector('#mtg-history-dialog').inert,covered:[...document.querySelector('#app').children].filter(e=>!e.classList.contains('rail')).every(e=>e.inert)})),{rail:false,center:false,panel:false,dialog:false,covered:true});
 await page.evaluate(()=>{const hidden=document.querySelector('.chat');window.dispatchEvent(Object.assign(new Event('pagehide'),{persisted:true}));hidden.inert=false;window.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}))});
 assert.equal(await page.locator('.chat').evaluate(e=>e.inert),true,'BFCache resume should reassert background inertness');
 for(let i=0;i<35;i++){await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>{const a=document.activeElement;return !!a?.closest('#mtg-center, #app > .rail')||!a?.closest('#app')}),true,'Tab '+(i+1)+' reached a covered app pane')}
 await page.locator('#nav-contacts').click();await page.waitForFunction(()=>document.querySelector('#app').dataset.nav==='contacts'&&document.querySelector('#mtg-center').hidden);
 assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#nav-contacts')),true,'app switch should keep focus on the selected rail control');
 assert.deepEqual(await page.evaluate(()=>({feed:document.querySelector('#feed-column').inert,phase2:document.querySelector('#phase2-main').inert,center:document.querySelector('#mtg-center').hidden})),{feed:true,phase2:true,center:true});
 await page.evaluate(()=>{document.querySelector('#feed-column').inert=false;document.querySelector('#phase2-main').inert=false});
 await page.locator('#nav-messages').click();await page.locator('#mtg-open').click();await page.waitForFunction(()=>document.activeElement?.id==='mtg-history-open');await item(first.id).waitFor();
 // The logout capture path restores pane state before auth teardown; suppress
 // only the fixture's real logout handler so this assertion cannot reload the page.
 await page.evaluate(()=>{const b=document.querySelector('#logout'),handler=b.onclick;b.onclick=null;b.dispatchEvent(new MouseEvent('click',{bubbles:true}));b.onclick=handler});
 await page.waitForFunction(()=>document.querySelector('#mtg-center').hidden);
 assert.deepEqual(await page.evaluate(()=>({feed:document.querySelector('#feed-column').inert,phase2:document.querySelector('#phase2-main').inert})),{feed:false,phase2:false});
 await page.locator('#mtg-open').click();await page.waitForFunction(()=>document.activeElement?.id==='mtg-history-open');await item(first.id).waitFor();
 assert.equal(await item(past.id).getAttribute('data-state'),'cancelled');assert.equal(await item(hidden.id).count(),0);assert.equal(await item(first.id).getAttribute('aria-pressed'),'false');
 await item(first.id).focus();const extra=await create(A,room,'Synthetic scheduled meeting C');await item(extra.id).waitFor();assert.equal(await item(first.id).evaluate(e=>e===document.activeElement),true);
 await page.screenshot({path:join(out,'meetings-list.png')});await item(first.id).click();await page.locator('#mtg-panel:not([hidden])').waitFor();await page.waitForFunction(id=>document.querySelector('.mtg-list-item[data-meeting-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',first.id);
 assert.equal(await item(second.id).getAttribute('aria-pressed'),'false');assert.equal(await item(first.id).getAttribute('data-state'),'scheduled');assert.deepEqual(errors,[]);
 await page.screenshot({path:join(out,'meeting-selected.png')});
 // No-media Escape regressions preserve modal and unminimized panel priority.
 await page.locator('#mtg-history-open').evaluate(e=>e.click());await page.locator('#mtg-history-dialog[open]').waitFor();
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#mtg-history-dialog').open);
 assert.equal(await page.locator('#mtg-center').evaluate(e=>!e.hidden),true);assert.equal(await page.locator('#mtg-panel').evaluate(e=>!e.hidden),true);
 await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#mtg-panel').hidden);
 assert.equal(await page.locator('#mtg-center').evaluate(e=>!e.hidden),true,'unminimized panel keeps its Escape priority');
 // A minimized details panel must not consume Escape ahead of the center.
 await item(second.id).click();await page.locator('#mtg-panel:not([hidden])').waitFor();
 await page.locator('#mtg-minimize').click();assert.equal(await page.locator('#mtg-panel').evaluate(e=>!e.hidden&&e.classList.contains('minimized')),true);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#mtg-center').evaluate(e=>e.hidden),true);
 assert.equal(await page.locator('#mtg-panel').evaluate(e=>!e.hidden&&e.classList.contains('minimized')),true);
 assert.equal(await page.locator('#app>.rail').evaluate(e=>e.inert),false);assert.equal(await page.locator('#app>.chat').evaluate(e=>e.inert),false);
 assert.equal(await page.locator('#mtg-open').evaluate(e=>e===document.activeElement),true);assert.deepEqual(errors,[]);
 console.log('PASS MEETING_LIST_UI authenticated scheduled/history, selection and update focus; 35-tab meeting-center isolation, rail app-switch focus, inert-state restore on app switch/logout, dialog and unminimized panel Escape priority, Escape closes center over minimized panel without media; inaccessible meeting excluded; media disabled');
}finally{await browser?.close();await svc?.close();await pool?.end();if(started)await run('docker',['rm','-f',name],{timeout:20000}).catch(()=>{});await rm(tmp,{recursive:true,force:true})}
