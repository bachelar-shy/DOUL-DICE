import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID,createHash} from 'node:crypto';
import {createDice} from '../services/server.mjs';import {verifiedBackup} from '../infra/verified-backup.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function harness(run){
 const dir=await mkdtemp(join(tmpdir(),'dice-v016-'));const path=join(dir,'test.sqlite');
 let svc=createDice({database:path}),base=await svc.start();
 async function req(path,token,method='GET',data,expected=200){const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});const j=await response.json();assert.equal(response.status,expected,path+': '+JSON.stringify(j));return j}
 const login=async user=>(await req('/api/dev/login',null,'POST',{user})).token;
 const restart=async()=>{await svc.close();svc=createDice({database:path});base=await svc.start()};
 try{await run({req,login,restart,dir,path,svc:()=>svc})}finally{await svc.close();await rm(dir,{recursive:true,force:true})}
}
test('scheduled message is private, versioned, restart-durable, atomic and exactly once',()=>harness(async({req,login,restart})=>{
 const A=await login('minh'),B=await login('jiwon'),r='/api/rooms/general',s=r+'/scheduled';
 const payload={action:'create',id:randomUUID(),text:'Scheduled QA',due_at:Date.now()+2500};
 const created=await req(s,A,'POST',payload,201);assert.equal(created.status,'pending');
 assert.equal((await req(s,B)).scheduled.length,0);assert.equal((await req(r+'/messages',B)).messages.length,0);
 await req(s,A,'POST',{...payload,id:randomUUID()},409);
 await req(s,B,'POST',{action:'cancel',id:created.id,revision:0},404);
 const edited=await req(s,A,'POST',{action:'edit',id:created.id,revision:0,text:'Scheduled revised QA',due_at:Date.now()+2200});assert.equal(edited.revision,1);
 await req(s,A,'POST',{action:'cancel',id:created.id,revision:0},409);
 await restart();await sleep(3200);
 const messages=(await req(r+'/messages',B)).messages;assert.equal(messages.filter(m=>m.text==='Scheduled revised QA').length,1);
 assert.equal((await req(s,A)).scheduled.find(x=>x.id===created.id).status,'sent');
 await restart();await sleep(1100);assert.equal((await req(r+'/messages',B)).messages.filter(m=>m.text==='Scheduled revised QA').length,1);
 const cancel=await req(s,A,'POST',{action:'create',id:randomUUID(),text:'Do not send',due_at:Date.now()+3600000},201);await req(s,A,'POST',{action:'cancel',id:cancel.id,revision:0});
 const now=await req(s,A,'POST',{action:'create',id:randomUUID(),text:'Send now QA',due_at:Date.now()+3600000},201);assert.equal((await req(s,A,'POST',{action:'send-now',id:now.id,revision:0})).status,'sent');
 assert.equal((await req(r+'/messages',B)).messages.filter(m=>m.text==='Do not send').length,0);
 assert.equal((await req(r+'/messages',B)).messages.filter(m=>m.text==='Send now QA').length,1);
 await req(s,A,'POST',{action:'create',id:randomUUID(),text:'File schedule',due_at:Date.now()+3600000,attachment:{filename:'x'}},400);
}));
test('private synchronized drafts, CAS conflicts, per-chat translation, archive wake-up and global flags',()=>harness(async({req,login,restart})=>{
 const A=await login('minh'),A2=await login('minh'),B=await login('jiwon'),r='/api/rooms/general',d=r+'/draft';
 const data={version:0,text:'@Jiwon review',format:[{style:'bold',start:7,end:13}],mentions:['jiwon'],mention_spans:[{user_id:'jiwon',start:0,end:6,label:'@Jiwon'}]};
 const first=await req(d,A,'POST',data);assert.equal(first.draft.version,1);assert.deepEqual((await req(d,A2)).draft,first.draft);assert.equal((await req(d,B)).draft.text,'');
 const newer=await req(d,A2,'POST',{version:1,text:'New device draft',format:[],mentions:[],mention_spans:[]});assert.equal(newer.draft.version,2);
 const conflict=await req(d,A,'POST',{...data,text:'Old device draft',format:[],mentions:[],mention_spans:[]});assert.equal(conflict.conflict,true);assert.equal(conflict.draft.text,'New device draft');
 await restart();assert.deepEqual((await req(d,A)).draft,newer.draft);
 const sent=(await req(r+'/messages',A,'POST',{client_id:randomUUID(),text:'Different message',draft_version:1,draft_text:'@Jiwon review'},201)).message;assert.equal((await req(d,A)).draft.text,'New device draft');
 await req(r+'/messages',A,'POST',{client_id:randomUUID(),text:'New device draft',draft_version:2,draft_text:'New device draft'},201);assert.equal((await req(d,A)).draft.text,'');
 await req('/api/rooms/private-minh/draft',B,'GET',undefined,403);
 await req(r+'/translation-preferences',A,'POST',{mode:'on',target:'vi',display:'translation'});assert.equal((await req(r+'/translation-preferences',A2)).target,'vi');assert.equal((await req(r+'/translation-preferences',B)).mode,'inherit');
 await req(r+'/archive',A,'POST',{active:true});assert.equal((await req('/api/rooms',A)).rooms.find(x=>x.id==='general').archived,1);assert.equal((await req('/api/rooms',B)).rooms.find(x=>x.id==='general').archived,0);
 await req(r+'/messages',B,'POST',{client_id:randomUUID(),text:'New incoming message'},201);assert.equal((await req('/api/rooms',A)).rooms.find(x=>x.id==='general').archived,0);
 await req(r+'/messages/'+sent.id+'/flag',A,'POST',{active:true});assert.equal((await req('/api/important',A)).entries[0].message_id,sent.id);assert.equal((await req('/api/important',B)).entries.length,0);
 await req(r+'/messages/'+sent.id+'/recall',A,'POST',{});assert.equal((await req('/api/important',A)).entries.length,0);
}));
test('activity, notification visibility, bounded text previews, expanded reactions and department hierarchy',()=>harness(async({req,login,path,dir})=>{
 const A=await login('minh'),B=await login('jiwon'),r='/api/rooms/general';
 await req('/api/activity',A,'POST',{room:'general',active:true,typing:true});
 const activity=await req(r+'/activity',B);assert.ok(activity.members.find(x=>x.user_id==='minh').typing);
 await req('/api/rooms/private-minh/activity',B,'GET',undefined,403);
 await req('/api/activity',B,'POST',{room:'private-minh',active:true,typing:true},403);
 const raw='line 1\n<script>not executable</script>\n';
 const m=(await req(r+'/messages',A,'POST',{client_id:randomUUID(),text:'QA.txt, binary.txt',attachments:[{filename:'QA.txt',data:Buffer.from(raw).toString('base64')},{filename:'binary.txt',data:'AAEC'}]},201)).message;
 const p=r+'/messages/'+m.id;
 assert.equal((await req(p+'/text-preview?part=0',B)).text,raw);await req(p+'/text-preview?part=1',B,'GET',undefined,415);
 await req(p+'/reaction',B,'POST',{emoji:'🤝',active:true});assert.ok((await req(r+'/social',A)).reactions.some(x=>x.emoji==='🤝'));
 const inbox=await req('/api/inbox',B);assert.equal(inbox.unread,1);assert.equal(inbox.entries[0].id,m.id);
 await req('/api/inbox',B,'POST',{action:'one',id:m.id});assert.equal((await req('/api/inbox',B)).unread,0);
 const privateMessage=(await req('/api/rooms/private-minh/messages',A,'POST',{client_id:randomUUID(),text:'Synthetic private test'},201)).message;
 assert.ok(!(await req('/api/inbox',B)).entries.some(e=>e.id===privateMessage.id));await req('/api/inbox',B,'POST',{action:'one',id:privateMessage.id},404);
 await req(p+'/recall',A,'POST',{});await req(p+'/text-preview?part=0',B,'GET',undefined,409);assert.equal((await req('/api/inbox',B)).entries.length,0);
 const dep='/api/admin/departments';const root=(await req(dep,A,'POST',{action:'create',name:'Synthetic QA root'})).departments.find(d=>d.name==='Synthetic QA root');
 const child=(await req(dep,A,'POST',{action:'create',name:'Synthetic QA child',parent_id:root.id})).departments.find(d=>d.name==='Synthetic QA child');
 await req(dep,A,'POST',{action:'move',id:root.id,parent_id:child.id},409);
 await req(dep,B,'POST',{action:'move',id:child.id,parent_id:null},403);
 assert.equal((await req(dep,A,'POST',{action:'move',id:child.id,parent_id:null})).departments.find(x=>x.id===child.id).parent_id,null);
 assert.ok((await req('/api/admin/audit',A)).logs.some(x=>x.action==='department.move'));
 const snapshot=verifiedBackup(path,join(dir,'snapshots'));assert.equal(snapshot.schema,16);assert.equal(createHash('sha256').update(await readFile(snapshot.target)).digest('hex'),snapshot.sha256);assert.equal(snapshot.messages,2);
}));

test('leaving a group revokes scheduled delivery and private workspace access',()=>harness(async({req,login})=>{
 const A=await login('minh'),B=await login('jiwon');
 const group=(await req('/api/rooms',A,'POST',{kind:'group',name:'Synthetic group',members:['jiwon']},201)).room,r='/api/rooms/'+group.id;
 const s=await req(r+'/scheduled',B,'POST',{action:'create',id:randomUUID(),text:'Must not deliver',due_at:Date.now()+3600000},201);
 await req(r+'/draft',B,'POST',{version:0,text:'Private local draft',format:[],mentions:[],mention_spans:[]});
 await req(r+'/translation-preferences',B,'POST',{mode:'on',target:'ko',display:'both'});
 await req(r+'/management',A,'POST',{action:'remove',user_id:'jiwon'});
 await req(r+'/draft',B,'GET',undefined,403);await req(r+'/scheduled',B,'GET',undefined,403);
 await req(r+'/management',A,'POST',{action:'add',members:['jiwon']});
 assert.equal((await req(r+'/scheduled',B)).scheduled.find(x=>x.id===s.id).status,'failed');
 assert.equal((await req(r+'/draft',B)).draft.text,'');
 assert.equal((await req(r+'/translation-preferences',B)).mode,'inherit');
 assert.equal((await req(r+'/messages',A)).messages.length,0);
}));
