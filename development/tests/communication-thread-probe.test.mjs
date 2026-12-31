// Original thread-only default and explicit optional sharing choice.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createThreads} from '../services/threads.mjs';
const asset=name=>readFileSync(new URL('../apps/web/'+name,import.meta.url),'utf8');
test('self thread handler and SQLite round trip currently have a thread-only delivery path',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT);CREATE TABLE messages(id TEXT PRIMARY KEY);INSERT INTO users VALUES('a','Synthetic A');INSERT INTO messages VALUES('root')");
  const service=createThreads(db,{}, {active:(...args)=>assert.deepEqual(args,['self','a','root'])});
  const panel=asset('index-v018.html').match(/<section id="thread-panel"[^]*?<\/section>/)[0];
  const controls=new Map(),focused=[],requests=[];
  const element=()=>({value:'',dataset:{},children:[],classList:{add(){},remove(){}},replaceChildren(...nodes){this.children=nodes},append(...nodes){this.children.push(...nodes)},addEventListener(){},setAttribute(){}});
  for(const [,id] of panel.matchAll(/id="([^"]+)"/g))controls.set(id,{...element(),focus:()=>focused.push(id)});
  const $=name=>{assert.ok(controls.has(name),name);return controls.get(name)};
  const epoch='0123456789abcdef0123456789abcdef';
  const env={document:{querySelector:element,createElement:element,visibilityState:'hidden'},URLSearchParams,AbortController,$,room:'self',person:{id:'a'},token:'login-a',rooms:[{id:'self',membership_epoch:epoch}],sidePanel:null,generation:1,
   availableItem:()=>({m:{text:'Root',sender_name:'A'}}),closeSidePanel(){},renderFormatted(){},messageTime(){},textNode:element,makeAvatar:element,
   blockedOperation:async()=>false,sharingRestricted:()=>true,resumeActiveQueue(){},outboxReady:true,t:x=>x,crypto:{randomUUID},messagePath:()=>'/thread',
   api:async path=>path.includes('/messages/window?')?{room_id:'self',mode:'around',positioned_by:'around',limit:1,max_limit:100,membership_epoch:epoch,messages:[{id:'root',room_id:'self',seq:1,text:'Root',sender_name:'A',created_at:'2027-01-01T00:00:00Z'}],bounds:{oldest_seq:1,newest_seq:1,count:1},has_older:false,has_newer:false,anchor:{id:'root',seq:1},first_unread:null,event_watermark:null,event_cursor_eligible:false}:service.list('self','a','root'),refreshSocial:async()=>{},nextPending:async()=>null,
   sendPending:async(kind,root,payload)=>{requests.push({kind,root,payload});return service.send('self','a',root,payload)}};
  runInNewContext(asset('v018/thread-ui.js')+"\ninitThreadUI();openThread('root');",env);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(panel,/id="thread-share-to-chat" type="checkbox"/);assert.equal($('thread-share-to-chat').checked,false);assert.equal($('thread-share-to-chat').disabled,true);
  assert.deepEqual(focused,['thread-text']);assert.equal($('thread-messages').children.length,1);
  $('thread-text').value='Synthetic reply';
  await $('thread-form').onsubmit({preventDefault(){}});
  assert.equal($('thread-error').textContent,'');assert.equal(requests.length,1);const [{kind,root,payload}]=requests;
  assert.equal(kind,'thread');assert.equal(root,'root');assert.deepEqual(Object.keys(payload).sort(),['client_id','text']);
  assert.equal(service.send('self','a',root,payload).replayed,true);
  assert.equal(service.list('self','a',root).count,1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM messages').get().n,1);
  assert.equal($('thread-text').value,'');
 }finally{db.close()}
});
