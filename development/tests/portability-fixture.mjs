import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

const mode=process.argv[2];const dir=await mkdtemp(join(tmpdir(),'dice-portability-'));
const db=join(dir,'transfer.sqlite');
let svc;
try{
  if(mode==='verify'){const chunks=[];for await(const c of process.stdin)chunks.push(c);await writeFile(db,Buffer.concat(chunks));}
  svc=createDice({database:db});const base=await svc.start();
  async function req(path,token,method='GET',data){
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    assert.ok(r.ok);return r.json();
  }
  const a=(await req('/api/dev/login',null,'POST',{user:'minh'})).token;
  const b=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
  const route='/api/rooms/general';
  const firstId='00000000-0000-4000-8000-000000000001';
  if(mode==='create'){
    const first=(await req(route+'/messages',a,'POST',{client_id:firstId,text:'portable 안녕하세요'})).message;
    const second=(await req(route+'/messages',b,'POST',{client_id:'00000000-0000-4000-8000-000000000002',text:'reply xin chào',reply_to:first.id})).message;
    await req(route+'/read',b,'POST',{seq:second.seq});
  }
  const data=(await req(route+'/messages',b)).messages;
  const receipts=(await req(route+'/read',a)).readers;
  const fingerprint=createHash('sha256').update(JSON.stringify({data,receipts})).digest('hex');
  assert.equal(data.length,2);assert.equal(data[1].reply_to,data[0].id);
  assert.equal(receipts.find(x=>x.user_id==='jiwon').last_seq,data[1].seq);
  if(mode==='create'){
    const snapshot=process.argv[3];assert.ok(snapshot);svc.snapshot(snapshot);console.log(fingerprint);
  }else if(mode==='verify'){
    assert.equal(fingerprint,process.env.DICE_EXPECTED_FINGERPRINT);
    const retry=await req(route+'/messages',a,'POST',{client_id:firstId,text:'portable 안녕하세요'});
    assert.equal(retry.replayed,true);assert.equal(retry.message.id,data[0].id);
    assert.equal((await req(route+'/messages',b)).messages.length,2);
    console.log('PASS '+process.platform+'/'+process.arch+' restored message IDs, text, replies, read cursors, idempotency; fingerprint '+fingerprint);
  }else throw new Error('Unknown mode');
}finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
