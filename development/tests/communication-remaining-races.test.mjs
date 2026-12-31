import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const asset=path=>readFileSync(new URL('../apps/web/'+path,import.meta.url),'utf8');
const denied=status=>Object.assign(Error('Fixture error'),{status});
const turn=()=>new Promise(resolve=>setImmediate(resolve));

test('Thread Escape and explicit Close keep the local draft and restore the originating control',async()=>{
 const events=new Map(),focused=[];
 let modal=false;
 const el=id=>({value:'',dataset:{},children:[],classList:{add(){},remove(){}},
  getClientRects:()=>[{}],isConnected:true,focus(){focused.push(id)},
  replaceChildren(...xs){this.children=xs},append(...xs){this.children.push(...xs)},
  addEventListener(type,fn){events.set(id+':'+type,fn)}});
 const controls=new Map();
 const $=id=>{if(!controls.has(id))controls.set(id,el(id));return controls.get(id)};
 const opener=$('message-thread-button'),block=$('message');
 block.contains=e=>e===opener;
 const env={document:{activeElement:opener,querySelector:s=>s==='dialog[open]'?modal?{}:null:$('chat'),
  createElement:el,visibilityState:'hidden'},$,sidePanel:null,room:'fixture',generation:1,person:{id:'actor'},token:'login',rooms:[{id:'fixture',membership_epoch:'0123456789abcdef0123456789abcdef'}],
  availableItem:id=>id?{block,m:{text:'Fixture root'}}:null,outboxReady:true,t:x=>x,
  renderFormatted(){},textNode:()=>el('text'),messageTime(){},sharingRestricted:()=>true,messagePath:()=>'/thread',
  api:async path=>path.includes('/messages/window?')?{room_id:'fixture',mode:'around',positioned_by:'around',limit:1,max_limit:100,membership_epoch:'0123456789abcdef0123456789abcdef',messages:[{id:'root',room_id:'fixture',seq:1,text:'Fixture root',sender_name:'A',created_at:'2027-01-01T00:00:00Z'}],bounds:{oldest_seq:1,newest_seq:1,count:1},anchor:{id:'root',seq:1},first_unread:null,event_watermark:null,event_cursor_eligible:false}:{replies:[],last_read:0},resumeActiveQueue(){}};
 const ui=runInNewContext(asset('v018/thread-ui.js')+`
 function closeSidePanel(){clearThread();sidePanel=null}
 initThreadUI();
 ({open:()=>openThread('root'),visible:()=>sidePanel==='thread'})
 `,env);
 ui.open();await turn();
 $('thread-text').value='Fixture unsent reply';
 const escape=events.get('thread-panel:keydown');
 const event={key:'Escape',preventDefault(){this.handled=true},stopPropagation(){this.stopped=true}};
 escape({...event,isComposing:true});assert.equal(ui.visible(),true);
 modal=true;escape({...event});assert.equal(ui.visible(),true);modal=false;
 escape(event);
 assert.ok(event.handled&&event.stopped);
 assert.equal(ui.visible(),false);
 assert.equal(focused.at(-1),'message-thread-button');
 ui.open();await turn();
 assert.equal($('thread-text').value,'Fixture unsent reply');
 opener.isConnected=false;
 $('thread-close').onclick();
 assert.equal(focused.at(-1),'message');
});

test('Mail revocation focuses a neutral replacement only for a viewer inside the revoked card',()=>{
 let focus;
 function element(tag){
  return {tag,dataset:{},children:[],contains(node){return this.children.includes(node)},
   setAttribute(){},append(...nodes){this.children.push(...nodes)},
   replaceChildren(...nodes){this.children=nodes},
   focus(){focus=this},querySelectorAll(){return this.children.filter(child=>child.open)}
  };
 }
 const document={createElement:element,get activeElement(){return focus}};
 const clear=runInNewContext(asset('mail/mail-ui.js').replace(/^export /gm,'')+'\nclearChatMailCard', {document});
 const host=element('div'),dialog=element('dialog');dialog.open=true;dialog.close=()=>{dialog.open=false};
 host.append(dialog);dialog.focus();
 clear(host);
 assert.equal(dialog.open,false);
 assert.equal(focus,host.children[0]);
 assert.equal(focus.tabIndex,-1);
 assert.equal(host.children[0].children[0].textContent,'Unavailable');

 const outside=element('button');outside.focus();clear(host);
 assert.equal(focus,outside);
});

test('Explicit Mail state completion cannot reselect an older message, and 409 reloads authoritative state',async()=>{
 const source=asset('mail/mail-ui.js');
 const start=source.indexOf(' async function change('),end=source.indexOf(' async function beginReply(',start);
 assert.ok(start>=0&&end>start);
 let resolve,reject;
 const requests=[],calls=[];
 const env={selected:'a',mailbox:'box',detailGeneration:1,disposed:false,t:{error:'Error'},status:{},
  api:async(...args)=>{requests.push(args);return new Promise((a,b)=>{resolve=a;reject=b})},
  openMail:async(...args)=>{calls.push(['open',...args])},
  invalidateReader:()=>calls.push(['invalidate']),refresh:async()=>{calls.push(['refresh'])}
 };
 const change=runInNewContext(source.slice(start,end)+'\nchange',env);
 const pending=change({id:'a',mailboxId:'box',revision:1},{starred:true});
 env.selected='b';env.detailGeneration++;
 resolve({revision:2});await pending;
 assert.deepEqual(calls,[['refresh']]);
 assert.equal(requests[0][1],'/mail/messages/a/state');

 const conflict=change({id:'b',revision:1},{read:false});
 reject(denied(409));await conflict;
 assert.equal(calls[1][1],'b');assert.equal(calls[1][2].markRead,false);

 const revoked=change({id:'b',revision:1},{read:false});
 reject(denied(404));await revoked;
 assert.deepEqual(calls.slice(2),[['invalidate'],['refresh']]);
});

test('Rejected subtask toggles revert the checkbox and refresh a stale selected revision',async()=>{
 const failures=[],calls=[];
 const input={checked:true},row={id:'task',revision:4},sub={id:'subtask',done:false};
 const env={person:{id:'actor'},loaded:0,$:()=>null,
  errors:[],calls,failures,window:{},document:{addEventListener(){}}};
 const trigger=runInNewContext(asset('v018/tasks-ui.js')+`
   taskSelected='task';
   taskMutate=async(action,data)=>{calls.push({action,data});throw failures.shift()};
   loadTaskView=async()=>{loaded++};
   taskError=error=>errors.push(error.status);
   updateTaskSubtask
 `,env);
 failures.push(denied(403));await trigger(row,sub,input);
 assert.equal(input.checked,false);
 assert.equal(env.loaded,0);
 failures.push(denied(409));input.checked=true;
 await trigger(row,sub,input);
 assert.equal(input.checked,false);
 assert.equal(env.loaded,1);
 assert.deepEqual(env.errors,[409]);
 assert.equal(calls[1].action,'subtask_check');
 assert.equal(calls[1].data.checked,true);
 assert.equal(calls[1].data.expected_revision,4);
});
