import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID} from 'node:crypto';import {createDice} from '../services/server.mjs';
test('personal workspace, structured formatting, multi-attachment, isolated wakeup and reconnect cursor',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-workspace-'));let svc=createDice({database:join(dir,'test.sqlite')});
 try{
 let base=await svc.start();
 async function req(path,tok,method='GET',data,expected=200){const r=await fetch(base+path,{method,headers:{...(tok?{Authorization:'Bearer '+tok}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});assert.equal(r.status,expected,path);return r.headers.get('content-type')?.includes('application/json')?r.json():Buffer.from(await r.arrayBuffer())}
 let A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token,B=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
 const general='/api/rooms/general',self=(await req('/api/self-chat',A,'POST',{},201)).room;
 assert.equal(self.kind,'self');assert.equal(self.member_count,1);assert.equal((await req('/api/self-chat',A,'POST',{})).room.id,self.id);
 await req('/api/rooms/'+self.id+'/messages',B,'GET',null,403);
 const label=(await req('/api/labels',A,'POST',{action:'create',name:'Design QA'})).labels[0];
 await req('/api/labels',A,'POST',{action:'assign',id:label.id,room:'general',active:true});
 assert.equal((await req('/api/labels',B)).labels.length,0);
 await req('/api/labels',B,'POST',{action:'delete',id:label.id},404);
 await req('/api/labels',A,'POST',{action:'assign',id:label.id,room:'absent',active:true},403);
 const old=await req('/api/updates',B);
 const raw=Buffer.from('test byte data'),raw2=Buffer.from('other byte data');
 const payload={client_id:randomUUID(),text:'bold <tag> italic',format:[{start:0,end:4,style:'bold'},{start:11,end:16,style:'italic'}],attachments:[{filename:'one.txt',data:raw.toString('base64')},{filename:'two.txt',data:raw2.toString('base64')}]};
 const wake=req('/api/updates?'+new URLSearchParams({epoch:old.epoch,after:old.revision}),B);
 const m=(await req(general+'/messages',A,'POST',payload,201)).message;assert.equal(m.attachments.length,2);assert.equal(m.format.length,2);assert.ok((await wake).revision>old.revision);
 assert.deepEqual(await req(general+'/messages/'+m.id+'/attachment?part=1',B),raw2);
 assert.deepEqual(await req(general+'/messages/'+m.id+'/attachment',B),raw);
 assert.equal((await req(general+'/messages',A,'POST',payload)).replayed,true);
 await req(general+'/messages',A,'POST',{...payload,format:[]},409);
 await req(general+'/messages',A,'POST',{...payload,client_id:randomUUID(),format:[{start:0,end:999,style:'bold'}]},400);
 await req(general+'/messages',A,'POST',{...payload,client_id:randomUUID(),format:[{start:0,end:1,style:'html'}]},400);
 await req(general+'/read',B,'POST',{seq:m.seq});await req(general+'/marked-unread',B,'POST',{active:true});
 const list=(await req('/api/rooms',B)).rooms.find(x=>x.id==='general');assert.equal(list.unread,0);assert.equal(list.marked_unread,1);
 assert.equal((await req(general+'/read',A)).readers.find(x=>x.user_id==='jiwon').last_seq,m.seq);
 await req(general+'/messages/'+m.id+'/flag',B,'POST',{active:true});
 assert.equal((await req(general+'/social',B)).flags.length,1);assert.equal((await req(general+'/social',A)).flags.length,0);
 const dest='/api/rooms/'+self.id;
 await req(general+'/forward',A,'POST',{operation_id:randomUUID(),ids:[m.id],revisions:[0],destinations:[self.id],kind:'individual',comment:''},201);
 const copied=(await req(dest+'/messages',A)).messages[0];assert.equal(copied.format.length,2);assert.equal(copied.attachments.length,2);assert.deepEqual(await req(dest+'/messages/'+copied.id+'/attachment?part=1',A),raw2);
 await req(general+'/messages/'+m.id+'/edit',A,'POST',{edit_id:randomUUID(),expected_revision:0,text:'edited'});assert.deepEqual((await req(general+'/messages',B)).messages[0].format,[]);
 await req(general+'/messages/'+m.id+'/recall',A,'POST',{});const recalled=(await req(general+'/messages',B)).messages[0];assert.equal(recalled.attachments.length,0);assert.equal((await req(general+'/social',B)).flags.length,0);await req(general+'/messages/'+m.id+'/attachment?part=1',B,'GET',null,409);
 // A personal update must not awaken B. Check revision without waiting using stale epoch.
 const before=await req('/api/updates',B);await req('/api/labels',A,'POST',{action:'create',name:'Personal only'});
 const after=await req('/api/updates',B);assert.equal(after.revision,before.revision);
 await req('/api/updates',null,'GET',null,401);
 await svc.close();svc=createDice({database:join(dir,'test.sqlite')});base=await svc.start();
 A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token;
 assert.notEqual((await req('/api/updates?'+new URLSearchParams({epoch:old.epoch,after:old.revision}),A)).epoch,old.epoch);
 assert.equal((await req('/api/labels',A)).labels.length,2);
 assert.deepEqual(await req(dest+'/messages/'+copied.id+'/attachment?part=1',A),raw2);
 }finally{await svc.close();await rm(dir,{recursive:true,force:true})}
});
