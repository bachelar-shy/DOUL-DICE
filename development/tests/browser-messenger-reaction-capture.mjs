import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const output=resolve(process.argv[2]||'evidence-reaction-capture-result.json');
const dir=await mkdtemp(join(tmpdir(),'dice-reaction-capture-'));
const app=createDice({database:join(dir,'synthetic.sqlite')});
let browser;
const result={criterion:'MSG-G02/react',kind:'candidate_synthetic_browser_capture',status:'blocked',fixture:'two local demo users (Minh and Jiwon), synthetic General room message',viewport:{width:1440,height:900},events:[],states:{},revision:{messageRevision:null,roomRevision:null,limitation:'Reaction/social API exposes state readback but no reaction or room revision number.'},errors:[]};
result.runnable_command="DICE_PLAYWRIGHT_PATH='development/node_modules/playwright' DICE_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node development/tests/browser-messenger-reaction-capture.mjs evidence-reaction-capture-result.json";
result.local_attempt="DICE_PLAYWRIGHT_PATH='/Volumes/DOUL-SSD/work/DICE/herdr-command/work/mail-stage123-20261212/development/node_modules/playwright' DICE_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node development/tests/browser-messenger-reaction-capture.mjs evidence-reaction-capture-result.json";
try{
 const base=await app.start();
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const a=await browser.newPage({viewport:result.viewport,locale:'en-US',colorScheme:'light'});
 const b=await browser.newPage({viewport:result.viewport,locale:'en-US',colorScheme:'light'});
 for(const p of [a,b]){
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>result.errors.push(e.message));
  p.on('request',req=>{if(/\/messages\/[^/]+\/reaction$/.test(new URL(req.url()).pathname)){let body=null;try{body=req.postDataJSON()}catch{}result.events.push({type:'request',method:req.method(),path:new URL(req.url()).pathname.replace(/\/messages\/[^/]+/,'/messages/:synthetic-message'),body:body&&{emoji:body.emoji,active:body.active}})}});
  p.on('response',async res=>{if(/\/messages\/[^/]+\/reaction$/.test(new URL(res.url()).pathname)){let body=null;try{body=await res.json()}catch{}result.events.push({type:'response',status:res.status(),body:body&&{ok:body.ok===true}})}});
 }
 await Promise.all([a.goto(base),b.goto(base)]);
 await a.getByRole('button',{name:'Continue as Minh'}).click();
 await b.getByRole('button',{name:'Continue as Jiwon'}).click();
 await Promise.all([a.locator('#roomname').getByText('General',{exact:true}).waitFor(),b.locator('#roomname').getByText('General',{exact:true}).waitFor()]);
 const text='Synthetic reaction capture '+Date.now();
 await a.locator('#text').fill(text);await a.locator('#send').click();
 const mine=a.locator('.message').filter({has:a.locator('.bubble').getByText(text,{exact:true})});
 const theirs=b.locator('.message').filter({has:b.locator('.bubble').getByText(text,{exact:true})});
 await theirs.waitFor();
 const messageId=await mine.getAttribute('data-message-id');assert.ok(messageId,'synthetic message identity must exist');
 const roomId=await a.locator('#roomname').getAttribute('data-room-id')||await a.evaluate(()=>room);
 const api=async(page,path)=>page.evaluate(async path=>({status:200,data:await api(path)}),path);
 const snapshot=async(page)=>{const r=await api(page,`/api/rooms/${roomId}/social`);assert.equal(r.status,200);return r.data.reactions.filter(x=>x.message_id===messageId).map(({emoji,user_id,name})=>({emoji,user_id,name}))};
 const before=await snapshot(a);assert.deepEqual(before,[]);
 result.states.before={reactions:before,dom:{sender:await mine.locator('.reaction-chip').count(),receiver:await theirs.locator('.reaction-chip').count()},actors:['Minh','Jiwon']};
 await theirs.locator('.bubble').click({button:'right'});
 await b.locator('#message-menu').getByRole('menuitem',{name:'React',exact:true}).click();
 await b.locator('#reaction-picker').getByRole('button',{name:'👍',exact:true}).click();
 const chipA=mine.locator('.reaction-chip').filter({has:a.getByRole('button',{name:'👍',exact:true})});
 const chipB=theirs.locator('.reaction-chip').filter({has:b.getByRole('button',{name:'👍',exact:true})});
 await chipA.getByRole('button',{name:'Jiwon',exact:true}).waitFor();
 const added=await snapshot(a);assert.deepEqual(added.map(x=>({emoji:x.emoji,name:x.name})),[{emoji:'👍',name:'Jiwon'}]);
 result.states.afterAdd={reactions:added,dom:{sender:{count:await chipA.locator('.reaction-person').count(),identity:await chipA.locator('.reaction-person').allTextContents(),pressed:await chipA.locator('.reaction-emoji').getAttribute('aria-pressed')},receiver:{count:await chipB.locator('.reaction-person').count(),identity:await chipB.locator('.reaction-person').allTextContents(),pressed:await chipB.locator('.reaction-emoji').getAttribute('aria-pressed')}}};
 assert.equal(result.states.afterAdd.dom.sender.pressed,'false');assert.equal(result.states.afterAdd.dom.receiver.pressed,'true');
 await chipB.getByRole('button',{name:'👍',exact:true}).click();
 await chipA.waitFor({state:'detached'});
 const afterRemove=await snapshot(a);assert.deepEqual(afterRemove,[]);
 result.states.afterRemove={reactions:afterRemove,dom:{sender:await mine.locator('.reaction-chip').count(),receiver:await theirs.locator('.reaction-chip').count()}};
 assert.equal(result.events.filter(x=>x.type==='request').length,2);
 assert.deepEqual(result.events.filter(x=>x.type==='request').map(x=>x.body),[{emoji:'👍',active:true},{emoji:'👍',active:false}]);
 assert.deepEqual(result.events.filter(x=>x.type==='response').map(x=>x.status),[200,200]);
 assert.deepEqual(result.errors,[]);
 result.status='pass';result.authorization={identities:['Minh','Jiwon'],scope:'both are local demo accounts in the local General room; each UI login is distinct',secretsRecorded:false};
}catch(error){result.error={name:error.name,message:error.message,code:error.code||null};result.blockedAt='browser fixture startup or reaction scenario';}
finally{if(browser)await browser.close();await app.close();await rm(dir,{recursive:true,force:true});await mkdir(join(output,'..'),{recursive:true});await writeFile(output,JSON.stringify(result,null,2)+'\n');}
if(result.status!=='pass'){console.log(JSON.stringify(result,null,2));process.exitCode=1;}else console.log(JSON.stringify(result,null,2));
