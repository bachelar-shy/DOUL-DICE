import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

test('pilot accounts, session revocation, isolated mode, direct and group chat, member permissions, personal preferences',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-identity-'));
  const db=join(dir,'pilot.sqlite');
  let svc,base;
  const pw='synthetic-test-passphrase-2026';
  async function open(mode){svc=createDice({database:db,mode});base=await svc.start()}
  async function call(path,token,method='GET',data){
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    return {status:r.status,data:await r.json()};
  }
  async function login(user,password=pw){return call('/api/auth/login',null,'POST',{user,password})}
  try{
    await open('pilot');
    for(const [id,name] of [['alpha','Alpha'],['bravo','Bravo'],['charlie','Charlie']])await svc.provision({id,name,password:pw});
    assert.equal((await call('/api/dev/login',null,'POST',{user:'minh'})).status,404);
    assert.equal((await login('alpha','incorrect-password')).status,401);
    assert.equal((await login('nobody')).status,401);
    const a=(await login('alpha')).data.token,b=(await login('bravo')).data.token,c=(await login('charlie')).data.token;
    assert.equal((await call('/api/rooms',a)).data.rooms.length,0);
    const directory=(await call('/api/people',a)).data.people;assert.deepEqual(directory.map(x=>x.id),['bravo','charlie']);
    const room=(await call('/api/rooms',a,'POST',{kind:'direct',members:['bravo']})).data.room;
    assert.equal(room.kind,'direct');assert.equal(room.name,'Bravo');
    const reused=(await call('/api/rooms',b,'POST',{kind:'direct',members:['alpha']})).data;
    assert.equal(reused.room.id,room.id);assert.equal(reused.room.name,'Alpha');assert.equal(reused.replayed,true);
    const route='/api/rooms/'+room.id;
    assert.equal((await call(route+'/messages',c)).status,403);
    assert.equal((await call(route+'/search?q=x',c)).status,403);
    assert.equal((await call(route+'/preferences',c,'POST',{pinned:true,muted:true})).status,403);
    const message=(await call(route+'/messages',a,'POST',{client_id:randomUUID(),text:'private test'})).data.message;
    assert.equal((await call(route+'/messages',b)).data.messages[0].id,message.id);
    assert.equal((await call('/api/rooms',a,'POST',{kind:'group',name:'Test group',members:['bravo','charlie']})).status,201);
    assert.equal((await call(route+'/preferences',a,'POST',{pinned:true,muted:true})).data.room.pinned,1);
    assert.equal((await call('/api/rooms',b)).data.rooms.find(x=>x.id===room.id).pinned,0);
    const a2=(await login('alpha')).data.token;
    assert.equal((await call('/api/auth/logout',a,'POST',{})).status,200);
    assert.equal((await call('/api/rooms',a)).status,401);
    assert.equal((await call('/api/rooms',a2)).status,200);
    await svc.close();svc=null;await open('pilot');
    assert.equal((await call('/api/rooms',a2)).status,200);
    assert.equal((await call('/api/auth/logout-all',a2,'POST',{})).status,200);
    assert.equal((await call('/api/rooms',a2)).status,401);
    const a3=(await login('alpha')).data.token;
    await svc.close();svc=null;
    // The database mode binding must prevent accidentally enabling fixture identities in pilot data.
    assert.throws(()=>createDice({database:db,mode:'fixture'}),/mode/i);
  }finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
});

test('additional fixture accounts require passwords and batch provisioning is atomic',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-identity-batch-'));
  const svc=createDice({database:join(dir,'fixture.sqlite')});
  const password='synthetic-new-account-passphrase';
  try{
    const base=await svc.start();
    async function call(path,{token,body}={}){
      const response=await fetch(base+path,{method:body?'POST':'GET',
        headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},
        body:body&&JSON.stringify(body)});
      return {status:response.status,body:await response.json()};
    }
    assert.equal((await call('/api/info')).body.password_login,false);
    const make=(id)=>({id,name:id,password});
    await svc.provisionBatch([make('qa-lab-01'),make('qa-lab-02')]);
    assert.equal((await call('/api/info')).body.password_login,true);
    await assert.rejects(svc.provisionBatch([make('qa-lab-03'),make('qa-lab-01')]),{status:409});
    assert.equal((await call('/api/auth/login',{body:{user:'qa-lab-03',password}})).status,401);
    assert.equal((await call('/api/dev/login',{body:{user:'qa-lab-01'}})).status,400);
    assert.equal((await call('/api/auth/login',{body:{user:'qa-lab-01',password:'synthetic-invalid-password'}})).status,401);
    const regular=await call('/api/auth/login',{body:{user:'qa-lab-01',password}});
    assert.equal(regular.status,200);
    assert.equal((await call('/api/me',{token:regular.body.token})).body.role,'member');
    assert.deepEqual((await call('/api/rooms',{token:regular.body.token})).body.rooms,[]);
    const demo=await call('/api/dev/login',{body:{user:'minh'}});
    assert.equal(demo.status,200);
    const a=regular.body.token,m=demo.body.token;
    const second=await call('/api/auth/login',{body:{user:'qa-lab-02',password}});
    assert.equal(second.status,200);
    const b=second.body.token;
    const people=async token=>(await call('/api/people',{token})).body.people.map(p=>p.id).sort();
    assert.deepEqual(await people(a),['jiwon','minh','qa-lab-02']);
    assert.deepEqual(await people(m),['jiwon','qa-lab-01','qa-lab-02']);
    assert.deepEqual((await call('/api/search?q=qa-lab-02&scope=people',{token:a})).body.people.map(p=>p.id),['qa-lab-02']);
    assert.equal((await call('/api/rooms/general/messages',{token:a})).status,403);
    assert.equal((await call('/api/rooms/private-minh/messages',{token:a})).status,403);
    const dm=await call('/api/rooms',{token:a,body:{kind:'direct',members:['qa-lab-02']}});
    assert.equal(dm.status,201);
    const room=dm.body.room.id;
    assert.equal((await call('/api/rooms/'+room+'/messages',{token:a,body:{client_id:randomUUID(),text:'synthetic QA directory regression'}})).status,201);
    assert.equal((await call('/api/rooms/'+room+'/messages',{token:b})).body.messages.length,1);
    assert.equal((await call('/api/rooms/'+room+'/messages',{token:m})).status,403);
    const group=await call('/api/rooms',{token:a,body:{kind:'group',name:'Synthetic mixed account QA',members:['minh']}});
    assert.equal(group.status,201);
    assert.equal((await call('/api/rooms/'+group.body.room.id+'/management',{token:a,body:{action:'add',members:['qa-lab-02']}})).status,200);
    assert.equal((await call('/api/admin/employees',{token:demo.body.token,body:{action:'create',...make('qa-lab-04')}})).status,409);
    assert.equal((await call('/api/admin/employees',{token:demo.body.token,body:{action:'enabled',id:'qa-lab-01',enabled:false}})).status,200);
    assert.equal((await call('/api/me',{token:regular.body.token})).status,401);
    assert.deepEqual(await people(b),['jiwon','minh']);
  }finally{
    await svc.close();
    await rm(dir,{recursive:true,force:true});
  }
});
