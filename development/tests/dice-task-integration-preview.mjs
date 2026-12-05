import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createDice} from '../services/server.mjs';import {createTaskPreview} from '../services/task-integration/preview.mjs';
const source=process.env.DICE_TASK_SOURCE,python=process.env.DICE_TASK_PYTHON;if(!source||!python)throw Error('Pinned Task fixture source and Python required');
const dir=await mkdtemp(join(tmpdir(),'dice-task-integration-')),preview=await createTaskPreview({source,python,accounts:{minh:'demo1',jiwon:'demo2'}}),svc=createDice({database:join(dir,'dice.sqlite'),taskPreview:preview});let base;
const call=async(path,token,method='GET',data)=>{const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,data:await r.json()}};
const action=(token,action,data,source)=>call('/api/tasks/action',token,'POST',{action,data,...(source?{source}:{})});
try{
 base=await svc.start();const login=async user=>(await call('/api/dev/login',null,'POST',{user})).data.token;const a=await login('minh'),b=await login('jiwon');
 assert.equal((await call('/api/tasks/view')).status,401);assert.equal((await call('/api/info')).data.tasks_preview,true);
 const va=(await call('/api/tasks/view',a)).data,vb=(await call('/api/tasks/view',b)).data;assert.equal(va.me.id,'demo1');assert.equal(vb.me.id,'demo2');
 const cat=va.categories.find(c=>c.kind==='general').id;const data={title:'SYNTHETIC personal task',category:cat,task_type:'action',preset:'2',create_request_id:randomUUID()};
 const m=await call('/api/rooms/general/messages',a,'POST',{client_id:randomUUID(),text:'SYNTHETIC work message'});assert.equal(m.status,201,JSON.stringify(m));const link={roomId:'general',messageId:m.data.message.id};
 const c=await action(a,'create',data,link);assert.equal(c.status,200,JSON.stringify(c));const id=c.data.created_task_id;assert.ok(id);assert.deepEqual(c.data.source_links[id],link);
 const replay=await action(a,'create',data,link);assert.equal(replay.status,200);assert.equal(replay.data.created_task_id,id);assert.equal(replay.data.replayed,true);
 const mismatch=await action(a,'create',data);assert.equal(mismatch.status,409);
 assert.equal((await call('/api/tasks/detail?id='+id,b)).status,400);const other=(await call('/api/tasks/view',b)).data;assert.equal(other.tasks.some(t=>t.id===id),false);assert.equal(id in other.source_links,false);
 const privateMessage=await call('/api/rooms/private-minh/messages',a,'POST',{client_id:randomUUID(),text:'SYNTHETIC private message'});assert.equal(privateMessage.status,201);const privateLink={roomId:'private-minh',messageId:privateMessage.data.message.id};
 assert.equal((await action(b,'create',{...data,create_request_id:randomUUID()},privateLink)).status,403);assert.equal((await action(a,'create',{...data,create_request_id:randomUUID()},{roomId:'general',messageId:'nonexistent'})).status,404);
 let row=(await call('/api/tasks/detail?id='+id,a)).data.task;
 assert.equal((await action(a,'subtask_add',{id,title:'Subtask'})).status,409);
 const add=await action(a,'subtask_add',{id,title:'Subtask',expected_revision:row.revision});assert.equal(add.status,200);const stale=await action(a,'subtask_add',{id,title:'Stale',expected_revision:row.revision});assert.equal(stale.status,409);
 row=(await call('/api/tasks/detail?id='+id,a)).data.task;assert.equal(row.subtasks.length,1);
 assert.equal((await action(b,'done',{id,expected_revision:row.revision})).status,400);assert.equal((await action(a,'done',{id,expected_revision:row.revision})).status,200);
 const archived=(await call('/api/tasks/view?archive=1',a)).data;assert.equal(archived.archive.rows.find(x=>x.id===id).status,'done');
 row=archived.archive.rows.find(x=>x.id===id);assert.equal((await action(a,'reopen',{id,expected_revision:row.revision})).status,200);
 const reply=await action(a,'reply_add',{id,text:'Result checked',request_id:randomUUID()});assert.equal(reply.status,200);assert.equal((await call('/api/tasks/replies?id='+id,a)).data.rows[0].text,'Result checked');
 const hide=await call('/api/rooms/general/messages/'+link.messageId+'/hide',a,'POST',{});assert.equal(hide.status,200,JSON.stringify(hide));assert.equal(id in (await call('/api/tasks/view',a)).data.source_links,false);
 console.log(JSON.stringify({passed:true,auth:true,scope:true,private_room:true,replay:true,source_mismatch:true,revision:true,subtask:true,completion:true,reopen:true,reply:true,revoked_source:true}));
}finally{if(base)await svc.close();await rm(dir,{recursive:true,force:true});await rm(preview.root,{recursive:true,force:true})}
