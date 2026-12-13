import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {commonRoom,fixture,privateRoom,roles} from './pc-release-audit-fixture.mjs';

await fixture(5,2,async({dice,db,accounts})=>{
 const base=new URL(await dice.start());assert.equal(base.hostname,'127.0.0.1');
 async function request(path,token,expected=200,data){
  const response=await fetch(new URL(path,base),{
   method:data===undefined?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(6000),
   headers:{...(token?{authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'content-type':'application/json'})},
   body:data===undefined?undefined:JSON.stringify(data)
  });
  assert.equal(response.status,expected,path);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  return response.json()
 }
 const login=async a=>(await request('/api/auth/login',null,200,{user:a.id,password:a.password})).token;
 const tokens=[];
 for(const a of accounts)tokens.push(await login(a));
 const [admin,,,auditor,member]=tokens;
 await request('/api/me',null,401);
 for(const [i,token] of tokens.entries())assert.equal((await request('/api/me',token)).role,roles[i]);
 await request('/api/admin/employees',member,403);
 await request('/api/admin/audit',auditor);
 await request('/api/admin/employees',auditor,403);
 await request('/api/rooms/'+privateRoom+'/messages',admin,403);
 assert.ok((await request('/api/rooms/'+privateRoom+'/messages',member)).messages.length>0);
 console.log('PASS authenticated role and room scope, sensitive responses no-store and nosniff');

 const department='/api/admin/departments',audit='/api/admin/audit';
 const before=(await request(audit,admin)).logs;
 await request(department,member,403,{action:'create',name:'QA security fixture'});
 await request(department,admin,400,{action:'create',name:'x'.repeat(81)});
 await request(department,admin,413,{action:'create',name:'x'.repeat(17000)});
 assert.deepEqual((await request(audit,admin)).logs,before);
 const name='q'.repeat(80);
 const created=(await request(department,admin,200,{action:'create',name})).departments.find(d=>d.name===name);
 assert.ok(created);
 const [added,...others]=(await request(audit,admin)).logs;
 assert.equal(added.action,'department.create');assert.equal(added.actor_id,accounts[0].id);
 assert.equal(added.target_id,created.id);assert.deepEqual(others,before);
 assert.ok(!JSON.stringify(added).includes(admin));
 console.log('PASS permitted write audit, denied input leaves audit unchanged');

 const body={client_id:randomUUID(),text:'qa concurrent replay fixture'};
 const route='/api/rooms/'+commonRoom+'/messages';
 const count=()=>db.prepare('SELECT count(*) AS n FROM messages WHERE sender_id=? AND client_id=?').get(accounts.at(-1).id,body.client_id).n;
 assert.equal(count(),0);
 const responses=await Promise.all([0,1,2,3].map(async()=>{
  const res=await fetch(new URL(route,base),{method:'POST',redirect:'error',
   headers:{authorization:'Bearer '+member,'content-type':'application/json'},body:JSON.stringify(body),
   signal:AbortSignal.timeout(6000)});
  const result=await res.json();return {status:res.status,id:result.message?.id,replayed:result.replayed}
 }));
 assert.deepEqual(responses.map(x=>x.status).sort(),[200,200,200,201]);
 assert.ok(responses[0].id);assert.equal(new Set(responses.map(x=>x.id)).size,1);
 assert.equal(responses.filter(x=>x.replayed).length,3);assert.equal(count(),1);
 console.log('PASS concurrent same-operation writes converge on one fixture message');

 const peer=await login(accounts.at(-1));
 await request('/api/auth/logout-all',member,200,{});
 await request('/api/me',member,401);await request('/api/me',peer,401);
 await request('/api/me',admin);
 console.log('PASS logout-all invalidates both sessions and leaves other account active')
});
