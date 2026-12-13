import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Run the shipped draft operations with synthetic storage and a marker observer.
// This is a state test. Browser focus, rendering and navigation need separate evidence.
const source=readFileSync(new URL('../apps/web/v018/draft-ui.js',import.meta.url),'utf8');
const core=readFileSync(new URL('../apps/web/v018/core.js',import.meta.url),'utf8');
const replyFunctions=core.slice(core.indexOf('function setReply('),core.indexOf('function replyQuoteLabel('));
const id='11111111-2222-3333-4444-555555555555';
const partial={start:1,end:3,revision:2};
function fixture(storage=new Map(),actor='A'){
 const text={value:'',focus(){}}, marker={visible:false,classList:{toggle(name,hide){assert.equal(name,'hidden');marker.visible=!hide}}};
 const item={m:{id,revision:2},quoteDraftMarker:marker};
 const context={room:'self',rooms:[{id:'self'}],person:{id:actor},rendered:new Map([[id,item]]),queued:{},sending:false,
  drafts:new Map(),formatDrafts:new Map(),mentionDrafts:new Map(),fileDrafts:new Map(),reply:null,
  sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},
  $:key=>{assert.equal(key,'text');return text},updateComposer(){},closeMentionPicker(){},queueSyncedDraft(){}};
 const api=runInNewContext(source+replyFunctions+'\n;({setReply,refreshReplySource,stashQuoteDraft,restoreQuoteDraft,loadDrafts,saveDrafts,refreshQuoteDraftMarker})',context);
 function refresh(){api.refreshQuoteDraftMarker(item)}
 api.loadDrafts();refresh();
 return {api,context,text,item,marker,storage,refresh,restore:range=>api.restoreQuoteDraft(id,range),
  close(value,quoteRange=null){context.reply={...item.m,quoteRange};text.value=value;const saved=api.stashQuoteDraft();context.reply=null;api.saveDrafts();return saved}};
}
for(const [name,range] of [['ordinary',null],['partial',partial]]){
 test(name+' X preserves text, formatting and mentions through session reload and consumes once',()=>{
  const f=fixture(),value='@B 한글 📎';
  f.context.formatDrafts.set('self',{text:value,ranges:[{start:3,end:5}]});
  f.context.mentionDrafts.set('self',{text:value,spans:[{label:'@B'}]});
  assert.equal(f.close(value,range),true);assert.equal(f.text.value,'');assert.equal(f.marker.visible,true);
  const g=fixture(f.storage);assert.equal(g.marker.visible,true);g.restore(range);
  assert.equal(g.text.value,value);assert.equal(g.marker.visible,false);
  assert.equal(g.context.formatDrafts.get('self').ranges[0].end,5);
  assert.equal(g.context.mentionDrafts.get('self').spans[0].label,'@B');
  g.text.value='';g.restore(range);assert.equal(g.text.value,'');
 });
 test(name+' cancellation excludes empty or attached drafts and never replaces active input',()=>{
  const f=fixture();assert.equal(f.close('',range),false);assert.equal(f.marker.visible,false);
  f.context.fileDrafts.set('self',[{}]);assert.equal(f.close('attached',range),false);assert.equal(f.text.value,'attached');
  f.context.fileDrafts.clear();f.close('saved',range);f.text.value='busy';f.restore(range);assert.equal(f.text.value,'busy');
  f.text.value='';f.context.room='other';f.restore(range);assert.equal(f.text.value,'');
  assert.equal(fixture(f.storage,'B').marker.visible,false);
 });
 test(name+' source revision, hide and recall invalidate stored reply',()=>{
  for(const change of [{revision:3},{hidden:true},{recalled:true}]){
   const f=fixture();f.close('unsent',range);Object.assign(f.item.m,change);f.refresh();f.restore(range);
   assert.equal(f.marker.visible,false);assert.equal(f.text.value,'');
  }
 });
}
test('full and partial replies on one message stay independent',()=>{
 const f=fixture();f.close('part',partial);f.close('full');
 const g=fixture(f.storage);g.restore(null);assert.equal(g.text.value,'full');assert.equal(g.marker.visible,true);
 g.text.value='';g.restore(partial);assert.equal(g.text.value,'part');assert.equal(g.marker.visible,false);
});
test('untouched pre-existing room text stays put, a new reply survives repeated entry and refresh',()=>{
 const f=fixture(),m=f.item.m;
 f.text.value='already typing';f.api.setReply(m);f.api.refreshReplySource(m);
 assert.equal(f.api.stashQuoteDraft(),false);assert.equal(f.text.value,'already typing');
 f.context.reply=null;f.text.value='';f.api.setReply(m);f.text.value='new reply';f.api.setReply(m);
 f.api.refreshReplySource(m);assert.equal(f.api.stashQuoteDraft(),true);f.context.reply=null;
 f.api.setReply(m);assert.equal(f.text.value,'new reply');assert.equal(f.marker.visible,false);
});
test('closing with a busy composer cannot erase a previously stashed reply',()=>{
 const f=fixture();f.close('first');f.text.value='different';f.api.setReply(f.item.m);
 f.text.value='second';assert.equal(f.api.stashQuoteDraft(),false);assert.equal(f.text.value,'second');
 f.context.reply=null;f.text.value='';f.api.setReply(f.item.m);assert.equal(f.text.value,'first');
});
