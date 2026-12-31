import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
// Synthetic, deterministic operation-count test for v018/social.js lookup indexing.
// Counts element visits in socialView arrays. It does NOT measure browser latency.
const src=readFileSync(fileURLToPath(new URL('../apps/web/v018/social.js',import.meta.url)),'utf8');
let ops=0;
class CA extends Array{
 static get [Symbol.species](){return Array}
 includes(x){for(let i=0;i<this.length;i++){ops++;if(this[i]===x)return true}return false}
 some(f){for(let i=0;i<this.length;i++){ops++;if(f(this[i]))return true}return false}
 find(f){for(let i=0;i<this.length;i++){ops++;if(f(this[i]))return this[i]}}
 filter(f){const o=[];for(let i=0;i<this.length;i++){ops++;if(f(this[i]))o.push(this[i])}return o}
 join(s){ops+=this.length;return Array.prototype.join.call(Array.from({length:this.length},(_,i)=>this[i]),s)}
 [Symbol.iterator](){let i=0;const a=this;return{next(){if(i<a.length){ops++;return{value:a[i++],done:false}}return{done:true}}}}
}
const counted=a=>{const c=new CA();for(let i=0;i<a.length;i++)c[i]=a[i];return c};
function el(){
 const e={children:[],hidden:new Set(),textContent:'',dataset:{},style:{},
  classList:{add:c=>e.hidden.add(c),remove:c=>e.hidden.delete(c),toggle:(c,f)=>{f?e.hidden.add(c):e.hidden.delete(c)},has:c=>e.hidden.has(c)},
  replaceChildren:(...c)=>{e.children=c},append:(...c)=>{e.children.push(...c)},after(){},querySelector:()=>null,remove(){},
  setAttribute(){},matches:()=>false,getBoundingClientRect:()=>({}),close(){e.open=false},showModal(){e.open=true}};
 return e;
}
// Trimmed pre-change lookup excerpt, retained only as a count baseline.
// Observable compatibility is checked against explicit expected behavior below.
const legacy=`function legacyDecorate(item){
 const m=item.m,hidden=m.hidden||socialView.hidden.includes(m.id),recalled=m.recalled||socialView.recalled.includes(m.id);
 if(hidden||recalled){wipeUnavailable(item,!!hidden,!!recalled);return}
 const groups=new Map();
 for(const r of socialView.reactions.filter(r=>r.message_id===m.id)){const list=groups.get(r.emoji)||[];list.push(r);groups.set(r.emoji,list)}
 const fingerprint=JSON.stringify([...groups]);
 if(item.reactionFingerprint!==fingerprint){item.reactionFingerprint=fingerprint;item.reactionBox.replaceChildren()}
 const mentioned=socialView.mentions.some(a=>a.message_id===m.id&&a.user_id===person.id)&&m.sender_id!==person.id;
 item.mentionFlag.textContent=mentioned?'Mentioned you':'';
 const thread=socialView.threads.find(a=>a.root_id===m.id);const count=thread?.count??0;
 item.threadLink.classList.toggle('hidden',!count);
}`;
function load(extra={}){
 const state={calls:[],apiData:null,apiGate:null};
 const ctx={person:{id:'u-me'},room:'r1',generation:1,rendered:new Map(),drafts:new Map(),reply:null,menuTarget:null,readTarget:null,
  threadPending:new Set(),threadDrafts:new Map(),threadRoot:null,sidePanel:'',roomSearchRequest:0,
  $:()=>el(),icon:()=>el(),textNode:(t,c,x)=>{const e=el();e.textContent=x;return e},t:x=>x,
  document:{createElement:()=>el(),createTextNode:x=>x},localStorage:{getItem:()=>null,setItem(){}},
  updatePinUI(){},updateFlags(){},closeMentionPicker(){},hideMessageMenu(){},refreshQuoteDraftMarker(){},clearMessageTranslation(){},removeMessageMedia(){},
  closeTextPreview(){},closeFileInformation(){},unavailableActions(){},renderedRepliesFor:id=>[...ctx.rendered.values()].filter(i=>i.m.reply_to===id),
  updateComposer(){},queueOp:async()=>{},notify(){},closeSidePanel(){},renderFileCard(){},renderActionControls(){},renderFlag(){},renderTranslation(){},
  roomSearch(){},performGlobal(){},refreshThread:async()=>{},openThread(){},openReactionProfile(){},makeAvatar:()=>el(),
  api:async()=>{if(state.apiGate)await state.apiGate;return state.apiData},changeReaction(){},
  setTimeout,clearTimeout,innerWidth:1000,innerHeight:800,console,...extra};
 vm.createContext(ctx);
 vm.runInContext(src+'\n'+legacy+'\n;globalThis.X={decorateMessage,legacyDecorate,refreshSocial,clearSocial,wipeUnavailable,socialIndex,openReactionMembers,openReactionProfile,set view(v){socialView=v},get view(){return socialView}}',ctx);
 return {ctx,X:ctx.X,state};
}
function makeItem(ctx,id,extra={}){
 const item={m:{id,sender_id:'u-other',text:'secret-'+id,reply_text:'quoted',reply_sender:'x',attachment:{a:1},mentions:['u-me'],...extra},
  block:el(),bubble:el(),surface:el(),contents:el(),quote:el(),reactionBox:el(),mentionFlag:el(),threadLink:el(),flagMarker:el()};
 ctx.rendered.set(id,item);return item;
}
function synth(n){
 const ids=Array.from({length:n},(_,i)=>'m'+i);
 const view={hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]};
 ids.forEach((id,i)=>{
  if(i%10===3)view.hidden.push(id);if(i%10===7)view.recalled.push(id);
  view.reactions.push({message_id:id,emoji:'👍',user_id:'u-me',name:'Me'},{message_id:id,emoji:'🎉',user_id:'u2',name:'Two'});
  view.mentions.push({message_id:id,user_id:i%2?'u-me':'u9'});
  view.threads.push({root_id:id,count:i%5,unread:i%3});
 });
 return {ids,view};
}
const wrap=v=>({hidden:counted(v.hidden),recalled:counted(v.recalled),reactions:counted(v.reactions),mentions:counted(v.mentions),threads:counted(v.threads),pins:v.pins,flags:v.flags});
function snapshot(item){return JSON.stringify({text:item.m.text,hidden:item.m.hidden,recalled:item.m.recalled,reply:item.m.reply_text,attachment:item.m.attachment,mentions:item.m.mentions,reactionFingerprint:item.reactionFingerprint,mention:item.mentionFlag.textContent,thread:[...item.threadLink.hidden]})}

for(const n of [100,1000,10000]){
 test('count baseline vs index, '+n+' rows',()=>{
  const {ids,view}=synth(n);
  const old=load(),neu=load();
  old.X.view=wrap(view);neu.X.view=wrap(view);
  const oi=ids.map(id=>makeItem(old.ctx,id)),ni=ids.map(id=>makeItem(neu.ctx,id));
  ops=0;for(const i of oi)old.X.legacyDecorate(i);const base=ops;
  ops=0;for(const i of ni)neu.X.decorateMessage(i);const indexed=ops;
  // identical observable result for every row
  for(let i=0;i<n;i++)assert.equal(snapshot(ni[i]),snapshot(oi[i]));
  // linear: build visits each snapshot entry once (hidden+recalled+reactions+mentions+threads)
  const entries=view.hidden.length+view.recalled.length+view.reactions.length+view.mentions.length+view.threads.length;
  console.log(`rows=${n} baselineOps=${base} indexedOps=${indexed} snapshotEntries=${entries}`);
  assert.equal(indexed,entries);
  assert.ok(base>indexed*(n>=1000?20:5),'baseline is quadratic, index linear');
  // second pass over same snapshot does no further array scans
  ops=0;for(const i of ni)neu.X.decorateMessage(i);assert.equal(ops,0);
  // exact semantics
  assert.equal(ni[4].mentionFlag.textContent,'');          // even index: not mentioned
  assert.equal(ni[5].mentionFlag.textContent,'Mentioned you');
  assert.equal(ni[3].m.text,'');assert.equal(ni[7].m.text,'Message recalled');
 });
}
test('unavailable wipe still redacts parent, children quotes, and clears own mentions/attachment',()=>{
 const {ctx,X}=load();const {view}=synth(20);X.view=view;
 const parent=makeItem(ctx,'m3'),child=makeItem(ctx,'c1',{reply_to:'m3'});child.quote.textContent='secret-m3';
 X.decorateMessage(parent);
 assert.equal(parent.m.text,'');assert.equal(parent.m.reply_text,null);assert.equal(parent.m.attachment,null);assert.equal(parent.m.mentions.length,0);
 assert.equal(child.m.reply_text,null);assert.equal(child.quote.textContent,'Unavailable');
 const rec=makeItem(ctx,'m7');X.decorateMessage(rec);assert.equal(rec.m.text,'Message recalled');assert.equal(rec.m.recalled,true);
});
test('refresh uses fresh view; hidden/recall newly present in refresh wipes; stale room/generation is ignored',async()=>{
 const {ctx,X,state}=load();const a=makeItem(ctx,'a'),b=makeItem(ctx,'b');
 const empty=()=>({hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]});
 X.view=empty();X.decorateMessage(a);assert.equal(a.m.text,'secret-a');
 state.apiData={...empty(),hidden:['a'],recalled:['b']};await X.refreshSocial(1,'r1');
 assert.equal(a.m.text,'');assert.equal(b.m.text,'Message recalled');
 // stale room: result discarded, previous view and index untouched
 const keep=X.view;let release;state.apiGate=new Promise(r=>release=r);state.apiData={...empty(),hidden:['zzz']};
 const p=X.refreshSocial(1,'r1');ctx.room='r2';release();await p;assert.equal(X.view,keep);assert.equal(X.socialIndex().hidden.has('zzz'),false);
 // stale generation
 ctx.room='r1';state.apiGate=new Promise(r=>release=r);const p2=X.refreshSocial(1,'r1');ctx.generation=2;release();await p2;assert.equal(X.view,keep);
 assert.equal(X.socialIndex().hidden.has('zzz'),false);
});
test('clearSocial drops index and view; stale ids no longer hide or leak across sessions',()=>{
 const {ctx,X}=load();const {view}=synth(10);X.view=view;
 const m3=makeItem(ctx,'m3');X.decorateMessage(m3);assert.equal(X.socialIndex().hidden.has('m3'),true);
 X.clearSocial();assert.equal(X.socialIndex().hidden.size,0);assert.equal(X.socialIndex().reactions.size,0);assert.equal(X.view.reactions.length,0);
 const fresh=makeItem(ctx,'m3',{hidden:false,recalled:false});X.decorateMessage(fresh);
 assert.equal(fresh.m.text,'secret-m3');assert.equal(fresh.reactionBox.children.length,0);assert.equal(fresh.mentionFlag.textContent,'');
 // direct replacement of the view (no clear) cannot reuse stale index
 X.view=view;assert.equal(X.socialIndex().hidden.has('m3'),true);
});
test('interleaved reactions preserve source order and duplicate roots use first match',()=>{
 const {ctx,X}=load();X.view={hidden:[],recalled:[],reactions:[
  {message_id:'a',emoji:'👍',user_id:'u1',name:'First'},
  {message_id:'b',emoji:'🎉',user_id:'u2',name:'Other'},
  {message_id:'a',emoji:'👍',user_id:'u3',name:'Third'},
  {message_id:'a',emoji:'❤️',user_id:'u4',name:'Fourth'},
  {message_id:'a',emoji:'👍',user_id:'u5',name:'Fifth'}],
  mentions:[],threads:[{root_id:'a',count:2,unread:1},{root_id:'a',count:9,unread:0}],pins:[],flags:[]};
 const a=makeItem(ctx,'a');X.decorateMessage(a);
 assert.deepEqual(a.reactionBox.children.map(c=>c.children[0].textContent),['👍','❤️']);
 assert.equal(a.reactionBox.children[0].title,'First, Third, Fifth');
 assert.equal(a.threadLink.hidden.has('hidden'),false);
  assert.equal(a.threadLink.children[1].textContent,'{count} thread replies');
  assert.equal(a.threadLink.children[2].textContent,' · 1 Unread');
 const b=makeItem(ctx,'b');X.decorateMessage(b);assert.equal(b.threadLink.hidden.has('hidden'),true);
});
test('reaction member rows and profiles use actual message entries; hidden calls are no-ops',()=>{
 const {ctx,X}=load();X.view={hidden:[],recalled:[],reactions:[
  {message_id:'a',emoji:'👍',user_id:'u1',name:'One'},
  {message_id:'b',emoji:'👍',user_id:'u2',name:'Two'},
  {message_id:'a',emoji:'🎉',user_id:'u3',name:'Three'}],mentions:[],threads:[],pins:[],flags:[]};
 makeItem(ctx,'a');makeItem(ctx,'b');makeItem(ctx,'hidden',{hidden:true});
 const nodes=new Map();ctx.$=id=>{if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)};
 X.openReactionMembers('a','👍');
 const rows=nodes.get('reaction-members-list').children;
 assert.equal(rows.length,1);assert.equal(rows[0].children[1].textContent,'One');
 assert.equal(nodes.get('reaction-members-dialog').open,true);
 X.openReactionProfile('a','u3','Three');
 assert.equal(nodes.get('reaction-profile-body').children[1].textContent,'Three');
 assert.equal(nodes.get('reaction-profile-dialog').open,true);
 X.openReactionProfile('a','u2','Two');assert.equal(nodes.get('reaction-profile-body').children[1].textContent,'Three');
 nodes.get('reaction-members-dialog').children=['sentinel'];
 X.openReactionMembers('hidden','👍');assert.deepEqual(nodes.get('reaction-members-dialog').children,['sentinel']);
 assert.equal(nodes.get('reaction-profile-body').children[1].textContent,'Three');
});
test('duplicate hidden ids and mentioners deduplicate lookup; own-message mention is skipped',()=>{
 const {ctx,X}=load();X.view={hidden:['b','b'],recalled:[],reactions:[],
  mentions:[{message_id:'mention-target',user_id:'u-me'},{message_id:'mention-target',user_id:'u-me'},{message_id:'mention-target',user_id:'u8'},{message_id:'own',user_id:'u-me'}],threads:[],pins:[],flags:[]};
 assert.equal(X.socialIndex().hidden.size,1);
 assert.deepEqual([...X.socialIndex().mentions.get('mention-target')].sort(),['u-me','u8']);
 const a=makeItem(ctx,'mention-target'),own=makeItem(ctx,'own',{sender_id:'u-me'}),b=makeItem(ctx,'b');
 X.decorateMessage(a);X.decorateMessage(own);X.decorateMessage(b);
 assert.equal(a.mentionFlag.textContent,'Mentioned you');assert.equal(a.mentionFlag.hidden.has('hidden'),false);
 assert.equal(own.mentionFlag.textContent,'');assert.equal(own.mentionFlag.hidden.has('hidden'),true);
 assert.equal(b.m.text,'');assert.equal(b.mentionFlag.hidden.has('hidden'),true);
});
test('wipe unavailable clears reply and drafts, thread state, and refreshes search results',async()=>{
 const {ctx,X,state}=load();const empty=()=>({hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]});
 X.view=empty();const target=makeItem(ctx,'gone');const child=makeItem(ctx,'child',{reply_to:'gone'});child.quote.textContent='quoted';
 ctx.reply={id:'gone'};ctx.drafts.set('r1',{reply:{id:'gone'},text:'draft'});ctx.drafts.set('r2',{reply:{id:'gone'},text:'other'});
 ctx.threadRoot='gone';ctx.threadDrafts.set('gone','thread draft');ctx.threadPending.add('gone');
 ctx.sidePanel='search';ctx.roomSearchRequest=4;ctx.$=id=>{if(!ctx.nodes)ctx.nodes=new Map();if(!ctx.nodes.has(id))ctx.nodes.set(id,el());return ctx.nodes.get(id)};
 ctx.$('search-query').value='needle';ctx.$('global-dialog').open=false;
 state.apiData=empty();await X.refreshSocial();
 ctx.reply={id:'gone'};ctx.drafts.get('r1').reply={id:'gone'};ctx.drafts.get('r2').reply={id:'gone'};
 ctx.threadRoot='gone';ctx.threadDrafts.set('gone','thread draft');ctx.threadPending.add('gone');
 state.apiData={...empty(),hidden:['gone']};await X.refreshSocial();
 assert.equal(ctx.reply,null);assert.equal(ctx.drafts.get('r1').reply,null);assert.equal(ctx.drafts.get('r2').reply,null);
 assert.equal(ctx.threadDrafts.has('gone'),false);assert.equal(ctx.threadPending.has('gone'),false);
 assert.equal(ctx.threadRoot,'gone'); // closeSidePanel is intentionally stubbed in this unit harness
 assert.equal(child.m.reply_text,null);assert.equal(child.quote.textContent,'Unavailable');
 assert.equal(ctx.$('search-results').children.length,0);assert.equal(ctx.roomSearchRequest,5);
});
