import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../apps/web/v018/actions-ui.js',import.meta.url),'utf8');
const social=readFileSync(new URL('../apps/web/v018/social.js',import.meta.url),'utf8');
const epoch='a'.repeat(32),id='11111111-1111-4111-8111-111111111111';
function node(){return {dataset:{},children:[],value:'',textContent:'',disabled:false,readOnly:false,open:false,classList:{add(){},remove(){},toggle(){}},replaceChildren(...xs){this.children=xs},append(...xs){this.children.push(...xs)},setAttribute(){},addEventListener(type,fn){this['on'+type]=fn},showModal(){this.open=true},close(){this.open=false},focus(){}}}
function harness({around=async()=>({room_id:'r',membership_epoch:epoch,mode:'around',messages:[message(1)]}),post=async()=>({count:1}),bounded=true,restricted=false}={}){
 const els=new Map(),calls=[];const $=key=>{if(!els.has(key))els.set(key,node());return els.get(key)};
 $('forward-room-search').value='';$('forward-comment').value='';$('forward-mode').value='individual';
 const env={document:{createElement:node,addEventListener(){},querySelector:()=>null},window:{confirm:()=>true},crypto:{randomUUID:()=> 'op'},AbortController,URLSearchParams,
  $,$room:null,room:'r',generation:1,person:{id:'actor'},token:'token',rooms:[{id:'r',name:'Source',membership_epoch:epoch},{id:'d',name:'Dest'}],
  rendered:new Map(),socialView:{hidden:[],recalled:[],pins:[],flags:[]},sidePanel:null,windowVisit:{},
  boundedEntryEnabled:()=>bounded,sharingRestricted:()=>restricted,uiLanguage:()=> 'en',t:(s)=>s,
  textNode:(tag,cls,text)=>Object.assign(node(),{tag,className:cls,textContent:text}),renderFormatted:(el,text)=>el.textContent=text,
  makeAvatar:()=>node(),iconButton(){},availableItem:id=>env.rendered.get(id)||null,
  api:async(path,method,data,options)=>{calls.push({path,method,data,options});return method==='GET'?around(path):post(path,data)},
  messagePath:(...x)=>x.join('/'),refreshSocial:async()=>{},refreshRooms:async()=>{},sync(){},notify(){},
  orderedSelection:()=>[],updateSelectionUI(){},growComposer(){},
 };
 const submitStart=source.indexOf(" $('forward-form').onsubmit=async e=>{"),submitEnd=source.indexOf("\n };\n document.addEventListener('keydown'",submitStart)+4;
 const ui=runInNewContext(social+'\n'+source+'\nloginSerial=1;windowIdentity=()=>({actorId:person?.id,sessionId:String(loginSerial),roomId:room,epoch:rooms.find(x=>x.id===room)?.membership_epoch,generation});clearSelection=()=>{};closeSidePanel=()=>{};'+source.slice(submitStart,submitEnd)+';({openForward,unavailableActions,updateForwardSend,getDraft:()=>forwardDraft,getPayload:()=>forwardPayload,validateForwardDraft,reconcileForwardSources,setScope(v){room=v.room??room;generation=v.generation??generation;person=v.person===undefined?person:v.person;token=v.token===undefined?token:v.token;loginSerial=v.session??loginSerial;rooms=v.rooms??rooms}})',env);
 function start(){env.rendered.set(id,message(1));ui.openForward([id]);$('forward-comment').value='keep my comment';$('forward-rooms').children[1].children[0].checked=true;$('forward-rooms').children[1].children[0].onchange();return env.rendered.get(id)}
 async function evict(){const item=env.rendered.get(id);env.rendered.clear();ui.unavailableActions(item);await Promise.resolve();}
 return {env,ui,$,calls,start,evict};
}
function message(revision,text='source body'){return {m:{id,revision,text,sender_name:'Sender',created_at:'2027-01-01',seq:1,format:[],attachment:null}}}
const aroundResult=(revision=1,extra={})=>({room_id:'r',membership_epoch:epoch,mode:'around',messages:[{id,revision,text:'fresh body',sender_name:'Sender',created_at:'2027-01-01',seq:1,format:[],attachment:null,...extra}]});
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('evicted source is rechecked by scoped around and can forward unchanged source with typed comment',async()=>{
 const h=harness({around:async()=>aroundResult()});h.start();await h.evict();await tick();
 assert.equal(h.$('forward-comment').value,'keep my comment');assert.match(h.$('forward-preview').children[0].children[1].textContent,/fresh body/);
 assert.equal(h.$('forward-send').disabled,false);await h.$('forward-form').onsubmit({preventDefault(){}});
 assert.equal(h.calls.filter(x=>x.method==='POST').length,1);assert.equal(h.calls.find(x=>x.method==='POST').data.comment,'keep my comment');
 assert.equal(h.calls.find(x=>x.method==='POST').data.revisions[0],1);
});

test('changed fresh revision never sends; authoritative POST 409 clears preview and keeps comment',async()=>{
 const edited=harness({around:async()=>aroundResult(2)});edited.start();await edited.evict();await tick();
 assert.equal(edited.$('forward-send').disabled,true);await edited.$('forward-form').onsubmit({preventDefault(){}});
 assert.equal(edited.calls.some(x=>x.method==='POST'),false);assert.equal(edited.$('forward-comment').value,'keep my comment');
 const race=harness({around:async()=>aroundResult(),post:async()=>{throw Object.assign(Error('Message changed; review the preview again'),{status:409})}});race.start();await race.evict();await tick();await race.$('forward-form').onsubmit({preventDefault(){}});
 assert.equal(race.$('forward-preview').children.length,0);assert.equal(race.$('forward-comment').value,'keep my comment');assert.match(race.$('forward-error').textContent,/changed/);
});

test('hidden, recalled and denied sources clear protected preview and cannot submit',async()=>{
 for(const extra of [{hidden:true},{recalled:true}]){
  const h=harness({around:async()=>aroundResult(1,extra)});h.start();await h.evict();await tick();
  assert.equal(h.$('forward-preview').children.length,0);assert.equal(h.$('forward-send').disabled,true);assert.equal(h.$('forward-comment').value,'keep my comment');
 }
 const denied=harness({around:async()=>{throw Object.assign(Error('Denied'),{status:403})}});denied.start();await denied.evict();await tick();
 assert.equal(denied.$('forward-preview').children.length,0);assert.equal(denied.calls.some(x=>x.method==='POST'),false);
});

test('room switch and logout while scoped check is pending prevent late preview publication',async()=>{
 for(const change of [h=>h.ui.setScope({room:'other',generation:2}),h=>h.ui.setScope({token:'',person:null,session:2})]){
  let resolve;const h=harness({around:()=>new Promise(r=>{resolve=r})});h.start();const pending=h.evict();await tick();change(h);resolve(aroundResult());await pending;await tick();
  assert.equal(h.$('forward-preview').children.length,0);assert.equal(h.$('forward-comment').value,'keep my comment');assert.equal(h.$('forward-send').disabled,true);
 }
});

test('retained payload cannot replay after room or session changes; same-context retry reuses operation ID',async()=>{
 for(const change of [h=>h.ui.setScope({room:'other',generation:2}),h=>h.ui.setScope({session:2})]){
  const h=harness({post:async()=>{throw Object.assign(Error('network uncertain'),{status:503})}});h.start();
  await h.$('forward-form').onsubmit({preventDefault(){}});assert.equal(h.calls.filter(x=>x.method==='POST').length,1);assert.ok(h.ui.getPayload());
  change(h);h.ui.reconcileForwardSources();assert.equal(h.$('forward-preview').children.length,0);await h.$('forward-form').onsubmit({preventDefault(){}});
  assert.equal(h.calls.filter(x=>x.method==='POST').length,1);assert.equal(h.$('forward-comment').value,'keep my comment');
 }
 let attempts=0;const h=harness({post:async()=>{if(++attempts===1)throw Object.assign(Error('network uncertain'),{status:503});return {count:1}}});h.start();
 await h.$('forward-form').onsubmit({preventDefault(){}});const first=h.calls.find(x=>x.method==='POST').data.operation_id;
 await h.$('forward-form').onsubmit({preventDefault(){}});const posts=h.calls.filter(x=>x.method==='POST');
 assert.equal(posts.length,2);assert.equal(posts[1].data.operation_id,first);assert.equal(posts[1].data.comment,'keep my comment');
});


test('deselecting every destination disables send without issuing a request',async()=>{
 const h=harness();h.start();const input=h.$('forward-rooms').children[1].children[0];
 assert.equal(h.$('forward-send').disabled,false);input.checked=false;input.onchange();
 assert.equal(h.$('forward-send').disabled,true);await h.$('forward-form').onsubmit({preventDefault(){}});
 assert.equal(h.calls.some(x=>x.method==='POST'),false);
});
