import test from 'node:test';
import assert from 'node:assert/strict';
import {createPostgresMeetings} from '../services/postgres-meetings.mjs';
const id='11111111-1111-4111-8111-111111111111',rid='22222222-2222-4222-8222-222222222222';
// Script read results at the repository boundary. No database, provider or file access.
function fixture(role,state='admitted',grants=[]){
 const m={id,state:'active',room_id:'demo',recording_state:'consent',recording_id:rid};
 const counters={opened:0,closed:0,headers:0,reauth:0};
 const client={release(){},async query(sql,args){
  const row=v=>({rows:[v]});
  if(['BEGIN','COMMIT','ROLLBACK'].includes(sql))return {rows:[]};
  if(sql.startsWith('SELECT room_id FROM dice_meetings'))return row({room_id:m.room_id});
  if(sql.startsWith('SELECT id,name,kind FROM rooms'))return row({id:'demo'});
  if(sql.startsWith('SELECT e.epoch'))return row({epoch:7});
  if(sql.startsWith('SELECT u.id'))return row({id:'fixture'});
  if(sql.startsWith('SELECT * FROM dice_meetings'))return row(m);
  if(sql.startsWith('SELECT * FROM dice_meeting_members'))return row({role,state,user_id:'fixture',membership_epoch:7});
  if(sql.startsWith('SELECT to_regclass'))return row({present:false});
  if(sql.startsWith('SELECT m.user_id,u.name,e.epoch'))return {rows:[{user_id:'fixture',epoch:7},{user_id:'guest',epoch:1}]};
  if(sql.startsWith('SELECT user_id,membership_epoch,consent'))return {rows:[{user_id:'fixture',membership_epoch:7,consent:true},{user_id:'guest',membership_epoch:1,consent:false}]};
  if(sql.startsWith('SELECT r.id,r.kind')){
   assert.deepEqual(args,[id,rid,'fixture',7]);
   return {rows:grants.shift()?[{id:rid,bytes:3,sha256:'fixture'}]:[]};
  }
  assert.fail('Unexpected query or write in read-only fixture');
 }};
 const svc=createPostgresMeetings({connect:async()=>client},{media:{browserOrigin:'http://127.0.0.1',recordingAvailable:false},
  recordingReader:{async open(){counters.opened++;return {size:3,close(){counters.closed++}}}}});
 const playback=()=>svc.handle({actor:'fixture',identity:{user(){counters.reauth++;return 'fixture'}},
  url:new URL('/api/meetings/'+id+'/recordings/'+rid+'/file','http://127.0.0.1'),method:'HEAD',req:{method:'HEAD',headers:{}},
  res:{writeHead(status){assert.equal(status,200);counters.headers++},end(){}}});
 return {action:action=>svc.action('fixture',id,{action,kind:'audio'}),playback,counters};
}
for(const role of ['cohost','member']){
 test(role+' cannot request or start recording in the current DICE policy',async()=>{
  for(const action of ['record_request','record_start'])await assert.rejects(fixture(role).action(action),{status:403,message:'Meeting host required'});
 });
}
test('host still requires admission, provider availability and consent',async()=>{
 await assert.rejects(fixture('host','invited').action('record_request'),{status:403});
 await assert.rejects(fixture('host').action('record_request'),{status:503});
 await assert.rejects(fixture('host').action('record_start'),{status:409,message:'All admitted participants must consent'});
});
test('removed or unentitled playback requests do not open a recording',async()=>{
 for(const [state,status] of [['removed',403],['admitted',404]]){
  const f=fixture('member',state);await assert.rejects(f.playback(),{status});assert.equal(f.counters.opened,0);
 }
});
test('permission is checked again before returning playback headers',async()=>{
 for(const retained of [false,true]){
  const f=fixture('member','admitted',[true,retained]);
  if(retained)await f.playback();else await assert.rejects(f.playback(),{status:404});
  assert.deepEqual(f.counters,{opened:1,closed:1,headers:Number(retained),reauth:2});
 }
});
