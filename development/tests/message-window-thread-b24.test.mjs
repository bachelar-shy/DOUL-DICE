import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const threadSource=readFileSync(new URL('../apps/web/v018/thread-ui.js',import.meta.url),'utf8');
const socialSource=readFileSync(new URL('../apps/web/v018/social.js',import.meta.url),'utf8');
const coreSource=readFileSync(new URL('../apps/web/v018/core.js',import.meta.url),'utf8');
const epoch='0123456789abcdef0123456789abcdef';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
function harness(api){
 const nodes=new Map(),events=[],queueCalls=[];
 const el=id=>nodes.get(id)||nodes.set(id,{id,value:'',dataset:{},children:[],classList:{add(){},remove(){}},scrollHeight:0,scrollTop:0,clientHeight:0,
  replaceChildren(...children){this.children=children},append(...children){this.children.push(...children)},addEventListener(){},setAttribute(){},focus(){},getClientRects(){return [{}]},isConnected:true}).get(id);
 const $=el;
 const env={document:{activeElement:null,visibilityState:'hidden',querySelector:()=>el('chat'),createElement:el},URLSearchParams,AbortController,$,sidePanel:null,room:'fixture',generation:1,
  person:{id:'actor'},token:'login-a',rooms:[{id:'fixture',membership_epoch:epoch}],rendered:new Map(),outboxReady:true,availableItem:()=>null,
  closeSidePanel(){if(this.sidePanel==='thread'){clearThread();this.sidePanel=null}},renderFormatted(node,text){node.textContent=text},textNode:(tag,cls,text)=>({tag,cls,textContent:text}),messageTime:()=>'',
  sharingRestricted:()=>true,t:x=>x,messagePath:(id,action,r)=>`/api/rooms/${r}/messages/${id}/${action}`,api,
  resumeActiveQueue(){},refreshSocial:async()=>{},makeAvatar:()=>({}),notify(){},shouldSendKey:()=>false,crypto:{randomUUID:()=> '00000000-0000-4000-8000-000000000001'},
  sendPending:async()=>{},blockedOperation:async()=>false,nextPending:async()=>null,updateOutboxReview:async()=>{},
  reconcileConfirmedOperation:async()=>{},
  closeTextPreview(){},closeFileInformation(){},updatePinUI(){},updateFlags(){},
  queueOp:async(...args)=>{queueCalls.push(args)},updateOutboxReview:async()=>{},
 };
 const exported=runInNewContext(threadSource+socialSource+`\nfunction closeSidePanel(){clearThread();sidePanel=null} initThreadUI(); ({openThread,refreshThread,clearThread,applySocialView,pending:threadPending})`,env);
 return {env,$,exported,nodes,events,queueCalls};
}
function around(id='root',text='Authorized body',overrides={}){return {room_id:'fixture',mode:'around',positioned_by:'around',limit:1,max_limit:100,membership_epoch:epoch,
 messages:[{id,room_id:'fixture',seq:9,text,sender_name:'Synthetic actor',created_at:'2027-01-01T00:00:00Z'}],bounds:{oldest_seq:9,newest_seq:9,count:1},has_older:false,has_newer:false,anchor:{id,seq:9},first_unread:null,event_watermark:null,event_cursor_eligible:false,...overrides}}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('evicted thread root opens only through one accepted room scoped around row',async()=>{
 const calls=[];const h=harness(async path=>{calls.push(path);return path.includes('/messages/window?')?around():{replies:[],last_read:0}});
 h.exported.openThread('root');await tick();
 assert.equal(calls.length,3);assert.match(calls[0],/mode=around/);assert.match(calls[0],/limit=1/);assert.match(calls[0],new RegExp(epoch));assert.match(calls[2],/mode=around/);
 assert.equal(h.$('thread-root').children[1].textContent,'Authorized body');
 assert.equal(calls.some(path=>path.includes('/thread-read')),false);
});

test('malformed around envelope publishes no root body and issues no thread read',async()=>{
 const calls=[];const h=harness(async path=>{calls.push(path);return path.includes('/messages/window?')?around('root','FORBIDDEN',{membership_epoch:'bad'}):{replies:[],last_read:0}});
 h.exported.openThread('root');await tick();
 assert.deepEqual(h.$('thread-root').children,[]);assert.equal(calls.length,1);assert.equal(calls.some(path=>path.includes('/thread-read')),false);
});

test('late A request cannot publish after hide and A-B-A scope change',async()=>{
 const first=deferred(),calls=[];let aroundCount=0;
 const h=harness(async path=>{calls.push(path);if(path.includes('/messages/window?')&&aroundCount++===0)return first.promise;return path.includes('/messages/window?')?around():{replies:[],last_read:0}});
 h.exported.openThread('root');await tick();h.exported.clearThread();h.env.sidePanel=null;h.env.rooms.push({id:'other',membership_epoch:'fedcba9876543210fedcba9876543210'});h.env.room='other';h.env.generation++;h.env.room='fixture';h.env.generation++;h.exported.openThread('root');await tick();
 first.resolve(around('root','STALE A body'));await tick();
 assert.equal(h.$('thread-root').children[1].textContent,'Authorized body');
 assert.equal(h.$('thread-root').children.some(node=>node.textContent==='STALE A body'),false);
});

test('late around response after logout cannot publish a root body',async()=>{
 const first=deferred();const h=harness(path=>path.includes('/messages/window?')?first.promise:{replies:[],last_read:0});
 h.exported.openThread('root');await tick();h.env.generation++;h.env.token='';h.env.person=null;h.exported.clearThread();h.env.sidePanel=null;
 first.resolve(around());await tick();assert.deepEqual(h.$('thread-root').children,[]);assert.deepEqual(h.$('thread-messages').children,[]);
});

test('server root denial clears content and leaves pending reply text intact',async()=>{
 const denied=Object.assign(Error('Message unavailable'),{status:409});
 const h=harness(async path=>{if(path.includes('/messages/window?'))throw denied;return {replies:[],last_read:0}});
 h.exported.openThread('root');await tick();h.$('thread-text').value='Keep my authored reply';await h.$('thread-form').onsubmit({preventDefault(){}});
 assert.deepEqual(h.$('thread-root').children,[]);assert.deepEqual(h.$('thread-messages').children,[]);
 assert.equal(h.$('thread-error').textContent,'Message unavailable');
 assert.equal(h.$('thread-text').value,'Keep my authored reply');
});

test('hide during thread fetch is rechecked before any body publication',async()=>{
 const replies=deferred();let aroundCount=0;
 const denied=Object.assign(Error('Message unavailable'),{status:409});
 const h=harness(async path=>{if(path.includes('/messages/window?')){if(aroundCount++===0)return around();throw denied}return replies.promise});
 h.exported.openThread('root');await tick();replies.resolve({replies:[{id:'reply',seq:10,text:'STALE reply body',sender_id:'actor',sender_name:'actor',created_at:'2027-01-01T00:00:01Z'}],last_read:0});await tick();
 assert.deepEqual(h.$('thread-root').children,[]);assert.deepEqual(h.$('thread-messages').children,[]);
 assert.equal(h.$('thread-error').textContent,'Message unavailable');
});

test('accepted social hide or recall synchronously wipes an evicted displayed root during thread fetch',async()=>{
 for(const field of ['hidden','recalled']){
 const pending=deferred();let holdNextThread=false,heldOptions=null,networkCalls=0;
 const h=harness(async(path,method,data,options)=>{
  networkCalls++;
  if(path.includes('/messages/window?'))return around();
  if(path.endsWith('/thread')&&holdNextThread){holdNextThread=false;heldOptions=options;return pending.promise}
  if(path.endsWith('/thread'))return {replies:[],last_read:0};
  return {last_read:0};
 });
 h.exported.openThread('root');await tick();
 assert.equal(h.$('thread-root').children[1].textContent,'Authorized body');
 h.$('thread-text').value='Keep this authored draft';
 h.exported.pending.set('root',{client_id:'durable-review-item',text:'Keep this authored draft',membership_epoch:epoch});
 holdNextThread=true;const delayed=h.exported.refreshThread();await tick();
 const before=networkCalls;
 h.exported.applySocialView({hidden:field==='hidden'?['root']:[],recalled:field==='recalled'?['root']:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]});
 assert.equal(networkCalls,before,'accepted social wipe must not issue a follow-up request');
 assert.equal(heldOptions.signal.aborted,true);
 assert.deepEqual(h.$('thread-root').children,[]);assert.deepEqual(h.$('thread-messages').children,[]);
 assert.equal(h.$('thread-text').value,'Keep this authored draft');
 assert.equal(h.exported.pending.get('root').client_id,'durable-review-item');
 assert.deepEqual(h.queueCalls[0],['block','thread','root']);
 await h.exported.refreshThread();assert.equal(networkCalls,before,'known hidden/recalled root must not be reauthorized over the network');
 pending.resolve({replies:[{id:'late',seq:11,text:'STALE body',sender_id:'actor',sender_name:'actor',created_at:'2027-01-01T00:00:01Z'}],last_read:0});
 await delayed;assert.deepEqual(h.$('thread-messages').children,[]);
 }
});

test('accepted social revocation aborts an in-flight thread read and keeps body cleared',async()=>{
 const read=deferred();let readOptions=null;
 const h=harness(async(path,method,data,options)=>{
  if(path.includes('/messages/window?'))return around();
  if(path.endsWith('/thread-read')){readOptions=options;return read.promise}
  if(path.endsWith('/thread'))return {replies:[{id:'reply',seq:10,text:'Visible before revoke',sender_id:'actor',sender_name:'actor',created_at:'2027-01-01T00:00:01Z'}],last_read:0};
  return {};
 });
 h.env.document.visibilityState='visible';h.exported.openThread('root');
 for(let i=0;i<8&&!readOptions;i++)await tick();
 assert.ok(readOptions);assert.equal(h.$('thread-messages').children.length,1);
 h.exported.applySocialView({hidden:[],recalled:['root'],reactions:[],mentions:[],threads:[],pins:[],flags:[]});
 assert.equal(readOptions.signal.aborted,true);assert.deepEqual(h.$('thread-root').children,[]);assert.deepEqual(h.$('thread-messages').children,[]);
 read.resolve({last_read:10});for(let i=0;i<3;i++)await tick();
 assert.deepEqual(h.$('thread-messages').children,[]);
});

test('active durable thread retry does not require a resident timeline item',async()=>{
 const fnStart=coreSource.indexOf('async function resumeActiveQueue(){'),fnEnd=coreSource.indexOf('// Recover admitted work',fnStart);
 assert.ok(fnStart>=0&&fnEnd>fnStart);let submitted=0;
 const pending={client_id:'operation-1',membership_epoch:epoch};
 const env={autoRetryEnabled:true,outboxReady:true,autoRetryRunning:false,person:{id:'actor'},token:'login-a',room:'fixture',generation:4,
  rooms:[{id:'fixture',membership_epoch:epoch}],threadRoot:'root',threadSending:false,threadPending:new Map([['root',pending]]),sending:false,queued:{},navigator:{onLine:true},
  queueOp:async()=>[{kind:'thread',target:'root',room:'fixture',operation:pending.client_id,payload:pending}],
  $:()=>({onsubmit:async()=>{submitted++}}),updateOutboxReview:async()=>{}};
 await runInNewContext(fnStart<0?'':coreSource.slice(fnStart,fnEnd)+`\nresumeActiveQueue()`,env);
 assert.equal(submitted,1);
});
