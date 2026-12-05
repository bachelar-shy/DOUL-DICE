import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createDice} from '../services/server.mjs';

const run=promisify(execFile);
const devices=(await run('adb',['devices'])).stdout.split('\n').filter(l=>/\sdevice\s*$/.test(l)).map(l=>l.split(/\s+/)[0]);
assert.equal(devices.length,1,'One authorized Android device required');
const serial=devices[0];
async function adb(args,timeout=20000){const {stdout,stderr}=await run('adb',['-s',serial,...args],{timeout,maxBuffer:1024*1024});return stdout+'\n'+stderr;}
const port=18806;const endpoint='tcp:'+port;
assert.ok(!(await adb(['reverse','--list'])).includes(endpoint),'Existing reverse port; refusing to modify it');
const pkg='com.doul.dice.dev';
const already=(await adb(['shell','pm','list','packages','--user','0',pkg])).includes('package:'+pkg);
const dir=await mkdtemp(join(tmpdir(),'dice-device-'));
const svc=createDice({database:join(dir,'device.sqlite'),port});
let started=false,reversed=false;
try{
  const base=await svc.start();started=true;
  async function req(path,token,method='GET',data){
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    assert.ok(r.ok);return r.json();
  }
  const token=(await req('/api/dev/login',null,'POST',{user:'minh'})).token;
  const seed='dice-device-'+randomUUID();
  const original=(await req('/api/rooms/general/messages',token,'POST',{client_id:randomUUID(),text:'before edit '+seed})).message;
  const edited=(await req('/api/rooms/general/messages/'+original.id+'/edit',token,'POST',{edit_id:randomUUID(),expected_revision:0,text:seed})).message;
  assert.equal(edited.revision,1);
  const local=resolve('.data/android-build/dice-dev.apk');
  if(already){
    const paths=(await adb(['shell','pm','path','--user','0',pkg])).split('\n').filter(line=>line.startsWith('package:'));
    assert.equal(paths.length,1,'Unexpected installed APK layout; refusing reuse');
    const pulled=join(dir,'installed.apk');
    await adb(['pull',paths[0].slice(8).trim(),pulled]);
    const digest=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
    assert.equal(await digest(pulled),await digest(local),'Existing APK differs; refusing overwrite');
    console.log('Previously installed APK matches local SHA-256');
  }else{
    const installed=await adb(['install','--user','0',local],45000);
    assert.match(installed,/Success/);
    console.log('APK installed under Android user 0');
  }
  await adb(['reverse',endpoint,endpoint]);reversed=true;
  const result=await adb(['shell','am','instrument','--user','0','-r','-w','-e','seed',seed,pkg+'/.DeviceProbe'],45000);
  console.log(result.trim());
  assert.match(result,/PASS native Android HTTP/);
  assert.match(result,/PASS Android edit event and current message projection/);
  assert.match(result,/INSTRUMENTATION_CODE: -1/);
  const list=(await req('/api/rooms/general/messages',token)).messages;
  assert.equal(list.length,2);assert.equal(list[1].reply_to,original.id);assert.equal(list[1].sender_id,'jiwon');
  const receipts=(await req('/api/rooms/general/read',token)).readers;
  assert.equal(receipts.find(r=>r.user_id==='jiwon').last_seq,list[1].seq);
  console.log('PASS actual Android device / Mac server: both directions, reply ID, read state, exactly 2 committed messages');
}finally{
  if(reversed){await adb(['reverse','--remove',endpoint]);assert.ok(!(await adb(['reverse','--list'])).includes(endpoint));console.log('Temporary ADB reverse removed');}
  if(started)await svc.close();
  await rm(dir,{recursive:true,force:true});
}
