import assert from 'node:assert/strict';
import {randomUUID as op,createHash} from 'node:crypto';
import {withPgTransaction} from '../services/postgres-workspace.mjs';
import {changeMessengerLink} from '../services/projects/relations.mjs';
import {createExecutionPeople,executionPeopleRoute} from '../services/project-execution/people.mjs';
import {createExecutionFileRefs,executionFileRefRoute} from '../services/project-execution/file-refs.mjs';
const rejects=(p,status)=>assert.rejects(p,{status});
export async function checkExecutionK4({pool,runtimePool,schema,manager,member,outsider,admin,disabled,P,Q,phase,otherPhase,k3}){
 const people=createExecutionPeople(runtimePool),files=createExecutionFileRefs(runtimePool);
 const range={startDate:'2026-12-06',endDateExclusive:'2026-12-13'};
 await rejects(people.list(member,P,range),503);await rejects(files.list(member,P,k3.revision.id),503);
 await schema('project-execution-schema-v5');
 const q=(s,p=[])=>pool.query(s,p),one=async(s,p=[])=> (await q(s,p)).rows[0];
 const payload={phase_id:phase,person_id:member,work_date:'2026-12-07',kind:'allocation',minutes:360,note:'Planned design',reason:'Planning'};
 const draft={...payload,kind:'actual',minutes:300,note:'Manual actual work',reason:'Self entry'};
 const update=(r,patch={})=>({expected_revision:r.revision,minutes:r.minutes,note:r.note,state:r.state,reason:'Fixture explicit change',...patch});
 const createKey=op();
 let allocation,record,ref;
 const timeTrack=(async()=>{
  const roster=await people.roster(manager,P);assert.ok(roster.items.some(x=>x.id===member));assert.ok(!roster.items.some(x=>x.id===disabled||x.id===outsider));
  await rejects(people.roster(member,P),403);await rejects(people.list(admin,P,range),403);await rejects(people.create(manager,P,draft,op()),403);
  await rejects(people.create(member,P,payload,op()),403);
  await rejects(people.create(manager,P,{...payload,person_id:disabled},op()),404);
  await rejects(people.create(manager,P,{...payload,phase_id:otherPhase},op()),404);
  allocation=await people.create(manager,P,payload,createKey);
  assert.deepEqual(await people.create(manager,P,payload,createKey),allocation);
  await rejects(people.create(manager,P,{...payload,minutes:400},createKey),409);
  await rejects(people.create(manager,P,payload,op()),409);
  record=await people.create(member,P,draft,op());
  assert.equal(record.state,'draft');assert.equal((await people.list(manager,P,range)).items.length,1);
  await rejects(people.history(manager,P,record.id),404);
  assert.equal((await people.list(member,P,range)).items.length,2);
  const own=await people.create(manager,P,{...draft,person_id:manager},op());
  const ownSubmitted=await people.update(manager,P,own.id,update(own,{state:'submitted'}),op());
  await rejects(people.update(manager,P,own.id,update(ownSubmitted,{state:'approved'}),op()),403);
  const subKey=op(),submitted=await people.update(member,P,record.id,update(record,{state:'submitted'}),subKey);
  assert.deepEqual(await people.update(member,P,record.id,update(record,{state:'submitted'}),subKey),submitted);
  await rejects(people.update(member,P,record.id,update(submitted,{state:'approved'}),op()),403);
  await rejects(people.update(manager,P,record.id,update(submitted,{state:'approved',minutes:301}),op()),409);
  const returned=await people.update(manager,P,record.id,update(submitted,{state:'returned'}),op());
  const corrected=await people.update(member,P,record.id,update(returned,{state:'draft',minutes:330}),op());
  assert.ok(!(await people.list(manager,P,range)).items.some(x=>x.id===record.id));
  const resubmitted=await people.update(member,P,record.id,update(corrected,{state:'submitted'}),op());
  const approved=await people.update(manager,P,record.id,update(resubmitted,{state:'approved'}),op());
  assert.equal(approved.minutes,330);assert.equal(approved.revision,6);
  const hist=await people.history(manager,P,record.id);
  assert.ok(hist.items.every(x=>x.state!=='draft'));assert.equal(hist.items[0].state,'approved');
  assert.equal((await people.history(member,P,record.id)).items.length,6);
  await rejects(people.update(member,P,record.id,update(approved,{state:'draft'}),op()),403);
  await rejects(people.update(manager,P,record.id,update(submitted,{state:'approved'}),op()),409);
  const other=await people.create(manager,Q,{...draft,phase_id:otherPhase,person_id:manager,minutes:1100},op());
  assert.equal(other.minutes,1100);
  await rejects(people.update(manager,Q,other.id,update(other,{minutes:1200}),op()),422);
  const day='2026-12-08',race=await Promise.allSettled([
   people.create(manager,P,{...draft,person_id:manager,work_date:day,minutes:900},op()),
   people.create(manager,Q,{...draft,phase_id:otherPhase,person_id:manager,work_date:day,minutes:900},op())
  ]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(race.find(x=>x.status==='rejected').reason.status,422);
  await rejects(people.list(outsider,P,range),403);
  const result=await executionPeopleRoute(people,{actor:member,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/work-records?startDate=2026-12-06&endDateExclusive=2026-12-13')});
  assert.equal(result.items.length,2);assert.ok(result.items.every(x=>x.person_id===member));
  await assert.rejects(runtimePool.query('UPDATE dice_project_execution.work_versions SET minutes=1'),{code:'42501'});
  await assert.rejects(q('DELETE FROM dice_project_execution.work_versions WHERE record_id=$1',[record.id]),{code:'23514'});
  console.log('PASS K22 independent allocation and manual actual, scoped visibility, return/resubmit, no self-approval, immutable history');
  console.log('PASS K23 cross-project own daily bound and concurrent input, no other-project data disclosure');
 })();
 const fileTrack=(async()=>{
  const room='k4-room-'+op(),message='k4-message-'+op(),content=Buffer.from('Synthetic drawing attachment only');
  const sha=createHash('sha256').update(content).digest('hex'),name='fixture-drawing.pdf';
  await q("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture attachment room','group',$2)",[room,manager]);
  await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[room,manager]);
  await q("INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,'Synthetic attachment','2026-12-06T00:00:00Z')",[message,room,manager,op()]);
  await q("INSERT INTO public.message_attachments(message_id,filename,mime,size,sha256,content) VALUES($1,$2,'application/octet-stream',$3,$4,$5)",[message,name,content.length,sha,content]);
  await q("INSERT INTO public.attachment_inventory(message_id,expected_json,provenance) VALUES($1,$2,'captured')",[message,JSON.stringify([{part:0,filename:name,mime:'application/octet-stream',size:content.length,sha256:sha}])]);
  const relation=await withPgTransaction(runtimePool,c=>changeMessengerLink(c,manager,P,{kind:'message',room_id:room,message_id:message,source_revision:0,active:true,expected_revision:0,reason:'Synthetic exact source'}),{isolation:'SERIALIZABLE'});
  const doc=await k3.d.register(manager,P,{phase_id:phase,code:'K4-FILE-01',title:'Attachment fixture',discipline:'Architecture'},op());
  const rev=await k3.d.addRevision(manager,P,doc.id,{expected_revision_no:0,revision_label:'P01',declared_sha256:sha,note:'Synthetic source'},op());
  const body={messenger_link_id:relation.id,link_revision:relation.revision,source_revision:0,part:0};
  assert.deepEqual(await files.list(manager,P,rev.id),{items:[],next_cursor:null},'new revision starts with its own source set');
  const eligible=await files.eligible(manager,P,rev.id);
  assert.deepEqual(eligible.items.map(x=>[x.link_id,x.link_revision,x.source_revision,x.part,x.filename]),[[relation.id,relation.revision,0,0,name]]);
  await rejects(files.eligible(member,P,rev.id),403);
  const routedEligible=await executionFileRefRoute(files,{actor:manager,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/revisions/'+rev.id+'/file-refs/eligible?limit=20')});
  assert.deepEqual(routedEligible,eligible);
  await rejects(files.attach(manager,P,k3.revision.id,body,op()),409);
  await rejects(files.attach(member,P,rev.id,body,op()),403);
  // Other work-record actions legitimately invalidate this same account's stream.
  // Complete that track before measuring the privacy-sensitive attach in isolation.
  await timeTrack;
  const stream=(await one('SELECT revision FROM public.dice_core_stream WHERE user_id=$1',[member])).revision;
  const key=op();ref=await files.attach(manager,P,rev.id,body,key);
  assert.equal(ref.sha256,sha);assert.equal(ref.source_verification,'native_attachment_bytes_verified');assert.equal(ref.release_authorized,false);
  assert.deepEqual(await files.attach(manager,P,rev.id,body,key),ref);
  assert.equal((await one('SELECT revision FROM public.dice_core_stream WHERE user_id=$1',[member])).revision,stream);
  assert.deepEqual(await files.list(member,P,rev.id),{items:[],next_cursor:null});
  await rejects(files.attach(manager,Q,rev.id,body,op()),404);
  await rejects(files.attach(manager,P,rev.id,{...body,part:1},op()),404);
  await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[room,member]);
  assert.equal((await files.list(member,P,rev.id)).items[0].id,ref.id);
  // Data corruption invalidates the native bytes even when the stored digest is unchanged.
  await q('UPDATE public.message_attachments SET content=$2 WHERE message_id=$1',[message,Buffer.from('x'.repeat(content.length))]);
  assert.deepEqual(await files.list(manager,P,rev.id),{items:[],next_cursor:null});
  await q('UPDATE public.message_attachments SET content=$2 WHERE message_id=$1',[message,content]);
  const routed=await executionFileRefRoute(files,{actor:member,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/revisions/'+rev.id+'/file-refs')});
  assert.equal(routed.items[0].filename,name);
  // Test existing native policies with fixture-owner changes, not bypasses.
  await q('INSERT INTO public.message_visibility(message_id,user_id) VALUES($1,$2)',[message,member]);
  assert.deepEqual(await files.list(member,P,rev.id),{items:[],next_cursor:null});
  assert.equal((await files.list(manager,P,rev.id)).items[0].id,ref.id);
  await q('DELETE FROM public.message_visibility WHERE message_id=$1 AND user_id=$2',[message,member]);
  await q('INSERT INTO public.group_policies(room_id,restrict_sharing) VALUES($1,1)',[room]);
  assert.deepEqual(await files.list(manager,P,rev.id),{items:[],next_cursor:null});
  assert.deepEqual(await files.list(member,P,rev.id),{items:[],next_cursor:null});
  await q('UPDATE public.group_policies SET restrict_sharing=0 WHERE room_id=$1',[room]);
  await q('INSERT INTO public.message_edits(message_id,revision,edit_id,text,edited_at) VALUES($1,1,$2,$3,$4)',[message,op(),'Synthetic edit','2026-12-06T01:00:00Z']);
  assert.deepEqual((await files.eligible(manager,P,rev.id)).items,[]);
  assert.deepEqual(await files.list(manager,P,rev.id),{items:[],next_cursor:null});
  await rejects(files.attach(manager,P,rev.id,body,key),404);
  // Reset only the synthetic edit to isolate the independent recall/epoch cases.
  await q('DELETE FROM public.message_edits WHERE message_id=$1',[message]);
  await q('INSERT INTO public.message_recalls(message_id,recalled_at) VALUES($1,$2)',[message,'2026-12-06T01:01:00Z']);
  assert.deepEqual(await files.list(member,P,rev.id),{items:[],next_cursor:null});
  await q('DELETE FROM public.message_recalls WHERE message_id=$1',[message]);
  assert.equal((await files.list(member,P,rev.id)).items[0].id,ref.id);
  await q('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[room,member]);
  assert.deepEqual(await files.list(member,P,rev.id),{items:[],next_cursor:null});
  await q('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[room,manager]);
  await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2),($1,$3)',[room,manager,member]);
  assert.deepEqual(await files.list(manager,P,rev.id),{items:[],next_cursor:null});
  assert.deepEqual(await files.list(member,P,rev.id),{items:[],next_cursor:null});
  await rejects(files.attach(manager,P,rev.id,body,key),404);
  const nextRev=await k3.d.addRevision(manager,P,doc.id,{expected_revision_no:1,revision_label:'P02',declared_sha256:null,note:'Independent source set'},op());
  assert.deepEqual(await files.list(manager,P,nextRev.id),{items:[],next_cursor:null},'new revision does not inherit prior file references');
  await rejects(files.attach(manager,P,rev.id,body,op()),409);
  await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.revision_file_refs'),{code:'42501'});
  console.log('PASS K24 actual native message link and attachment inventory/byte hash, mismatch and source ACL, no payload copies');
  console.log('PASS K25 source hidden/recalled/edited, sharing policy, membership epoch and corruption mask exact evidence');
  return {revision:rev.id,doc:doc.id,refId:ref.id}
 })();
 const [,source]=await Promise.all([timeTrack,fileTrack]);
 return {people,files,source,allocation,record,range}
}
