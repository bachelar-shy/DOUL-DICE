import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {bearer,components,fixture,openDatabase,privateRoom,roles,searchTerm} from './pc-release-audit-fixture.mjs';
import {createIdentity} from '../services/identity.mjs';
import {validLegacyPassword,configureTestPasswordPolicy} from '../services/password-policy.mjs';
import {range,rev,time} from '../services/calendar/validation.mjs';
import {envelope} from '../services/mail/validation.mjs';

await fixture(5,2,async({db,database,accounts})=>{
 const {identity,admin,rooms,query}=components(db);
 const [superAdmin,,it,auditor,member]=accounts;
 const sessions=await Promise.all(accounts.slice(0,4).map(a=>identity.login({user:a.id,password:a.password})));
 sessions.push(await identity.login({user:member.id,password:member.password}));
 const req=sessions.map(s=>bearer(s.token));

 await test('fixed role matrix and private-room search scope',()=>{
  const permissions=[
   ['directory','org','accounts','sessions','system','audit','roles'],
   ['directory','org','accounts'],['directory','sessions','system'],['audit'],[]
  ];
  for(const [i,actor] of accounts.entries()){
   const id=identity.user(req[i]);assert.equal(id,actor.id);
   assert.equal(admin.me(id).role,roles[i]);
   assert.deepEqual(new Set(admin.me(id).capabilities),new Set(permissions[i]));
   for(const cap of permissions[0]){
    if(permissions[i].includes(cap))assert.equal(admin.requireCap(id,cap).user_id,id);
    else assert.throws(()=>admin.requireCap(id,cap),{status:403})
   }
   assert.equal(rooms.list(id).some(r=>r.id===privateRoom),i===4);
   const result=query.global(id,new URLSearchParams({q:searchTerm,scope:'messages'}));
   assert.ok(result.messages.length>0);
   assert.equal(result.messages.some(r=>r.room_id===privateRoom),i===4)
  }
  assert.throws(()=>admin.logs(it.id),{status:403})
 });

 await test('SQLite identity rejects the expiry boundary across two connections and separates fixture mode',()=>{
  const conn=openDatabase(database);
  try{
   const peer=components(conn).identity;
   const token=sessions[3].token;
   const cutoff=Date.now()+30000;
   db.prepare('UPDATE auth_sessions SET expires_at=? WHERE token_hash=?').run(cutoff,createHash('sha256').update(token).digest('hex'));
   const before=Date.now;
   try{
    Date.now=()=>cutoff-1;
    assert.equal(identity.user(req[3]),auditor.id);assert.equal(peer.user(req[3]),auditor.id);
    Date.now=()=>cutoff;
    assert.throws(()=>identity.user(req[3]),{status:401});assert.throws(()=>peer.user(req[3]),{status:401});
    assert.equal(peer.sessionInventory(req[0],superAdmin.id,auditor.id).length,0);
   }finally{Date.now=before}
   assert.throws(()=>components(conn).identity.fixtureLogin({user:'minh'}),{status:404});
   assert.throws(()=>createIdentity(conn,'fixture').user(req[0]),{status:401})
  }finally{conn.close()}
 });

 await test('audit failure rolls back session revocation, successful retry invalidates both connections',()=>{
  const conn=openDatabase(database);
  try{
   const peer=components(conn).identity;
   const [entry]=identity.sessionInventory(req[0],superAdmin.id,member.id);
   assert.deepEqual(Object.keys(entry),['session_id','expires_at','current']);
   assert.notEqual(entry.session_id,sessions[4].token);
   admin.requireCap(superAdmin.id,'sessions');
   db.exec("CREATE TRIGGER qa_abort_revoke BEFORE INSERT ON admin_audit WHEN NEW.action='employee.sessions.revoke' BEGIN SELECT RAISE(ABORT,'synthetic audit failure'); END");
   try{
    assert.throws(()=>identity.revokeSessions(req[0],superAdmin.id,member.id,entry.session_id),/synthetic audit failure/);
    assert.equal(peer.user(req[4]),member.id);
    assert.deepEqual(identity.sessionAudit(req[0],superAdmin.id),[])
   }finally{db.exec('DROP TRIGGER qa_abort_revoke')}
   assert.deepEqual(identity.revokeSessions(req[0],superAdmin.id,member.id,entry.session_id),{revoked:1});
   for(const service of [identity,peer])assert.throws(()=>service.user(req[4]),{status:401});
   assert.throws(()=>identity.revokeSessions(req[0],superAdmin.id,member.id,entry.session_id),{status:404});
   const [audit,...extra]=peer.sessionAudit(req[0],superAdmin.id);
   assert.equal(extra.length,0);assert.equal(audit.actor_id,superAdmin.id);
   assert.equal(audit.target_id,member.id);assert.equal(audit.action,'employee.sessions.revoke');
   assert.deepEqual(audit.details,{count:1,scope:'single'});
   const serialized=JSON.stringify(audit);
   assert.ok(!serialized.includes(entry.session_id)&&!serialized.includes(sessions[4].token)&&!serialized.includes(member.password))
  }finally{conn.close()}
 });

 await test('four concurrent valid logins complete and the fifth is rejected without a session',async()=>{
  const login=()=>identity.login({user:member.id,password:member.password});
  const attempts=await Promise.allSettled(Array.from({length:5},login));
  const admitted=attempts.filter(x=>x.status==='fulfilled');
  const refused=attempts.filter(x=>x.status==='rejected');
  assert.equal(admitted.length,4);assert.equal(refused.length,1);assert.equal(refused[0].reason.status,429);
  assert.equal(new Set(admitted.map(x=>x.value.token)).size,4);
  assert.equal(identity.sessionInventory(req[0],superAdmin.id,member.id).length,4);
  assert.deepEqual(identity.logout(bearer(admitted[0].value.token),true),{ok:true});
  for(const x of admitted)assert.throws(()=>identity.user(bearer(x.value.token)),{status:401});
  assert.equal(identity.user(req[0]),superAdmin.id)
 });

 await test('local pilot account reset accepts eight characters and preserves user role',async()=>{
  configureTestPasswordPolicy('test-eight-character');
  try{
  const password='R8m!Q2tZ';
  await assert.rejects(identity.resetEmployeePassword(req[0],superAdmin.id,{id:member.id,name:member.id,enabled:true},password.slice(0,7)),{status:400});
  const result=await identity.resetEmployeePassword(req[0],superAdmin.id,{id:member.id,name:member.id,enabled:true},password);
  assert.equal(result.password_set,true);
  await assert.rejects(identity.login({user:member.id,password:member.password}),{status:401});
  const session=await identity.login({user:member.id,password});
  assert.equal(identity.user(bearer(session.token)),member.id);
  assert.equal(admin.me(member.id).role,roles[4]);
  }finally{configureTestPasswordPolicy(undefined)}
 });
});

test('password, Calendar, Mail and revision boundaries accept the edge and reject outside it',()=>{
 assert.equal(validLegacyPassword('x'.repeat(12)),true);
 assert.equal(validLegacyPassword('x'.repeat(8)),false);
 assert.equal(validLegacyPassword('x'.repeat(7)),false);
 assert.equal(validLegacyPassword('é'.repeat(128)),true);
 assert.equal(validLegacyPassword('é'.repeat(129)),false);
 assert.equal(rev(Number.MAX_SAFE_INTEGER),Number.MAX_SAFE_INTEGER);
 assert.throws(()=>rev(Number.MAX_SAFE_INTEGER+1),{status:400});
 assert.throws(()=>rev('1'),{status:400});
 const start='2026-01-01';
 const dates={startDate:start,endDateExclusive:'2026-04-04',zone:'UTC'};
 assert.equal(range(dates)[1],dates.endDateExclusive);
 assert.throws(()=>range({...dates,endDateExclusive:'2026-04-05'}),{status:400});
 assert.throws(()=>time({allDay:true,startDate:start,endDateExclusive:start,zone:'UTC'}),{status:400});
 const t={allDay:false,zone:'UTC',startsAt:'2026-12-08T13:15:31.789+07:00',endsAt:'2026-12-08T13:45:48.321+07:00'};
 assert.equal(time(t).starts_at,'2026-12-08T06:15:31.789Z');
 assert.throws(()=>time({...t,endsAt:'2026-12-08T13:45:00'}),{status:400});
 const to=Array.from({length:100},(_,i)=>'qa'+i+'@example.invalid');
 assert.equal(envelope({to,subject:'x'.repeat(998)}).to.length,100);
 assert.throws(()=>envelope({to:[...to,'overflow@example.invalid'],subject:'Test'}),{status:400});
 assert.throws(()=>envelope({to,subject:'x'.repeat(999)}),{status:400})
});
