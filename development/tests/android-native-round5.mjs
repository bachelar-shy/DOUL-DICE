// Real Android WebView interaction on the dedicated test emulator.
// No real employee account, shared file, or production service is used.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createDice} from '../services/server.mjs';
import {chromium} from 'playwright';
const run=promisify(execFile),serial='emulator-5560',pkg='com.doul.dice.mobiledev',endpoint='tcp:18806',out='.data/mobile-host-check/round5';
const adbPath=process.env.ANDROID_HOME+'/platform-tools/adb';
const adb=async(args,opts={})=>(await run(adbPath,['-P','5038','-s',serial,...args],{timeout:20000,maxBuffer:8*1024*1024,...opts})).stdout;
assert.match(await adb(['emu','avd','name']),/DOUL_REA_Pixel8/);
assert.ok(!(await adb(['reverse','--list'])).includes(endpoint),'Existing preview reverse mapping');
const dir=await mkdtemp(join(tmpdir(),'dice-r5-android-')),svc=createDice({database:join(dir,'fixture.sqlite'),mobilePreview:true,uiVersion:'v024',port:18806});
let started=false,reversed=false,browser;
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),pass=s=>console.log('NATIVE_PASS '+s);
function attr(n,k){return n.match(new RegExp('(?:^|\\s)'+k+'="([^"]*)"'))?.[1]||''}
const label=n=>attr(n,'text')||attr(n,'content-desc');
async function nodes(){
 const target='/sdcard/dice_round5_synthetic_probe.xml';
 try{
  await adb(['shell','uiautomator','dump',target]);
  const xml=await adb(['shell','cat',target]);const ns=xml.match(/<node\s[^>]*>/g)||[];
  assert.ok(ns.some(n=>attr(n,'package')===pkg),'DICE preview is not foreground');
  return ns.filter(n=>attr(n,'package')===pkg);
 }finally{await adb(['shell','rm',target]).catch(()=>{})}
}
async function find(fn,name,tries=6){for(let i=0;i<tries;i++){const ns=await nodes(),n=ns.find(fn);if(n)return n;await sleep(300)}throw Error('Native control missing: '+name)}
const named=(name,tries)=>find(n=>label(n)===name,name,tries);
function point(n){const b=attr(n,'bounds').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/).slice(1).map(Number);assert.ok(b[2]>b[0]&&b[3]>b[1]);return [Math.round((b[0]+b[2])/2),Math.round((b[1]+b[3])/2)].map(String)}
async function tap(n){await adb(['shell','input','tap',...point(n)]);await sleep(200)}
async function snap(name){await writeFile(out+'/'+name+'.png',await adb(['exec-out','screencap','-p'],{encoding:'buffer'}))}
async function back(){await adb(['shell','input','keyevent','4']);await sleep(300)}
try{
 await mkdir(out,{recursive:true});const base=await svc.start();started=true;assert.equal(base,'http://127.0.0.1:18806');
 await adb(['reverse',endpoint,endpoint]);reversed=true;
 assert.match(await adb(['install','-r','--user','0',resolve('.data/android-mobile-preview/dice-mobile-preview.apk')],{timeout:45000}),/Success/);
 await adb(['shell','am','start','-n',pkg+'/.MainActivity']);
 const login=await named('Continue as Minh');await tap(login);
 await named('Messenger');pass('signed preview installed and actual Android fixture login');
 let ns=await nodes(),hint=ns.find(n=>label(n)==='Got it');if(hint)await tap(hint);
 // Independent browser recipient observes the same fixture server.
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'en-US'});p.setDefaultTimeout(15000);await p.goto(base+'/android');await p.locator('[data-user=jiwon]').click();await p.locator('#app.rooms-open:not(.hidden)').waitFor();const coach=p.locator('.mob-coachmark');if(await coach.isVisible())await coach.getByRole('button',{name:'Got it',exact:true}).click();
 await p.locator('#rooms .room[data-room=general]').click();await p.waitForFunction(()=>room==='general'&&!entryPending);
 await tap(await named('General'));const field=await find(n=>attr(n,'class')==='android.widget.EditText'&&(attr(n,'resource-id')==='text'||label(n)==='Write a message'),'message input');
 const msg='NATIVE_R5_'+randomUUID().slice(0,8);await tap(field);await adb(['shell','input','text',msg]);
 await tap(await named('Send'));await p.locator('.bubble').getByText(msg,{exact:true}).waitFor();await named(msg);pass('actual Android keyboard and send tap; independent recipient confirmed exact message');
 await snap('android-message');let bubble=await named(msg);const xy=point(bubble);
 await adb(['shell','input','swipe',...xy,...xy,'760']);await named('Reply');
 await tap(await named('Reply'));await find(n=>attr(n,'class')==='android.widget.EditText'&&(attr(n,'resource-id')==='text'||label(n)==='Write a message'),'reply input');
 const reply=msg+'_REPLY';await adb(['shell','input','text',reply]);await tap(await named('Send'));
 await p.locator('.bubble').getByText(reply,{exact:true}).waitFor();pass('actual Android long press and reply delivered to second client');
 // Dismiss Android keyboard first, then navigate using native Back.
 await back();ns=await nodes();if(ns.some(n=>label(n)==='General')&&!ns.some(n=>label(n)==='Messenger'))await back();await named('Messenger');
 await snap('android-chat-list');pass('native Back returns to Messenger list');
 await tap(await named('Contacts'));await named('Find a contact');const q=await named('Find a contact');await tap(q);await adb(['shell','input','text','Jiwon']);await named('Jiwon');await snap('android-contact-search');pass('actual Android contact search with keyboard');
 await back();ns=await nodes();if(ns.some(n=>label(n)==='Contacts')&&!ns.some(n=>label(n)==='Messenger'))await back();
 assert.match(await adb(['shell','dumpsys','package',pkg]),/versionName=0\.1\.0-preview/);pass('native installed package version verified');
}finally{if(browser)await browser.close();if(reversed)await adb(['reverse','--remove',endpoint]);if(started)await svc.close();await rm(dir,{recursive:true,force:true})}
