import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createDice} from '../services/server.mjs';
const run=promisify(execFile),ADB=process.env.ANDROID_HOME+'/platform-tools/adb',serial='emulator-5560',pkg='com.doul.dice.mobiledev',endpoint='tcp:18806';
async function adb(args,timeout=20000){return (await run(ADB,['-P','5038','-s',serial,...args],{timeout,maxBuffer:8*1024*1024})).stdout}
assert.match(await adb(['emu','avd','name']),/DOUL_REA_Pixel8/);
assert.ok(!(await adb(['reverse','--list'])).includes(endpoint),'Existing mapping; abort');
const dir=await mkdtemp(join(tmpdir(),'dice-mobile-device-'));let svc,started=false,reversed=false;
async function tree(){const path='/sdcard/dice_mobile_preview_probe.xml';await adb(['shell','uiautomator','dump',path]);const x=await adb(['shell','cat',path]);await adb(['shell','rm',path]);return x}
async function find(text,tries=6){for(let i=0;i<tries;i++){const x=await tree();const n=x.match(/<node\s[^>]*>/g)?.find(n=>n.includes('text="'+text+'"')||n.includes('content-desc="'+text+'"'));if(n)return n;await new Promise(r=>setTimeout(r,500))}throw Error('Not found: '+text)}
async function tap(n){const b=n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number);await adb(['shell','input','tap',String(Math.round((b[0]+b[2])/2)),String(Math.round((b[1]+b[3])/2))])}
try{
 svc=createDice({database:join(dir,'fixture.sqlite'),mobilePreview:true,port:18806});const base=await svc.start();started=true;
 assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
 await adb(['reverse',endpoint,'tcp:'+new URL(base).port]);reversed=true;
 assert.match(await adb(['install','-r','--user','0',resolve('.data/android-mobile-preview/dice-mobile-preview.apk')],45000),/Success/);
 console.log('DEVICE PASS signed APK installed on isolated Android emulator');
 await adb(['shell','am','start','-n',pkg+'/.MainActivity']);
 let ready;try{ready=await find('Continue as Minh',3)}catch{ready=await find('Minh(\uc73c)\ub85c \uc811\uc18d',3)}console.log('DEVICE PASS same-origin preview loaded and synthetic fixture login displayed');
 await tap(ready);try{await find('Messenger',3)}catch{await find('\uba54\uc2e0\uc800',3)}console.log('DEVICE PASS Android phone shell displayed after synthetic login');
 const output=process.env.DICE_ANDROID_ROUND4==='1'?'.data/mobile-host-check/round4':process.env.DICE_ANDROID_ROUND3==='1'?'.data/mobile-host-check/round3':'.data/mobile-host-check';await mkdir(output,{recursive:true});const screen=(await run(ADB,['-P','5038','-s',serial,'exec-out','screencap','-p'],{encoding:'buffer',timeout:10000,maxBuffer:8*1024*1024})).stdout;await writeFile(output+'/android-device.png',screen);
 const list=await adb(['shell','dumpsys','package',pkg]);assert.match(list,/versionName=0\.1\.0-preview/);console.log('DEVICE PASS installed version and package verified');
}finally{
 if(reversed)await adb(['reverse','--remove',endpoint]);if(started)await svc.close();await rm(dir,{recursive:true,force:true});
}
